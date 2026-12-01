import { useEffect, useState } from 'react';
import { BarChart3, Clock, CheckCircle2, Users, Ticket } from 'lucide-react';
import { api, type DashboardStats } from '../api/client';

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [error, setError] = useState('');

  async function carregar() {
    try {
      const res = await api.dashboardStats(0);
      setStats(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar estatísticas');
    }
  }

  useEffect(() => {
    carregar();
    const id = setInterval(carregar, 10000);
    return () => clearInterval(id);
  }, []);

  if (error) {
    return <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>;
  }

  if (!stats) {
    return <p className="text-sm text-slate-500">Carregando indicadores...</p>;
  }

  const cards = [
    { label: 'Emitidas Hoje', value: stats.total_hoje, icon: Ticket, color: 'text-blue-600 bg-blue-50' },
    { label: 'Aguardando na Fila', value: stats.aguardando, icon: Users, color: 'text-amber-600 bg-amber-50' },
    { label: 'Em Atendimento', value: stats.em_atendimento, icon: BarChart3, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Encerradas', value: stats.encerradas, icon: CheckCircle2, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Espera Média (min)', value: stats.tempo_medio_espera_min.toFixed(1), icon: Clock, color: 'text-slate-700 bg-slate-100' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Dashboard Operacional</h2>
          <p className="text-sm text-slate-500">Indicadores em tempo real do dia atual</p>
        </div>
        <button onClick={carregar} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50">
          Atualizar
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div key={c.label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{c.label}</span>
                <span className={`rounded-lg p-2 ${c.color}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-black text-slate-900">{c.value}</p>
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h3 className="mb-4 font-semibold text-slate-900">Distribuição por Serviço (Hoje)</h3>
        {stats.por_servico.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum atendimento registrado hoje.</p>
        ) : (
          <div className="space-y-3">
            {stats.por_servico.map((s) => (
              <div key={s.sigla} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
                <div className="flex items-center gap-3">
                  <span className="rounded-md bg-blue-100 px-2 py-0.5 font-mono text-xs font-bold text-blue-700">{s.sigla}</span>
                  <span className="text-sm font-medium text-slate-800">{s.servico_nome}</span>
                </div>
                <span className="text-sm font-bold text-slate-900">{s.total}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
