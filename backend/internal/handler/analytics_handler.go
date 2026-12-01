package handler

import (
	"context"
	"encoding/csv"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

type ReportFilters struct {
	DataInicio   string
	DataFim      string
	UnidadeID    int
	SetorID      int
	ServicoID    int
	AtendenteID  int
	PrioridadeID int
	Status       string
	Query        string
	Page         int
	Limit        int
}

func parseReportFilters(r *http.Request) ReportFilters {
	q := r.URL.Query()
	today := time.Now().Format("2006-01-02")
	dataIni := strings.TrimSpace(q.Get("data_inicio"))
	dataFim := strings.TrimSpace(q.Get("data_fim"))
	if dataIni == "" {
		dataIni = today
	}
	if dataFim == "" {
		dataFim = dataIni
	}
	unidadeID, _ := strconv.Atoi(q.Get("unidade_id"))
	setorID, _ := strconv.Atoi(q.Get("setor_id"))
	servicoID, _ := strconv.Atoi(q.Get("servico_id"))
	atendenteID, _ := strconv.Atoi(q.Get("atendente_id"))
	prioridadeID, _ := strconv.Atoi(q.Get("prioridade_id"))
	page, _ := strconv.Atoi(q.Get("page"))
	if page < 1 {
		page = 1
	}
	limit, _ := strconv.Atoi(q.Get("limit"))
	if limit <= 0 || limit > 500 {
		limit = 100
	}
	return ReportFilters{
		DataInicio:   dataIni,
		DataFim:      dataFim,
		UnidadeID:    unidadeID,
		SetorID:      setorID,
		ServicoID:    servicoID,
		AtendenteID:  atendenteID,
		PrioridadeID: prioridadeID,
		Status:       strings.TrimSpace(q.Get("status")),
		Query:        strings.TrimSpace(q.Get("q")),
		Page:         page,
		Limit:        limit,
	}
}

func round1(v float64) float64 {
	if math.IsNaN(v) || math.IsInf(v, 0) {
		return 0
	}
	return math.Round(v*10) / 10
}

func computePercent(part, total int) float64 {
	if total <= 0 {
		return 0
	}
	return round1(float64(part) * 100.0 / float64(total))
}

func computeOccupancy(atendimentoMin, logadoMin float64) float64 {
	if logadoMin <= 0 {
		return 0
	}
	pct := (atendimentoMin / logadoMin) * 100.0
	if pct > 100 {
		pct = 100
	}
	return round1(pct)
}

func formatFloatBR(v float64) string {
	return strings.ReplaceAll(fmt.Sprintf("%.1f", v), ".", ",")
}

func formatOptionalFloatBR(v *float64) string {
	if v == nil {
		return ""
	}
	return formatFloatBR(*v)
}

// RelatorioOpcoes retorna a lista enxuta de atendentes para popular o filtro de relatórios sem exigir permissão de usuários.
func (h *APIHandler) RelatorioOpcoes(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(),
		`SELECT id, COALESCE(NULLIF(nome_completo, ''), NULLIF(nome_atendimento, ''), username), username
		 FROM users
		 ORDER BY nome_completo ASC, username ASC`,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()

	type opUser struct {
		ID       int    `json:"id"`
		Nome     string `json:"nome"`
		Username string `json:"username"`
	}
	atendentes := []opUser{}
	for rows.Next() {
		var u opUser
		if rows.Scan(&u.ID, &u.Nome, &u.Username) == nil {
			atendentes = append(atendentes, u)
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"atendentes": atendentes})
}

// --- 1. Resumo Executivo & SLA ---

func (h *APIHandler) RelatorioResumo(w http.ResponseWriter, r *http.Request) {
	f := parseReportFilters(r)
	ctx := r.Context()

	type resumoResp struct {
		TotalEmitidas         int     `json:"total_emitidas"`
		Encerradas            int     `json:"encerradas"`
		NaoCompareceu         int     `json:"nao_compareceu"`
		Canceladas            int     `json:"canceladas"`
		EmAberto              int     `json:"em_aberto"`
		TaxaConclusaoPct      float64 `json:"taxa_conclusao_pct"`
		TaxaAbandonoPct       float64 `json:"taxa_abandono_pct"`
		SLAPercent            float64 `json:"sla_percent"`
		TMEMedioMin           float64 `json:"tme_medio_min"`
		TMEP50Min             float64 `json:"tme_p50_min"`
		TMEP90Min             float64 `json:"tme_p90_min"`
		TMEMaxMin             float64 `json:"tme_max_min"`
		TMAMedioMin           float64 `json:"tma_medio_min"`
		TMTMedioMin           float64 `json:"tmt_medio_min"`
		TotalTransferencias   int     `json:"total_transferencias"`
		TotalReclassificacoes int     `json:"total_reclassificacoes"`
		TotalFuraFilas        int     `json:"total_fura_filas"`
		TotalDesfeitos        int     `json:"total_desfeitos"`
		SerieDiaria           []struct {
			Data          string  `json:"data"`
			Emitidas      int     `json:"emitidas"`
			Encerradas    int     `json:"encerradas"`
			NaoCompareceu int     `json:"nao_compareceu"`
			TMEMedioMin   float64 `json:"tme_medio_min"`
		} `json:"serie_diaria"`
		PorPrioridade []struct {
			PrioridadeNome string  `json:"prioridade_nome"`
			CorHex         string  `json:"cor_hex"`
			Total          int     `json:"total"`
			TMEMedioMin    float64 `json:"tme_medio_min"`
			SLAPercent     float64 `json:"sla_percent"`
		} `json:"por_prioridade"`
	}

	var resp resumoResp
	var chamados, dentroSLA int

	err := h.pool.QueryRow(ctx,
		`SELECT
			COUNT(*),
			COUNT(*) FILTER (WHERE a.status = 'encerrada'),
			COUNT(*) FILTER (WHERE a.status = 'nao_compareceu'),
			COUNT(*) FILTER (WHERE a.status = 'cancelada'),
			COUNT(*) FILTER (WHERE a.status IN ('emitida', 'chamada', 'em_atendimento')),
			COUNT(*) FILTER (WHERE a.data_chamada IS NOT NULL),
			COUNT(*) FILTER (WHERE a.data_chamada IS NOT NULL AND (EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) <= sv.sla_espera_min),
			COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0),
			COALESCE(PERCENTILE_CONT(0.50) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0),
			COALESCE(PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0),
			COALESCE(MAX(EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0),
			COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_fim - COALESCE(a.data_inicio, a.data_chamada))) / 60.0) FILTER (WHERE a.status = 'encerrada' AND a.data_fim IS NOT NULL AND COALESCE(a.data_inicio, a.data_chamada) IS NOT NULL), 0),
			COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_fim - a.data_chegada)) / 60.0) FILTER (WHERE a.status = 'encerrada' AND a.data_fim IS NOT NULL), 0)
		 FROM atendimentos a
		 JOIN servicos sv ON sv.id = a.servico_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		   AND ($3 = 0 OR a.unidade_id = $3)
		   AND ($4 = 0 OR sv.setor_id = $4)
		   AND ($5 = 0 OR a.servico_id = $5)
		   AND ($6 = 0 OR a.atendente_id = $6)
		   AND ($7 = 0 OR a.prioridade_id = $7)
		   AND ($8 = '' OR a.status = $8)`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.SetorID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status,
	).Scan(
		&resp.TotalEmitidas, &resp.Encerradas, &resp.NaoCompareceu, &resp.Canceladas, &resp.EmAberto,
		&chamados, &dentroSLA,
		&resp.TMEMedioMin, &resp.TMEP50Min, &resp.TMEP90Min, &resp.TMEMaxMin,
		&resp.TMAMedioMin, &resp.TMTMedioMin,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	resp.TaxaConclusaoPct = computePercent(resp.Encerradas, resp.TotalEmitidas)
	resp.TaxaAbandonoPct = computePercent(resp.NaoCompareceu, resp.Encerradas+resp.NaoCompareceu)
	resp.SLAPercent = computePercent(dentroSLA, chamados)
	resp.TMEMedioMin = round1(resp.TMEMedioMin)
	resp.TMEP50Min = round1(resp.TMEP50Min)
	resp.TMEP90Min = round1(resp.TMEP90Min)
	resp.TMEMaxMin = round1(resp.TMEMaxMin)
	resp.TMAMedioMin = round1(resp.TMAMedioMin)
	resp.TMTMedioMin = round1(resp.TMTMedioMin)

	// Retrabalho / eventos especiais via historico_atendimentos
	_ = h.pool.QueryRow(ctx,
		`SELECT
			COUNT(*) FILTER (WHERE ha.acao = 'TRANSFERIDA'),
			COUNT(*) FILTER (WHERE ha.acao = 'RECLASSIFICADA'),
			COUNT(*) FILTER (WHERE ha.acao = 'CHAMADA_ESPECIFICA'),
			COUNT(*) FILTER (WHERE ha.acao = 'DESFEITA')
		 FROM historico_atendimentos ha
		 JOIN atendimentos a ON a.id = ha.atendimento_id
		 JOIN servicos sv ON sv.id = a.servico_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		   AND ($3 = 0 OR a.unidade_id = $3)
		   AND ($4 = 0 OR sv.setor_id = $4)
		   AND ($5 = 0 OR a.servico_id = $5)
		   AND ($6 = 0 OR a.atendente_id = $6)
		   AND ($7 = 0 OR a.prioridade_id = $7)
		   AND ($8 = '' OR a.status = $8)`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.SetorID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status,
	).Scan(&resp.TotalTransferencias, &resp.TotalReclassificacoes, &resp.TotalFuraFilas, &resp.TotalDesfeitos)

	// Série diária
	if rows, err := h.pool.Query(ctx,
		`SELECT a.data_chegada::date::text AS dia,
		        COUNT(*),
		        COUNT(*) FILTER (WHERE a.status = 'encerrada'),
		        COUNT(*) FILTER (WHERE a.status = 'nao_compareceu'),
		        COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0)
		 FROM atendimentos a
		 JOIN servicos sv ON sv.id = a.servico_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		   AND ($3 = 0 OR a.unidade_id = $3)
		   AND ($4 = 0 OR sv.setor_id = $4)
		   AND ($5 = 0 OR a.servico_id = $5)
		   AND ($6 = 0 OR a.atendente_id = $6)
		   AND ($7 = 0 OR a.prioridade_id = $7)
		   AND ($8 = '' OR a.status = $8)
		 GROUP BY dia
		 ORDER BY dia ASC`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.SetorID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status,
	); err == nil {
		for rows.Next() {
			var d struct {
				Data          string  `json:"data"`
				Emitidas      int     `json:"emitidas"`
				Encerradas    int     `json:"encerradas"`
				NaoCompareceu int     `json:"nao_compareceu"`
				TMEMedioMin   float64 `json:"tme_medio_min"`
			}
			if rows.Scan(&d.Data, &d.Emitidas, &d.Encerradas, &d.NaoCompareceu, &d.TMEMedioMin) == nil {
				d.TMEMedioMin = round1(d.TMEMedioMin)
				resp.SerieDiaria = append(resp.SerieDiaria, d)
			}
		}
		rows.Close()
	}

	// Comparativo por prioridade
	if rows, err := h.pool.Query(ctx,
		`SELECT p.nome, p.cor_hex, COUNT(*),
		        COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0),
		        COUNT(*) FILTER (WHERE a.data_chamada IS NOT NULL),
		        COUNT(*) FILTER (WHERE a.data_chamada IS NOT NULL AND (EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) <= sv.sla_espera_min)
		 FROM atendimentos a
		 JOIN servicos sv ON sv.id = a.servico_id
		 JOIN prioridades p ON p.id = a.prioridade_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		   AND ($3 = 0 OR a.unidade_id = $3)
		   AND ($4 = 0 OR sv.setor_id = $4)
		   AND ($5 = 0 OR a.servico_id = $5)
		   AND ($6 = 0 OR a.atendente_id = $6)
		   AND ($7 = 0 OR a.prioridade_id = $7)
		   AND ($8 = '' OR a.status = $8)
		 GROUP BY p.nome, p.cor_hex, p.peso
		 ORDER BY p.peso DESC, p.nome ASC`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.SetorID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status,
	); err == nil {
		for rows.Next() {
			var pr struct {
				PrioridadeNome string  `json:"prioridade_nome"`
				CorHex         string  `json:"cor_hex"`
				Total          int     `json:"total"`
				TMEMedioMin    float64 `json:"tme_medio_min"`
				SLAPercent     float64 `json:"sla_percent"`
			}
			var ch, ok int
			if rows.Scan(&pr.PrioridadeNome, &pr.CorHex, &pr.Total, &pr.TMEMedioMin, &ch, &ok) == nil {
				pr.TMEMedioMin = round1(pr.TMEMedioMin)
				pr.SLAPercent = computePercent(ok, ch)
				resp.PorPrioridade = append(resp.PorPrioridade, pr)
			}
		}
		rows.Close()
	}

	writeJSON(w, http.StatusOK, resp)
}

// --- 2. Relatório Comparativo por Unidade ---

type UnidadeAnaliticaRow struct {
	UnidadeID        int     `json:"unidade_id"`
	UnidadeNome      string  `json:"unidade_nome"`
	Codigo           string  `json:"codigo"`
	Total            int     `json:"total"`
	Encerradas       int     `json:"encerradas"`
	NaoCompareceu    int     `json:"nao_compareceu"`
	TaxaConclusaoPct float64 `json:"taxa_conclusao_pct"`
	TaxaAbandonoPct  float64 `json:"taxa_abandono_pct"`
	TMEMedioMin      float64 `json:"tme_medio_min"`
	TMEP90Min        float64 `json:"tme_p90_min"`
	TMAMedioMin      float64 `json:"tma_medio_min"`
	SLAPercent       float64 `json:"sla_percent"`
	AtendentesAtivos int     `json:"atendentes_ativos"`
}

func (h *APIHandler) queryRelatorioPorUnidade(ctx context.Context, f ReportFilters) ([]UnidadeAnaliticaRow, error) {
	rows, err := h.pool.Query(ctx,
		`SELECT u.id, u.nome, u.codigo,
		        COUNT(a.id),
		        COUNT(a.id) FILTER (WHERE a.status = 'encerrada'),
		        COUNT(a.id) FILTER (WHERE a.status = 'nao_compareceu'),
		        COUNT(a.id) FILTER (WHERE a.data_chamada IS NOT NULL),
		        COUNT(a.id) FILTER (WHERE a.data_chamada IS NOT NULL AND (EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) <= sv.sla_espera_min),
		        COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0),
		        COALESCE(PERCENTILE_CONT(0.90) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0),
		        COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_fim - COALESCE(a.data_inicio, a.data_chamada))) / 60.0) FILTER (WHERE a.status = 'encerrada' AND a.data_fim IS NOT NULL AND COALESCE(a.data_inicio, a.data_chamada) IS NOT NULL), 0),
		        COUNT(DISTINCT a.atendente_id) FILTER (WHERE a.atendente_id IS NOT NULL)
		 FROM unidades u
		 LEFT JOIN atendimentos a ON a.unidade_id = u.id
		      AND a.data_chegada::date BETWEEN $1::date AND $2::date
		      AND ($4 = 0 OR a.servico_id = $4)
		      AND ($5 = 0 OR a.atendente_id = $5)
		      AND ($6 = 0 OR a.prioridade_id = $6)
		      AND ($7 = '' OR a.status = $7)
		 LEFT JOIN servicos sv ON sv.id = a.servico_id
		 WHERE u.ativo = true
		   AND ($3 = 0 OR u.id = $3)
		   AND ($8 = 0 OR sv.setor_id = $8 OR a.id IS NULL)
		 GROUP BY u.id, u.nome, u.codigo
		 ORDER BY COUNT(a.id) DESC, u.nome ASC`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status, f.SetorID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []UnidadeAnaliticaRow{}
	for rows.Next() {
		var row UnidadeAnaliticaRow
		var chamados, dentroSLA int
		if err := rows.Scan(
			&row.UnidadeID, &row.UnidadeNome, &row.Codigo,
			&row.Total, &row.Encerradas, &row.NaoCompareceu,
			&chamados, &dentroSLA,
			&row.TMEMedioMin, &row.TMEP90Min, &row.TMAMedioMin, &row.AtendentesAtivos,
		); err != nil {
			return nil, err
		}
		row.TaxaConclusaoPct = computePercent(row.Encerradas, row.Total)
		row.TaxaAbandonoPct = computePercent(row.NaoCompareceu, row.Encerradas+row.NaoCompareceu)
		row.SLAPercent = computePercent(dentroSLA, chamados)
		row.TMEMedioMin = round1(row.TMEMedioMin)
		row.TMEP90Min = round1(row.TMEP90Min)
		row.TMAMedioMin = round1(row.TMAMedioMin)
		items = append(items, row)
	}
	return items, nil
}

func (h *APIHandler) RelatorioPorUnidade(w http.ResponseWriter, r *http.Request) {
	items, err := h.queryRelatorioPorUnidade(r.Context(), parseReportFilters(r))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

// --- 3. Desempenho por Atendente ---

type AtendenteAnaliticoRow struct {
	AtendenteID              int     `json:"atendente_id"`
	AtendenteNome            string  `json:"atendente_nome"`
	Username                 string  `json:"username"`
	UnidadeNome              string  `json:"unidade_nome"`
	TotalChamadas            int     `json:"total_chamadas"`
	Encerradas               int     `json:"encerradas"`
	NaoCompareceu            int     `json:"nao_compareceu"`
	TMEMedioMin              float64 `json:"tme_medio_min"`
	TMAMedioMin              float64 `json:"tma_medio_min"`
	TempoAtendimentoTotalMin float64 `json:"tempo_atendimento_total_min"`
	TempoLogadoMin           float64 `json:"tempo_logado_min"`
	TaxaOcupacaoPct          float64 `json:"taxa_ocupacao_pct"`
	Transferencias           int     `json:"transferencias"`
	FuraFilas                int     `json:"fura_filas"`
}

func (h *APIHandler) queryRelatorioPorAtendente(ctx context.Context, f ReportFilters) ([]AtendenteAnaliticoRow, error) {
	rows, err := h.pool.Query(ctx,
		`WITH sessoes_periodo AS (
			SELECT user_id,
			       COALESCE(SUM(GREATEST(0, EXTRACT(EPOCH FROM (COALESCE(ended_at, NOW()) - started_at)) / 60.0)), 0) AS logado_min
			FROM sessoes_atendimento
			WHERE started_at::date BETWEEN $1::date AND $2::date
			  AND ($3 = 0 OR unidade_id = $3)
			GROUP BY user_id
		),
		acoes_operador AS (
			SELECT ha.usuario_id,
			       COUNT(*) FILTER (WHERE ha.acao = 'TRANSFERIDA') AS transferencias,
			       COUNT(*) FILTER (WHERE ha.acao = 'CHAMADA_ESPECIFICA') AS fura_filas
			FROM historico_atendimentos ha
			JOIN atendimentos a ON a.id = ha.atendimento_id
			WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
			  AND ($3 = 0 OR a.unidade_id = $3)
			GROUP BY ha.usuario_id
		)
		SELECT us.id,
		       COALESCE(NULLIF(us.nome_completo, ''), NULLIF(us.nome_atendimento, ''), us.username),
		       us.username,
		       COALESCE(u.nome, '-'),
		       COUNT(a.id),
		       COUNT(a.id) FILTER (WHERE a.status = 'encerrada'),
		       COUNT(a.id) FILTER (WHERE a.status = 'nao_compareceu'),
		       COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0),
		       COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_fim - COALESCE(a.data_inicio, a.data_chamada))) / 60.0) FILTER (WHERE a.status = 'encerrada' AND a.data_fim IS NOT NULL AND COALESCE(a.data_inicio, a.data_chamada) IS NOT NULL), 0),
		       COALESCE(SUM(GREATEST(0, EXTRACT(EPOCH FROM (a.data_fim - COALESCE(a.data_inicio, a.data_chamada))) / 60.0)) FILTER (WHERE a.status = 'encerrada' AND a.data_fim IS NOT NULL AND COALESCE(a.data_inicio, a.data_chamada) IS NOT NULL), 0),
		       COALESCE(sp.logado_min, 0),
		       COALESCE(ao.transferencias, 0),
		       COALESCE(ao.fura_filas, 0)
		FROM atendimentos a
		JOIN users us ON us.id = a.atendente_id
		JOIN servicos sv ON sv.id = a.servico_id
		LEFT JOIN unidades u ON u.id = us.unidade_id
		LEFT JOIN sessoes_periodo sp ON sp.user_id = us.id
		LEFT JOIN acoes_operador ao ON ao.usuario_id = us.id
		WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		  AND ($3 = 0 OR a.unidade_id = $3)
		  AND ($4 = 0 OR sv.setor_id = $4)
		  AND ($5 = 0 OR a.servico_id = $5)
		  AND ($6 = 0 OR a.atendente_id = $6)
		  AND ($7 = 0 OR a.prioridade_id = $7)
		  AND ($8 = '' OR a.status = $8)
		GROUP BY us.id, us.nome_completo, us.nome_atendimento, us.username, u.nome, sp.logado_min, ao.transferencias, ao.fura_filas
		ORDER BY COUNT(a.id) FILTER (WHERE a.status = 'encerrada') DESC, COUNT(a.id) DESC`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.SetorID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []AtendenteAnaliticoRow{}
	for rows.Next() {
		var row AtendenteAnaliticoRow
		if err := rows.Scan(
			&row.AtendenteID, &row.AtendenteNome, &row.Username, &row.UnidadeNome,
			&row.TotalChamadas, &row.Encerradas, &row.NaoCompareceu,
			&row.TMEMedioMin, &row.TMAMedioMin, &row.TempoAtendimentoTotalMin,
			&row.TempoLogadoMin, &row.Transferencias, &row.FuraFilas,
		); err != nil {
			return nil, err
		}
		row.TMEMedioMin = round1(row.TMEMedioMin)
		row.TMAMedioMin = round1(row.TMAMedioMin)
		row.TempoAtendimentoTotalMin = round1(row.TempoAtendimentoTotalMin)
		row.TempoLogadoMin = round1(row.TempoLogadoMin)
		row.TaxaOcupacaoPct = computeOccupancy(row.TempoAtendimentoTotalMin, row.TempoLogadoMin)
		items = append(items, row)
	}
	return items, nil
}

func (h *APIHandler) RelatorioPorAtendente(w http.ResponseWriter, r *http.Request) {
	items, err := h.queryRelatorioPorAtendente(r.Context(), parseReportFilters(r))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

// --- 4. Gargalos & SLA por Serviço ---

type ServicoAnaliticoRow struct {
	ServicoID         int     `json:"servico_id"`
	ServicoNome       string  `json:"servico_nome"`
	Sigla             string  `json:"sigla"`
	SetorNome         string  `json:"setor_nome"`
	SLAEsperaMin      int     `json:"sla_espera_min"`
	SLAAtendimentoMin int     `json:"sla_atendimento_min"`
	Total             int     `json:"total"`
	Encerradas        int     `json:"encerradas"`
	NaoCompareceu     int     `json:"nao_compareceu"`
	TaxaAbandonoPct   float64 `json:"taxa_abandono_pct"`
	TMEMedioMin       float64 `json:"tme_medio_min"`
	TMEMaxMin         float64 `json:"tme_max_min"`
	TMAMedioMin       float64 `json:"tma_medio_min"`
	SLAPercent        float64 `json:"sla_percent"`
}

func (h *APIHandler) queryRelatorioPorServico(ctx context.Context, f ReportFilters) ([]ServicoAnaliticoRow, error) {
	rows, err := h.pool.Query(ctx,
		`SELECT sv.id, sv.nome, sv.sigla, COALESCE(st.nome, 'Sem Setor'),
		        sv.sla_espera_min, sv.sla_atendimento_min,
		        COUNT(a.id),
		        COUNT(a.id) FILTER (WHERE a.status = 'encerrada'),
		        COUNT(a.id) FILTER (WHERE a.status = 'nao_compareceu'),
		        COUNT(a.id) FILTER (WHERE a.data_chamada IS NOT NULL),
		        COUNT(a.id) FILTER (WHERE a.data_chamada IS NOT NULL AND (EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) <= sv.sla_espera_min),
		        COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0),
		        COALESCE(MAX(EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0),
		        COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_fim - COALESCE(a.data_inicio, a.data_chamada))) / 60.0) FILTER (WHERE a.status = 'encerrada' AND a.data_fim IS NOT NULL AND COALESCE(a.data_inicio, a.data_chamada) IS NOT NULL), 0)
		 FROM atendimentos a
		 JOIN servicos sv ON sv.id = a.servico_id
		 LEFT JOIN setores st ON st.id = sv.setor_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		   AND ($3 = 0 OR a.unidade_id = $3)
		   AND ($4 = 0 OR sv.setor_id = $4)
		   AND ($5 = 0 OR a.servico_id = $5)
		   AND ($6 = 0 OR a.atendente_id = $6)
		   AND ($7 = 0 OR a.prioridade_id = $7)
		   AND ($8 = '' OR a.status = $8)
		 GROUP BY sv.id, sv.nome, sv.sigla, st.nome, sv.sla_espera_min, sv.sla_atendimento_min
		 ORDER BY COUNT(a.id) DESC, sv.nome ASC`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.SetorID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	items := []ServicoAnaliticoRow{}
	for rows.Next() {
		var row ServicoAnaliticoRow
		var chamados, dentroSLA int
		if err := rows.Scan(
			&row.ServicoID, &row.ServicoNome, &row.Sigla, &row.SetorNome,
			&row.SLAEsperaMin, &row.SLAAtendimentoMin,
			&row.Total, &row.Encerradas, &row.NaoCompareceu,
			&chamados, &dentroSLA,
			&row.TMEMedioMin, &row.TMEMaxMin, &row.TMAMedioMin,
		); err != nil {
			return nil, err
		}
		row.TaxaAbandonoPct = computePercent(row.NaoCompareceu, row.Encerradas+row.NaoCompareceu)
		row.SLAPercent = computePercent(dentroSLA, chamados)
		row.TMEMedioMin = round1(row.TMEMedioMin)
		row.TMEMaxMin = round1(row.TMEMaxMin)
		row.TMAMedioMin = round1(row.TMAMedioMin)
		items = append(items, row)
	}
	return items, nil
}

func (h *APIHandler) RelatorioPorServico(w http.ResponseWriter, r *http.Request) {
	items, err := h.queryRelatorioPorServico(r.Context(), parseReportFilters(r))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

// --- 5. Horários de Pico (Heatmap Hora x Dia da Semana) ---

func (h *APIHandler) RelatorioHorariosPico(w http.ResponseWriter, r *http.Request) {
	f := parseReportFilters(r)
	ctx := r.Context()

	type celula struct {
		DiaSemana   int     `json:"dia_semana"` // 0=Dom .. 6=Sab
		Hora        int     `json:"hora"`       // 0..23
		Total       int     `json:"total"`
		TMEMedioMin float64 `json:"tme_medio_min"`
	}
	type horaResumo struct {
		Hora        int     `json:"hora"`
		Total       int     `json:"total"`
		Encerradas  int     `json:"encerradas"`
		TMEMedioMin float64 `json:"tme_medio_min"`
	}

	celulas := []celula{}
	rows, err := h.pool.Query(ctx,
		`SELECT EXTRACT(DOW FROM a.data_chegada)::int AS dow,
		        EXTRACT(HOUR FROM a.data_chegada)::int AS hora,
		        COUNT(*),
		        COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0)
		 FROM atendimentos a
		 JOIN servicos sv ON sv.id = a.servico_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		   AND ($3 = 0 OR a.unidade_id = $3)
		   AND ($4 = 0 OR sv.setor_id = $4)
		   AND ($5 = 0 OR a.servico_id = $5)
		   AND ($6 = 0 OR a.atendente_id = $6)
		   AND ($7 = 0 OR a.prioridade_id = $7)
		   AND ($8 = '' OR a.status = $8)
		 GROUP BY dow, hora
		 ORDER BY dow ASC, hora ASC`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.SetorID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()

	picoDia, picoHora, picoVolume := -1, -1, 0
	for rows.Next() {
		var c celula
		if rows.Scan(&c.DiaSemana, &c.Hora, &c.Total, &c.TMEMedioMin) == nil {
			c.TMEMedioMin = round1(c.TMEMedioMin)
			if c.Total > picoVolume {
				picoVolume = c.Total
				picoDia = c.DiaSemana
				picoHora = c.Hora
			}
			celulas = append(celulas, c)
		}
	}

	porHora := []horaResumo{}
	if hRows, err := h.pool.Query(ctx,
		`SELECT EXTRACT(HOUR FROM a.data_chegada)::int AS hora,
		        COUNT(*),
		        COUNT(*) FILTER (WHERE a.status = 'encerrada'),
		        COALESCE(AVG(EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) FILTER (WHERE a.data_chamada IS NOT NULL), 0)
		 FROM atendimentos a
		 JOIN servicos sv ON sv.id = a.servico_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		   AND ($3 = 0 OR a.unidade_id = $3)
		   AND ($4 = 0 OR sv.setor_id = $4)
		   AND ($5 = 0 OR a.servico_id = $5)
		   AND ($6 = 0 OR a.atendente_id = $6)
		   AND ($7 = 0 OR a.prioridade_id = $7)
		   AND ($8 = '' OR a.status = $8)
		 GROUP BY hora
		 ORDER BY hora ASC`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.SetorID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status,
	); err == nil {
		for hRows.Next() {
			var hr horaResumo
			if hRows.Scan(&hr.Hora, &hr.Total, &hr.Encerradas, &hr.TMEMedioMin) == nil {
				hr.TMEMedioMin = round1(hr.TMEMedioMin)
				porHora = append(porHora, hr)
			}
		}
		hRows.Close()
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"celulas":     celulas,
		"por_hora":    porHora,
		"pico_dia":    picoDia,
		"pico_hora":   picoHora,
		"pico_volume": picoVolume,
	})
}

// --- 6. Base Detalhada Paginada + Exportações CSV Completas ---

type RelatorioDetalhadoRow struct {
	ID             int64      `json:"id"`
	Senha          string     `json:"senha"`
	Unidade        string     `json:"unidade"`
	Setor          string     `json:"setor"`
	Servico        string     `json:"servico"`
	Prioridade     string     `json:"prioridade"`
	Cliente        string     `json:"cliente"`
	Documento      string     `json:"documento"`
	Atendente      string     `json:"atendente"`
	Local          string     `json:"local"`
	Status         string     `json:"status"`
	DataChegada    time.Time  `json:"data_chegada"`
	DataChamada    *time.Time `json:"data_chamada"`
	DataInicio     *time.Time `json:"data_inicio"`
	DataFim        *time.Time `json:"data_fim"`
	EsperaMin      *float64   `json:"espera_min"`
	AtendimentoMin *float64   `json:"atendimento_min"`
	PermanenciaMin *float64   `json:"permanencia_min"`
	SLAAtingido    *bool      `json:"sla_atingido"`
	Observacao     string     `json:"observacao"`
}

func (h *APIHandler) RelatorioAtendimentos(w http.ResponseWriter, r *http.Request) {
	f := parseReportFilters(r)
	ctx := r.Context()

	var total int
	if err := h.pool.QueryRow(ctx,
		`SELECT COUNT(*)
		 FROM atendimentos a
		 JOIN servicos sv ON sv.id = a.servico_id
		 LEFT JOIN clientes cl ON cl.id = a.cliente_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		   AND ($3 = 0 OR a.unidade_id = $3)
		   AND ($4 = 0 OR sv.setor_id = $4)
		   AND ($5 = 0 OR a.servico_id = $5)
		   AND ($6 = 0 OR a.atendente_id = $6)
		   AND ($7 = 0 OR a.prioridade_id = $7)
		   AND ($8 = '' OR a.status = $8)
		   AND ($9 = '' OR a.senha ILIKE '%' || $9 || '%' OR COALESCE(cl.nome, '') ILIKE '%' || $9 || '%' OR COALESCE(cl.documento, '') ILIKE '%' || $9 || '%' OR a.observacao ILIKE '%' || $9 || '%')`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.SetorID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status, f.Query,
	).Scan(&total); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	offset := (f.Page - 1) * f.Limit
	rows, err := h.pool.Query(ctx,
		`SELECT a.id, a.senha, u.nome, COALESCE(st.nome, '-'), sv.nome, p.nome,
		        COALESCE(cl.nome, ''), COALESCE(cl.documento, ''),
		        COALESCE(NULLIF(us.nome_atendimento, ''), us.nome_completo, us.username, '-'),
		        TRIM(CONCAT(COALESCE(tl.nome, ''), ' ', a.numero_local)),
		        a.status, a.data_chegada, a.data_chamada, a.data_inicio, a.data_fim,
		        CASE WHEN a.data_chamada IS NOT NULL THEN ROUND((EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0)::numeric, 1)::float8 ELSE NULL END,
		        CASE WHEN a.data_fim IS NOT NULL AND COALESCE(a.data_inicio, a.data_chamada) IS NOT NULL THEN ROUND((EXTRACT(EPOCH FROM (a.data_fim - COALESCE(a.data_inicio, a.data_chamada))) / 60.0)::numeric, 1)::float8 ELSE NULL END,
		        CASE WHEN a.data_fim IS NOT NULL THEN ROUND((EXTRACT(EPOCH FROM (a.data_fim - a.data_chegada)) / 60.0)::numeric, 1)::float8 ELSE NULL END,
		        CASE WHEN a.data_chamada IS NOT NULL THEN (EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) <= sv.sla_espera_min ELSE NULL END,
		        a.observacao
		 FROM atendimentos a
		 JOIN unidades u ON u.id = a.unidade_id
		 JOIN servicos sv ON sv.id = a.servico_id
		 LEFT JOIN setores st ON st.id = sv.setor_id
		 JOIN prioridades p ON p.id = a.prioridade_id
		 LEFT JOIN clientes cl ON cl.id = a.cliente_id
		 LEFT JOIN users us ON us.id = a.atendente_id
		 LEFT JOIN tipos_local tl ON tl.id = a.tipo_local_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		   AND ($3 = 0 OR a.unidade_id = $3)
		   AND ($4 = 0 OR sv.setor_id = $4)
		   AND ($5 = 0 OR a.servico_id = $5)
		   AND ($6 = 0 OR a.atendente_id = $6)
		   AND ($7 = 0 OR a.prioridade_id = $7)
		   AND ($8 = '' OR a.status = $8)
		   AND ($9 = '' OR a.senha ILIKE '%' || $9 || '%' OR COALESCE(cl.nome, '') ILIKE '%' || $9 || '%' OR COALESCE(cl.documento, '') ILIKE '%' || $9 || '%' OR a.observacao ILIKE '%' || $9 || '%')
		 ORDER BY a.data_chegada DESC
		 LIMIT $10 OFFSET $11`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.SetorID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status, f.Query, f.Limit, offset,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()

	items := []RelatorioDetalhadoRow{}
	for rows.Next() {
		var row RelatorioDetalhadoRow
		if err := rows.Scan(
			&row.ID, &row.Senha, &row.Unidade, &row.Setor, &row.Servico, &row.Prioridade,
			&row.Cliente, &row.Documento, &row.Atendente, &row.Local,
			&row.Status, &row.DataChegada, &row.DataChamada, &row.DataInicio, &row.DataFim,
			&row.EsperaMin, &row.AtendimentoMin, &row.PermanenciaMin, &row.SLAAtingido, &row.Observacao,
		); err == nil {
			items = append(items, row)
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"items": items,
		"total": total,
		"page":  f.Page,
		"limit": f.Limit,
	})
}

func (h *APIHandler) ExportarRelatorioCSV(w http.ResponseWriter, r *http.Request) {
	f := parseReportFilters(r)
	tipo := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("tipo")))
	if tipo == "" {
		tipo = "detalhado"
	}

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="relatorio_%s_%s_%s.csv"`, tipo, f.DataInicio, f.DataFim))
	_, _ = w.Write([]byte("\xEF\xBB\xBF")) // UTF-8 BOM para Excel

	cw := csv.NewWriter(w)
	cw.Comma = ';'
	defer cw.Flush()

	ctx := r.Context()

	switch tipo {
	case "unidades":
		items, err := h.queryRelatorioPorUnidade(ctx, f)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		_ = cw.Write([]string{
			"Unidade", "Codigo", "Total", "Encerradas", "NaoCompareceu",
			"Conclusao (%)", "Abandono (%)", "TME Medio (min)", "TME P90 (min)",
			"TMA Medio (min)", "SLA Atingido (%)", "Atendentes Ativos",
		})
		for _, u := range items {
			_ = cw.Write([]string{
				SanitizeCSVCell(u.UnidadeNome),
				SanitizeCSVCell(u.Codigo),
				strconv.Itoa(u.Total),
				strconv.Itoa(u.Encerradas),
				strconv.Itoa(u.NaoCompareceu),
				formatFloatBR(u.TaxaConclusaoPct),
				formatFloatBR(u.TaxaAbandonoPct),
				formatFloatBR(u.TMEMedioMin),
				formatFloatBR(u.TMEP90Min),
				formatFloatBR(u.TMAMedioMin),
				formatFloatBR(u.SLAPercent),
				strconv.Itoa(u.AtendentesAtivos),
			})
		}
		return

	case "atendentes":
		items, err := h.queryRelatorioPorAtendente(ctx, f)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		_ = cw.Write([]string{
			"Atendente", "Usuario", "Unidade", "Chamadas", "Encerradas", "NaoCompareceu",
			"TME Medio (min)", "TMA Medio (min)", "Tempo Atendendo (min)", "Tempo Logado (min)",
			"Ocupacao (%)", "Transferencias", "Chamadas Especificas",
		})
		for _, a := range items {
			_ = cw.Write([]string{
				SanitizeCSVCell(a.AtendenteNome),
				SanitizeCSVCell(a.Username),
				SanitizeCSVCell(a.UnidadeNome),
				strconv.Itoa(a.TotalChamadas),
				strconv.Itoa(a.Encerradas),
				strconv.Itoa(a.NaoCompareceu),
				formatFloatBR(a.TMEMedioMin),
				formatFloatBR(a.TMAMedioMin),
				formatFloatBR(a.TempoAtendimentoTotalMin),
				formatFloatBR(a.TempoLogadoMin),
				formatFloatBR(a.TaxaOcupacaoPct),
				strconv.Itoa(a.Transferencias),
				strconv.Itoa(a.FuraFilas),
			})
		}
		return

	case "servicos":
		items, err := h.queryRelatorioPorServico(ctx, f)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}
		_ = cw.Write([]string{
			"Servico", "Sigla", "Setor", "Meta SLA Espera (min)", "Total", "Encerradas", "NaoCompareceu",
			"Abandono (%)", "TME Medio (min)", "TME Maximo (min)", "TMA Medio (min)", "SLA Atingido (%)",
		})
		for _, sv := range items {
			_ = cw.Write([]string{
				SanitizeCSVCell(sv.ServicoNome),
				SanitizeCSVCell(sv.Sigla),
				SanitizeCSVCell(sv.SetorNome),
				strconv.Itoa(sv.SLAEsperaMin),
				strconv.Itoa(sv.Total),
				strconv.Itoa(sv.Encerradas),
				strconv.Itoa(sv.NaoCompareceu),
				formatFloatBR(sv.TaxaAbandonoPct),
				formatFloatBR(sv.TMEMedioMin),
				formatFloatBR(sv.TMEMaxMin),
				formatFloatBR(sv.TMAMedioMin),
				formatFloatBR(sv.SLAPercent),
			})
		}
		return
	}

	// Padrão: detalhado completo respeitando todos os filtros
	rows, err := h.pool.Query(ctx,
		`SELECT a.senha, u.nome, COALESCE(st.nome, '-'), sv.nome, p.nome,
		        COALESCE(cl.nome, ''), COALESCE(cl.documento, ''),
		        COALESCE(NULLIF(us.nome_atendimento, ''), us.nome_completo, us.username, '-'),
		        TRIM(CONCAT(COALESCE(tl.nome, ''), ' ', a.numero_local)),
		        a.status, a.data_chegada, a.data_chamada, a.data_inicio, a.data_fim,
		        CASE WHEN a.data_chamada IS NOT NULL THEN ROUND((EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0)::numeric, 1)::float8 ELSE NULL END,
		        CASE WHEN a.data_fim IS NOT NULL AND COALESCE(a.data_inicio, a.data_chamada) IS NOT NULL THEN ROUND((EXTRACT(EPOCH FROM (a.data_fim - COALESCE(a.data_inicio, a.data_chamada))) / 60.0)::numeric, 1)::float8 ELSE NULL END,
		        CASE WHEN a.data_fim IS NOT NULL THEN ROUND((EXTRACT(EPOCH FROM (a.data_fim - a.data_chegada)) / 60.0)::numeric, 1)::float8 ELSE NULL END,
		        CASE WHEN a.data_chamada IS NOT NULL THEN (EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0) <= sv.sla_espera_min ELSE NULL END,
		        a.observacao
		 FROM atendimentos a
		 JOIN unidades u ON u.id = a.unidade_id
		 JOIN servicos sv ON sv.id = a.servico_id
		 LEFT JOIN setores st ON st.id = sv.setor_id
		 JOIN prioridades p ON p.id = a.prioridade_id
		 LEFT JOIN clientes cl ON cl.id = a.cliente_id
		 LEFT JOIN users us ON us.id = a.atendente_id
		 LEFT JOIN tipos_local tl ON tl.id = a.tipo_local_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		   AND ($3 = 0 OR a.unidade_id = $3)
		   AND ($4 = 0 OR sv.setor_id = $4)
		   AND ($5 = 0 OR a.servico_id = $5)
		   AND ($6 = 0 OR a.atendente_id = $6)
		   AND ($7 = 0 OR a.prioridade_id = $7)
		   AND ($8 = '' OR a.status = $8)
		   AND ($9 = '' OR a.senha ILIKE '%' || $9 || '%' OR COALESCE(cl.nome, '') ILIKE '%' || $9 || '%' OR COALESCE(cl.documento, '') ILIKE '%' || $9 || '%' OR a.observacao ILIKE '%' || $9 || '%')
		 ORDER BY a.data_chegada DESC`,
		f.DataInicio, f.DataFim, f.UnidadeID, f.SetorID, f.ServicoID, f.AtendenteID, f.PrioridadeID, f.Status, f.Query,
	)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	_ = cw.Write([]string{
		"Senha", "Unidade", "Setor", "Servico", "Prioridade", "Cidadao", "Documento",
		"Atendente", "Local", "Status", "Chegada", "Chamada", "Inicio", "Fim",
		"Espera (min)", "Atendimento (min)", "Permanencia (min)", "SLA Atingido", "Observacao",
	})

	fmtTime := func(t *time.Time) string {
		if t == nil {
			return ""
		}
		return t.Format("2006-01-02 15:04:05")
	}

	for rows.Next() {
		var senha, unidade, setor, servico, prioridade, cliente, doc, atendente, local, status, obs string
		var chegada time.Time
		var chamada, inicio, fim *time.Time
		var espera, atend, perm *float64
		var sla *bool
		if err := rows.Scan(
			&senha, &unidade, &setor, &servico, &prioridade, &cliente, &doc,
			&atendente, &local, &status, &chegada, &chamada, &inicio, &fim,
			&espera, &atend, &perm, &sla, &obs,
		); err != nil {
			continue
		}
		slaText := ""
		if sla != nil {
			if *sla {
				slaText = "Sim"
			} else {
				slaText = "Nao"
			}
		}
		_ = cw.Write([]string{
			SanitizeCSVCell(senha),
			SanitizeCSVCell(unidade),
			SanitizeCSVCell(setor),
			SanitizeCSVCell(servico),
			SanitizeCSVCell(prioridade),
			SanitizeCSVCell(cliente),
			SanitizeCSVCell(doc),
			SanitizeCSVCell(atendente),
			SanitizeCSVCell(local),
			SanitizeCSVCell(status),
			chegada.Format("2006-01-02 15:04:05"),
			fmtTime(chamada),
			fmtTime(inicio),
			fmtTime(fim),
			formatOptionalFloatBR(espera),
			formatOptionalFloatBR(atend),
			formatOptionalFloatBR(perm),
			slaText,
			SanitizeCSVCell(obs),
		})
	}
}
