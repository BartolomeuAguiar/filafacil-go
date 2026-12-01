package handler

import (
	"encoding/csv"
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
)

// --- Clientes 360° (Edição, Histórico & Exportação CSV) ---

func (h *APIHandler) UpdateCliente(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(chi.URLParam(r, "id"))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	var body struct {
		Nome          string `json:"nome"`
		TipoDocumento string `json:"tipo_documento"`
		Documento     string `json:"documento"`
		Telefone      string `json:"telefone"`
		Email         string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || strings.TrimSpace(body.Nome) == "" || strings.TrimSpace(body.Documento) == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nome e documento são obrigatórios"})
		return
	}
	if body.TipoDocumento == "" {
		body.TipoDocumento = "CPF"
	}
	if _, err := h.pool.Exec(r.Context(),
		`UPDATE clientes SET nome = $1, tipo_documento = $2, documento = $3, telefone = $4, email = $5 WHERE id = $6`,
		strings.TrimSpace(body.Nome), body.TipoDocumento, strings.TrimSpace(body.Documento), strings.TrimSpace(body.Telefone), strings.TrimSpace(body.Email), id,
	); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"id": id, "status": "updated"})
}

type ClienteHistoricoItem struct {
	ID             int64      `json:"id"`
	Senha          string     `json:"senha"`
	Unidade        string     `json:"unidade"`
	Servico        string     `json:"servico"`
	Prioridade     string     `json:"prioridade"`
	Atendente      string     `json:"atendente"`
	Local          string     `json:"local"`
	Status         string     `json:"status"`
	DataChegada    time.Time  `json:"data_chegada"`
	DataFim        *time.Time `json:"data_fim"`
	EsperaMin      *float64   `json:"espera_min"`
	AtendimentoMin *float64   `json:"atendimento_min"`
	Observacao     string     `json:"observacao"`
}

func (h *APIHandler) GetClienteHistorico(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(chi.URLParam(r, "id"))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	ctx := r.Context()

	var cliente struct {
		ID            int       `json:"id"`
		Nome          string    `json:"nome"`
		TipoDocumento string    `json:"tipo_documento"`
		Documento     string    `json:"documento"`
		Telefone      string    `json:"telefone"`
		Email         string    `json:"email"`
		CreatedAt     time.Time `json:"created_at"`
	}
	if err := h.pool.QueryRow(ctx,
		`SELECT id, nome, tipo_documento, documento, telefone, email, created_at FROM clientes WHERE id = $1`,
		id,
	).Scan(&cliente.ID, &cliente.Nome, &cliente.TipoDocumento, &cliente.Documento, &cliente.Telefone, &cliente.Email, &cliente.CreatedAt); err != nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "cliente não encontrado"})
		return
	}

	var resumo struct {
		TotalVisitas       int        `json:"total_visitas"`
		Encerradas         int        `json:"encerradas"`
		NaoCompareceu      int        `json:"nao_compareceu"`
		TMEMedioMin        float64    `json:"tme_medio_min"`
		TMAMedioMin        float64    `json:"tma_medio_min"`
		UltimoAtendimento  *time.Time `json:"ultimo_atendimento"`
	}
	_ = h.pool.QueryRow(ctx,
		`SELECT
			COUNT(*),
			COUNT(*) FILTER (WHERE status = 'encerrada'),
			COUNT(*) FILTER (WHERE status = 'nao_compareceu'),
			COALESCE(AVG(EXTRACT(EPOCH FROM (data_chamada - data_chegada)) / 60.0) FILTER (WHERE data_chamada IS NOT NULL), 0),
			COALESCE(AVG(EXTRACT(EPOCH FROM (data_fim - COALESCE(data_inicio, data_chamada))) / 60.0) FILTER (WHERE status = 'encerrada' AND data_fim IS NOT NULL AND COALESCE(data_inicio, data_chamada) IS NOT NULL), 0),
			MAX(data_chegada)
		 FROM atendimentos WHERE cliente_id = $1`,
		id,
	).Scan(&resumo.TotalVisitas, &resumo.Encerradas, &resumo.NaoCompareceu, &resumo.TMEMedioMin, &resumo.TMAMedioMin, &resumo.UltimoAtendimento)
	resumo.TMEMedioMin = round1(resumo.TMEMedioMin)
	resumo.TMAMedioMin = round1(resumo.TMAMedioMin)

	limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
	if limit <= 0 || limit > 200 {
		limit = 50
	}

	rows, err := h.pool.Query(ctx,
		`SELECT a.id, a.senha, u.nome, sv.nome, p.nome,
		        COALESCE(NULLIF(us.nome_atendimento, ''), us.nome_completo, us.username, '-'),
		        TRIM(CONCAT(COALESCE(tl.nome, ''), ' ', a.numero_local)),
		        a.status, a.data_chegada, a.data_fim,
		        CASE WHEN a.data_chamada IS NOT NULL THEN ROUND((EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0)::numeric, 1)::float8 ELSE NULL END,
		        CASE WHEN a.data_fim IS NOT NULL AND COALESCE(a.data_inicio, a.data_chamada) IS NOT NULL THEN ROUND((EXTRACT(EPOCH FROM (a.data_fim - COALESCE(a.data_inicio, a.data_chamada))) / 60.0)::numeric, 1)::float8 ELSE NULL END,
		        a.observacao
		 FROM atendimentos a
		 JOIN unidades u ON u.id = a.unidade_id
		 JOIN servicos sv ON sv.id = a.servico_id
		 JOIN prioridades p ON p.id = a.prioridade_id
		 LEFT JOIN users us ON us.id = a.atendente_id
		 LEFT JOIN tipos_local tl ON tl.id = a.tipo_local_id
		 WHERE a.cliente_id = $1
		 ORDER BY a.data_chegada DESC
		 LIMIT $2`,
		id, limit,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()

	items := []ClienteHistoricoItem{}
	for rows.Next() {
		var row ClienteHistoricoItem
		if rows.Scan(
			&row.ID, &row.Senha, &row.Unidade, &row.Servico, &row.Prioridade,
			&row.Atendente, &row.Local, &row.Status, &row.DataChegada, &row.DataFim,
			&row.EsperaMin, &row.AtendimentoMin, &row.Observacao,
		) == nil {
			items = append(items, row)
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"cliente": cliente,
		"resumo":  resumo,
		"items":   items,
	})
}

