import { useEffect, useState } from 'react';
import { Code2, Download, Search, ShieldCheck, X } from 'lucide-react';
import { api, type AuditLogItem } from '../api/client';

export function AuditoriaPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [busca, setBusca] = useState('');
  const [acao, setAcao] = useState('');
  const [dataIni, setDataIni] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [selected, setSelected] = useState<AuditLogItem | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function carregar(q = busca, act = acao, ini = dataIni, fim = dataFim) {
    setLoading(true);
    setError('');
    try {
      const res = await api.auditoria.list(q, act, ini, fim);
      setLogs(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar logs de auditoria');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    carregar('', '', '', '');
  }, []);

  function actionBadge(act: string) {
    const a = act.toUpperCase();
    if (a.includes('CREATE')) return 'border-emerald-200 bg-emerald-50 text-emerald-800';
    if (a.includes('DELETE') || a.includes('RESET')) return 'border-rose-200 bg-rose-50 text-rose-800';
    if (a.includes('UPDATE') || a.includes('RECLASSIFY')) return 'border-amber-200 bg-amber-50 text-amber-800';
    if (a.includes('CALL')) return 'border-blue-200 bg-blue-50 text-blue-800';
    return 'border-slate-200 bg-slate-100 text-slate-700';
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 flex items-center gap-2.5">
            <ShieldCheck className="h-6 w-6 text-blue-700" /> Logs de Auditoria (LGPD)
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Registro imutável com assinatura criptográfica SHA-256 das ações críticas do sistema
          </p>
        </div>
        <button
          type="button"
          onClick={() => api.auditoria.downloadCSV(busca, acao, dataIni, dataFim)}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
        >
          <Download className="h-4 w-4" /> Exportar CSV (LGPD)
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs">
        <div className="flex-1 min-w-[200px]">
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">Busca</label>
          <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2 focus-within:border-blue-600 focus-within:bg-white">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && carregar()}
              placeholder="Usuário, modelo ou ID..."
              className="w-full bg-transparent text-sm focus:outline-none"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">Ação</label>
          <select
            value={acao}
            onChange={(e) => {
              setAcao(e.target.value);
              carregar(busca, e.target.value, dataIni, dataFim);
            }}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700"
          >
            <option value="">Todas as ações</option>
            <option value="LOGIN">LOGIN</option>
            <option value="CREATE">CREATE</option>
            <option value="UPDATE">UPDATE</option>
            <option value="CALL">CALL</option>
            <option value="CALL_SPECIFIC">CALL_SPECIFIC (Fura-Fila)</option>
            <option value="RECLASSIFY">RECLASSIFY</option>
            <option value="RESET_TODAY">RESET_TODAY</option>
            <option value="RESET_ALL">RESET_ALL</option>
          </select>
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">De</label>
          <input
            type="date"
            value={dataIni}
            onChange={(e) => setDataIni(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="mb-1 block text-[11px] font-semibold text-slate-500">Até</label>
          <input
            type="date"
            value={dataFim}
            onChange={(e) => setDataFim(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
        <button
          onClick={() => carregar()}
          disabled={loading}
          className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-50"
        >
          Filtrar
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3.5">Data/Hora</th>
              <th className="px-5 py-3.5">Usuário</th>
              <th className="px-5 py-3.5">Ação</th>
              <th className="px-5 py-3.5">Entidade</th>
              <th className="px-5 py-3.5">Hash SHA-256</th>
              <th className="px-5 py-3.5 text-right">Detalhes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((log) => (
              <tr key={log.id} className="transition hover:bg-slate-50/70">
                <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                  {new Date(log.created_at).toLocaleString('pt-BR')}
                </td>
                <td className="px-5 py-3.5 font-semibold text-slate-900">{log.username || 'Sistema'}</td>
                <td className="px-5 py-3.5">
                  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${actionBadge(log.action)}`}>
                    {log.action}
                  </span>
                </td>
                <td className="px-5 py-3.5 text-slate-700">
                  {log.model_name} <span className="font-mono text-xs text-slate-400">#{log.object_id}</span>
                </td>
                <td className="px-5 py-3.5 font-mono text-xs text-emerald-700">
                  {log.hash_integridade.slice(0, 16)}…
                </td>
                <td className="px-5 py-3.5 text-right">
                  <button
                    onClick={() => setSelected(log)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-100"
                  >
                    <Code2 className="h-3.5 w-3.5" /> Inspecionar
                  </button>
                </td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                  Nenhum registro de auditoria encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h3 className="font-bold text-slate-900">Auditoria #{selected.id} — {selected.action}</h3>
              <button
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Hash de Integridade (SHA-256)
                </label>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 font-mono text-xs text-emerald-800 break-all select-all">
                  {selected.hash_integridade}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                  Payload Registrado (JSON)
                </label>
                <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-xs text-slate-100">
                  <code>{JSON.stringify(selected.payload, null, 2)}</code>
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
