package domain

import "time"

type TicketStatus string

const (
	StatusEmitida        TicketStatus = "emitida"
	StatusChamada        TicketStatus = "chamada"
	StatusEmAtendimento  TicketStatus = "em_atendimento"
	StatusEncerrada      TicketStatus = "encerrada"
	StatusNaoCompareceu  TicketStatus = "nao_compareceu"
	StatusCancelada      TicketStatus = "cancelada"
)

type Role struct {
	ID        int    `json:"id"`
	Nome      string `json:"nome"`
	Descricao string `json:"descricao"`
}

type ModulePermission struct {
	Modulo         string `json:"modulo"`
	PodeVisualizar bool   `json:"pode_visualizar"`
	PodeCriar      bool   `json:"pode_criar"`
	PodeEditar     bool   `json:"pode_editar"`
	PodeExcluir    bool   `json:"pode_excluir"`
}

type User struct {
	ID                int                `json:"id"`
	Username          string             `json:"username"`
	PasswordHash      string             `json:"-"`
	NomeCompleto      string             `json:"nome_completo"`
	NomeAtendimento   string             `json:"nome_atendimento"`
	Email             string             `json:"email"`
	RoleID            *int               `json:"role_id"`
	RoleNome          string             `json:"role_nome,omitempty"`
	UnidadeID         *int               `json:"unidade_id"`
	UnidadeNome       string             `json:"unidade_nome,omitempty"`
	IsSuperuser       bool               `json:"is_superuser"`
	Ativo             bool               `json:"ativo"`
	UltimoNumeroLocal string             `json:"ultimo_numero_local"`
	ServicoIDs        []int              `json:"servico_ids,omitempty"`
	Permissions       []ModulePermission `json:"permissions,omitempty"`
}

type SessaoAtendimento struct {
	ID            int64     `json:"id"`
	UnidadeID     int       `json:"unidade_id"`
	UserID        int       `json:"user_id"`
	TipoLocalID   int       `json:"tipo_local_id"`
	TipoLocalNome string    `json:"tipo_local_nome,omitempty"`
	NumeroLocal   string    `json:"numero_local"`
	Ativa         bool      `json:"ativa"`
	StartedAt     time.Time `json:"started_at"`
}

type Unidade struct {
	ID     int    `json:"id"`
	Nome   string `json:"nome"`
	Codigo string `json:"codigo"`
	Ativo  bool   `json:"ativo"`
}

type Setor struct {
	ID        int    `json:"id"`
	UnidadeID int    `json:"unidade_id"`
	Nome      string `json:"nome"`
	Ativo     bool   `json:"ativo"`
}

type TipoLocal struct {
	ID   int    `json:"id"`
	Nome string `json:"nome"`
}

type Servico struct {
	ID                int    `json:"id"`
	SetorID           *int   `json:"setor_id"`
	Nome              string `json:"nome"`
	Sigla             string `json:"sigla"`
	Descricao         string `json:"descricao"`
	SLAEsperaMin      int    `json:"sla_espera_min"`
	SLAAtendimentoMin int    `json:"sla_atendimento_min"`
	Ativo             bool   `json:"ativo"`
}

type Prioridade struct {
	ID                  int    `json:"id"`
	Nome                string `json:"nome"`
	Peso                int    `json:"peso"`
	FatorEnvelhecimento int    `json:"fator_envelhecimento"`
	CorHex              string `json:"cor_hex"`
	Ativo               bool   `json:"ativo"`
}

