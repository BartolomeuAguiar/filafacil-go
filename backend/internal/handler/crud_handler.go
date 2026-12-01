package handler

import (
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/domain"
	"github.com/BartolomeuAguiar/filafacil-go/backend/internal/middleware"
	"github.com/go-chi/chi/v5"
	"golang.org/x/crypto/bcrypt"
)

// --- Unidades ---

func (h *APIHandler) CrudListUnidades(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `SELECT id, nome, codigo, ativo FROM unidades ORDER BY nome`)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()
	items := []domain.Unidade{}
	for rows.Next() {
		var u domain.Unidade
		_ = rows.Scan(&u.ID, &u.Nome, &u.Codigo, &u.Ativo)
		items = append(items, u)
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) CrudCreateUnidade(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Nome   string `json:"nome"`
		Codigo string `json:"codigo"`
		Ativo  bool   `json:"ativo"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Nome == "" || body.Codigo == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nome e código são obrigatórios"})
		return
	}
	var u domain.Unidade
	err := h.pool.QueryRow(r.Context(),
		`INSERT INTO unidades (nome, codigo, ativo) VALUES ($1, $2, $3) RETURNING id, nome, codigo, ativo`,
		body.Nome, body.Codigo, body.Ativo,
	).Scan(&u.ID, &u.Nome, &u.Codigo, &u.Ativo)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusCreated, u)
}

func (h *APIHandler) CrudDeleteUnidade(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.Atoi(chi.URLParam(r, "id"))
	if _, err := h.pool.Exec(r.Context(), `DELETE FROM unidades WHERE id = $1`, id); err != nil {
		writeJSON(w, http.StatusConflict, map[string]string{"error": "unidade possui vínculos ativos e não pode ser excluída"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// --- Setores ---

func (h *APIHandler) CrudListSetores(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `SELECT id, unidade_id, nome, ativo FROM setores ORDER BY nome`)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()
	items := []domain.Setor{}
	for rows.Next() {
		var s domain.Setor
		_ = rows.Scan(&s.ID, &s.UnidadeID, &s.Nome, &s.Ativo)
		items = append(items, s)
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) CrudCreateSetor(w http.ResponseWriter, r *http.Request) {
	var body struct {
		UnidadeID int    `json:"unidade_id"`
		Nome      string `json:"nome"`
		Ativo     bool   `json:"ativo"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Nome == "" || body.UnidadeID == 0 {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "unidade_id e nome são obrigatórios"})
		return
	}
	var s domain.Setor
	err := h.pool.QueryRow(r.Context(),
		`INSERT INTO setores (unidade_id, nome, ativo) VALUES ($1, $2, $3) RETURNING id, unidade_id, nome, ativo`,
		body.UnidadeID, body.Nome, body.Ativo,
	).Scan(&s.ID, &s.UnidadeID, &s.Nome, &s.Ativo)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusCreated, s)
}

