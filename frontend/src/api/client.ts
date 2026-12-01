export interface ModulePermission {
  modulo: string;
  pode_visualizar: boolean;
  pode_criar: boolean;
  pode_editar: boolean;
  pode_excluir: boolean;
}

export interface User {
  id: number;
  username: string;
  nome_completo: string;
  nome_atendimento: string;
  email?: string;
  role_id?: number;
  role_nome?: string;
  unidade_id?: number;
  unidade_nome?: string;
  is_superuser: boolean;
  ativo?: boolean;
  ultimo_numero_local: string;
  servico_ids?: number[];
  permissions?: ModulePermission[];
}

export interface SessaoAtendimento {
  id: number;
  unidade_id: number;
  user_id: number;
  tipo_local_id: number;
  tipo_local_nome: string;
  numero_local: string;
  ativa: boolean;
  started_at: string;
}

export interface Unidade {
  id: number;
  nome: string;
  codigo: string;
}

export interface Servico {
  id: number;
  setor_id?: number;
  nome: string;
  sigla: string;
  descricao: string;
  sla_espera_min?: number;
  sla_atendimento_min?: number;
}

export interface Prioridade {
  id: number;
  nome: string;
  peso: number;
  cor_hex: string;
}

export interface TipoLocal {
  id: number;
  nome: string;
}

export interface Atendimento {
  id: number;
  unidade_id: number;
  unidade_nome?: string;
  setor_id?: number;
  servico_id: number;
  servico_nome?: string;
  sla_espera_min?: number;
  sla_atendimento_min?: number;
  prioridade_nome?: string;
  prioridade_peso?: number;
  prioridade_cor?: string;
  cliente_id?: number;
  cliente_nome?: string;
  atendente_nome?: string;
  tipo_local_nome?: string;
  numero_local: string;
  senha: string;
  codigo_verificador: string;
  status: string;
  data_chegada: string;
  data_chamada?: string;
  data_inicio?: string;
  data_fim?: string;
  observacao?: string;
  prioridade_dinamica?: number;
  tempo_espera_min?: number;
}

export interface GuicheAtivo {
  sessao_id: number;
  unidade_id: number;
  unidade_nome: string;
  user_id: number;
  atendente_nome: string;
  tipo_local_nome: string;
  numero_local: string;
  status: 'livre' | 'chamada' | 'em_atendimento' | string;
  senha_atual?: string;
  servico_atual?: string;
  minutos_no_status?: number;
  started_at: string;
}

export interface PainelEvent {
  type: 'chamada' | 'snapshot' | 'config_updated' | 'fila_atualizada';
  unidade_id?: number;
  current?: Atendimento;
  history?: Atendimento[];
  config?: Record<string, unknown>;
}

export interface PrintConfig {
  auto_imprimir?: boolean;
  modo_conexao?: 'so_client' | 'ip_rede' | 'usb_raw' | 'servidor' | string;
  impressora_padrao_nome?: string;
  ip_impressora?: string;
  porta_impressora?: number;
  largura_papel: string;
  logo_cabecalho?: string;
  cabecalho: string;
  rodape: string;
  label_cidadao?: string;
  exibir_unidade: boolean;
  exibir_data_hora: boolean;
  exibir_qr_code: boolean;
}

export interface Catalogos {
  unidades: Unidade[];
  setores: Setor[];
  servicos: Servico[];
  prioridades: Prioridade[];
  tipos_local: TipoLocal[];
}

