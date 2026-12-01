import { useEffect, useState } from 'react';
import { Printer, Search, Ticket, UserCheck, X } from 'lucide-react';
import { api, type Atendimento, type Catalogos } from '../api/client';
import { TicketReceipt, type PrintConfig } from '../components/TicketReceipt';

interface ClienteResumo {
  id: number;
  nome: string;
  tipo_documento: string;
  documento: string;
}

export function TriagemPage() {
  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const [unidadeId, setUnidadeId] = useState<number>(1);
  const [prioridadeId, setPrioridadeId] = useState<number>(1);

  // Busca / seleção de cliente na triagem
  const [buscaCliente, setBuscaCliente] = useState('');
  const [resultadosCliente, setResultadosCliente] = useState<ClienteResumo[]>([]);
  const [clienteSelecionado, setClienteSelecionado] = useState<ClienteResumo | null>(null);

  const [lastTicket, setLastTicket] = useState<Atendimento | null>(null);
  const [printConfig, setPrintConfig] = useState<PrintConfig | undefined>(undefined);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.catalogos().then((c) => {
      setCatalogos(c);
      if (c.unidades.length > 0) setUnidadeId(c.unidades[0].id);
      if (c.prioridades.length > 0) {
        const normal = c.prioridades.find((p) => p.peso === 0) || c.prioridades[0];
        setPrioridadeId(normal.id);
      }
    }).catch((err) => setError(err.message));
  }, []);

  async function pesquisarCliente(q: string) {
    setBuscaCliente(q);
    if (q.trim().length < 2) {
      setResultadosCliente([]);
      return;
    }
    try {
      const res = await api.clientes.list(q);
      setResultadosCliente(res.items.slice(0, 5));
    } catch {
      setResultadosCliente([]);
    }
  }

  async function emitir(servicoId: number) {
    setLoading(true);
    setError('');
    try {
      const ticket = await api.emitirSenha(unidadeId, servicoId, prioridadeId, clienteSelecionado?.id);
      setLastTicket(ticket);
      const cupom = await api.triagemCupom(ticket.id);
      setPrintConfig(cupom.config);
      setClienteSelecionado(null);
      setBuscaCliente('');
      setResultadosCliente([]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao emitir senha');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Triagem / Emissão de Senhas</h2>
            <p className="text-sm text-slate-500">Vincule um cidadão (opcional), selecione a prioridade e o serviço</p>
          </div>
          {catalogos && (
            <select
              value={unidadeId}
              onChange={(e) => setUnidadeId(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium"
            >
              {catalogos.unidades.map((u) => (
                <option key={u.id} value={u.id}>{u.nome}</option>
              ))}
            </select>
          )}
        </div>

        {error && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
        )}

        {/* Vínculo de Cliente */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
            Identificar Cidadão / Cliente (Opcional)
          </label>
          {clienteSelecionado ? (
            <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm text-blue-900">
                <UserCheck className="h-4 w-4 text-blue-600" />
                <span className="font-semibold">{clienteSelecionado.nome}</span>
                <span className="text-xs text-blue-700">({clienteSelecionado.tipo_documento}: {clienteSelecionado.documento})</span>
              </div>
              <button onClick={() => setClienteSelecionado(null)} className="text-blue-700 hover:text-blue-900">
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="relative">
              <div className="flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={buscaCliente}
                  onChange={(e) => pesquisarCliente(e.target.value)}
                  placeholder="Digite nome ou CPF do cidadão..."
                  className="w-full text-sm focus:outline-none"
                />
              </div>
              {resultadosCliente.length > 0 && (
                <div className="mt-1 rounded-xl border border-slate-200 bg-white shadow-md divide-y divide-slate-100">
                  {resultadosCliente.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setClienteSelecionado(c);
                        setResultadosCliente([]);
                      }}
                      className="flex w-full items-center justify-between px-4 py-2 text-left text-sm hover:bg-slate-50"
                    >
                      <span className="font-medium text-slate-900">{c.nome}</span>
                      <span className="text-xs text-slate-500">{c.tipo_documento}: {c.documento}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-3">
          {catalogos?.prioridades.map((p) => (
            <button
              key={p.id}
              onClick={() => setPrioridadeId(p.id)}
              className={`rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                prioridadeId === p.id
                  ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {p.nome}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {catalogos?.servicos.map((sv) => (
            <button
              key={sv.id}
              disabled={loading}
              onClick={() => emitir(sv.id)}
              className="flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:border-blue-400 hover:shadow-md disabled:opacity-50"
            >
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 font-bold">
                {sv.sigla}
              </div>
              <div>
                <h3 className="font-semibold text-slate-900">{sv.nome}</h3>
                <p className="mt-1 text-xs text-slate-500">{sv.descricao}</p>
              </div>
            </button>
          ))}
        </div>
      </div>

      {lastTicket && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 space-y-4 print:border-0 print:bg-white print:p-0">
          <div className="no-print flex items-center justify-between">
            <div className="flex items-center gap-2 text-emerald-800">
              <Ticket className="h-5 w-5" />
              <span className="text-sm font-semibold">Pré-visualização do Cupom Térmico</span>
            </div>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Printer className="h-4 w-4" /> Imprimir Senha
            </button>
          </div>
          <TicketReceipt ticket={lastTicket} config={printConfig} />
        </div>
      )}
    </div>
  );
}
