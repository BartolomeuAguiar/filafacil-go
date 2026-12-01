package handler

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/csv"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/service"
	"github.com/go-chi/chi/v5"
)

func (h *APIHandler) GetVersionAndChangelog(w http.ResponseWriter, r *http.Request) {
	versionRaw, err := os.ReadFile("version.json")
	if err != nil {
		versionRaw = []byte(`{"version":"2.0.0","codename":"Go + React/TS"}`)
	}
	changelogRaw, err := os.ReadFile("changelog.json")
	if err != nil {
		changelogRaw = []byte(`[]`)
	}
	writeJSON(w, http.StatusOK, map[string]json.RawMessage{
		"version":   versionRaw,
		"changelog": changelogRaw,
	})
}

func SanitizeCSVCell(s string) string {
	if s == "" {
		return ""
	}
	switch s[0] {
	case '=', '+', '-', '@', '\t', '\r':
		return "'" + s
	default:
		return s
	}
}

// --- Cupom Térmico ESC/POS & Impressora ---

func (h *APIHandler) loadPrintConfig(ctx context.Context) service.PrintConfig {
	cfg := service.DefaultPrintConfig()
	var cfgRaw []byte
	if err := h.pool.QueryRow(ctx, `SELECT valor FROM configuracoes_sistema WHERE chave = 'impressao'`).Scan(&cfgRaw); err == nil {
		_ = json.Unmarshal(cfgRaw, &cfg)
	}
	cfg.Normalize()
	return cfg
}

func (h *APIHandler) TicketCupom(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	ticket, err := h.queue.GetByID(r.Context(), id)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "atendimento não encontrado"})
		return
	}

	cfg := h.loadPrintConfig(r.Context())
	escposBytes := service.BuildTicketESCPOSWithConfig(ticket, cfg)

	writeJSON(w, http.StatusOK, map[string]any{
		"ticket":        ticket,
		"config":        cfg,
		"texto":         service.FormatReceiptTextWithConfig(ticket, cfg),
		"escpos_base64": base64.StdEncoding.EncodeToString(escposBytes),
	})
}

func (h *APIHandler) PrintTicketDirect(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	ticket, err := h.queue.GetByID(r.Context(), id)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "atendimento não encontrado"})
		return
	}

	cfg := h.loadPrintConfig(r.Context())
	if cfg.ModoConexao == "ip_rede" {
		payload := service.BuildTicketESCPOSWithConfig(ticket, cfg)
		if err := service.PrintNetworkTCP(cfg.IPImpressora, cfg.PortaImpressora, payload); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{"status": "error", "modo": cfg.ModoConexao, "error": err.Error()})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":  "success",
			"modo":    cfg.ModoConexao,
			"message": fmt.Sprintf("Ticket %s enviado para %s:%d", ticket.Senha, cfg.IPImpressora, cfg.PortaImpressora),
		})
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"status":     "client_print",
		"modo":       cfg.ModoConexao,
		"impressora": cfg.ImpressoraPadraoNome,
		"message":    "Use a impressão do navegador/cliente local para este modo de conexão.",
	})
}

func (h *APIHandler) ListSystemPrinters(w http.ResponseWriter, r *http.Request) {
	printers, metodo := service.ListSystemPrinters()
	writeJSON(w, http.StatusOK, map[string]any{
		"status":      "success",
		"metodo":      metodo,
		"count":       len(printers),
		"impressoras": printers,
	})
}

func (h *APIHandler) TestPrinter(w http.ResponseWriter, r *http.Request) {
	cfg := h.loadPrintConfig(r.Context())
	// Permite sobrescrever parâmetros temporariamente com o payload do formulário antes de salvar
	var override map[string]any
	if err := json.NewDecoder(r.Body).Decode(&override); err == nil && len(override) > 0 {
		if raw, err := json.Marshal(override); err == nil {
			_ = json.Unmarshal(raw, &cfg)
		}
	}
	cfg.Normalize()

	if cfg.ModoConexao == "ip_rede" {
		msg, err := service.PrintTestNetwork(cfg)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]any{
				"status": "error",
				"modo":   cfg.ModoConexao,
				"error":  err.Error(),
			})
			return
		}
		writeJSON(w, http.StatusOK, map[string]any{
			"status":  "success",
			"modo":    cfg.ModoConexao,
			"message": msg,
		})
		return
	}

	alvo := cfg.ImpressoraPadraoNome
	if alvo == "" {
		alvo = "Padrão do SO"
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"status":     "success",
		"modo":       cfg.ModoConexao,
		"impressora": alvo,
		"message":    fmt.Sprintf("Iniciando teste de impressão no dispositivo local '%s'...", alvo),
	})
}

