package service

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/jackc/pgx/v5"
)

var (
	ErrActiveTicketExists         = errors.New("você já possui uma senha ativa; finalize ou marque não comparecimento antes de chamar outra")
	ErrEndSessionWithActiveTicket = errors.New("finalize ou marque não comparecimento da senha atual antes de sair do local")
	ErrInvalidStatusTransition    = errors.New("transição de status não permitida")
)

func IsActiveStatus(status domain.TicketStatus) bool {
	return status == domain.StatusChamada || status == domain.StatusEmAtendimento
}

func IsFinalStatus(status domain.TicketStatus) bool {
	return status == domain.StatusEncerrada || status == domain.StatusNaoCompareceu || status == domain.StatusCancelada
}

func ValidateStatusTransition(from, to domain.TicketStatus) error {
	switch from {
	case domain.StatusChamada:
		switch to {
		case domain.StatusChamada, domain.StatusEmAtendimento, domain.StatusEncerrada, domain.StatusNaoCompareceu, domain.StatusCancelada:
			return nil
		}
	case domain.StatusEmAtendimento:
		switch to {
		case domain.StatusEncerrada, domain.StatusCancelada:
			return nil
		case domain.StatusNaoCompareceu:
			return fmt.Errorf("%w: não é possível marcar não comparecimento após iniciar o atendimento", ErrInvalidStatusTransition)
		case domain.StatusChamada:
			return fmt.Errorf("%w: não é possível rechamar uma senha que já está em atendimento", ErrInvalidStatusTransition)
		case domain.StatusEmAtendimento:
			return fmt.Errorf("%w: o atendimento já foi iniciado", ErrInvalidStatusTransition)
		}
	case domain.StatusEmitida:
		if to == domain.StatusCancelada {
			return nil
		}
	case domain.StatusEncerrada, domain.StatusNaoCompareceu, domain.StatusCancelada:
		return fmt.Errorf("%w: atendimento já está finalizado (status atual: %s)", ErrInvalidStatusTransition, from)
	}
	return fmt.Errorf("%w: transição de %s para %s", ErrInvalidStatusTransition, from, to)
}

func (s *QueueService) GetActiveTicketByOperator(ctx context.Context, atendenteID int) (*domain.Atendimento, error) {
	var id int64
	err := s.pool.QueryRow(ctx,
		`SELECT id
		 FROM atendimentos
		 WHERE atendente_id = $1
		   AND status IN ('chamada', 'em_atendimento')
		 ORDER BY COALESCE(data_inicio, data_chamada, data_chegada) DESC
		 LIMIT 1`,
		atendenteID,
	).Scan(&id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	return s.GetByID(ctx, id)
}

func (s *QueueService) CallSpecific(ctx context.Context, id int64, atendenteID int, tipoLocalID *int, numeroLocal string, justificativa string) (*domain.Atendimento, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var hasActive bool
	if err := tx.QueryRow(ctx,
		`SELECT EXISTS(
			SELECT 1 FROM atendimentos
			WHERE atendente_id = $1 AND status IN ('chamada', 'em_atendimento')
		)`,
		atendenteID,
	).Scan(&hasActive); err != nil {
		return nil, err
	}
	if hasActive {
		return nil, ErrActiveTicketExists
	}

	var currentStatus domain.TicketStatus
	if err := tx.QueryRow(ctx, `SELECT status FROM atendimentos WHERE id = $1 FOR UPDATE`, id).Scan(&currentStatus); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("atendimento não encontrado")
		}
		return nil, err
	}
	if currentStatus != domain.StatusEmitida {
		return nil, fmt.Errorf("senha não está aguardando (status atual: %s)", currentStatus)
	}

	now := time.Now()
	if _, err := tx.Exec(ctx,
		`UPDATE atendimentos
		 SET status = $1, atendente_id = $2, tipo_local_id = $3, numero_local = $4, data_chamada = $5
		 WHERE id = $6`,
		domain.StatusChamada, atendenteID, tipoLocalID, numeroLocal, now, id,
	); err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO historico_atendimentos (atendimento_id, usuario_id, acao, detalhes)
		 VALUES ($1, $2, 'CHAMADA_ESPECIFICA', jsonb_build_object('justificativa', $3::text))`,
		id, atendenteID, justificativa,
	); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.GetByID(ctx, id)
}

func (s *QueueService) TransferTicket(ctx context.Context, id int64, novoServicoID, novaPrioridadeID, usuarioID int) (*domain.Atendimento, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var currentStatus domain.TicketStatus
	if err := tx.QueryRow(ctx, `SELECT status FROM atendimentos WHERE id = $1 FOR UPDATE`, id).Scan(&currentStatus); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("atendimento não encontrado")
		}
		return nil, err
	}
	if !IsActiveStatus(currentStatus) {
		return nil, fmt.Errorf("%w: apenas senhas chamadas ou em atendimento podem ser transferidas", ErrInvalidStatusTransition)
	}

	var exists bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM servicos WHERE id = $1 AND ativo = true)`, novoServicoID).Scan(&exists); err != nil || !exists {
		return nil, errors.New("serviço de destino inválido")
	}

	if novaPrioridadeID > 0 {
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM prioridades WHERE id = $1 AND ativo = true)`, novaPrioridadeID).Scan(&exists); err != nil || !exists {
			return nil, errors.New("prioridade inválida")
		}
		if _, err := tx.Exec(ctx,
			`UPDATE atendimentos
			 SET servico_id = $1, prioridade_id = $2, status = $3, atendente_id = NULL, tipo_local_id = NULL, numero_local = '', data_chamada = NULL, data_inicio = NULL
			 WHERE id = $4`,
			novoServicoID, novaPrioridadeID, domain.StatusEmitida, id,
		); err != nil {
			return nil, err
		}
	} else {
		if _, err := tx.Exec(ctx,
			`UPDATE atendimentos
			 SET servico_id = $1, status = $2, atendente_id = NULL, tipo_local_id = NULL, numero_local = '', data_chamada = NULL, data_inicio = NULL
			 WHERE id = $3`,
			novoServicoID, domain.StatusEmitida, id,
		); err != nil {
			return nil, err
		}
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO historico_atendimentos (atendimento_id, usuario_id, acao, detalhes)
		 VALUES ($1, $2, 'TRANSFERIDA', jsonb_build_object('novo_servico_id', $3::int))`,
		id, usuarioID, novoServicoID,
	); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.GetByID(ctx, id)
}

