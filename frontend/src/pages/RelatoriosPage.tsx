import { useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { api } from '../api/client';

function statusBadge(status: string) {
  switch (status) {
    case 'encerrada':
      return { label: 'Encerrada', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' };
    case 'em_atendimento':
      return { label: 'Em Atendimento', cls: 'border-blue-200 bg-blue-50 text-blue-700' };
    case 'chamada':
      return { label: 'Chamada', cls: 'border-amber-200 bg-amber-50 text-amber-800' };
    case 'nao_compareceu':
      return { label: 'Não Compareceu', cls: 'border-rose-200 bg-rose-50 text-rose-700' };
    case 'emitida':
      return { label: 'Emitida', cls: 'border-slate-200 bg-slate-100 text-slate-700' };
    default:
      return { label: status.replace('_', ' '), cls: 'border-slate-200 bg-slate-100 text-slate-600' };
  }
}

export function RelatoriosPage() {
  const today = new Date().toISOString().slice(0, 10);
  const [dataIni, setDataIni] = useState(today);
  const [dataFim, setDataFim] = useState(today);
  const [status, setStatus] = useState('');
  const [items, setItems] = useState<{ id: number; senha: string; servico: string; prioridade: string; unidade: string; atendente: string; status: string; data_chegada: string }[]>([]);

  async function buscar() {
    const res = await api.relatorios.atendimentos(dataIni, dataFim, status);
    setItems(res.items);
  }

  useEffect(() => {
    buscar().catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Relatórios de Atendimento</h1>
          <p className="mt-1 text-sm text-slate-500">Consulte o histórico detalhado por período e exporte para CSV</p>
        </div>
        <button
          onClick={() => api.relatorios.downloadCSV(dataIni, dataFim)}
          className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
        >
          <Download className="h-4 w-4" /> Exportar CSV
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Data Início</label>
          <input
            type="date"
            value={dataIni}
            onChange={(e) => setDataIni(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Data Fim</label>
          <input
            type="date"
            value={dataFim}
            onChange={(e) => setDataFim(e.target.value)}
            className="rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Status</label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none"
          >
            <option value="">Todos</option>
            <option value="emitida">Emitida</option>
            <option value="chamada">Chamada</option>
            <option value="em_atendimento">Em Atendimento</option>
            <option value="encerrada">Encerrada</option>
            <option value="nao_compareceu">Não Compareceu</option>
          </select>
        </div>
        <button
          onClick={buscar}
          className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800"
        >
          <Search className="h-4 w-4" /> Filtrar
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
            <tr>
              <th className="px-5 py-3.5">Senha</th>
              <th className="px-5 py-3.5">Serviço</th>
              <th className="px-5 py-3.5">Prioridade</th>
              <th className="px-5 py-3.5">Atendente</th>
              <th className="px-5 py-3.5">Status</th>
              <th className="px-5 py-3.5">Chegada</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                  Nenhum registro encontrado para o período selecionado.
                </td>
              </tr>
            ) : (
              items.map((r) => {
                const badge = statusBadge(r.status);
                return (
                  <tr key={r.id} className="transition hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono font-bold text-slate-900">{r.senha}</td>
                    <td className="px-5 py-3.5 font-medium text-slate-800">{r.servico}</td>
                    <td className="px-5 py-3.5 text-slate-600">{r.prioridade}</td>
                    <td className="px-5 py-3.5 text-slate-600">{r.atendente || '—'}</td>
                    <td className="px-5 py-3.5">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}>
                        {badge.label}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(r.data_chegada).toLocaleString('pt-BR')}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