type Atendimento struct {
	ID                 int64        `json:"id"`
	UnidadeID          int          `json:"unidade_id"`
	UnidadeNome        string       `json:"unidade_nome,omitempty"`
	SetorID            *int         `json:"setor_id,omitempty"`
	ServicoID          int          `json:"servico_id"`
	ServicoNome        string       `json:"servico_nome,omitempty"`
	SLAEsperaMin       int          `json:"sla_espera_min,omitempty"`
	SLAAtendimentoMin  int          `json:"sla_atendimento_min,omitempty"`
	PrioridadeID       int          `json:"prioridade_id"`
	PrioridadeNome     string       `json:"prioridade_nome,omitempty"`
	PrioridadePeso     int          `json:"prioridade_peso,omitempty"`
	PrioridadeCor      string       `json:"prioridade_cor,omitempty"`
	ClienteID          *int         `json:"cliente_id,omitempty"`
	ClienteNome        string       `json:"cliente_nome,omitempty"`
	AtendenteID        *int         `json:"atendente_id,omitempty"`
	AtendenteNome      string       `json:"atendente_nome,omitempty"`
	TipoLocalID        *int         `json:"tipo_local_id,omitempty"`
	TipoLocalNome      string       `json:"tipo_local_nome,omitempty"`
	NumeroLocal        string       `json:"numero_local"`
	Sigla              string       `json:"sigla"`
	Numero             int          `json:"numero"`
	Senha              string       `json:"senha"`
	CodigoVerificador  string       `json:"codigo_verificador"`
	Status             TicketStatus `json:"status"`
	DataChegada        time.Time    `json:"data_chegada"`
	DataChamada        *time.Time   `json:"data_chamada,omitempty"`
	DataInicio         *time.Time   `json:"data_inicio,omitempty"`
	DataFim            *time.Time   `json:"data_fim,omitempty"`
	Observacao         string       `json:"observacao"`
	PrioridadeDinamica int          `json:"prioridade_dinamica,omitempty"`
	TempoEsperaMin     int          `json:"tempo_espera_min"`
}

type GuicheAtivo struct {
	SessaoID        int64     `json:"sessao_id"`
	UnidadeID       int       `json:"unidade_id"`
	UnidadeNome     string    `json:"unidade_nome"`
	UserID          int       `json:"user_id"`
	AtendenteNome   string    `json:"atendente_nome"`
	TipoLocalNome   string    `json:"tipo_local_nome"`
	NumeroLocal     string    `json:"numero_local"`
	Status          string    `json:"status"` // "livre", "chamada", "em_atendimento"
	SenhaAtual      string    `json:"senha_atual,omitempty"`
	ServicoAtual    string    `json:"servico_atual,omitempty"`
	MinutosNoStatus int       `json:"minutos_no_status"`
	StartedAt       time.Time `json:"started_at"`
}

type PainelEvent struct {
	Type      string        `json:"type"` // "chamada", "snapshot", "config_updated", "fila_atualizada"
	UnidadeID int           `json:"unidade_id,omitempty"`
	Current   *Atendimento  `json:"current,omitempty"`
	History   []Atendimento `json:"history,omitempty"`
	Config    any           `json:"config,omitempty"`
}

type ServiceStat struct {
	ServicoNome string `json:"servico_nome"`
	Sigla       string `json:"sigla"`
	Total       int    `json:"total"`
}

type HourlyStat struct {
	Hora       int `json:"hora"`
	Emitidas   int `json:"emitidas"`
	Encerradas int `json:"encerradas"`
}

type DashboardStats struct {
	TotalHoje                int           `json:"total_hoje"`
	Aguardando               int           `json:"aguardando"`
	EmAtendimento            int           `json:"em_atendimento"`
	Encerradas               int           `json:"encerradas"`
	NaoCompareceu            int           `json:"nao_compareceu"`
	TempoMedioEsperaMin      float64       `json:"tempo_medio_espera_min"`
	TempoMedioAtendimentoMin float64       `json:"tempo_medio_atendimento_min"`
	TaxaAbandonoPct          float64       `json:"taxa_abandono_pct"`
	SLAPercent               float64       `json:"sla_percent"`
	SenhasAlertaSLA          int           `json:"senhas_alerta_sla"`
	PorServico               []ServiceStat `json:"por_servico"`
	PorHora                  []HourlyStat  `json:"por_hora"`
}