func (s *QueueService) ReclassifyTicket(ctx context.Context, id int64, novoServicoID, novaPrioridadeID, usuarioID int) (*domain.Atendimento, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var currentStatus domain.TicketStatus
	if err := tx.QueryRow(ctx, `SELECT status FROM atendimentos WHERE id = $1 FOR UPDATE`, id).Scan(&currentStatus); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("atendimento não encontrado")
		}
		return nil, err
	}
	if !IsActiveStatus(currentStatus) {
		return nil, fmt.Errorf("%w: apenas senhas chamadas ou em atendimento podem ser reclassificadas", ErrInvalidStatusTransition)
	}

	if novoServicoID > 0 {
		var exists bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM servicos WHERE id = $1 AND ativo = true)`, novoServicoID).Scan(&exists); err != nil || !exists {
			return nil, errors.New("serviço inválido")
		}
		if _, err := tx.Exec(ctx, `UPDATE atendimentos SET servico_id = $1 WHERE id = $2`, novoServicoID, id); err != nil {
			return nil, err
		}
	}
	if novaPrioridadeID > 0 {
		var exists bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM prioridades WHERE id = $1 AND ativo = true)`, novaPrioridadeID).Scan(&exists); err != nil || !exists {
			return nil, errors.New("prioridade inválida")
		}
		if _, err := tx.Exec(ctx, `UPDATE atendimentos SET prioridade_id = $1 WHERE id = $2`, novaPrioridadeID, id); err != nil {
			return nil, err
		}
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO historico_atendimentos (atendimento_id, usuario_id, acao, detalhes)
		 VALUES ($1, $2, 'RECLASSIFICADA', jsonb_build_object('servico_id', $3::int, 'prioridade_id', $4::int))`,
		id, usuarioID, novoServicoID, novaPrioridadeID,
	); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.GetByID(ctx, id)
}

func (s *QueueService) UndoTicket(ctx context.Context, id int64, usuarioID int) (*domain.Atendimento, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var status domain.TicketStatus
	if err := tx.QueryRow(ctx, `SELECT status FROM atendimentos WHERE id = $1 FOR UPDATE`, id).Scan(&status); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("atendimento não encontrado")
		}
		return nil, err
	}
	if status == domain.StatusEmitida {
		return nil, errors.New("senha já está na fila de espera")
	}

	if _, err := tx.Exec(ctx,
		`UPDATE atendimentos
		 SET status = $1, atendente_id = NULL, tipo_local_id = NULL, numero_local = '', data_chamada = NULL, data_inicio = NULL, data_fim = NULL
		 WHERE id = $2`,
		domain.StatusEmitida, id,
	); err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO historico_atendimentos (atendimento_id, usuario_id, acao) VALUES ($1, $2, 'DESFEITA')`,
		id, usuarioID,
	); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return s.GetByID(ctx, id)
}

