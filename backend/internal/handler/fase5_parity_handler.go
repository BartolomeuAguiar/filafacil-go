package handler

import (
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/middleware"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/service"
	"github.com/go-chi/chi/v5"
	"github.com/go-ldap/ldap/v3"
)

// --- Totem Kiosk Público ---

func (h *APIHandler) TotemEmitTicket(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UnidadeID    int `json:"unidade_id"`
		ServicoID    int `json:"servico_id"`
		PrioridadeID int `json:"prioridade_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.ServicoID == 0 || body.PrioridadeID == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "servico_id e prioridade_id são obrigatórios"})
		return
	}
	if body.UnidadeID == 0 {
		body.UnidadeID = 1
	}

	ticket, err := h.queue.EmitTicket(r.Context(), body.UnidadeID, body.ServicoID, body.PrioridadeID, nil)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	cfg := h.loadPrintConfig(r.Context())
	h.hub.Broadcast(domain.PainelEvent{Type: "fila_atualizada", UnidadeID: ticket.UnidadeID})

	// Se modo de rede TCP + auto_imprimir, dispara impressão diretamente
	printMsg := ""
	if cfg.AutoImprimir && cfg.ModoConexao == "ip_rede" {
		payload := service.BuildTicketESCPOSWithConfig(ticket, cfg)
		if err := service.PrintNetworkTCP(cfg.IPImpressora, cfg.PortaImpressora, payload); err == nil {
			printMsg = fmt.Sprintf("Impresso em %s:%d", cfg.IPImpressora, cfg.PortaImpressora)
		}
	}

	writeJSON(w, http.StatusCreated, map[string]any{
		"ticket":        ticket,
		"config":        cfg,
		"print_message": printMsg,
	})
}

// --- Reclassificar Atendimento na Mesa ---

func (h *APIHandler) ReclassifyTicket(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	var body struct {
		ServicoID    int `json:"servico_id"`
		PrioridadeID int `json:"prioridade_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || (body.ServicoID == 0 && body.PrioridadeID == 0) {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "informe servico_id ou prioridade_id"})
		return
	}
	ticket, err := h.queue.ReclassifyTicket(r.Context(), id, body.ServicoID, body.PrioridadeID, u.ID)
	if err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, service.ErrInvalidStatusTransition) {
			status = http.StatusConflict
		}
		writeJSON(w, status, map[string]string{"error": err.Error()})
		return
	}
	_ = h.audit.Log(r.Context(), &u.ID, u.Username, "RECLASSIFY", "Atendimento", strconv.FormatInt(id, 10), body)
	h.hub.Broadcast(domain.PainelEvent{Type: "fila_atualizada", UnidadeID: ticket.UnidadeID})
	writeJSON(w, http.StatusOK, ticket)
}

// --- Matriz de Permissões RBAC ---

var defaultRBACModules = []string{
	"dashboard",
	"triagem",
	"atendimento",
	"relatorios",
	"estrutura",
	"usuarios",
	"configuracoes",
}

