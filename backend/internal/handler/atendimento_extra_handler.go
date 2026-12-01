package handler

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/middleware"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/service"
	"github.com/go-chi/chi/v5"
)

func (h *APIHandler) CallSpecific(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	var body struct {
		Justificativa string `json:"justificativa"`
	}
	_ = json.NewDecoder(r.Body).Decode(&body)
	just := strings.TrimSpace(body.Justificativa)

	ses, err := h.queue.GetActiveSession(r.Context(), u.ID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	if ses == nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "inicie sua sessão informando o local de atendimento antes de chamar senhas"})
		return
	}

	ticket, err := h.queue.CallSpecific(r.Context(), id, u.ID, &ses.TipoLocalID, ses.NumeroLocal, just)
	if err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, service.ErrActiveTicketExists) {
			status = http.StatusConflict
		}
		writeJSON(w, status, map[string]string{"error": err.Error()})
		return
	}
	snap, _ := h.queue.GetPainelSnapshot(r.Context(), ticket.UnidadeID, 0)
	ev := domain.PainelEvent{Type: "chamada", UnidadeID: ticket.UnidadeID, Current: ticket}
	if snap != nil {
		ev.History = snap.History
	}
	h.hub.Broadcast(ev)
	_ = h.audit.Log(r.Context(), &u.ID, u.Username, "CALL_SPECIFIC", "Atendimento", strconv.FormatInt(ticket.ID, 10), map[string]string{
		"senha":         ticket.Senha,
		"justificativa": just,
	})
	writeJSON(w, http.StatusOK, ticket)
}

func (h *APIHandler) TransferTicket(w http.ResponseWriter, r *http.Request) {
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
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.ServicoID == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "servico_id é obrigatório"})
		return
	}
	ticket, err := h.queue.TransferTicket(r.Context(), id, body.ServicoID, body.PrioridadeID, u.ID)
	if err != nil {
		status := http.StatusBadRequest
		if errors.Is(err, service.ErrInvalidStatusTransition) {
			status = http.StatusConflict
		}
		writeJSON(w, status, map[string]string{"error": err.Error()})
		return
	}
	h.hub.Broadcast(domain.PainelEvent{Type: "fila_atualizada", UnidadeID: ticket.UnidadeID})
	writeJSON(w, http.StatusOK, ticket)
}

func (h *APIHandler) UndoTicket(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	id, err := strconv.ParseInt(chi.URLParam(r, "id"), 10, 64)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	ticket, err := h.queue.UndoTicket(r.Context(), id, u.ID)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	h.hub.Broadcast(domain.PainelEvent{Type: "fila_atualizada", UnidadeID: ticket.UnidadeID})
	writeJSON(w, http.StatusOK, ticket)
}

func (h *APIHandler) OperatorHistory(w http.ResponseWriter, r *http.Request) {
	u := middleware.CurrentUser(r)
	items, err := h.queue.ListOperatorHistory(r.Context(), u.ID, 20)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) DashboardStats(w http.ResponseWriter, r *http.Request) {
	unidadeID, _ := strconv.Atoi(r.URL.Query().Get("unidade_id"))
	stats, err := h.queue.GetDashboardStats(r.Context(), unidadeID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, stats)
}

func (h *APIHandler) MonitorFila(w http.ResponseWriter, r *http.Request) {
	unidadeID, _ := strconv.Atoi(r.URL.Query().Get("unidade_id"))
	fila, err := h.queue.ListWaiting(r.Context(), unidadeID, nil, true)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	guiches, err := h.queue.ListActiveDesks(r.Context(), unidadeID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"fila":    fila,
		"guiches": guiches,
	})
}
