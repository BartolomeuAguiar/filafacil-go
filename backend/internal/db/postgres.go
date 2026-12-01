package db

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sort"

	"github.com/jackc/pgx/v5/pgxpool"
	"golang.org/x/crypto/bcrypt"
)

func Connect(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	pool, err := pgxpool.New(ctx, databaseURL)
	if err != nil {
		return nil, fmt.Errorf("pgxpool.New: %w", err)
	}
	if err := pool.Ping(ctx); err != nil {
		return nil, fmt.Errorf("db ping: %w", err)
	}
	return pool, nil
}

func RunMigrations(ctx context.Context, pool *pgxpool.Pool, migrationsDir string) error {
	if _, err := pool.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS schema_migrations (
			filename VARCHAR(255) PRIMARY KEY,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		)`); err != nil {
		return fmt.Errorf("create schema_migrations: %w", err)
	}

	files, err := filepath.Glob(filepath.Join(migrationsDir, "*.up.sql"))
	if err != nil {
		return fmt.Errorf("glob migrations: %w", err)
	}
	sort.Strings(files)

	for _, sqlPath := range files {
		name := filepath.Base(sqlPath)
		var already bool
		if err := pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE filename = $1)`, name).Scan(&already); err != nil {
			return err
		}
		if already {
			continue
		}

		content, err := os.ReadFile(sqlPath)
		if err != nil {
			return fmt.Errorf("read migration %s: %w", sqlPath, err)
		}
		if _, err := pool.Exec(ctx, string(content)); err != nil {
			return fmt.Errorf("exec migration %s: %w", sqlPath, err)
		}
		if _, err := pool.Exec(ctx, `INSERT INTO schema_migrations (filename) VALUES ($1)`, name); err != nil {
			return fmt.Errorf("record migration %s: %w", name, err)
		}
	}
	return nil
}

func SeedIfEmpty(ctx context.Context, pool *pgxpool.Pool) error {
	var userCount int
	if err := pool.QueryRow(ctx, "SELECT COUNT(*) FROM users").Scan(&userCount); err != nil {
		return fmt.Errorf("check users count: %w", err)
	}
	if userCount > 0 {
		return nil
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)

	var adminRoleID int
	err = tx.QueryRow(ctx,
		`INSERT INTO roles (nome, descricao) VALUES ('Administrador', 'Acesso total ao sistema')
		 ON CONFLICT (nome) DO UPDATE SET descricao = EXCLUDED.descricao RETURNING id`,
	).Scan(&adminRoleID)
	if err != nil {
		return err
	}

	for _, r := range []struct{ nome, desc string }{
		{"Atendente", "Chamada e atendimento de senhas"},
		{"Triador", "Emissão de senhas na triagem"},
		{"Relatórios", "Consulta e exportação de relatórios"},
	} {
		if _, err := tx.Exec(ctx, `INSERT INTO roles (nome, descricao) VALUES ($1, $2) ON CONFLICT (nome) DO NOTHING`, r.nome, r.desc); err != nil {
			return err
		}
	}

	modulos := []string{"dashboard", "triagem", "atendimento", "painel", "relatorios", "configuracoes", "usuarios", "estrutura"}
	for _, m := range modulos {
		if _, err := tx.Exec(ctx,
			`INSERT INTO module_permissions (role_id, modulo, pode_visualizar, pode_criar, pode_editar, pode_excluir)
			 VALUES ($1, $2, true, true, true, true) ON CONFLICT (role_id, modulo) DO NOTHING`,
			adminRoleID, m,
		); err != nil {
			return err
		}
	}

	var unidadeID int
	err = tx.QueryRow(ctx,
		`INSERT INTO unidades (nome, codigo, ativo) VALUES ('Unidade Sede', 'SEDE', true)
		 ON CONFLICT (codigo) DO UPDATE SET nome = EXCLUDED.nome RETURNING id`,
	).Scan(&unidadeID)
	if err != nil {
		return err
	}

	var setorID int
	err = tx.QueryRow(ctx,
		`INSERT INTO setores (unidade_id, nome, ativo) VALUES ($1, 'Atendimento Geral', true) RETURNING id`,
		unidadeID,
	).Scan(&setorID)
	if err != nil {
		return err
	}

	if _, err := tx.Exec(ctx, `INSERT INTO tipos_local (nome) VALUES ('Guichê'), ('Sala'), ('Mesa') ON CONFLICT (nome) DO NOTHING`); err != nil {
		return err
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO prioridades (nome, peso, fator_envelhecimento, cor_hex, ativo) VALUES
		 ('Normal', 0, 15, '#2563EB', true),
		 ('Prioritário', 10, 5, '#DC2626', true)
		 ON CONFLICT (nome) DO NOTHING`,
	); err != nil {
		return err
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO servicos (setor_id, nome, sigla, descricao, ativo) VALUES
		 ($1, 'Atendimento Geral', 'AG', 'Atendimento padrão ao cidadão', true),
		 ($1, 'Protocolo', 'PR', 'Entrega e consulta de documentos', true)`,
		setorID,
	); err != nil {
		return err
	}

	hash, err := bcrypt.GenerateFromPassword([]byte("admin123"), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO users (username, password_hash, nome_completo, nome_atendimento, email, role_id, unidade_id, is_superuser, ativo, ultimo_numero_local)
		 VALUES ('admin', $1, 'Administrador do Sistema', 'Admin', 'admin@filafacil.local', $2, $3, true, true, '01')`,
		string(hash), adminRoleID, unidadeID,
	); err != nil {
		return err
	}

	return tx.Commit(ctx)
}