func (h *APIHandler) CrudDeleteSetor(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.Atoi(chi.URLParam(r, "id"))
	if _, err := h.pool.Exec(r.Context(), `DELETE FROM setores WHERE id = $1`, id); err != nil {
		writeJSON(w, http.StatusConflict, map[string]string{"error": "setor possui vínculos ativos"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// --- Serviços ---

func (h *APIHandler) CrudListServicos(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `SELECT id, setor_id, nome, sigla, descricao, sla_espera_min, sla_atendimento_min, ativo FROM servicos ORDER BY nome`)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()
	items := []domain.Servico{}
	for rows.Next() {
		var sv domain.Servico
		_ = rows.Scan(&sv.ID, &sv.SetorID, &sv.Nome, &sv.Sigla, &sv.Descricao, &sv.SLAEsperaMin, &sv.SLAAtendimentoMin, &sv.Ativo)
		items = append(items, sv)
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) CrudCreateServico(w http.ResponseWriter, r *http.Request) {
	var body struct {
		SetorID           *int   `json:"setor_id"`
		Nome              string `json:"nome"`
		Sigla             string `json:"sigla"`
		Descricao         string `json:"descricao"`
		SLAEsperaMin      int    `json:"sla_espera_min"`
		SLAAtendimentoMin int    `json:"sla_atendimento_min"`
		Ativo             bool   `json:"ativo"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Nome == "" || body.Sigla == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nome e sigla são obrigatórios"})
		return
	}
	if body.SLAEsperaMin <= 0 {
		body.SLAEsperaMin = 15
	}
	if body.SLAAtendimentoMin <= 0 {
		body.SLAAtendimentoMin = 20
	}
	var sv domain.Servico
	err := h.pool.QueryRow(r.Context(),
		`INSERT INTO servicos (setor_id, nome, sigla, descricao, sla_espera_min, sla_atendimento_min, ativo)
		 VALUES ($1, $2, $3, $4, $5, $6, $7)
		 RETURNING id, setor_id, nome, sigla, descricao, sla_espera_min, sla_atendimento_min, ativo`,
		body.SetorID, body.Nome, body.Sigla, body.Descricao, body.SLAEsperaMin, body.SLAAtendimentoMin, body.Ativo,
	).Scan(&sv.ID, &sv.SetorID, &sv.Nome, &sv.Sigla, &sv.Descricao, &sv.SLAEsperaMin, &sv.SLAAtendimentoMin, &sv.Ativo)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusCreated, sv)
}

func (h *APIHandler) CrudUpdateServico(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(chi.URLParam(r, "id"))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	var body struct {
		SetorID           *int   `json:"setor_id"`
		Nome              string `json:"nome"`
		Sigla             string `json:"sigla"`
		Descricao         string `json:"descricao"`
		SLAEsperaMin      int    `json:"sla_espera_min"`
		SLAAtendimentoMin int    `json:"sla_atendimento_min"`
		Ativo             *bool  `json:"ativo"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}
	if body.SLAEsperaMin <= 0 {
		body.SLAEsperaMin = 15
	}
	if body.SLAAtendimentoMin <= 0 {
		body.SLAAtendimentoMin = 20
	}
	ativo := true
	if body.Ativo != nil {
		ativo = *body.Ativo
	}
	var sv domain.Servico
	err = h.pool.QueryRow(r.Context(),
		`UPDATE servicos
		 SET setor_id = COALESCE($1, setor_id),
		     nome = COALESCE(NULLIF($2, ''), nome),
		     sigla = COALESCE(NULLIF($3, ''), sigla),
		     descricao = $4,
		     sla_espera_min = $5,
		     sla_atendimento_min = $6,
		     ativo = $7
		 WHERE id = $8
		 RETURNING id, setor_id, nome, sigla, descricao, sla_espera_min, sla_atendimento_min, ativo`,
		body.SetorID, body.Nome, body.Sigla, body.Descricao, body.SLAEsperaMin, body.SLAAtendimentoMin, ativo, id,
	).Scan(&sv.ID, &sv.SetorID, &sv.Nome, &sv.Sigla, &sv.Descricao, &sv.SLAEsperaMin, &sv.SLAAtendimentoMin, &sv.Ativo)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusOK, sv)
}

func (h *APIHandler) CrudDeleteServico(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.Atoi(chi.URLParam(r, "id"))
	if _, err := h.pool.Exec(r.Context(), `DELETE FROM servicos WHERE id = $1`, id); err != nil {
		writeJSON(w, http.StatusConflict, map[string]string{"error": "serviço possui atendimentos vinculados"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// --- Prioridades ---

func (h *APIHandler) CrudListPrioridades(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `SELECT id, nome, peso, fator_envelhecimento, cor_hex, ativo FROM prioridades ORDER BY peso DESC, nome`)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()
	items := []domain.Prioridade{}
	for rows.Next() {
		var p domain.Prioridade
		_ = rows.Scan(&p.ID, &p.Nome, &p.Peso, &p.FatorEnvelhecimento, &p.CorHex, &p.Ativo)
		items = append(items, p)
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) CrudCreatePrioridade(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Nome                string `json:"nome"`
		Peso                int    `json:"peso"`
		FatorEnvelhecimento int    `json:"fator_envelhecimento"`
		CorHex              string `json:"cor_hex"`
		Ativo               bool   `json:"ativo"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Nome == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nome é obrigatório"})
		return
	}
	if body.CorHex == "" {
		body.CorHex = "#2563EB"
	}
	var p domain.Prioridade
	err := h.pool.QueryRow(r.Context(),
		`INSERT INTO prioridades (nome, peso, fator_envelhecimento, cor_hex, ativo) VALUES ($1, $2, $3, $4, $5)
		 RETURNING id, nome, peso, fator_envelhecimento, cor_hex, ativo`,
		body.Nome, body.Peso, body.FatorEnvelhecimento, body.CorHex, body.Ativo,
	).Scan(&p.ID, &p.Nome, &p.Peso, &p.FatorEnvelhecimento, &p.CorHex, &p.Ativo)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusCreated, p)
}

func (h *APIHandler) CrudDeletePrioridade(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.Atoi(chi.URLParam(r, "id"))
	if _, err := h.pool.Exec(r.Context(), `DELETE FROM prioridades WHERE id = $1`, id); err != nil {
		writeJSON(w, http.StatusConflict, map[string]string{"error": "prioridade possui atendimentos vinculados"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// --- Tipos de Local ---

func (h *APIHandler) CrudListTiposLocal(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `SELECT id, nome FROM tipos_local ORDER BY nome`)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()
	items := []domain.TipoLocal{}
	for rows.Next() {
		var tl domain.TipoLocal
		_ = rows.Scan(&tl.ID, &tl.Nome)
		items = append(items, tl)
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) CrudCreateTipoLocal(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Nome string `json:"nome"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Nome == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "nome é obrigatório"})
		return
	}
	var tl domain.TipoLocal
	err := h.pool.QueryRow(r.Context(), `INSERT INTO tipos_local (nome) VALUES ($1) RETURNING id, nome`, body.Nome).Scan(&tl.ID, &tl.Nome)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	writeJSON(w, http.StatusCreated, tl)
}

func (h *APIHandler) CrudDeleteTipoLocal(w http.ResponseWriter, r *http.Request) {
	id, _ := strconv.Atoi(chi.URLParam(r, "id"))
	if _, err := h.pool.Exec(r.Context(), `DELETE FROM tipos_local WHERE id = $1`, id); err != nil {
		writeJSON(w, http.StatusConflict, map[string]string{"error": "tipo de local possui vínculos ativos"})
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// --- Usuários e Roles ---

func (h *APIHandler) CrudListRoles(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(), `SELECT id, nome, descricao FROM roles ORDER BY nome`)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()
	items := []domain.Role{}
	for rows.Next() {
		var rl domain.Role
		_ = rows.Scan(&rl.ID, &rl.Nome, &rl.Descricao)
		items = append(items, rl)
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) CrudListUsers(w http.ResponseWriter, r *http.Request) {
	rows, err := h.pool.Query(r.Context(),
		`SELECT u.id, u.username, u.nome_completo, u.nome_atendimento, u.email, u.role_id, COALESCE(r.nome, ''),
		        u.unidade_id, COALESCE(un.nome, ''), u.is_superuser, u.ativo, u.ultimo_numero_local,
		        COALESCE(ARRAY(SELECT us.servico_id FROM user_servicos us WHERE us.user_id = u.id ORDER BY us.servico_id), '{}')
		 FROM users u
		 LEFT JOIN roles r ON r.id = u.role_id
		 LEFT JOIN unidades un ON un.id = u.unidade_id
		 ORDER BY u.username`,
	)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": err.Error()})
		return
	}
	defer rows.Close()
	items := []domain.User{}
	for rows.Next() {
		var u domain.User
		_ = rows.Scan(&u.ID, &u.Username, &u.NomeCompleto, &u.NomeAtendimento, &u.Email, &u.RoleID, &u.RoleNome, &u.UnidadeID, &u.UnidadeNome, &u.IsSuperuser, &u.Ativo, &u.UltimoNumeroLocal, &u.ServicoIDs)
		items = append(items, u)
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (h *APIHandler) CrudCreateUser(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Username        string `json:"username"`
		Password        string `json:"password"`
		NomeCompleto    string `json:"nome_completo"`
		NomeAtendimento string `json:"nome_atendimento"`
		Email           string `json:"email"`
		RoleID          *int   `json:"role_id"`
		UnidadeID       *int   `json:"unidade_id"`
		IsSuperuser     bool   `json:"is_superuser"`
		ServicoIDs      []int  `json:"servico_ids"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Username == "" || body.Password == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "username e password são obrigatórios"})
		return
	}
	hash, err := bcrypt.GenerateFromPassword([]byte(body.Password), bcrypt.DefaultCost)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "erro ao gerar hash"})
		return
	}
	var u domain.User
	err = h.pool.QueryRow(r.Context(),
		`INSERT INTO users (username, password_hash, nome_completo, nome_atendimento, email, role_id, unidade_id, is_superuser, ativo)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true)
		 RETURNING id, username, nome_completo, nome_atendimento, email, role_id, unidade_id, is_superuser, ativo`,
		body.Username, string(hash), body.NomeCompleto, body.NomeAtendimento, body.Email, body.RoleID, body.UnidadeID, body.IsSuperuser,
	).Scan(&u.ID, &u.Username, &u.NomeCompleto, &u.NomeAtendimento, &u.Email, &u.RoleID, &u.UnidadeID, &u.IsSuperuser, &u.Ativo)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	for _, svID := range body.ServicoIDs {
		_, _ = h.pool.Exec(r.Context(), `INSERT INTO user_servicos (user_id, servico_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, u.ID, svID)
	}
	u.ServicoIDs = body.ServicoIDs
	if actor := middleware.CurrentUser(r); actor != nil {
		_ = h.audit.Log(r.Context(), &actor.ID, actor.Username, "CREATE", "User", strconv.Itoa(u.ID), map[string]string{"username": u.Username})
	}
	writeJSON(w, http.StatusCreated, u)
}

func (h *APIHandler) CrudUpdateUser(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(chi.URLParam(r, "id"))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	var body struct {
		NomeCompleto    string `json:"nome_completo"`
		NomeAtendimento string `json:"nome_atendimento"`
		Email           string `json:"email"`
		RoleID          *int   `json:"role_id"`
		UnidadeID       *int   `json:"unidade_id"`
		Ativo           *bool  `json:"ativo"`
		IsSuperuser     *bool  `json:"is_superuser"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}
	_, err = h.pool.Exec(r.Context(),
		`UPDATE users
		 SET nome_completo = COALESCE(NULLIF($1, ''), nome_completo),
		     nome_atendimento = COALESCE(NULLIF($2, ''), nome_atendimento),
		     email = $3,
		     role_id = $4,
		     unidade_id = $5,
		     ativo = COALESCE($6, ativo),
		     is_superuser = COALESCE($7, is_superuser)
		 WHERE id = $8`,
		body.NomeCompleto, body.NomeAtendimento, body.Email, body.RoleID, body.UnidadeID, body.Ativo, body.IsSuperuser, id,
	)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}
	if actor := middleware.CurrentUser(r); actor != nil {
		_ = h.audit.Log(r.Context(), &actor.ID, actor.Username, "UPDATE", "User", strconv.Itoa(id), body)
	}
	writeJSON(w, http.StatusOK, map[string]any{"id": id, "status": "updated"})
}

func (h *APIHandler) CrudSetUserServicos(w http.ResponseWriter, r *http.Request) {
	id, err := strconv.Atoi(chi.URLParam(r, "id"))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "id inválido"})
		return
	}
	var body struct {
		ServicoIDs []int `json:"servico_ids"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "payload inválido"})
		return
	}
	_, _ = h.pool.Exec(r.Context(), `DELETE FROM user_servicos WHERE user_id = $1`, id)
	for _, svID := range body.ServicoIDs {
		_, _ = h.pool.Exec(r.Context(), `INSERT INTO user_servicos (user_id, servico_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, id, svID)
	}
	if actor := middleware.CurrentUser(r); actor != nil {
		_ = h.audit.Log(r.Context(), &actor.ID, actor.Username, "UPDATE", "UserServicos", strconv.Itoa(id), map[string]any{"servico_ids": body.ServicoIDs})
	}
	writeJSON(w, http.StatusOK, map[string]any{"user_id": id, "servico_ids": body.ServicoIDs})
}