// --- Validação Pública de Senha / Código Antifraude ---

func (h *APIHandler) ValidarSenha(w http.ResponseWriter, r *http.Request) {
	codigo := strings.ToUpper(strings.TrimSpace(chi.URLParam(r, "codigo")))
	var id int64
	err := h.pool.QueryRow(r.Context(),
		`SELECT id FROM atendimentos
		 WHERE UPPER(codigo_verificador) = $1 OR UPPER(senha) = $1
		 ORDER BY data_chegada DESC LIMIT 1`,
		codigo,
	).Scan(&id)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"valido": false, "error": "Senha ou código verificador não encontrado"})
		return
	}
	ticket, err := h.queue.GetByID(r.Context(), id)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]any{"valido": false})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"valido": true,
		"ticket": ticket,
	})
}

// --- Clientes ---

func (h *APIHandler) ListClientes(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	rows, err := h.pool.Query(r.Context(),
		`SELECT id, nome, tipo_documento, documento, telefone, email, created_at
		 FROM clientes
		 WHERE ($1 = '' OR nome ILIKE '%' || $1 || '%' OR documento ILIKE '%' || $1 || '%')
		 ORDER BY id DESC LIMIT 100`,
		q,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()

	type clienteRow struct {
		ID            int       `json:"id"`
		Nome          string    `json:"nome"`
		TipoDocumento string    `json:"tipo_documento"`
		Documento     string    `json:"documento"`
		Telefone      string    `json:"telefone"`
		Email         string    `json:"email"`
		CreatedAt     time.Time `json:"created_at"`
	}
	items := []clienteRow{}
	for rows.Next() {
		var c clienteRow
		_ = rows.Scan(&c.ID, &c.Nome, &c.TipoDocumento, &c.Documento, &c.Telefone, &c.Email, &c.CreatedAt)
		items = append(items, c)
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) CreateCliente(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Nome          string `json:"nome"`
		TipoDocumento string `json:"tipo_documento"`
		Documento     string `json:"documento"`
		Telefone      string `json:"telefone"`
		Email         string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Nome == "" || body.Documento == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nome e documento são obrigatórios"})
		return
	}
	if body.TipoDocumento == "" {
		body.TipoDocumento = "CPF"
	}
	var id int
	err := h.pool.QueryRow(r.Context(),
		`INSERT INTO clientes (nome, tipo_documento, documento, telefone, email)
		 VALUES ($1, $2, $3, $4, $5)
		 ON CONFLICT (tipo_documento, documento) DO UPDATE
		 SET nome = EXCLUDED.nome, telefone = EXCLUDED.telefone, email = EXCLUDED.email
		 RETURNING id`,
		body.Nome, body.TipoDocumento, body.Documento, body.Telefone, body.Email,
	).Scan(&id)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"id": id, "nome": body.Nome, "documento": body.Documento})
}

// --- Relatórios & Exportação CSV ---

