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

export interface DashboardStats {
  total_hoje: number;
  aguardando: number;
  em_atendimento: number;
  encerradas: number;
  nao_compareceu: number;
  tempo_medio_espera_min: number;
  por_servico: ServiceStat[];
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
  atualizarStatus: (id: number, status: string) =>
    request<Atendimento>(`/api/v1/atendimento/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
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
    createServico: (data: { setor_id?: number; nome: string; sigla: string; descricao: string; ativo: boolean }) =>
      request<Servico>('/api/v1/crud/servicos', { method: 'POST', body: JSON.stringify(data) }),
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
    list: (q = '', action = '') =>
      request<{ items: AuditLogItem[] }>(
        `/api/v1/auditoria?q=${encodeURIComponent(q)}&action=${encodeURIComponent(action)}`,
      ),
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
    list: (q = '') => request<{ items: { id: number; nome: string; tipo_documento: string; documento: string; telefone: string; email: string }[] }>(`/api/v1/clientes?q=${encodeURIComponent(q)}`),
    create: (data: { nome: string; tipo_documento: string; documento: string; telefone: string; email: string }) =>
      request<{ id: number }>('/api/v1/clientes', { method: 'POST', body: JSON.stringify(data) }),
  },

  agendamentos: {
    list: () => request<{ items: { id: number; unidade_nome: string; servico_nome: string; nome_cidadao: string; documento: string; data_agendamento: string; horario: string; codigo_confirmacao: string; status: string; csat_nota?: number }[] }>('/api/v1/agendamentos'),
    criarPublico: (data: { unidade_id: number; servico_id: number; nome_cidadao: string; documento: string; telefone: string; data_agendamento: string; horario: string }) =>
      request<{ id: number; codigo_confirmacao: string }>('/api/v1/agendamentos/publico', { method: 'POST', body: JSON.stringify(data) }),
    checkin: (id: number) => request<{ status: string; ticket: Atendimento }>(`/api/v1/agendamentos/${id}/checkin`, { method: 'POST' }),
  },

  relatorios: {
    atendimentos: (dataInicio: string, dataFim: string, status = '') =>
      request<{ items: { id: number; senha: string; servico: string; prioridade: string; unidade: string; atendente: string; status: string; data_chegada: string }[] }>(
        `/api/v1/relatorios/atendimentos?data_inicio=${dataInicio}&data_fim=${dataFim}&status=${status}`,
      ),
    downloadCSV: async (dataInicio: string, dataFim: string) => {
      const token = getToken();
      const res = await fetch(`/api/v1/relatorios/exportar.csv?data_inicio=${dataInicio}&data_fim=${dataFim}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `relatorio_${dataInicio}_${dataFim}.csv`;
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
