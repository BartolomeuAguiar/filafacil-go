package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/middleware"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/service"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/ws"
	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type APIHandler struct {
	pool  *pgxpool.Pool
	auth  *service.AuthService
	queue *service.QueueService
	audit *service.AuditService
	hub   *ws.Hub
}

func NewAPIHandler(pool *pgxpool.Pool, auth *service.AuthService, queue *service.QueueService, audit *service.AuditService, hub *ws.Hub) *APIHandler {
	return &APIHandler{pool: pool, auth: auth, queue: queue, audit: audit, hub: hub}
}

func writeJSON(w http.ResponseWriter, status int, data any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

func (h *APIHandler) Health(w http.ResponseWriter, r *http.Request) {
	dbOK := h.pool.Ping(r.Context()) == nil
	writeJSON(w, http.StatusOK, map[string]any{
		"status": "ok",
		"db":     dbOK,
	})
}

func (h *APIHandler) Login(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Username string `json:"username"`
		Password string `json:"password"`
		Method   string `json:"method"` // "local" (padrão) ou "ad"
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}
	if body.Method == "" {
		body.Method = "local"
	}
	user, err := h.auth.AuthenticateWithMethod(r.Context(), body.Username, body.Password, body.Method)
	if err != nil {
		writeJSON(w, http.StatusUnauthorized, map[string]string{"error": err.Error()})
		return
	}
	token, err := h.auth.GenerateToken(user)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "erro ao gerar token"})
		return
	}
	_ = h.audit.Log(r.Context(), &user.ID, user.Username, "LOGIN", "User", strconv.Itoa(user.ID), map[string]string{"username": user.Username, "method": body.Method})
	writeJSON(w, http.StatusOK, map[string]any{
		"token": token,
		"user":  user,
	})
}

func (h *APIHandler) Me(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, middleware.CurrentUser(r))
}

func (h *APIHandler) ListCatalogos(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()

	unidades := []domain.Unidade{}
	if rows, err := h.pool.Query(ctx, `SELECT id, nome, codigo, ativo FROM unidades WHERE ativo = true ORDER BY nome`); err == nil {
		for rows.Next() {
			var u domain.Unidade
			_ = rows.Scan(&u.ID, &u.Nome, &u.Codigo, &u.Ativo)
			unidades = append(unidades, u)
		}
		rows.Close()
	}

	setores := []domain.Setor{}
	if rows, err := h.pool.Query(ctx, `SELECT id, unidade_id, nome, ativo FROM setores WHERE ativo = true ORDER BY nome`); err == nil {
		for rows.Next() {
			var s domain.Setor
			_ = rows.Scan(&s.ID, &s.UnidadeID, &s.Nome, &s.Ativo)
			setores = append(setores, s)
		}
		rows.Close()
	}

	servicos := []domain.Servico{}
	if rows, err := h.pool.Query(ctx, `SELECT id, setor_id, nome, sigla, descricao, sla_espera_min, sla_atendimento_min, ativo FROM servicos WHERE ativo = true ORDER BY nome`); err == nil {
		for rows.Next() {
			var sv domain.Servico
			_ = rows.Scan(&sv.ID, &sv.SetorID, &sv.Nome, &sv.Sigla, &sv.Descricao, &sv.SLAEsperaMin, &sv.SLAAtendimentoMin, &sv.Ativo)
			servicos = append(servicos, sv)
		}
		rows.Close()
	}

	prioridades := []domain.Prioridade{}
	if rows, err := h.pool.Query(ctx, `SELECT id, nome, peso, fator_envelhecimento, cor_hex, ativo FROM prioridades WHERE ativo = true ORDER BY peso DESC, nome`); err == nil {
		for rows.Next() {
			var p domain.Prioridade
			_ = rows.Scan(&p.ID, &p.Nome, &p.Peso, &p.FatorEnvelhecimento, &p.CorHex, &p.Ativo)
			prioridades = append(prioridades, p)
		}
		rows.Close()
	}

	tiposLocal := []domain.TipoLocal{}
	if rows, err := h.pool.Query(ctx, `SELECT id, nome FROM tipos_local ORDER BY nome`); err == nil {
		for rows.Next() {
			var tl domain.TipoLocal
			_ = rows.Scan(&tl.ID, &tl.Nome)
			tiposLocal = append(tiposLocal, tl)
		}
		rows.Close()
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"unidades":    unidades,
		"setores":     setores,
		"servicos":    servicos,
		"prioridades": prioridades,
		"tipos_local": tiposLocal,
	})
}

