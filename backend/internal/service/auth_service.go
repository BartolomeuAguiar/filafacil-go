package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/go-ldap/ldap/v3"
	"github.com/golang-jwt/jwt/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

type AuthClaims struct {
	UserID      int    `json:"user_id"`
	Username    string `json:"username"`
	IsSuperuser bool   `json:"is_superuser"`
	jwt.RegisteredClaims
}

type AuthService struct {
	pool      *pgxpool.Pool
	jwtSecret []byte
}

func NewAuthService(pool *pgxpool.Pool, jwtSecret string) *AuthService {
	return &AuthService{
		pool:      pool,
		jwtSecret: []byte(jwtSecret),
	}
}

func (s *AuthService) AuthenticateWithMethod(ctx context.Context, username, password, method string) (*domain.User, error) {
	if strings.EqualFold(method, "ad") {
		return s.authenticateLDAP(ctx, username, password)
	}
	return s.Authenticate(ctx, username, password)
}

func (s *AuthService) authenticateLDAP(ctx context.Context, username, password string) (*domain.User, error) {
	if username == "" || password == "" {
		return nil, errors.New("usuário e senha são obrigatórios")
	}

	var raw []byte
	if err := s.pool.QueryRow(ctx, `SELECT valor FROM configuracoes_sistema WHERE chave = 'active_directory'`).Scan(&raw); err != nil {
		return nil, errors.New("Active Directory não configurado")
	}
	var cfg struct {
		Habilitado bool   `json:"habilitado"`
		Servidor   string `json:"servidor"`
		Porta      int    `json:"porta"`
		Dominio    string `json:"dominio"`
	}
	if err := json.Unmarshal(raw, &cfg); err != nil || !cfg.Habilitado || cfg.Servidor == "" {
		return nil, errors.New("autenticação via Active Directory está desabilitada")
	}
	if cfg.Porta == 0 {
		cfg.Porta = 389
	}

	addr := fmt.Sprintf("ldap://%s:%d", cfg.Servidor, cfg.Porta)
	conn, err := ldap.DialURL(addr)
	if err != nil {
		return nil, fmt.Errorf("falha ao conectar no servidor AD: %w", err)
	}
	defer conn.Close()

	bindUser := username
	if cfg.Dominio != "" && !strings.Contains(username, "@") && !strings.Contains(username, "\\") {
		bindUser = fmt.Sprintf("%s\\%s", cfg.Dominio, username)
	}
	if err := conn.Bind(bindUser, password); err != nil {
		return nil, errors.New("credenciais inválidas no Active Directory")
	}

	// Busca ou auto-provisiona o usuário localmente com perfil padrão Atendente
	var userID int
	err = s.pool.QueryRow(ctx, `SELECT id FROM users WHERE username = $1 AND ativo = true`, username).Scan(&userID)
	if errors.Is(err, pgx.ErrNoRows) {
		var roleID *int
		var rid int
		if rErr := s.pool.QueryRow(ctx, `SELECT id FROM roles WHERE nome = 'Atendente' LIMIT 1`).Scan(&rid); rErr == nil {
			roleID = &rid
		}
		if err := s.pool.QueryRow(ctx,
			`INSERT INTO users (username, password_hash, nome_completo, nome_atendimento, role_id, is_superuser, ativo)
			 VALUES ($1, '!ldap-managed', $1, $1, $2, false, true) RETURNING id`,
			username, roleID,
		).Scan(&userID); err != nil {
			return nil, err
		}
	} else if err != nil {
		return nil, err
	}
	return s.GetUserByID(ctx, userID)
}

