import { useEffect, useState, type FormEvent } from 'react';
import { Clock, Download, History, Pencil, Save, Search, UserPlus, Users, X } from 'lucide-react';
import { api } from '../api/client';

interface ClienteItem {
  id: number;
  nome: string;
  tipo_documento: string;
  documento: string;
  telefone: string;
  email: string;
}

type HistoricoResp = Awaited<ReturnType<typeof api.clientes.historico>>;

export function ClientesPage() {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<ClienteItem[]>([]);
  const [nome, setNome] = useState('');
  const [documento, setDocumento] = useState('');
  const [telefone, setTelefone] = useState('');
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');

  // Edição rápida
  const [editing, setEditing] = useState<ClienteItem | null>(null);

  // Drawer Histórico 360°
  const [historyData, setHistoryData] = useState<HistoricoResp | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);

  async function carregar(query = q) {
    const res = await api.clientes.list(query);
    setItems(res.items);
  }

  useEffect(() => {
    carregar('').catch(() => {});
  }, []);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setMsg('');
    await api.clientes.create({ nome, tipo_documento: 'CPF', documento, telefone, email });
    setNome('');
    setDocumento('');
    setTelefone('');
    setEmail('');
    setMsg('Cidadão salvo com sucesso.');
    await carregar('');
  }

  async function salvarEdicao(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    await api.clientes.update(editing.id, {
      nome: editing.nome,
      tipo_documento: editing.tipo_documento || 'CPF',
      documento: editing.documento,
      telefone: editing.telefone,
      email: editing.email,
    });
    setEditing(null);
    setMsg('Cadastro atualizado com sucesso.');
    await carregar(q);
  }

  async function abrirHistorico(id: number) {
    setLoadingHistory(true);
    try {
      const data = await api.clientes.historico(id, 50);
      setHistoryData(data);
    } finally {
      setLoadingHistory(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Clientes & Cidadãos (360°)</h1>
        <p className="mt-1 text-sm text-slate-500">
          Cadastro, edição, histórico completo de atendimentos e exportação individual em CSV
        </p>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {msg}
        </div>
      )}

      <form
        onSubmit={salvar}
        className="grid gap-4 sm:grid-cols-12 items-end rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs"
      >
        <div className="sm:col-span-3">
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Nome completo</label>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex: Maria da Silva"
            required
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">CPF / Documento</label>
          <input
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            placeholder="000.000.000-00"
            required
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Telefone</label>
          <input
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            placeholder="(00) 00000-0000"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
          />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">E-mail</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@exemplo.com"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800"
          >
            <UserPlus className="h-4 w-4" /> Salvar
          </button>
        </div>
      </form>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Base de Cidadãos <span className="text-slate-400 font-semibold tabular-nums">({items.length})</span>
          </h2>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && carregar(q)}
                placeholder="Buscar por nome ou documento..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              onClick={() => carregar(q)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Buscar
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-center">
            <Users className="h-8 w-8 text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-600">Nenhum cliente encontrado</p>
            <p className="text-xs text-slate-400 mt-0.5">Cadastre um cidadão acima ou refine os termos da busca.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">{c.nome}</span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                      {c.tipo_documento}: {c.documento}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {c.telefone || 'Sem telefone'}
                    {c.email ? ` • ${c.email}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => abrirHistorico(c.id)}
                    disabled={loadingHistory}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                  >
                    <History className="h-3.5 w-3.5" /> Histórico 360°
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing({ ...c })}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Editar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal de Edição */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]">
          <form onSubmit={salvarEdicao} className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h3 className="font-bold text-slate-900">Editar Cidadão</h3>
              <button type="button" onClick={() => setEditing(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Nome completo</label>
                <input
                  value={editing.nome}
                  onChange={(e) => setEditing({ ...editing, nome: e.target.value })}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">CPF / Documento</label>
                <input
                  value={editing.documento}
                  onChange={(e) => setEditing({ ...editing, documento: e.target.value })}
                  required
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Telefone</label>
                  <input
                    value={editing.telefone}
                    onChange={(e) => setEditing({ ...editing, telefone: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">E-mail</label>
                  <input
                    type="email"
                    value={editing.email}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50 px-6 py-3.5">
              <button type="button" onClick={() => setEditing(null)} className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700">
                Cancelar
              </button>
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800">
                <Save className="h-3.5 w-3.5" /> Salvar Alterações
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Drawer Histórico 360° do Cidadão */}
      {historyData && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/45 backdrop-blur-[2px]">
          <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">{historyData.cliente.nome}</h3>
                <p className="text-xs text-slate-500 font-mono">
                  {historyData.cliente.tipo_documento}: {historyData.cliente.documento}
                  {historyData.cliente.telefone ? ` • ${historyData.cliente.telefone}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => api.clientes.downloadHistoricoCSV(historyData.cliente.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Download className="h-3.5 w-3.5" /> CSV
                </button>
                <button
                  type="button"
                  onClick={() => setHistoryData(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-3 border-b border-slate-100 bg-slate-50/70 px-6 py-4 text-center tabular-nums">
              <div className="rounded-xl bg-white border border-slate-200/80 p-3">
                <span className="text-[11px] font-semibold text-slate-500">Visitas</span>
                <p className="text-xl font-extrabold text-slate-900 mt-0.5">{historyData.resumo.total_visitas}</p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200/80 p-3">
                <span className="text-[11px] font-semibold text-slate-500">Encerrados</span>
                <p className="text-xl font-extrabold text-emerald-700 mt-0.5">{historyData.resumo.encerradas}</p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200/80 p-3">
                <span className="text-[11px] font-semibold text-slate-500">TME Médio</span>
                <p className="text-xl font-extrabold text-slate-900 mt-0.5">{historyData.resumo.tme_medio_min.toFixed(1)}m</p>
              </div>
              <div className="rounded-xl bg-white border border-slate-200/80 p-3">
                <span className="text-[11px] font-semibold text-slate-500">TMA Médio</span>
                <p className="text-xl font-extrabold text-blue-700 mt-0.5">{historyData.resumo.tma_medio_min.toFixed(1)}m</p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-3">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Linha do Tempo de Atendimentos ({historyData.items.length})
              </h4>
              {historyData.items.length === 0 ? (
                <p className="text-sm text-slate-500 py-8 text-center">Nenhum atendimento vinculado a este cidadão ainda.</p>
              ) : (
                historyData.items.map((at) => (
                  <div key={at.id} className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold text-slate-900">{at.senha}</span>
                        <span className="text-xs font-semibold text-slate-700">{at.servico}</span>
                      </div>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {new Date(at.data_chegada).toLocaleString('pt-BR')}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                      <span>{at.unidade}</span>
                      <span>• {at.atendente || '—'} {at.local ? `(${at.local})` : ''}</span>
                      <span className="capitalize font-semibold text-slate-700">• {at.status.replace('_', ' ')}</span>
                      {at.espera_min !== undefined && at.espera_min !== null && (
                        <span className="inline-flex items-center gap-0.5 font-mono">
                          <Clock className="h-3 w-3" /> Esp {at.espera_min.toFixed(1)}m
                        </span>
                      )}
                      {at.atendimento_min !== undefined && at.atendimento_min !== null && (
                        <span className="font-mono">Atend {at.atendimento_min.toFixed(1)}m</span>
                      )}
                    </div>
                    {at.observacao && (
                      <div className="rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2 text-xs text-slate-700">
                        <span className="font-semibold text-blue-900">Observação:</span> {at.observacao}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