func (h *APIHandler) EmitTicket(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UnidadeID    int  `json:"unidade_id"`
		ServicoID    int  `json:"servico_id"`
		PrioridadeID int  `json:"prioridade_id"`
		ClienteID    *int `json:"cliente_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}
	ticket, err := h.queue.EmitTicket(r.Context(), body.UnidadeID, body.ServicoID, body.PrioridadeID, body.ClienteID)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	if u := middleware.CurrentUser(r); u != nil {
		_ = h.audit.Log(r.Context(), &u.ID, u.Username, "CREATE", "Atendimento", strconv.FormatInt(ticket.ID, 10), map[string]string{"senha": ticket.Senha})
	}
	h.hub.Broadcast(domain.PainelEvent{Type: "fila_atualizada", UnidadeID: ticket.UnidadeID})
	writeJSON(w, http.StatusCreated, ticket)
}

func (h *APIHandler) ListWaiting(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	unidadeID, _ := strconv.Atoi(r.URL.Query().Get("unidade_id"))
	if unidadeID == 0 {
		if u != nil && u.UnidadeID != nil {
			unidadeID = *u.UnidadeID
		} else {
			unidadeID = 1
		}
	}
	items, err := h.queue.ListWaiting(r.Context(), unidadeID, u.ServicoIDs, u.IsSuperuser)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) GetSession(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	ses, err := h.queue.GetActiveSession(r.Context(), u.ID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	activeTicket, err := h.queue.GetActiveTicketByOperator(r.Context(), u.ID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"session":       ses,
		"active_ticket": activeTicket,
	})
}

func (h *APIHandler) GetActiveTicket(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	activeTicket, err := h.queue.GetActiveTicketByOperator(r.Context(), u.ID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ticket": activeTicket})
}

func (h *APIHandler) StartSession(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	var body struct {
		UnidadeID   int    `json:"unidade_id"`
		TipoLocalID int    `json:"tipo_local_id"`
		NumeroLocal string `json:"numero_local"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}
	if body.UnidadeID == 0 {
		if u.UnidadeID != nil {
			body.UnidadeID = *u.UnidadeID
		} else {
			body.UnidadeID = 1
		}
	}
	ses, err := h.queue.StartSession(r.Context(), body.UnidadeID, u.ID, body.TipoLocalID, body.NumeroLocal)
	if err != nil {
		writeJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
		return
	}
	h.hub.Broadcast(domain.PainelEvent{Type: "fila_atualizada", UnidadeID: ses.UnidadeID})
	writeJSON(w, http.StatusOK, map[string]any{"session": ses})
}

func (h *APIHandler) EndSession(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	if err := h.queue.EndSession(r.Context(), u.ID); err != nil {
		if errors.Is(err, service.ErrEndSessionWithActiveTicket) {
			writeJSON(w, http.StatusConflict, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	h.hub.Broadcast(domain.PainelEvent{Type: "fila_atualizada"})
	writeJSON(w, http.StatusOK, map[string]string{"status": "ended"})
}

func (h *APIHandler) CallNext(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	ses, err := h.queue.GetActiveSession(r.Context(), u.ID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	if ses == nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "inicie sua sessão informando o local de atendimento antes de chamar senhas"})
		return
	}

	ticket, err := h.queue.CallNext(r.Context(), ses.UnidadeID, u.ID, &ses.TipoLocalID, ses.NumeroLocal, u.ServicoIDs, u.IsSuperuser)
	if err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, service.ErrActiveTicketExists) {
			status = http.StatusConflict
		}
		writeJSON(w, status, map[string]string{"error": err.Error()})
		return
	}
	if ticket == nil {
		writeJSON(w, http.StatusOK, map[string]any{"empty": true, "message": "Nenhuma senha aguardando na fila."})
		return
	}

	snap, _ := h.queue.GetPainelSnapshot(r.Context(), ses.UnidadeID, 0)
	ev := domain.PainelEvent{Type: "chamada", UnidadeID: ses.UnidadeID, Current: ticket}
	if snap != nil {
		ev.History = snap.History
	}
	h.hub.Broadcast(ev)

	_ = h.audit.Log(r.Context(), &u.ID, u.Username, "CALL", "Atendimento", strconv.FormatInt(ticket.ID, 10), map[string]string{"senha": ticket.Senha})
	writeJSON(w, http.StatusOK, ticket)
}

