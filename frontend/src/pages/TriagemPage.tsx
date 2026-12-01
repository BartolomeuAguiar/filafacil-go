import { useEffect, useState } from 'react';
import { Printer, Ticket } from 'lucide-react';
import { api, type Atendimento, type Catalogos } from '../api/client';

export function TriagemPage() {
  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const [unidadeId, setUnidadeId] = useState<number>(1);
  const [prioridadeId, setPrioridadeId] = useState<number>(1);
  const [lastTicket, setLastTicket] = useState<Atendimento | null>(null);
  const [cupomTexto, setCupomTexto] = useState<string>('');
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

  async function emitir(servicoId: number) {
    setLoading(true);
    setError('');
    setCupomTexto('');
    try {
      const ticket = await api.emitirSenha(unidadeId, servicoId, prioridadeId);
      setLastTicket(ticket);
      const cupom = await api.triagemCupom(ticket.id);
      setCupomTexto(cupom.texto);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao emitir senha');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Triagem / Emissão de Senhas</h2>
          <p className="text-sm text-slate-500">Selecione a prioridade e o serviço para emitir a senha</p>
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

      {lastTicket && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Ticket className="h-8 w-8 text-emerald-600" />
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-emerald-700">Última Senha Emitida</p>
                <p className="text-3xl font-black text-slate-900">{lastTicket.senha}</p>
                <p className="text-xs text-slate-600">
                  {lastTicket.servico_nome} • {lastTicket.prioridade_nome} • Cód: <span className="font-mono font-semibold">{lastTicket.codigo_verificador}</span>
                </p>
              </div>
            </div>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Printer className="h-4 w-4" /> Imprimir
            </button>
          </div>
          {cupomTexto && (
            <pre className="rounded-xl border border-emerald-200 bg-white p-4 font-mono text-xs text-slate-800 whitespace-pre-wrap">
              {cupomTexto}
            </pre>
          )}
        </div>
      )}
    </div>
  );
}
