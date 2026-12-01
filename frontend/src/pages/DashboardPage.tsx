import { useCallback, useEffect, useState } from 'react';
import { BarChart3, Clock, CheckCircle2, Monitor, Ticket, TrendingUp, Users, Wifi, WifiOff } from 'lucide-react';
import { api, type Atendimento, type DashboardStats, type GuicheAtivo } from '../api/client';
import { useQueueRealtime } from '../hooks/useQueueRealtime';

export function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [fila, setFila] = useState<Atendimento[]>([]);
  const [guiches, setGuiches] = useState<GuicheAtivo[]>([]);
  const [error, setError] = useState('');

  const carregar = useCallback(async () => {
    try {
      const [res, mon] = await Promise.all([
        api.dashboardStats(0),
        api.monitorFila(0),
      ]);
      setStats(res);
      setFila(mon.fila);
      setGuiches(mon.guiches);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar estatísticas');
    }
  }, []);

  const { connected } = useQueueRealtime(carregar, 0);

  useEffect(() => {
    carregar();
    const id = setInterval(carregar, 15000);
    return () => clearInterval(id);
  }, [carregar]);

  if (error && !stats) {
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Dashboard Operacional & Monitor em Tempo Real</h2>
          <p className="text-sm text-slate-500">Indicadores, guichês ativos e fila de espera atualizados instantaneamente via WebSocket</p>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border ${
              connected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {connected ? 'Ao Vivo' : 'Reconectando...'}
          </span>
          <button onClick={carregar} className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium hover:bg-slate-50">
            Atualizar
          </button>
        </div>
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

      {/* Monitoramento da Fila & Guichês Ativos em Tempo Real */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Fila de Espera em Tempo Real ({fila.length})</h3>
            <span className="text-xs text-slate-500">Ordenada por prioridade dinâmica + chegada</span>
          </div>
          {fila.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">Nenhuma senha aguardando na fila neste momento.</p>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
              {fila.map((item) => {
                const espera = item.tempo_espera_min ?? 0;
                const pts = item.prioridade_dinamica ?? item.prioridade_peso ?? 0;
                return (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-base font-bold text-slate-900">{item.senha}</span>
                        <span className="text-sm font-medium text-slate-700 truncate">{item.servico_nome}</span>
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: item.prioridade_cor || '#2563EB' }}
                        >
                          {item.prioridade_nome}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">
                        {item.unidade_nome}
                        {item.cliente_nome ? ` • ${item.cliente_nome}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        title="Pontuação dinâmica (peso + envelhecimento)"
                        className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700"
                      >
                        <TrendingUp className="h-3 w-3 text-blue-600" /> {pts} pts
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${
                          espera > 15 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Clock className="h-3 w-3" /> {espera}m
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900 flex items-center gap-2">
              <Monitor className="h-4 w-4 text-blue-600" /> Guichês Ativos Agora ({guiches.length})
            </h3>
          </div>
          {guiches.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">Nenhum atendente com local aberto no momento.</p>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto">
              {guiches.map((g) => (
                <div key={g.sessao_id} className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">
                      {g.tipo_local_nome} {g.numero_local}
                    </div>
                    <div className="text-xs text-slate-600 truncate">
                      {g.atendente_nome} • {g.unidade_nome}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {g.status === 'livre' ? (
                      <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        Livre
                      </span>
                    ) : (
                      <div>
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            g.status === 'em_atendimento'
                              ? 'bg-indigo-100 text-indigo-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {g.status === 'em_atendimento' ? 'Atendendo' : 'Chamando'} {g.senha_atual}
                        </span>
                        {g.servico_atual && <div className="mt-0.5 text-[11px] text-slate-500">{g.servico_atual}</div>}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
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