const TOKEN_KEY = 'filafacil_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(path, { ...options, headers });
  if (res.status === 401 && !path.includes('/auth/login')) {
    setToken(null);
    window.dispatchEvent(new Event('filafacil:unauthorized'));
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Erro HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export interface ServiceStat {
  servico_nome: string;
  sigla: string;
  total: number;
}

export interface HourlyStat {
  hora: number;
  emitidas: number;
  encerradas: number;
}

export interface DashboardStats {
  total_hoje: number;
  aguardando: number;
  em_atendimento: number;
  encerradas: number;
  nao_compareceu: number;
  tempo_medio_espera_min: number;
  tempo_medio_atendimento_min: number;
  taxa_abandono_pct: number;
  sla_percent: number;
  senhas_alerta_sla: number;
  por_servico: ServiceStat[];
  por_hora: HourlyStat[];
}

export interface ReportFilterParams {
  data_inicio: string;
  data_fim: string;
  unidade_id?: number;
  setor_id?: number;
  servico_id?: number;
  atendente_id?: number;
  prioridade_id?: number;
  status?: string;
  q?: string;
  page?: number;
  limit?: number;
}

export interface RelatorioResumoResp {
  total_emitidas: number;
  encerradas: number;
  nao_compareceu: number;
  canceladas: number;
  em_aberto: number;
  taxa_conclusao_pct: number;
  taxa_abandono_pct: number;
  sla_percent: number;
  tme_medio_min: number;
  tme_p50_min: number;
  tme_p90_min: number;
  tme_max_min: number;
  tma_medio_min: number;
  tmt_medio_min: number;
  total_transferencias: number;
  total_reclassificacoes: number;
  total_fura_filas: number;
  total_desfeitos: number;
  serie_diaria: {
    data: string;
    emitidas: number;
    encerradas: number;
    nao_compareceu: number;
    tme_medio_min: number;
  }[];
  por_prioridade: {
    prioridade_nome: string;
    cor_hex: string;
    total: number;
    tme_medio_min: number;
    sla_percent: number;
  }[];
}

export interface UnidadeAnaliticaRow {
  unidade_id: number;
  unidade_nome: string;
  codigo: string;
  total: number;
  encerradas: number;
  nao_compareceu: number;
  taxa_conclusao_pct: number;
  taxa_abandono_pct: number;
  tme_medio_min: number;
  tme_p90_min: number;
  tma_medio_min: number;
  sla_percent: number;
  atendentes_ativos: number;
}

export interface AtendenteAnaliticoRow {
  atendente_id: number;
  atendente_nome: string;
  username: string;
  unidade_nome: string;
  total_chamadas: number;
  encerradas: number;
  nao_compareceu: number;
  tme_medio_min: number;
  tma_medio_min: number;
  tempo_atendimento_total_min: number;
  tempo_logado_min: number;
  taxa_ocupacao_pct: number;
  transferencias: number;
  fura_filas: number;
}

export interface ServicoAnaliticoRow {
  servico_id: number;
  servico_nome: string;
  sigla: string;
  setor_nome: string;
  sla_espera_min: number;
  sla_atendimento_min: number;
  total: number;
  encerradas: number;
  nao_compareceu: number;
  taxa_abandono_pct: number;
  tme_medio_min: number;
  tme_max_min: number;
  tma_medio_min: number;
  sla_percent: number;
}

export interface HorariosPicoResp {
  celulas: { dia_semana: number; hora: number; total: number; tme_medio_min: number }[];
  por_hora: { hora: number; total: number; encerradas: number; tme_medio_min: number }[];
  pico_dia: number;
  pico_hora: number;
  pico_volume: number;
}

export interface RelatorioDetalhadoRow {
  id: number;
  senha: string;
  unidade: string;
  setor: string;
  servico: string;
  prioridade: string;
  cliente: string;
  documento: string;
  atendente: string;
  local: string;
  status: string;
  data_chegada: string;
  data_chamada?: string;
  data_inicio?: string;
  data_fim?: string;
  espera_min?: number;
  atendimento_min?: number;
  permanencia_min?: number;
  sla_atingido?: boolean;
  observacao: string;
}

function buildReportQuery(f: ReportFilterParams, extra?: Record<string, string>): string {
  const qs = new URLSearchParams();
  qs.set('data_inicio', f.data_inicio);
  qs.set('data_fim', f.data_fim);
  if (f.unidade_id) qs.set('unidade_id', String(f.unidade_id));
  if (f.setor_id) qs.set('setor_id', String(f.setor_id));
  if (f.servico_id) qs.set('servico_id', String(f.servico_id));
  if (f.atendente_id) qs.set('atendente_id', String(f.atendente_id));
  if (f.prioridade_id) qs.set('prioridade_id', String(f.prioridade_id));
  if (f.status) qs.set('status', f.status);
  if (f.q) qs.set('q', f.q);
  if (f.page) qs.set('page', String(f.page));
  if (f.limit) qs.set('limit', String(f.limit));
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      if (v) qs.set(k, v);
    }
  }
  return qs.toString();
}