func (h *APIHandler) RelatorioAtendimentos(w http.ResponseWriter, r *http.Request) {
	dataIni := r.URL.Query().Get("data_inicio")
	dataFim := r.URL.Query().Get("data_fim")
	status := r.URL.Query().Get("status")
	if dataIni == "" {
		dataIni = time.Now().Format("2006-01-02")
	}
	if dataFim == "" {
		dataFim = dataIni
	}

	rows, err := h.pool.Query(r.Context(),
		`SELECT a.id, a.senha, sv.nome, p.nome, u.nome, COALESCE(us.username, '-'),
		        a.status, a.data_chegada, a.data_chamada, a.data_fim
		 FROM atendimentos a
		 JOIN servicos sv ON sv.id = a.servico_id
		 JOIN prioridades p ON p.id = a.prioridade_id
		 JOIN unidades u ON u.id = a.unidade_id
		 LEFT JOIN users us ON us.id = a.atendente_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		   AND ($3 = '' OR a.status = $3)
		 ORDER BY a.data_chegada DESC
		 LIMIT 500`,
		dataIni, dataFim, status,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()

	type relRow struct {
		ID          int64      `json:"id"`
		Senha       string     `json:"senha"`
		Servico     string     `json:"servico"`
		Prioridade  string     `json:"prioridade"`
		Unidade     string     `json:"unidade"`
		Atendente   string     `json:"atendente"`
		Status      string     `json:"status"`
		DataChegada time.Time  `json:"data_chegada"`
		DataChamada *time.Time `json:"data_chamada"`
		DataFim     *time.Time `json:"data_fim"`
	}
	items := []relRow{}
	for rows.Next() {
		var row relRow
		_ = rows.Scan(&row.ID, &row.Senha, &row.Servico, &row.Prioridade, &row.Unidade, &row.Atendente, &row.Status, &row.DataChegada, &row.DataChamada, &row.DataFim)
		items = append(items, row)
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) ExportarRelatorioCSV(w http.ResponseWriter, r *http.Request) {
	dataIni := r.URL.Query().Get("data_inicio")
	dataFim := r.URL.Query().Get("data_fim")
	if dataIni == "" {
		dataIni = time.Now().Format("2006-01-02")
	}
	if dataFim == "" {
		dataFim = dataIni
	}

	rows, err := h.pool.Query(r.Context(),
		`SELECT a.senha, sv.nome, p.nome, u.nome, COALESCE(us.username, '-'), a.status, a.data_chegada
		 FROM atendimentos a
		 JOIN servicos sv ON sv.id = a.servico_id
		 JOIN prioridades p ON p.id = a.prioridade_id
		 JOIN unidades u ON u.id = a.unidade_id
		 LEFT JOIN users us ON us.id = a.atendente_id
		 WHERE a.data_chegada::date BETWEEN $1::date AND $2::date
		 ORDER BY a.data_chegada DESC`,
		dataIni, dataFim,
	)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}
	defer rows.Close()

	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="relatorio_%s_%s.csv"`, dataIni, dataFim))
	_, _ = w.Write([]byte("\xEF\xBB\xBF")) // UTF-8 BOM para Excel

	cw := csv.NewWriter(w)
	cw.Comma = ';'
	_ = cw.Write([]string{"Senha", "Servico", "Prioridade", "Unidade", "Atendente", "Status", "DataChegada"})

	for rows.Next() {
		var senha, servico, prioridade, unidade, atendente, status string
		var chegada time.Time
		_ = rows.Scan(&senha, &servico, &prioridade, &unidade, &atendente, &status, &chegada)
		_ = cw.Write([]string{
			SanitizeCSVCell(senha),
			SanitizeCSVCell(servico),
			SanitizeCSVCell(prioridade),
			SanitizeCSVCell(unidade),
			SanitizeCSVCell(atendente),
			SanitizeCSVCell(status),
			chegada.Format("2006-01-02 15:04:05"),
		})
	}
	cw.Flush()
}

// --- Agendamentos & CSAT ---

func genConfirmCode() string {
	b := make([]byte, 4)
	_, _ = rand.Read(b)
	return "AGD-" + strings.ToUpper(hex.EncodeToString(b))
}

func (h *APIHandler) CriarAgendamentoPublico(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UnidadeID       int    `json:"unidade_id"`
		ServicoID       int    `json:"servico_id"`
		NomeCidadao     string `json:"nome_cidadao"`
		Documento       string `json:"documento"`
		Telefone        string `json:"telefone"`
		DataAgendamento string `json:"data_agendamento"`
		Horario         string `json:"horario"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.NomeCidadao == "" || body.Documento == "" || body.DataAgendamento == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "dados obrigatórios ausentes"})
		return
	}
	if body.Horario == "" {
		body.Horario = "09:00"
	}
	code := genConfirmCode()
	var id int64
	err := h.pool.QueryRow(r.Context(),
		`INSERT INTO agendamentos (unidade_id, servico_id, nome_cidadao, documento, telefone, data_agendamento, horario, codigo_confirmacao)
		 VALUES ($1, $2, $3, $4, $5, $6::date, $7, $8) RETURNING id`,
		body.UnidadeID, body.ServicoID, body.NomeCidadao, body.Documento, body.Telefone, body.DataAgendamento, body.Horario, code,
	).Scan(&id)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{
		"id":                 id,
		"codigo_confirmacao": code,
		"status":             "agendado",
	})
}

