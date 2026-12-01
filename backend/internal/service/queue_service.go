package service

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type QueueService struct {
	pool   *pgxpool.Pool
	secret string
}

func NewQueueService(pool *pgxpool.Pool, secret string) *QueueService {
	return &QueueService{pool: pool, secret: secret}
}

func GenerateVerificationCode(unidadeID, servicoID int, sigla string, numero int, arrival time.Time, secret string) string {
	payload := fmt.Sprintf("%d:%d:%s:%d:%s", unidadeID, servicoID, sigla, numero, arrival.UTC().Format("2006-01-02T15:04:05"))
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(payload))
	digest := strings.ToUpper(hex.EncodeToString(mac.Sum(nil)))
	return fmt.Sprintf("%s-%s", digest[:4], digest[4:8])
}

func FormatTicketCode(sigla string, numero int) string {
	return fmt.Sprintf("%s%03d", strings.ToUpper(strings.TrimSpace(sigla)), numero)
}

func (s *QueueService) EmitTicket(ctx context.Context, unidadeID, servicoID, prioridadeID int, clienteID *int) (*domain.Atendimento, error) {
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, err
	}
	defer tx.Rollback(ctx)

	var sigla, servicoNome string
	var setorID *int
	if err := tx.QueryRow(ctx, `SELECT sigla, nome, setor_id FROM servicos WHERE id = $1 AND ativo = true`, servicoID).Scan(&sigla, &servicoNome, &setorID); err != nil {
		return nil, fmt.Errorf("serviço inválido: %w", err)
	}

	var unidadeNome string
	if err := tx.QueryRow(ctx, `SELECT nome FROM unidades WHERE id = $1 AND ativo = true`, unidadeID).Scan(&unidadeNome); err != nil {
		return nil, fmt.Errorf("unidade inválida: %w", err)
	}

	var prioridadeNome, prioridadeCor string
	var prioridadePeso int
	if err := tx.QueryRow(ctx, `SELECT nome, peso, cor_hex FROM prioridades WHERE id = $1 AND ativo = true`, prioridadeID).Scan(&prioridadeNome, &prioridadePeso, &prioridadeCor); err != nil {
		return nil, fmt.Errorf("prioridade inválida: %w", err)
	}

	var clienteNome string
	if clienteID != nil && *clienteID > 0 {
		if err := tx.QueryRow(ctx, `SELECT nome FROM clientes WHERE id = $1`, *clienteID).Scan(&clienteNome); err != nil {
			return nil, fmt.Errorf("cliente inválido: %w", err)
		}
	} else {
		clienteID = nil
	}

	today := time.Now().Format("2006-01-02")

	if _, err := tx.Exec(ctx,
		`INSERT INTO sequenciais_diarios (unidade_id, servico_id, data_referencia, ultimo_numero)
		 VALUES ($1, $2, $3::date, 0)
		 ON CONFLICT (unidade_id, servico_id, data_referencia) DO NOTHING`,
		unidadeID, servicoID, today,
	); err != nil {
		return nil, err
	}

	var ultimo int
	if err := tx.QueryRow(ctx,
		`SELECT ultimo_numero FROM sequenciais_diarios
		 WHERE unidade_id = $1 AND servico_id = $2 AND data_referencia = $3::date
		 FOR UPDATE`,
		unidadeID, servicoID, today,
	).Scan(&ultimo); err != nil {
		return nil, err
	}

	proximo := ultimo + 1
	if _, err := tx.Exec(ctx,
		`UPDATE sequenciais_diarios SET ultimo_numero = $1
		 WHERE unidade_id = $2 AND servico_id = $3 AND data_referencia = $4::date`,
		proximo, unidadeID, servicoID, today,
	); err != nil {
		return nil, err
	}

	now := time.Now()
	senha := FormatTicketCode(sigla, proximo)
	verificador := GenerateVerificationCode(unidadeID, servicoID, sigla, proximo, now, s.secret)

	var a domain.Atendimento
	err = tx.QueryRow(ctx,
		`INSERT INTO atendimentos (unidade_id, servico_id, prioridade_id, cliente_id, sigla, numero, senha, codigo_verificador, status, data_chegada)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		 RETURNING id, unidade_id, servico_id, prioridade_id, cliente_id, sigla, numero, senha, codigo_verificador, status, data_chegada`,
		unidadeID, servicoID, prioridadeID, clienteID, sigla, proximo, senha, verificador, domain.StatusEmitida, now,
	).Scan(&a.ID, &a.UnidadeID, &a.ServicoID, &a.PrioridadeID, &a.ClienteID, &a.Sigla, &a.Numero, &a.Senha, &a.CodigoVerificador, &a.Status, &a.DataChegada)
	if err != nil {
		return nil, err
	}

	a.UnidadeNome = unidadeNome
	a.SetorID = setorID
	a.ServicoNome = servicoNome
	a.PrioridadeNome = prioridadeNome
	a.PrioridadePeso = prioridadePeso
	a.PrioridadeCor = prioridadeCor
	a.ClienteNome = clienteNome

	if _, err := tx.Exec(ctx,
		`INSERT INTO historico_atendimentos (atendimento_id, acao, detalhes) VALUES ($1, 'EMITIDA', '{}'::jsonb)`,
		a.ID,
	); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}
	return &a, nil
}

