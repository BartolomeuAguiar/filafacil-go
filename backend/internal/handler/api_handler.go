package handler

import (
	"encoding/json"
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

	servicos := []domain.Servico{}
	if rows, err := h.pool.Query(ctx, `SELECT id, setor_id, nome, sigla, descricao, ativo FROM servicos WHERE ativo = true ORDER BY nome`); err == nil {
		for rows.Next() {
			var sv domain.Servico
			_ = rows.Scan(&sv.ID, &sv.SetorID, &sv.Nome, &sv.Sigla, &sv.Descricao, &sv.Ativo)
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
		"servicos":    servicos,
		"prioridades": prioridades,
		"tipos_local": tiposLocal,
	})
}

func (h *APIHandler) EmitTicket(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UnidadeID    int `json:"unidade_id"`
		ServicoID    int `json:"servico_id"`
		PrioridadeID int `json:"prioridade_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}
	ticket, err := h.queue.EmitTicket(r.Context(), body.UnidadeID, body.ServicoID, body.PrioridadeID)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	if u := middleware.CurrentUser(r); u != nil {
		_ = h.audit.Log(r.Context(), &u.ID, u.Username, "CREATE", "Atendimento", strconv.FormatInt(ticket.ID, 10), map[string]string{"senha": ticket.Senha})
	}
	writeJSON(w, http.StatusCreated, ticket)
}

func (h *APIHandler) ListWaiting(w http.ResponseWriter, r *http.Request) {
	unidadeID, _ := strconv.Atoi(r.URL.Query().Get("unidade_id"))
	if unidadeID == 0 {
		if u := middleware.CurrentUser(r); u != nil && u.UnidadeID != nil {
			unidadeID = *u.UnidadeID
		} else {
			unidadeID = 1
		}
	}
	items, err := h.queue.ListWaiting(r.Context(), unidadeID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) CallNext(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	var body struct {
		UnidadeID   int    `json:"unidade_id"`
		TipoLocalID *int   `json:"tipo_local_id"`
		NumeroLocal string `json:"numero_local"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	if body.UnidadeID == 0 {
		if u.UnidadeID != nil {
			body.UnidadeID = *u.UnidadeID
		} else {
			body.UnidadeID = 1
		}
	}
	if body.NumeroLocal == "" {
		body.NumeroLocal = u.UltimoNumeroLocal
	}

	ticket, err := h.queue.CallNext(r.Context(), body.UnidadeID, u.ID, body.TipoLocalID, body.NumeroLocal)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	if ticket == nil {
		writeJSON(w, http.StatusOK, map[string]any{"empty": true, "message": "Nenhuma senha aguardando na fila."})
		return
	}

	snap, _ := h.queue.GetPainelSnapshot(r.Context(), body.UnidadeID)
	ev := domain.PainelEvent{Type: "chamada", Current: ticket}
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
		Status domain.TicketStatus `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}
	ticket, err := h.queue.UpdateStatus(r.Context(), id, body.Status, u.ID)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	if body.Status == domain.StatusChamada {
		snap, _ := h.queue.GetPainelSnapshot(r.Context(), ticket.UnidadeID)
		ev := domain.PainelEvent{Type: "chamada", Current: ticket}
		if snap != nil {
			ev.History = snap.History
		}
		h.hub.Broadcast(ev)
	}
	writeJSON(w, http.StatusOK, ticket)
}

func (h *APIHandler) PainelSnapshot(w http.ResponseWriter, r *http.Request) {
	unidadeID, _ := strconv.Atoi(r.URL.Query().Get("unidade_id"))
	snap, err := h.queue.GetPainelSnapshot(r.Context(), unidadeID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, snap)
}

func (h *APIHandler) PainelWS(w http.ResponseWriter, r *http.Request) {
	unidadeID, _ := strconv.Atoi(r.URL.Query().Get("unidade_id"))
	snap, _ := h.queue.GetPainelSnapshot(r.Context(), unidadeID)
	h.hub.ServeWS(w, r, snap)
}