func (h *APIHandler) ListAgendamentos(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(),
		`SELECT a.id, a.unidade_id, u.nome, a.servico_id, sv.nome, a.nome_cidadao, a.documento,
		        a.data_agendamento::text, a.horario, a.codigo_confirmacao, a.status, a.csat_nota
		 FROM agendamentos a
		 JOIN unidades u ON u.id = a.unidade_id
		 JOIN servicos sv ON sv.id = a.servico_id
		 ORDER BY a.data_agendamento DESC, a.horario ASC LIMIT 100`,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()

	type agRow struct {
		ID                int64  `json:"id"`
		UnidadeID         int    `json:"unidade_id"`
		UnidadeNome       string `json:"unidade_nome"`
		ServicoID         int    `json:"servico_id"`
		ServicoNome       string `json:"servico_nome"`
		NomeCidadao       string `json:"nome_cidadao"`
		Documento         string `json:"documento"`
		DataAgendamento   string `json:"data_agendamento"`
		Horario           string `json:"horario"`
		CodigoConfirmacao string `json:"codigo_confirmacao"`
		Status            string `json:"status"`
		CsatNota          *int   `json:"csat_nota"`
	}
	items := []agRow{}
	for rows.Next() {
		var row agRow
		_ = rows.Scan(&row.ID, &row.UnidadeID, &row.UnidadeNome, &row.ServicoID, &row.ServicoNome,
			&row.NomeCidadao, &row.Documento, &row.DataAgendamento, &row.Horario, &row.CodigoConfirmacao, &row.Status, &row.CsatNota)
		items = append(items, row)
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) CheckinAgendamento(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	var unidadeID, servicoID int
	var status string
	if err := h.pool.QueryRow(r.Context(), `SELECT unidade_id, servico_id, status FROM agendamentos WHERE id = $1`, id).Scan(&unidadeID, &servicoID, &status); err != nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "agendamento não encontrado"})
		return
	}
	if status != "agendado" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "check-in já realizado ou cancelado"})
		return
	}
	var prioID int
	_ = h.pool.QueryRow(r.Context(), `SELECT id FROM prioridades WHERE peso = 0 ORDER BY id LIMIT 1`).Scan(&prioID)
	if prioID == 0 {
		prioID = 1
	}
	ticket, err := h.queue.EmitTicket(r.Context(), unidadeID, servicoID, prioID, nil)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	_, _ = h.pool.Exec(r.Context(), `UPDATE agendamentos SET status = 'checkin_realizado', atendimento_id = $1 WHERE id = $2`, ticket.ID, id)
	h.hub.Broadcast(domain.PainelEvent{Type: "fila_atualizada", UnidadeID: ticket.UnidadeID})
	writeJSON(w, http.StatusOK, map[string]any{"status": "checkin_realizado", "ticket": ticket})
}

func (h *APIHandler) AvaliarCSAT(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	var body struct {
		Nota       int    `json:"nota"`
		Comentario string `json:"comentario"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Nota < 1 || body.Nota > 5 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nota deve ser entre 1 e 5"})
		return
	}
	if _, err := h.pool.Exec(r.Context(), `UPDATE agendamentos SET csat_nota = $1, csat_comentario = $2 WHERE id = $3`, body.Nota, body.Comentario, id); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "avaliado"})
}

// --- Configurações do Sistema ---

func (h *APIHandler) GetConfiguracoes(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `SELECT chave, valor FROM configuracoes_sistema ORDER BY chave`)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()
	result := map[string]json.RawMessage{}
	for rows.Next() {
		var chave string
		var val json.RawMessage
		_ = rows.Scan(&chave, &val)
		result[chave] = val
	}
	writeJSON(w, http.StatusOK, result)
}

func (h *APIHandler) UpdateConfiguracao(w http.ResponseWriter, r *http.Request) {
	chave := chi.URLParam(r, "chave")
	var raw json.RawMessage
	if err := json.NewDecoder(r.Body).Decode(&raw); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "JSON inválido"})
		return
	}
	_, err := h.pool.Exec(r.Context(),
		`INSERT INTO configuracoes_sistema (chave, valor, updated_at) VALUES ($1, $2::jsonb, NOW())
		 ON CONFLICT (chave) DO UPDATE SET valor = EXCLUDED.valor, updated_at = NOW()`,
		chave, string(raw),
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	if chave == "painel" {
		h.hub.Broadcast(domain.PainelEvent{
			Type:   "config_updated",
			Config: raw,
		})
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "saved"})
}