func (s *QueueService) CallNext(ctx context.Context, unidadeID, atendenteID int, tipoLocalID *int, numeroLocal string, servicoIDs []int, isSuperuser bool) (*domain.Atendimento, error) {
	if !isSuperuser && len(servicoIDs) == 0 {
		return nil, errors.New("nenhum serviço vinculado ao seu perfil de atendente")
	}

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

	var nextID int64
	err = tx.QueryRow(ctx,
		`SELECT a.id
		 FROM atendimentos a
		 JOIN prioridades p ON p.id = a.prioridade_id
		 WHERE a.unidade_id = $1 AND a.status = 'emitida'
		   AND ($2::boolean = true OR a.servico_id = ANY($3::int[]))
		 ORDER BY (p.peso + CASE WHEN p.fator_envelhecimento > 0
		     THEN FLOOR(EXTRACT(EPOCH FROM (NOW() - a.data_chegada)) / 60.0 / p.fator_envelhecimento)
		     ELSE 0 END) DESC,
		     a.data_chegada ASC
		 LIMIT 1
		 FOR UPDATE OF a SKIP LOCKED`,
		unidadeID, isSuperuser, servicoIDs,
	).Scan(&nextID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}

	now := time.Now()
	if _, err := tx.Exec(ctx,
		`UPDATE atendimentos
		 SET status = $1, atendente_id = $2, tipo_local_id = $3, numero_local = $4, data_chamada = $5
		 WHERE id = $6`,
		domain.StatusChamada, atendenteID, tipoLocalID, numeroLocal, now, nextID,
	); err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO historico_atendimentos (atendimento_id, usuario_id, acao) VALUES ($1, $2, 'CHAMADA')`,
		nextID, atendenteID,
	); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return s.GetByID(ctx, nextID)
}

func (s *QueueService) UpdateStatus(ctx context.Context, id int64, status domain.TicketStatus, atendenteID int) (*domain.Atendimento, error) {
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

	if err := ValidateStatusTransition(currentStatus, status); err != nil {
		return nil, err
	}

	now := time.Now()
	var query string
	switch status {
	case domain.StatusChamada:
		query = `UPDATE atendimentos SET status = $1, data_chamada = $2 WHERE id = $3`
	case domain.StatusEmAtendimento:
		query = `UPDATE atendimentos SET status = $1, data_inicio = COALESCE(data_inicio, $2) WHERE id = $3`
	case domain.StatusEncerrada:
		query = `UPDATE atendimentos SET status = $1, data_inicio = COALESCE(data_inicio, $2), data_fim = $2 WHERE id = $3`
	case domain.StatusNaoCompareceu, domain.StatusCancelada:
		query = `UPDATE atendimentos SET status = $1, data_fim = $2 WHERE id = $3`
	default:
		return nil, errors.New("status inválido")
	}

	if _, err := tx.Exec(ctx, query, status, now, id); err != nil {
		return nil, err
	}

	if _, err := tx.Exec(ctx,
		`INSERT INTO historico_atendimentos (atendimento_id, usuario_id, acao) VALUES ($1, $2, $3)`,
		id, atendenteID, strings.ToUpper(string(status)),
	); err != nil {
		return nil, err
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, err
	}

	return s.GetByID(ctx, id)
}

func (s *QueueService) GetByID(ctx context.Context, id int64) (*domain.Atendimento, error) {
	var a domain.Atendimento
	var atendenteNome, tipoLocalNome, clienteNome *string
	err := s.pool.QueryRow(ctx,
		`SELECT a.id, a.unidade_id, u.nome, sv.setor_id, a.servico_id, sv.nome, sv.sla_espera_min, sv.sla_atendimento_min,
		        a.prioridade_id, p.nome, p.peso, p.cor_hex,
		        a.cliente_id, cl.nome,
		        a.atendente_id, COALESCE(NULLIF(us.nome_atendimento, ''), us.nome_completo, us.username),
		        a.tipo_local_id, tl.nome, a.numero_local, a.sigla, a.numero, a.senha, a.codigo_verificador,
		        a.status, a.data_chegada, a.data_chamada, a.data_inicio, a.data_fim, a.observacao
		 FROM atendimentos a
		 JOIN unidades u ON u.id = a.unidade_id
		 JOIN servicos sv ON sv.id = a.servico_id
		 JOIN prioridades p ON p.id = a.prioridade_id
		 LEFT JOIN clientes cl ON cl.id = a.cliente_id
		 LEFT JOIN users us ON us.id = a.atendente_id
		 LEFT JOIN tipos_local tl ON tl.id = a.tipo_local_id
		 WHERE a.id = $1`,
		id,
	).Scan(
		&a.ID, &a.UnidadeID, &a.UnidadeNome, &a.SetorID, &a.ServicoID, &a.ServicoNome, &a.SLAEsperaMin, &a.SLAAtendimentoMin,
		&a.PrioridadeID, &a.PrioridadeNome, &a.PrioridadePeso, &a.PrioridadeCor,
		&a.ClienteID, &clienteNome,
		&a.AtendenteID, &atendenteNome, &a.TipoLocalID, &tipoLocalNome, &a.NumeroLocal,
		&a.Sigla, &a.Numero, &a.Senha, &a.CodigoVerificador,
		&a.Status, &a.DataChegada, &a.DataChamada, &a.DataInicio, &a.DataFim, &a.Observacao,
	)
	if err != nil {
		return nil, err
	}
	if clienteNome != nil {
		a.ClienteNome = *clienteNome
	}
	if atendenteNome != nil {
		a.AtendenteNome = *atendenteNome
	}
	if tipoLocalNome != nil {
		a.TipoLocalNome = *tipoLocalNome
	}
	return &a, nil
}

func (s *QueueService) ListWaiting(ctx context.Context, unidadeID int, servicoIDs []int, isSuperuser bool) ([]domain.Atendimento, error) {
	if !isSuperuser && len(servicoIDs) == 0 {
		return []domain.Atendimento{}, nil
	}

	rows, err := s.pool.Query(ctx,
		`SELECT a.id, a.unidade_id, u.nome, sv.setor_id, a.servico_id, sv.nome, sv.sla_espera_min, sv.sla_atendimento_min,
		        a.prioridade_id, p.nome, p.peso, p.cor_hex,
		        a.cliente_id, cl.nome,
		        a.sigla, a.numero, a.senha, a.codigo_verificador, a.status, a.data_chegada,
		        (p.peso + CASE WHEN p.fator_envelhecimento > 0
		            THEN FLOOR(EXTRACT(EPOCH FROM (NOW() - a.data_chegada)) / 60.0 / p.fator_envelhecimento)::int
		            ELSE 0 END) AS prioridade_dinamica,
		        GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - a.data_chegada)) / 60.0))::int AS tempo_espera_min
		 FROM atendimentos a
		 JOIN unidades u ON u.id = a.unidade_id
		 JOIN servicos sv ON sv.id = a.servico_id
		 JOIN prioridades p ON p.id = a.prioridade_id
		 LEFT JOIN clientes cl ON cl.id = a.cliente_id
		 WHERE ($1 = 0 OR a.unidade_id = $1) AND a.status = 'emitida'
		   AND ($2::boolean = true OR a.servico_id = ANY($3::int[]))
		 ORDER BY prioridade_dinamica DESC, a.data_chegada ASC
		 LIMIT 100`,
		unidadeID, isSuperuser, servicoIDs,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	list := []domain.Atendimento{}
	for rows.Next() {
		var a domain.Atendimento
		var clienteNome *string
		if err := rows.Scan(
			&a.ID, &a.UnidadeID, &a.UnidadeNome, &a.SetorID, &a.ServicoID, &a.ServicoNome, &a.SLAEsperaMin, &a.SLAAtendimentoMin,
			&a.PrioridadeID, &a.PrioridadeNome, &a.PrioridadePeso, &a.PrioridadeCor,
			&a.ClienteID, &clienteNome,
			&a.Sigla, &a.Numero, &a.Senha, &a.CodigoVerificador, &a.Status, &a.DataChegada,
			&a.PrioridadeDinamica, &a.TempoEsperaMin,
		); err != nil {
			return nil, err
		}
		if clienteNome != nil {
			a.ClienteNome = *clienteNome
		}
		list = append(list, a)
	}
	return list, nil
}

func (s *QueueService) ListActiveDesks(ctx context.Context, unidadeID int) ([]domain.GuicheAtivo, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT sa.id, sa.unidade_id, u.nome, sa.user_id,
		        COALESCE(NULLIF(us.nome_atendimento, ''), us.nome_completo, us.username),
		        tl.nome, sa.numero_local, sa.started_at,
		        COALESCE(act.status, 'livre'), COALESCE(act.senha, ''), COALESCE(act.servico_nome, ''),
		        GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (NOW() - COALESCE(act.ref_time, last_fin.last_fim, sa.started_at))) / 60.0))::int AS minutos_no_status
		 FROM sessoes_atendimento sa
		 JOIN unidades u ON u.id = sa.unidade_id
		 JOIN users us ON us.id = sa.user_id
		 JOIN tipos_local tl ON tl.id = sa.tipo_local_id
		 LEFT JOIN LATERAL (
		     SELECT a.status, a.senha, sv.nome AS servico_nome, COALESCE(a.data_inicio, a.data_chamada, a.data_chegada) AS ref_time
		     FROM atendimentos a
		     JOIN servicos sv ON sv.id = a.servico_id
		     WHERE a.atendente_id = sa.user_id AND a.status IN ('chamada', 'em_atendimento')
		     ORDER BY COALESCE(a.data_inicio, a.data_chamada, a.data_chegada) DESC
		     LIMIT 1
		 ) act ON true
		 LEFT JOIN LATERAL (
		     SELECT a.data_fim AS last_fim
		     FROM atendimentos a
		     WHERE a.atendente_id = sa.user_id AND a.data_fim IS NOT NULL
		     ORDER BY a.data_fim DESC
		     LIMIT 1
		 ) last_fin ON true
		 WHERE sa.ativa = true AND ($1 = 0 OR sa.unidade_id = $1)
		 ORDER BY u.nome, tl.nome, sa.numero_local`,
		unidadeID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	desks := []domain.GuicheAtivo{}
	for rows.Next() {
		var d domain.GuicheAtivo
		if err := rows.Scan(
			&d.SessaoID, &d.UnidadeID, &d.UnidadeNome, &d.UserID,
			&d.AtendenteNome, &d.TipoLocalNome, &d.NumeroLocal, &d.StartedAt,
			&d.Status, &d.SenhaAtual, &d.ServicoAtual, &d.MinutosNoStatus,
		); err != nil {
			return nil, err
		}
		desks = append(desks, d)
	}
	return desks, nil
}