func (s *QueueService) ListOperatorHistory(ctx context.Context, atendenteID int, limit int) ([]domain.Atendimento, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	rows, err := s.pool.Query(ctx,
		`SELECT a.id, a.unidade_id, u.nome, a.servico_id, sv.nome, a.prioridade_id, p.nome, p.cor_hex,
		        a.numero_local, a.sigla, a.numero, a.senha, a.status, a.data_chegada, a.data_chamada, a.data_fim
		 FROM atendimentos a
		 JOIN unidades u ON u.id = a.unidade_id
		 JOIN servicos sv ON sv.id = a.servico_id
		 JOIN prioridades p ON p.id = a.prioridade_id
		 WHERE a.atendente_id = $1
		   AND a.status IN ('encerrada', 'nao_compareceu', 'cancelada')
		 ORDER BY COALESCE(a.data_fim, a.data_chamada, a.data_chegada) DESC
		 LIMIT $2`,
		atendenteID, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []domain.Atendimento{}
	for rows.Next() {
		var a domain.Atendimento
		if err := rows.Scan(
			&a.ID, &a.UnidadeID, &a.UnidadeNome, &a.ServicoID, &a.ServicoNome,
			&a.PrioridadeID, &a.PrioridadeNome, &a.PrioridadeCor,
			&a.NumeroLocal, &a.Sigla, &a.Numero, &a.Senha, &a.Status,
			&a.DataChegada, &a.DataChamada, &a.DataFim,
		); err != nil {
			return nil, err
		}
		list = append(list, a)
	}
	return list, nil
}

func (s *QueueService) GetDashboardStats(ctx context.Context, unidadeID int) (*domain.DashboardStats, error) {
	stats := &domain.DashboardStats{
		PorServico: []domain.ServiceStat{},
		PorHora:    []domain.HourlyStat{},
	}

	var chamadosHoje, dentroSLA int
	err := s.pool.QueryRow(ctx,
		`SELECT
			COUNT(*) FILTER (WHERE a.data_chegada::date = CURRENT_DATE),
			COUNT(*) FILTER (WHERE a.status = 'emitida' AND a.data_chegada::date = CURRENT_DATE),
			COUNT(*) FILTER (WHERE a.status IN ('chamada', 'em_atendimento') AND a.data_chegada::date = CURRENT_DATE),
			COUNT(*) FILTER (WHERE a.status = 'encerrada' AND a.data_chegada::date = CURRENT_DATE),
			COUNT(*) FILTER (WHERE a.status = 'nao_compareceu' AND a.data_chegada::date = CURRENT_DATE),
			COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0)
				FILTER (WHERE a.data_chamada IS NOT NULL AND a.data_chegada::date = CURRENT_DATE), 0),
			COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_fim - COALESCE(a.data_inicio, a.data_chamada))) / 60.0)
				FILTER (WHERE a.status = 'encerrada' AND a.data_fim IS NOT NULL AND COALESCE(a.data_inicio, a.data_chamada) IS NOT NULL AND a.data_chegada::date = CURRENT_DATE), 0),
			COUNT(*) FILTER (WHERE a.data_chamada IS NOT NULL AND a.data_chegada::date = CURRENT_DATE),
			COUNT(*) FILTER (WHERE a.data_chamada IS NOT NULL AND a.data_chegada::date = CURRENT_DATE
				AND (EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) <= sv.sla_espera_min),
			COUNT(*) FILTER (WHERE a.status = 'emitida'
				AND (EXTRACT(EPOCH FROM (NOW() - a.data_chegada)) / 60.0) > sv.sla_espera_min)
		 FROM atendimentos a
		 JOIN servicos sv ON sv.id = a.servico_id
		 WHERE ($1 = 0 OR a.unidade_id = $1)`,
		unidadeID,
	).Scan(
		&stats.TotalHoje, &stats.Aguardando, &stats.EmAtendimento,
		&stats.Encerradas, &stats.NaoCompareceu, &stats.TempoMedioEsperaMin,
		&stats.TempoMedioAtendimentoMin, &chamadosHoje, &dentroSLA, &stats.SenhasAlertaSLA,
	)
	if err != nil {
		return nil, err
	}

	if chamadosHoje > 0 {
		stats.SLAPercent = float64(dentroSLA) * 100.0 / float64(chamadosHoje)
	}
	finalizados := stats.Encerradas + stats.NaoCompareceu
	if finalizados > 0 {
		stats.TaxaAbandonoPct = float64(stats.NaoCompareceu) * 100.0 / float64(finalizados)
	}

	rows, err := s.pool.Query(ctx,
		`SELECT sv.nome, sv.sigla, COUNT(a.id)
		 FROM atendimentos a
		 JOIN servicos sv ON sv.id = a.servico_id
		 WHERE ($1 = 0 OR a.unidade_id = $1) AND a.data_chegada::date = CURRENT_DATE
		 GROUP BY sv.nome, sv.sigla
		 ORDER BY COUNT(a.id) DESC`,
		unidadeID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var sc domain.ServiceStat
		if err := rows.Scan(&sc.ServicoNome, &sc.Sigla, &sc.Total); err != nil {
			return nil, err
		}
		stats.PorServico = append(stats.PorServico, sc)
	}

	hourRows, err := s.pool.Query(ctx,
		`SELECT EXTRACT(HOUR FROM a.data_chegada)::int AS hora,
		        COUNT(*) AS emitidas,
		        COUNT(*) FILTER (WHERE a.status = 'encerrada') AS encerradas
		 FROM atendimentos a
		 WHERE ($1 = 0 OR a.unidade_id = $1) AND a.data_chegada::date = CURRENT_DATE
		 GROUP BY hora
		 ORDER BY hora ASC`,
		unidadeID,
	)
	if err == nil {
		defer hourRows.Close()
		for hourRows.Next() {
			var hs domain.HourlyStat
			if err := hourRows.Scan(&hs.Hora, &hs.Emitidas, &hs.Encerradas); err == nil {
				stats.PorHora = append(stats.PorHora, hs)
			}
		}
	}

	return stats, nil
}