func (h *APIHandler) CrudCreateRole(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Nome      string `json:"nome"`
		Descricao string `json:"descricao"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || strings.TrimSpace(body.Nome) == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nome é obrigatório"})
		return
	}
	var role domain.Role
	err := h.pool.QueryRow(r.Context(),
		`INSERT INTO roles (nome, descricao) VALUES ($1, $2) RETURNING id, nome, descricao`,
		strings.TrimSpace(body.Nome), strings.TrimSpace(body.Descricao),
	).Scan(&role.ID, &role.Nome, &role.Descricao)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	if u := middleware.CurrentUser(r); u != nil {
		_ = h.audit.Log(r.Context(), &u.ID, u.Username, "CREATE", "Role", strconv.Itoa(role.ID), role)
	}
	writeJSON(w, http.StatusCreated, role)
}

func (h *APIHandler) CrudGetRolePermissions(w http.ResponseWriter, r *http.Request) {
	roleID, err := strconv.Atoi(chi.URLParam(r, "id"))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	rows, err := h.pool.Query(r.Context(),
		`SELECT modulo, pode_visualizar, pode_criar, pode_editar, pode_excluir
		 FROM module_permissions WHERE role_id = $1`,
		roleID,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()

	byMod := map[string]domain.ModulePermission{}
	for rows.Next() {
		var p domain.ModulePermission
		_ = rows.Scan(&p.Modulo, &p.PodeVisualizar, &p.PodeCriar, &p.PodeEditar, &p.PodeExcluir)
		byMod[p.Modulo] = p
	}

	items := make([]domain.ModulePermission, 0, len(defaultRBACModules))
	for _, mod := range defaultRBACModules {
		if p, ok := byMod[mod]; ok {
			items = append(items, p)
		} else {
			items = append(items, domain.ModulePermission{Modulo: mod})
		}
	}
	writeJSON(w, http.StatusOK, map[string]any{"role_id": roleID, "permissions": items})
}

func (h *APIHandler) CrudSaveRolePermissions(w http.ResponseWriter, r *http.Request) {
	roleID, err := strconv.Atoi(chi.URLParam(r, "id"))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	var body struct {
		Permissions []domain.ModulePermission `json:"permissions"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}

	tx, err := h.pool.Begin(r.Context())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer tx.Rollback(ctxOrBg(r))

	if _, err := tx.Exec(r.Context(), `DELETE FROM module_permissions WHERE role_id = $1`, roleID); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	for _, p := range body.Permissions {
		if strings.TrimSpace(p.Modulo) == "" {
			continue
		}
		if _, err := tx.Exec(r.Context(),
			`INSERT INTO module_permissions (role_id, modulo, pode_visualizar, pode_criar, pode_editar, pode_excluir)
			 VALUES ($1, $2, $3, $4, $5, $6)`,
			roleID, p.Modulo, p.PodeVisualizar, p.PodeCriar, p.PodeEditar, p.PodeExcluir,
		); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
			return
		}
	}
	if err := tx.Commit(r.Context()); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	if u := middleware.CurrentUser(r); u != nil {
		_ = h.audit.Log(r.Context(), &u.ID, u.Username, "UPDATE", "RolePermissions", strconv.Itoa(roleID), map[string]int{"count": len(body.Permissions)})
	}
	writeJSON(w, http.StatusOK, map[string]any{"role_id": roleID, "status": "saved"})
}

func ctxOrBg(r *http.Request) interface{ Deadline() (time.Time, bool); Done() <-chan struct{}; Err() error; Value(any) any } {
	return r.Context()
}

// --- Auditoria LGPD ---

