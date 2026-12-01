package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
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
	return &u, nil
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