func (h *APIHandler) UpdateTicketStatus(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	var body struct {
		Status     domain.TicketStatus `json:"status"`
		Observacao *string             `json:"observacao"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}
	if body.Observacao != nil {
		_, _ = h.pool.Exec(r.Context(), `UPDATE atendimentos SET observacao = $1 WHERE id = $2`, *body.Observacao, id)
	}
	ticket, err := h.queue.UpdateStatus(r.Context(), id, body.Status, u.ID)
	if err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, service.ErrInvalidStatusTransition) {
			status = http.StatusConflict
		}
		writeJSON(w, status, map[string]string{"error": err.Error()})
		return
	}
	if body.Status == domain.StatusChamada {
		snap, _ := h.queue.GetPainelSnapshot(r.Context(), ticket.UnidadeID, 0)
		ev := domain.PainelEvent{Type: "chamada", UnidadeID: ticket.UnidadeID, Current: ticket}
		if snap != nil {
			ev.History = snap.History
		}
		h.hub.Broadcast(ev)
	} else {
		h.hub.Broadcast(domain.PainelEvent{Type: "fila_atualizada", UnidadeID: ticket.UnidadeID})
	}
	writeJSON(w, http.StatusOK, ticket)
}

func (h *APIHandler) SaveTicketObservacao(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	var body struct {
		Observacao string `json:"observacao"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}
	if _, err := h.pool.Exec(r.Context(), `UPDATE atendimentos SET observacao = $1 WHERE id = $2`, body.Observacao, id); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	ticket, err := h.queue.GetByID(r.Context(), id)
	if err != nil {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "atendimento não encontrado"})
		return
	}
	writeJSON(w, http.StatusOK, ticket)
}

func (h *APIHandler) OperatorDailyMetrics(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	var encerradas, naoCompareceu int
	var tmaMin float64
	err := h.pool.QueryRow(r.Context(),
		`SELECT
			COUNT(*) FILTER (WHERE status = 'encerrada'),
			COUNT(*) FILTER (WHERE status = 'nao_compareceu'),
			COALESCE(AVG(EXTRACT(EPOCH FROM (data_fim - COALESCE(data_inicio, data_chamada))) / 60.0)
				FILTER (WHERE status = 'encerrada' AND data_fim IS NOT NULL AND COALESCE(data_inicio, data_chamada) IS NOT NULL), 0)
		 FROM atendimentos
		 WHERE atendente_id = $1 AND data_chegada::date = CURRENT_DATE`,
		u.ID,
	).Scan(&encerradas, &naoCompareceu, &tmaMin)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"encerradas_hoje":     encerradas,
		"nao_compareceu_hoje": naoCompareceu,
		"tma_medio_min":       round1(tmaMin),
	})
}

func (h *APIHandler) PainelSnapshot(w http.ResponseWriter, r *http.Request) {
	unidadeID, _ := strconv.Atoi(r.URL.Query().Get("unidade_id"))
	setorID, _ := strconv.Atoi(r.URL.Query().Get("setor_id"))
	snap, err := h.queue.GetPainelSnapshot(r.Context(), unidadeID, setorID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	var painelCfg json.RawMessage
	_ = h.pool.QueryRow(r.Context(), `SELECT valor FROM configuracoes_sistema WHERE chave = 'painel'`).Scan(&painelCfg)
	writeJSON(w, http.StatusOK, map[string]any{
		"type":    snap.Type,
		"current": snap.Current,
		"history": snap.History,
		"config":  painelCfg,
	})
}

func (h *APIHandler) PainelWS(w http.ResponseWriter, r *http.Request) {
	unidadeID, _ := strconv.Atoi(r.URL.Query().Get("unidade_id"))
	setorID, _ := strconv.Atoi(r.URL.Query().Get("setor_id"))
	snap, _ := h.queue.GetPainelSnapshot(r.Context(), unidadeID, setorID)
	h.hub.ServeWS(w, r, snap)
}