func (h *APIHandler) ListAuditLogs(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	action := strings.TrimSpace(strings.ToUpper(r.URL.Query().Get("action")))
	dataIni := strings.TrimSpace(r.URL.Query().Get("data_inicio"))
	dataFim := strings.TrimSpace(r.URL.Query().Get("data_fim"))

	rows, err := h.pool.Query(r.Context(),
		`SELECT id, user_id, username, action, model_name, object_id, payload, hash_integridade, created_at
		 FROM audit_logs
		 WHERE ($1 = '' OR username ILIKE '%' || $1 || '%' OR model_name ILIKE '%' || $1 || '%' OR object_id ILIKE '%' || $1 || '%')
		   AND ($2 = '' OR UPPER(action) = $2)
		   AND ($3 = '' OR created_at::date >= $3::date)
		   AND ($4 = '' OR created_at::date <= $4::date)
		 ORDER BY id DESC
		 LIMIT 200`,
		q, action, dataIni, dataFim,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()

	type auditRow struct {
		ID              int64           `json:"id"`
		UserID          *int            `json:"user_id"`
		Username        string          `json:"username"`
		Action          string          `json:"action"`
		ModelName       string          `json:"model_name"`
		ObjectID        string          `json:"object_id"`
		Payload         json.RawMessage `json:"payload"`
		HashIntegridade string          `json:"hash_integridade"`
		CreatedAt       time.Time       `json:"created_at"`
	}
	items := []auditRow{}
	for rows.Next() {
		var row auditRow
		_ = rows.Scan(&row.ID, &row.UserID, &row.Username, &row.Action, &row.ModelName, &row.ObjectID, &row.Payload, &row.HashIntegridade, &row.CreatedAt)
		items = append(items, row)
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

// --- Zona de Perigo (Exclusivo Superusuário) ---

func (h *APIHandler) ZerarSenhasHoje(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	if u == nil || !u.IsSuperuser {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "ação restrita a superusuários"})
		return
	}

	tx, err := h.pool.Begin(r.Context())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer tx.Rollback(r.Context())

	ct, err := tx.Exec(r.Context(), `DELETE FROM atendimentos WHERE data_chegada::date = CURRENT_DATE`)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	if _, err := tx.Exec(r.Context(), `DELETE FROM sequenciais_diarios WHERE data_referencia = CURRENT_DATE`); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	_ = h.audit.Log(r.Context(), &u.ID, u.Username, "RESET_TODAY", "Atendimento", "today", map[string]int64{"removidos": ct.RowsAffected()})
	h.hub.Broadcast(domain.PainelEvent{Type: "fila_atualizada"})
	writeJSON(w, http.StatusOK, map[string]any{
		"status":    "ok",
		"removidos": ct.RowsAffected(),
		"message":   fmt.Sprintf("%d senha(s) de hoje removida(s) e contadores reiniciados.", ct.RowsAffected()),
	})
}

func (h *APIHandler) ZerarSenhasTudo(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	if u == nil || !u.IsSuperuser {
		writeJSON(w, http.StatusForbidden, map[string]string{"error": "ação restrita a superusuários"})
		return
	}

	tx, err := h.pool.Begin(r.Context())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer tx.Rollback(r.Context())

	ct, err := tx.Exec(r.Context(), `DELETE FROM atendimentos`)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	if _, err := tx.Exec(r.Context(), `DELETE FROM sequenciais_diarios`); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	if err := tx.Commit(r.Context()); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}

	_ = h.audit.Log(r.Context(), &u.ID, u.Username, "RESET_ALL", "Atendimento", "all", map[string]int64{"removidos": ct.RowsAffected()})
	h.hub.Broadcast(domain.PainelEvent{Type: "fila_atualizada"})
	writeJSON(w, http.StatusOK, map[string]any{
		"status":    "ok",
		"removidos": ct.RowsAffected(),
		"message":   fmt.Sprintf("Histórico completo zerado (%d atendimento(s) removido(s)).", ct.RowsAffected()),
	})
}

// --- Testar Conexão Active Directory / LDAP ---

func (h *APIHandler) TestLDAPConnection(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Servidor       string `json:"servidor"`
		Porta          int    `json:"porta"`
		SearchDN       string `json:"search_dn"`
		SearchPassword string `json:"search_password"`
		UsarSSL        bool   `json:"usar_ssl"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}
	servidor := strings.TrimSpace(body.Servidor)
	if servidor == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "o campo servidor LDAP é obrigatório"})
		return
	}
	porta := body.Porta
	if porta <= 0 || porta > 65535 {
		if body.UsarSSL {
			porta = 636
		} else {
			porta = 389
		}
	}

	scheme := "ldap"
	if body.UsarSSL {
		scheme = "ldaps"
	}
	url := fmt.Sprintf("%s://%s", scheme, net.JoinHostPort(servidor, strconv.Itoa(porta)))
	dialer := &net.Dialer{Timeout: 4 * time.Second}
	opts := []ldap.DialOpt{ldap.DialWithDialer(dialer)}
	if body.UsarSSL {
		opts = append(opts, ldap.DialWithTLSConfig(&tls.Config{ServerName: servidor, MinVersion: tls.VersionTLS12}))
	}

	conn, err := ldap.DialURL(url, opts...)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": fmt.Sprintf("erro ao conectar ao servidor LDAP (%s): %v", url, err)})
		return
	}
	defer conn.Close()

	if strings.TrimSpace(body.SearchDN) != "" && body.SearchPassword != "" {
		if err := conn.Bind(strings.TrimSpace(body.SearchDN), body.SearchPassword); err != nil {
			writeJSON(w, http.StatusBadRequest, map[string]string{"error": fmt.Sprintf("falha na autenticação (Bind) LDAP: %v", err)})
			return
		}
	}

	writeJSON(w, http.StatusOK, map[string]string{
		"status":  "success",
		"message": fmt.Sprintf("Conexão LDAP com %s:%d estabelecida com sucesso!", servidor, porta),
	})
}