func (s *AuthService) Authenticate(ctx context.Context, username, password string) (*domain.User, error) {
	var u domain.User
	var roleNome *string
	err := s.pool.QueryRow(ctx,
		`SELECT u.id, u.username, u.password_hash, u.nome_completo, u.nome_atendimento,
		        u.email, u.role_id, r.nome, u.unidade_id, u.is_superuser, u.ativo, u.ultimo_numero_local
		 FROM users u
		 LEFT JOIN roles r ON r.id = u.role_id
		 WHERE u.username = $1 AND u.ativo = true`,
		username,
	).Scan(
		&u.ID, &u.Username, &u.PasswordHash, &u.NomeCompleto, &u.NomeAtendimento,
		&u.Email, &u.RoleID, &roleNome, &u.UnidadeID, &u.IsSuperuser, &u.Ativo, &u.UltimoNumeroLocal,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("credenciais inválidas")
		}
		return nil, err
	}
	if roleNome != nil {
		u.RoleNome = *roleNome
	}

	if err := bcrypt.CompareHashAndPassword([]byte(u.PasswordHash), []byte(password)); err != nil {
		return nil, errors.New("credenciais inválidas")
	}

	perms, err := s.loadPermissions(ctx, u.RoleID)
	if err == nil {
		u.Permissions = perms
	}
	if svIDs, err := s.loadServicoIDs(ctx, u.ID); err == nil {
		u.ServicoIDs = svIDs
	}
	return &u, nil
}

func (s *AuthService) GetUserByID(ctx context.Context, id int) (*domain.User, error) {
	var u domain.User
	var roleNome *string
	err := s.pool.QueryRow(ctx,
		`SELECT u.id, u.username, u.nome_completo, u.nome_atendimento,
		        u.email, u.role_id, r.nome, u.unidade_id, u.is_superuser, u.ativo, u.ultimo_numero_local
		 FROM users u
		 LEFT JOIN roles r ON r.id = u.role_id
		 WHERE u.id = $1 AND u.ativo = true`,
		id,
	).Scan(
		&u.ID, &u.Username, &u.NomeCompleto, &u.NomeAtendimento,
		&u.Email, &u.RoleID, &roleNome, &u.UnidadeID, &u.IsSuperuser, &u.Ativo, &u.UltimoNumeroLocal,
	)
	if err != nil {
		return nil, err
	}
	if roleNome != nil {
		u.RoleNome = *roleNome
	}
	perms, err := s.loadPermissions(ctx, u.RoleID)
	if err == nil {
		u.Permissions = perms
	}
	if svIDs, err := s.loadServicoIDs(ctx, u.ID); err == nil {
		u.ServicoIDs = svIDs
	}
	return &u, nil
}

func (s *AuthService) loadServicoIDs(ctx context.Context, userID int) ([]int, error) {
	rows, err := s.pool.Query(ctx, `SELECT servico_id FROM user_servicos WHERE user_id = $1`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	ids := []int{}
	for rows.Next() {
		var id int
		if err := rows.Scan(&id); err == nil {
			ids = append(ids, id)
		}
	}
	return ids, nil
}

func (s *AuthService) loadPermissions(ctx context.Context, roleID *int) ([]domain.ModulePermission, error) {
	if roleID == nil {
		return nil, nil
	}
	rows, err := s.pool.Query(ctx,
		`SELECT modulo, pode_visualizar, pode_criar, pode_editar, pode_excluir
		 FROM module_permissions WHERE role_id = $1`,
		*roleID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var perms []domain.ModulePermission
	for rows.Next() {
		var p domain.ModulePermission
		if err := rows.Scan(&p.Modulo, &p.PodeVisualizar, &p.PodeCriar, &p.PodeEditar, &p.PodeExcluir); err != nil {
			return nil, err
		}
		perms = append(perms, p)
	}
	return perms, nil
}

func (s *AuthService) GenerateToken(u *domain.User) (string, error) {
	now := time.Now()
	claims := AuthClaims{
		UserID:      u.ID,
		Username:    u.Username,
		IsSuperuser: u.IsSuperuser,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   fmt.Sprintf("%d", u.ID),
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(12 * time.Hour)),
		},
	}
	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(s.jwtSecret)
}

func (s *AuthService) ParseToken(tokenStr string) (*AuthClaims, error) {
	token, err := jwt.ParseWithClaims(tokenStr, &AuthClaims{}, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("método de assinatura inesperado: %v", t.Header["alg"])
		}
		return s.jwtSecret, nil
	})
	if err != nil {
		return nil, err
	}
	if claims, ok := token.Claims.(*AuthClaims); ok && token.Valid {
		return claims, nil
	}
	return nil, errors.New("token inválido")
}