export interface Setor {
  id: number;
  unidade_id: number;
  nome: string;
  ativo: boolean;
}

export interface Role {
  id: number;
  nome: string;
  descricao: string;
}

export interface AuditLogItem {
  id: number;
  user_id?: number;
  username: string;
  action: string;
  model_name: string;
  object_id: string;
  payload: unknown;
  hash_integridade: string;
  created_at: string;
}

export const api = {
  login: (username: string, password: string, method: 'local' | 'ad' = 'local') =>
    request<{ token: string; user: User }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password, method }),
    }),
  me: () => request<User>('/api/v1/auth/me'),
  versao: () => request<{ version: { version: string; codename: string; release_date: string }; changelog: { version: string; date: string; title: string; changes: string[] }[] }>('/api/v1/versao'),
  dashboardStats: (unidade_id = 0) =>
    request<DashboardStats>(`/api/v1/dashboard/stats?unidade_id=${unidade_id}`),
  monitorFila: (unidade_id = 0) =>
    request<{ fila: Atendimento[]; guiches: GuicheAtivo[] }>(`/api/v1/monitor/fila?unidade_id=${unidade_id}`),
  catalogos: () => request<Catalogos>('/api/v1/catalogos'),
  emitirSenha: (unidade_id: number, servico_id: number, prioridade_id: number, cliente_id?: number) =>
    request<Atendimento>('/api/v1/triagem/emitir', {
      method: 'POST',
      body: JSON.stringify({ unidade_id, servico_id, prioridade_id, cliente_id }),
    }),
  triagemCupom: (id: number) =>
    request<{
      ticket: Atendimento;
      config: PrintConfig;
      texto: string;
      escpos_base64: string;
    }>(`/api/v1/triagem/${id}/cupom`),
  triagemImprimir: (id: number) =>
    request<{ status: string; modo: string; message: string; impressora?: string }>(`/api/v1/triagem/${id}/imprimir`, {
      method: 'POST',
    }),
  impressora: {
    listar: () =>
      request<{ status: string; metodo: string; count: number; impressoras: string[] }>('/api/v1/impressora/listar'),
    testar: (override?: Partial<PrintConfig>) =>
      request<{ status: string; modo: string; message: string; impressora?: string }>('/api/v1/impressora/testar', {
        method: 'POST',
        body: JSON.stringify(override || {}),
      }),
  },
  sessao: {
    get: () => request<{ session: SessaoAtendimento | null; active_ticket: Atendimento | null }>('/api/v1/atendimento/sessao'),
    start: (unidade_id: number, tipo_local_id: number, numero_local: string) =>
      request<{ session: SessaoAtendimento }>('/api/v1/atendimento/sessao', {
        method: 'POST',
        body: JSON.stringify({ unidade_id, tipo_local_id, numero_local }),
      }),
    end: () => request<{ status: string }>('/api/v1/atendimento/sessao', { method: 'DELETE' }),
  },
  atendimentoAtual: () => request<{ ticket: Atendimento | null }>('/api/v1/atendimento/atual'),
  filaEspera: (unidade_id?: number) =>
    request<{ items: Atendimento[] }>(`/api/v1/atendimento/fila${unidade_id ? `?unidade_id=${unidade_id}` : ''}`),
  historicoOperador: () =>
    request<{ items: Atendimento[] }>('/api/v1/atendimento/historico'),
  chamarProximo: (payload: { unidade_id?: number; tipo_local_id?: number; numero_local?: string }) =>
    request<Atendimento & { empty?: boolean; message?: string }>('/api/v1/atendimento/chamar-proximo', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  chamarEspecifico: (id: number, payload: { tipo_local_id?: number; numero_local?: string; justificativa?: string }) =>
    request<Atendimento>(`/api/v1/atendimento/${id}/chamar`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  transferir: (id: number, servico_id: number, prioridade_id = 0) =>
    request<Atendimento>(`/api/v1/atendimento/${id}/transferir`, {
      method: 'POST',
      body: JSON.stringify({ servico_id, prioridade_id }),
    }),
  desfazer: (id: number) =>
    request<Atendimento>(`/api/v1/atendimento/${id}/desfazer`, { method: 'POST' }),
  atualizarStatus: (id: number, status: string, observacao?: string) =>
    request<Atendimento>(`/api/v1/atendimento/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(observacao !== undefined ? { status, observacao } : { status }),
    }),
  salvarObservacao: (id: number, observacao: string) =>
    request<Atendimento>(`/api/v1/atendimento/${id}/observacao`, {
      method: 'PATCH',
      body: JSON.stringify({ observacao }),
    }),
  minhasMetricas: () =>
    request<{ encerradas_hoje: number; nao_compareceu_hoje: number; tma_medio_min: number }>(
      '/api/v1/atendimento/minhas-metricas',
    ),
  painelSnapshot: (unidade_id = 0, setor_id = 0) =>
    request<PainelEvent>(`/api/v1/painel/snapshot?unidade_id=${unidade_id}&setor_id=${setor_id}`),

  crud: {
    listUnidades: () => request<{ items: (Unidade & { ativo: boolean })[] }>('/api/v1/crud/unidades'),
    createUnidade: (data: { nome: string; codigo: string; ativo: boolean }) =>
      request<Unidade>('/api/v1/crud/unidades', { method: 'POST', body: JSON.stringify(data) }),
    deleteUnidade: (id: number) => request<{ status: string }>(`/api/v1/crud/unidades/${id}`, { method: 'DELETE' }),

    listSetores: () => request<{ items: Setor[] }>('/api/v1/crud/setores'),
    createSetor: (data: { unidade_id: number; nome: string; ativo: boolean }) =>
      request<Setor>('/api/v1/crud/setores', { method: 'POST', body: JSON.stringify(data) }),
    deleteSetor: (id: number) => request<{ status: string }>(`/api/v1/crud/setores/${id}`, { method: 'DELETE' }),

    listServicos: () => request<{ items: (Servico & { setor_id?: number; ativo: boolean })[] }>('/api/v1/crud/servicos'),
    createServico: (data: { setor_id?: number; nome: string; sigla: string; descricao: string; sla_espera_min?: number; sla_atendimento_min?: number; ativo: boolean }) =>
      request<Servico>('/api/v1/crud/servicos', { method: 'POST', body: JSON.stringify(data) }),
    updateServico: (id: number, data: { setor_id?: number; nome?: string; sigla?: string; descricao?: string; sla_espera_min?: number; sla_atendimento_min?: number; ativo?: boolean }) =>
      request<Servico>(`/api/v1/crud/servicos/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    deleteServico: (id: number) => request<{ status: string }>(`/api/v1/crud/servicos/${id}`, { method: 'DELETE' }),

    listPrioridades: () => request<{ items: (Prioridade & { fator_envelhecimento: number; ativo: boolean })[] }>('/api/v1/crud/prioridades'),
    createPrioridade: (data: { nome: string; peso: number; fator_envelhecimento: number; cor_hex: string; ativo: boolean }) =>
      request<Prioridade>('/api/v1/crud/prioridades', { method: 'POST', body: JSON.stringify(data) }),
    deletePrioridade: (id: number) => request<{ status: string }>(`/api/v1/crud/prioridades/${id}`, { method: 'DELETE' }),

    listTiposLocal: () => request<{ items: TipoLocal[] }>('/api/v1/crud/tipos-local'),
    createTipoLocal: (data: { nome: string }) =>
      request<TipoLocal>('/api/v1/crud/tipos-local', { method: 'POST', body: JSON.stringify(data) }),
    deleteTipoLocal: (id: number) => request<{ status: string }>(`/api/v1/crud/tipos-local/${id}`, { method: 'DELETE' }),

    listRoles: () => request<{ items: Role[] }>('/api/v1/crud/roles'),
    createRole: (data: { nome: string; descricao: string }) =>
      request<Role>('/api/v1/crud/roles', { method: 'POST', body: JSON.stringify(data) }),
    getRolePermissions: (roleId: number) =>
      request<{ role_id: number; permissions: ModulePermission[] }>(`/api/v1/crud/roles/${roleId}/permissions`),
    saveRolePermissions: (roleId: number, permissions: ModulePermission[]) =>
      request<{ role_id: number; status: string }>(`/api/v1/crud/roles/${roleId}/permissions`, {
        method: 'PUT',
        body: JSON.stringify({ permissions }),
      }),
    listUsers: () => request<{ items: User[] }>('/api/v1/crud/usuarios'),
    createUser: (data: { username: string; password: string; nome_completo: string; nome_atendimento: string; email: string; role_id?: number; unidade_id?: number; is_superuser: boolean; servico_ids?: number[] }) =>
      request<User>('/api/v1/crud/usuarios', { method: 'POST', body: JSON.stringify(data) }),
    updateUser: (userId: number, data: { nome_completo?: string; nome_atendimento?: string; email?: string; role_id?: number; unidade_id?: number; ativo?: boolean; is_superuser?: boolean }) =>
      request<{ id: number; status: string }>(`/api/v1/crud/usuarios/${userId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      }),
    setUserServicos: (userId: number, servico_ids: number[]) =>
      request<{ user_id: number; servico_ids: number[] }>(`/api/v1/crud/usuarios/${userId}/servicos`, {
        method: 'PUT',
        body: JSON.stringify({ servico_ids }),
      }),
  },

  totemEmitir: (unidade_id: number, servico_id: number, prioridade_id: number) =>
    request<{ ticket: Atendimento; config: PrintConfig; print_message?: string }>('/api/v1/totem/emitir', {
      method: 'POST',
      body: JSON.stringify({ unidade_id, servico_id, prioridade_id }),
    }),

  reclassificar: (id: number, servico_id: number, prioridade_id: number) =>
    request<Atendimento>(`/api/v1/atendimento/${id}/reclassificar`, {
      method: 'PATCH',
      body: JSON.stringify({ servico_id, prioridade_id }),
    }),

  auditoria: {
    list: (q = '', action = '', dataInicio = '', dataFim = '') =>
      request<{ items: AuditLogItem[] }>(
        `/api/v1/auditoria?q=${encodeURIComponent(q)}&action=${encodeURIComponent(action)}&data_inicio=${encodeURIComponent(dataInicio)}&data_fim=${encodeURIComponent(dataFim)}`,
      ),
    downloadCSV: async (q = '', action = '', dataInicio = '', dataFim = '') => {
      const token = getToken();
      const res = await fetch(
        `/api/v1/auditoria/exportar.csv?q=${encodeURIComponent(q)}&action=${encodeURIComponent(action)}&data_inicio=${encodeURIComponent(dataInicio)}&data_fim=${encodeURIComponent(dataFim)}`,
        { headers: token ? { Authorization: `Bearer ${token}` } : {} },
      );
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `auditoria_lgpd_${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    },
  },

  sistema: {
    zerarSenhasHoje: () =>
      request<{ status: string; removidos: number; message: string }>('/api/v1/sistema/zerar-senhas-hoje', {
        method: 'POST',
      }),
    zerarSenhasTudo: () =>
      request<{ status: string; removidos: number; message: string }>('/api/v1/sistema/zerar-senhas-tudo', {
        method: 'POST',
      }),
  },

  clientes: {
    list: (q = '') =>
      request<{ items: { id: number; nome: string; tipo_documento: string; documento: string; telefone: string; email: string }[] }>(
        `/api/v1/clientes?q=${encodeURIComponent(q)}`,
      ),
    create: (data: { nome: string; tipo_documento: string; documento: string; telefone: string; email: string }) =>
      request<{ id: number }>('/api/v1/clientes', { method: 'POST', body: JSON.stringify(data) }),
    update: (id: number, data: { nome: string; tipo_documento: string; documento: string; telefone: string; email: string }) =>
      request<{ id: number; status: string }>(`/api/v1/clientes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
    historico: (id: number, limit = 50) =>
      request<{
        cliente: { id: number; nome: string; tipo_documento: string; documento: string; telefone: string; email: string; created_at: string };
        resumo: {
          total_visitas: number;
          encerradas: number;
          nao_compareceu: number;
          tme_medio_min: number;
          tma_medio_min: number;
          ultimo_atendimento?: string;
        };
        items: {
          id: number;
          senha: string;
          unidade: string;
          servico: string;
          prioridade: string;
          atendente: string;
          local: string;
          status: string;
          data_chegada: string;
          data_fim?: string;
          espera_min?: number;
          atendimento_min?: number;
          observacao: string;
        }[];
      }>(`/api/v1/clientes/${id}/historico?limit=${limit}`),
    downloadHistoricoCSV: async (id: number) => {
      const token = getToken();
      const res = await fetch(`/api/v1/clientes/${id}/historico.csv`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `historico_cliente_${id}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    },
  },

  agendamentos: {
    list: () => request<{ items: { id: number; unidade_nome: string; servico_nome: string; nome_cidadao: string; documento: string; data_agendamento: string; horario: string; codigo_confirmacao: string; status: string; csat_nota?: number }[] }>('/api/v1/agendamentos'),
    criarPublico: (data: { unidade_id: number; servico_id: number; nome_cidadao: string; documento: string; telefone: string; data_agendamento: string; horario: string }) =>
      request<{ id: number; codigo_confirmacao: string }>('/api/v1/agendamentos/publico', { method: 'POST', body: JSON.stringify(data) }),
    checkin: (id: number) => request<{ status: string; ticket: Atendimento }>(`/api/v1/agendamentos/${id}/checkin`, { method: 'POST' }),
  },

  relatorios: {
    opcoes: () => request<{ atendentes: { id: number; nome: string; username: string }[] }>('/api/v1/relatorios/opcoes'),
    resumo: (f: ReportFilterParams) =>
      request<RelatorioResumoResp>(`/api/v1/relatorios/resumo?${buildReportQuery(f)}`),
    porUnidade: (f: ReportFilterParams) =>
      request<{ items: UnidadeAnaliticaRow[] }>(`/api/v1/relatorios/por-unidade?${buildReportQuery(f)}`),
    porAtendente: (f: ReportFilterParams) =>
      request<{ items: AtendenteAnaliticoRow[] }>(`/api/v1/relatorios/por-atendente?${buildReportQuery(f)}`),
    porServico: (f: ReportFilterParams) =>
      request<{ items: ServicoAnaliticoRow[] }>(`/api/v1/relatorios/por-servico?${buildReportQuery(f)}`),
    horariosPico: (f: ReportFilterParams) =>
      request<HorariosPicoResp>(`/api/v1/relatorios/horarios-pico?${buildReportQuery(f)}`),
    atendimentos: (f: ReportFilterParams) =>
      request<{ items: RelatorioDetalhadoRow[]; total: number; page: number; limit: number }>(
        `/api/v1/relatorios/atendimentos?${buildReportQuery(f)}`,
      ),
    downloadCSV: async (f: ReportFilterParams, tipo: 'detalhado' | 'unidades' | 'atendentes' | 'servicos' = 'detalhado') => {
      const token = getToken();
      const res = await fetch(`/api/v1/relatorios/exportar.csv?${buildReportQuery(f, { tipo })}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `relatorio_${tipo}_${f.data_inicio}_${f.data_fim}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    },
  },

  configuracoes: {
    getAll: () => request<Record<string, Record<string, unknown>>>('/api/v1/configuracoes'),
    update: (chave: string, valor: Record<string, unknown>) =>
      request<{ status: string }>(`/api/v1/configuracoes/${chave}`, { method: 'PUT', body: JSON.stringify(valor) }),
    testarLDAP: (data: { servidor: string; porta?: number; search_dn?: string; search_password?: string; usar_ssl?: boolean }) =>
      request<{ status: string; message: string }>('/api/v1/configuracoes/active-directory/testar', {
        method: 'POST',
        body: JSON.stringify(data),
      }),
  },

  validarSenha: (codigo: string) =>
    request<{ valido: boolean; ticket?: Atendimento }>(`/api/v1/validacao/${encodeURIComponent(codigo)}`),
};