func (s *QueueService) GetPainelSnapshot(ctx context.Context, unidadeID, setorID int) (*domain.PainelEvent, error) {
	rows, err := s.pool.Query(ctx,
		`SELECT a.id, a.unidade_id, u.nome, sv.setor_id, a.servico_id, sv.nome, a.prioridade_id, p.nome, p.peso, p.cor_hex,
		        a.cliente_id, cl.nome,
		        a.atendente_id, COALESCE(NULLIF(us.nome_atendimento, ''), us.nome_completo, us.username),
		        a.tipo_local_id, tl.nome, a.numero_local, a.sigla, a.numero, a.senha,
		        a.status, a.data_chegada, a.data_chamada
		 FROM atendimentos a
		 JOIN unidades u ON u.id = a.unidade_id
		 JOIN servicos sv ON sv.id = a.servico_id
		 JOIN prioridades p ON p.id = a.prioridade_id
		 LEFT JOIN clientes cl ON cl.id = a.cliente_id
		 LEFT JOIN users us ON us.id = a.atendente_id
		 LEFT JOIN tipos_local tl ON tl.id = a.tipo_local_id
		 WHERE ($1 = 0 OR a.unidade_id = $1)
		   AND ($2 = 0 OR sv.setor_id = $2)
		   AND a.data_chamada IS NOT NULL
		 ORDER BY a.data_chamada DESC
		 LIMIT 6`,
		unidadeID, setorID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []domain.Atendimento
	for rows.Next() {
		var a domain.Atendimento
		var atendenteNome, tipoLocalNome, clienteNome *string
		if err := rows.Scan(
			&a.ID, &a.UnidadeID, &a.UnidadeNome, &a.SetorID, &a.ServicoID, &a.ServicoNome,
			&a.PrioridadeID, &a.PrioridadeNome, &a.PrioridadePeso, &a.PrioridadeCor,
			&a.ClienteID, &clienteNome,
			&a.AtendenteID, &atendenteNome, &a.TipoLocalID, &tipoLocalNome, &a.NumeroLocal,
			&a.Sigla, &a.Numero, &a.Senha, &a.Status, &a.DataChegada, &a.DataChamada,
		); err != nil {
			return nil, err
		}
		if clienteNome != nil {
			a.ClienteNome = *clienteNome
		}
		if atendenteNome != nil {
			a.AtendenteNome = *atendenteNome
		}
		if tipoLocalNome != nil {
			a.TipoLocalNome = *tipoLocalNome
		}
		items = append(items, a)
	}

	ev := &domain.PainelEvent{Type: "snapshot", History: []domain.Atendimento{}}
	if len(items) > 0 {
		current := items[0]
		ev.Current = &current
		if len(items) > 1 {
			ev.History = items[1:]
		}
	}
	return ev, nil
}