func (h *APIHandler) ExportClienteHistoricoCSV(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(chi.URLParam(r, "id"))
	if err != nil {
		http.Error(w, "id inválido", http.StatusBadRequest)
		return
	}
	rows, err := h.pool.Query(r.Context(),
		`SELECT a.senha, u.nome, sv.nome, p.nome,
		        COALESCE(NULLIF(us.nome_atendimento, ''), us.nome_completo, us.username, '-'),
		        TRIM(CONCAT(COALESCE(tl.nome, ''), ' ', a.numero_local)),
		        a.status, a.data_chegada,
		        CASE WHEN a.data_chamada IS NOT NULL THEN ROUND((EXTRACT(EPOCH FROM (a.data_chamada - a.data_chegada)) / 60.0)::numeric, 1)::float8 ELSE NULL END,
		        CASE WHEN a.data_fim IS NOT NULL AND COALESCE(a.data_inicio, a.data_chamada) IS NOT NULL THEN ROUND((EXTRACT(EPOCH FROM (a.data_fim - COALESCE(a.data_inicio, a.data_chamada))) / 60.0)::numeric, 1)::float8 ELSE NULL END,
		        a.observacao
		 FROM atendimentos a
		 JOIN unidades u ON u.id = a.unidade_id
		 JOIN servicos sv ON sv.id = a.servico_id
		 JOIN prioridades p ON p.id = a.prioridade_id
		 LEFT JOIN users us ON us.id = a.atendente_id
		 LEFT JOIN tipos_local tl ON tl.id = a.tipo_local_id
		 WHERE a.cliente_id = $1
		 ORDER BY a.data_chegada DESC`,
		id,
	)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="historico_cliente_%d.csv"`, id))
	_, _ = w.Write([]byte("\xEF\xBB\xBF"))

	cw := csv.NewWriter(w)
	cw.Comma = ';'
	defer cw.Flush()
	_ = cw.Write([]string{"Senha", "Unidade", "Servico", "Prioridade", "Atendente", "Local", "Status", "DataChegada", "Espera (min)", "Atendimento (min)", "Observacao"})

	for rows.Next() {
		var senha, un, sv, pr, at, loc, st, obs string
		var chegada time.Time
		var esp, atend *float64
		if rows.Scan(&senha, &un, &sv, &pr, &at, &loc, &st, &chegada, &esp, &atend, &obs) == nil {
			_ = cw.Write([]string{
				SanitizeCSVCell(senha),
				SanitizeCSVCell(un),
				SanitizeCSVCell(sv),
				SanitizeCSVCell(pr),
				SanitizeCSVCell(at),
				SanitizeCSVCell(loc),
				SanitizeCSVCell(st),
				chegada.Format("2006-01-02 15:04:05"),
				formatOptionalFloatBR(esp),
				formatOptionalFloatBR(atend),
				SanitizeCSVCell(obs),
			})
		}
	}
}

// --- Exportação CSV de Auditoria LGPD ---

func (h *APIHandler) ExportAuditLogsCSV(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	action := strings.TrimSpace(strings.ToUpper(r.URL.Query().Get("action")))
	dataIni := strings.TrimSpace(r.URL.Query().Get("data_inicio"))
	dataFim := strings.TrimSpace(r.URL.Query().Get("data_fim"))

	rows, err := h.pool.Query(r.Context(),
		`SELECT id, username, action, model_name, object_id, payload::text, hash_integridade, created_at
		 FROM audit_logs
		 WHERE ($1 = '' OR username ILIKE '%' || $1 || '%' OR model_name ILIKE '%' || $1 || '%' OR object_id ILIKE '%' || $1 || '%')
		   AND ($2 = '' OR UPPER(action) = $2)
		   AND ($3 = '' OR created_at::date >= $3::date)
		   AND ($4 = '' OR created_at::date <= $4::date)
		 ORDER BY id DESC
		 LIMIT 2000`,
		q, action, dataIni, dataFim,
	)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="auditoria_lgpd_%s.csv"`, time.Now().Format("2006-01-02")))
	_, _ = w.Write([]byte("\xEF\xBB\xBF"))

	cw := csv.NewWriter(w)
	cw.Comma = ';'
	defer cw.Flush()
	_ = cw.Write([]string{"ID", "DataHora", "Usuario", "Acao", "Entidade", "ObjetoID", "HashSHA256", "Payload"})

	for rows.Next() {
		var id int64
		var user, act, model, objID, payload, hash string
		var createdAt time.Time
		if rows.Scan(&id, &user, &act, &model, &objID, &payload, &hash, &createdAt) == nil {
			_ = cw.Write([]string{
				strconv.FormatInt(id, 10),
				createdAt.Format("2006-01-02 15:04:05"),
				SanitizeCSVCell(user),
				SanitizeCSVCell(act),
				SanitizeCSVCell(model),
				SanitizeCSVCell(objID),
				hash,
				SanitizeCSVCell(payload),
			})
		}
	}
}
