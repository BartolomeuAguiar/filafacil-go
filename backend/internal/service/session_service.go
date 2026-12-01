package service

import (
	"context"
	"errors"
	"strings"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
)

func (s *QueueService) GetActiveSession(ctx context.Context, userID int) (*domain.SessaoAtendimento, error) {
	var ses domain.SessaoAtendimento
	err := s.pool.QueryRow(ctx,
		`SELECT sa.id, sa.unidade_id, sa.user_id, sa.tipo_local_id, tl.nome, sa.numero_local, sa.ativa, sa.started_at
		 FROM sessoes_atendimento sa
		 JOIN tipos_local tl ON tl.id = sa.tipo_local_id
		 WHERE sa.user_id = $1 AND sa.ativa = true`,
		userID,
	).Scan(&ses.ID, &ses.UnidadeID, &ses.UserID, &ses.TipoLocalID, &ses.TipoLocalNome, &ses.NumeroLocal, &ses.Ativa, &ses.StartedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	return &ses, nil
}

func (s *QueueService) StartSession(ctx context.Context, unidadeID, userID, tipoLocalID int, numeroLocal string) (*domain.SessaoAtendimento, error) {
	numeroLocal = strings.TrimSpace(numeroLocal)
	if tipoLocalID == 0 || numeroLocal == "" {
		return nil, errors.New("tipo de local e número são obrigatórios")
	}

	// Encerra sessão anterior do mesmo usuário se existir
	_, _ = s.pool.Exec(ctx, `UPDATE sessoes_atendimento SET ativa = false, ended_at = NOW() WHERE user_id = $1 AND ativa = true`, userID)

	var id int64
	err := s.pool.QueryRow(ctx,
		`INSERT INTO sessoes_atendimento (unidade_id, user_id, tipo_local_id, numero_local, ativa)
		 VALUES ($1, $2, $3, $4, true) RETURNING id`,
		unidadeID, userID, tipoLocalID, numeroLocal,
	).Scan(&id)
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return nil, errors.New("este local de atendimento já está ocupado por outro atendente")
		}
		return nil, err
	}

	_, _ = s.pool.Exec(ctx, `UPDATE users SET ultimo_tipo_local_id = $1, ultimo_numero_local = $2 WHERE id = $3`, tipoLocalID, numeroLocal, userID)
	return s.GetActiveSession(ctx, userID)
}

func (s *QueueService) EndSession(ctx context.Context, userID int) error {
	var hasActive bool
	if err := s.pool.QueryRow(ctx,
		`SELECT EXISTS(
			SELECT 1 FROM atendimentos
			WHERE atendente_id = $1 AND status IN ('chamada', 'em_atendimento')
		)`,
		userID,
	).Scan(&hasActive); err != nil {
		return err
	}
	if hasActive {
		return ErrEndSessionWithActiveTicket
	}

	_, err := s.pool.Exec(ctx, `UPDATE sessoes_atendimento SET ativa = false, ended_at = NOW() WHERE user_id = $1 AND ativa = true`, userID)
	return err
}
