import { useEffect, useState } from 'react';
import { Code2, Search, ShieldCheck, X } from 'lucide-react';
import { api, type AuditLogItem } from '../api/client';

export function AuditoriaPage() {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [busca, setBusca] = useState('');
  const [acao, setAcao] = useState('');
  const [selected, setSelected] = useState<AuditLogItem | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function carregar(q = busca, act = acao) {
    setLoading(true);
    setError('');
    try {
      const res = await api.auditoria.list(q, act);
      setLogs(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar logs de auditoria');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    carregar('', '');
  }, []);

  function actionBadge(act: string) {
    const a = act.toUpperCase();
    if (a.includes('CREATE')) return 'bg-emerald-100 text-emerald-800';
    if (a.includes('DELETE') || a.includes('RESET')) return 'bg-rose-100 text-rose-800';
    if (a.includes('UPDATE') || a.includes('RECLASSIFY')) return 'bg-amber-100 text-amber-800';
    if (a.includes('CALL')) return 'bg-blue-100 text-blue-800';
    return 'bg-slate-100 text-slate-700';
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="h-6 w-6 text-blue-600" /> Logs de Auditoria (LGPD)
        </h2>
        <p className="text-sm text-slate-500">Registro imutável com assinatura criptográfica SHA-256 das ações críticas do sistema</p>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-1 min-w-[220px] items-center gap-2 rounded-lg border border-slate-300 px-3 py-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && carregar()}
            placeholder="Filtrar por usuário, modelo ou ID..."
            className="w-full text-sm focus:outline-none"
          />
        </div>
        <select
          value={acao}
          onChange={(e) => {
            setAcao(e.target.value);
            carregar(busca, e.target.value);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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
        <button
          onClick={() => carregar()}
          disabled={loading}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          Filtrar
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>
      )}

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Data/Hora</th>
              <th className="px-4 py-3">Usuário</th>
              <th className="px-4 py-3">Ação</th>
              <th className="px-4 py-3">Entidade</th>
              <th className="px-4 py-3">Hash SHA-256</th>
              <th className="px-4 py-3 text-right">Detalhes</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {logs.map((log) => (
              <tr key={log.id} className="hover:bg-slate-50/70">
                <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                  {new Date(log.created_at).toLocaleString('pt-BR')}
                </td>
                <td className="px-4 py-3 font-semibold text-slate-900">{log.username || 'Sistema'}</td>
                <td className="px-4 py-3">
                  <span className={`inline-block rounded-full px-2.5 py-0.5 text-[11px] font-bold ${actionBadge(log.action)}`}>
                    {log.action}
                  </span>
                </td>
                <td className="px-4 py-3 text-slate-700">
                  {log.model_name} <span className="font-mono text-xs text-slate-400">#{log.object_id}</span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-emerald-700">
                  {log.hash_integridade.slice(0, 16)}…
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    onClick={() => setSelected(log)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Code2 className="h-3.5 w-3.5" /> Inspecionar
                  </button>
                </td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                  Nenhum registro de auditoria encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <h3 className="font-bold text-slate-900">Auditoria #{selected.id} — {selected.action}</h3>
              <button onClick={() => setSelected(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Hash de Integridade (SHA-256)</label>
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 font-mono text-xs text-emerald-800 break-all select-all">
                  {selected.hash_integridade}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Payload Registrado (JSON)</label>
                <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100">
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
