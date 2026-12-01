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
  role_nome?: string;
  unidade_id?: number;
  is_superuser: boolean;
  ultimo_numero_local: string;
  permissions?: ModulePermission[];
}

export interface Unidade {
  id: number;
  nome: string;
  codigo: string;
}

export interface Servico {
  id: number;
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
  servico_id: number;
  servico_nome?: string;
  prioridade_nome?: string;
  prioridade_peso?: number;
  prioridade_cor?: string;
  atendente_nome?: string;
  tipo_local_nome?: string;
  numero_local: string;
  senha: string;
  codigo_verificador: string;
  status: string;
  data_chegada: string;
  data_chamada?: string;
}

export interface PainelEvent {
  type: 'chamada' | 'snapshot';
  current?: Atendimento;
  history?: Atendimento[];
}

export interface Catalogos {
  unidades: Unidade[];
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
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || `Erro HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  login: (username: string, password: string) =>
    request<{ token: string; user: User }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  me: () => request<User>('/api/v1/auth/me'),
  catalogos: () => request<Catalogos>('/api/v1/catalogos'),
  emitirSenha: (unidade_id: number, servico_id: number, prioridade_id: number) =>
    request<Atendimento>('/api/v1/triagem/emitir', {
      method: 'POST',
      body: JSON.stringify({ unidade_id, servico_id, prioridade_id }),
    }),
  filaEspera: (unidade_id?: number) =>
    request<{ items: Atendimento[] }>(`/api/v1/atendimento/fila${unidade_id ? `?unidade_id=${unidade_id}` : ''}`),
  chamarProximo: (payload: { unidade_id?: number; tipo_local_id?: number; numero_local?: string }) =>
    request<Atendimento & { empty?: boolean; message?: string }>('/api/v1/atendimento/chamar-proximo', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  atualizarStatus: (id: number, status: string) =>
    request<Atendimento>(`/api/v1/atendimento/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  painelSnapshot: (unidade_id = 0) =>
    request<PainelEvent>(`/api/v1/painel/snapshot?unidade_id=${unidade_id}`),
};
