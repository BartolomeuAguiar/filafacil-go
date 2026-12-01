import { useEffect, useState } from 'react';
import { Download, Search } from 'lucide-react';
import { api } from '../api/client';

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
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Relatórios de Atendimento</h2>
          <p className="text-sm text-slate-500">Consulte o histórico e exporte para CSV</p>
        </div>
        <button
          onClick={() => api.relatorios.downloadCSV(dataIni, dataFim)}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
        >
          <Download className="h-4 w-4" /> Exportar CSV
        </button>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Data Início</label>
          <input type="date" value={dataIni} onChange={(e) => setDataIni(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Data Fim</label>
          <input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Status</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
            <option value="">Todos</option>
            <option value="emitida">Emitida</option>
            <option value="chamada">Chamada</option>
            <option value="em_atendimento">Em Atendimento</option>
            <option value="encerrada">Encerrada</option>
            <option value="nao_compareceu">Não Compareceu</option>
          </select>
        </div>
        <button onClick={buscar} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
          <Search className="h-4 w-4" /> Filtrar
        </button>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Senha</th>
              <th className="px-4 py-3">Serviço</th>
              <th className="px-4 py-3">Prioridade</th>
              <th className="px-4 py-3">Atendente</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Chegada</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-slate-500">Nenhum registro encontrado.</td></tr>
            ) : items.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-3 font-mono font-bold">{r.senha}</td>
                <td className="px-4 py-3">{r.servico}</td>
                <td className="px-4 py-3">{r.prioridade}</td>
                <td className="px-4 py-3">{r.atendente}</td>
                <td className="px-4 py-3"><span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium">{r.status}</span></td>
                <td className="px-4 py-3 text-xs text-slate-500">{new Date(r.data_chegada).toLocaleString('pt-BR')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
