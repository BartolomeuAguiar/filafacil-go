import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Clock,
  Monitor,
  RefreshCw,
  Ticket,
  TrendingUp,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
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
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
        {error}
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-8 w-64 rounded-lg bg-slate-200/70" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-28 rounded-2xl border border-slate-200/80 bg-white p-5" />
          ))}
        </div>
      </div>
    );
  }

  const cards = [
    { label: 'Emitidas Hoje', value: stats.total_hoje, icon: Ticket, iconClass: 'text-blue-700 bg-blue-50' },
    { label: 'Aguardando na Fila', value: stats.aguardando, icon: Users, iconClass: 'text-amber-700 bg-amber-50' },
    { label: 'Em Atendimento', value: stats.em_atendimento, icon: Activity, iconClass: 'text-indigo-700 bg-indigo-50' },
    { label: 'Encerradas', value: stats.encerradas, icon: CheckCircle2, iconClass: 'text-emerald-700 bg-emerald-50' },
    { label: 'Espera Média', value: `${stats.tempo_medio_espera_min.toFixed(1)} min`, icon: Clock, iconClass: 'text-slate-700 bg-slate-100' },
  ];

  const maxServicoTotal = Math.max(...stats.por_servico.map((s) => s.total), 1);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Dashboard Operacional</h1>
          <p className="mt-1 text-sm text-slate-500">
            Visão geral de indicadores, fila de espera e guichês ativos em tempo real
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
              connected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {connected ? 'Tempo real ativo' : 'Reconectando...'}
          </span>
          <button
            onClick={carregar}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Atualizar
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs transition hover:border-slate-300/80"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">{c.label}</span>
                <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${c.iconClass}`}>
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">{c.value}</p>
            </div>
          );
        })}
      </div>

      {/* Monitoramento da Fila & Guichês Ativos em Tempo Real */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Fila de Espera <span className="ml-1 text-slate-400 font-semibold tabular-nums">({fila.length})</span>
              </h2>
              <p className="text-xs text-slate-500">Ordenada automaticamente por prioridade dinâmica e ordem de chegada</p>
            </div>
          </div>

          {fila.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-center">
              <Users className="h-8 w-8 text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-600">Fila livre no momento</p>
              <p className="text-xs text-slate-400 mt-0.5">Novas senhas emitidas aparecerão aqui instantaneamente.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto pr-1">
              {fila.map((item, idx) => {
                const espera = item.tempo_espera_min ?? 0;
                const pts = item.prioridade_dinamica ?? item.prioridade_peso ?? 0;
                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 transition hover:bg-slate-50/60 rounded-lg px-2 -mx-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-slate-100 text-[11px] font-bold text-slate-500 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-slate-900">{item.senha}</span>
                          <span className="text-sm font-medium text-slate-700 truncate">{item.servico_nome}</span>
                          <span
                            className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                            style={{ backgroundColor: item.prioridade_cor || '#1D4ED8' }}
                          >
                            {item.prioridade_nome}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5 truncate">
                          {item.unidade_nome}
                          {item.cliente_nome ? ` • ${item.cliente_nome}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        title="Pontuação dinâmica (peso + envelhecimento)"
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums"
                      >
                        <TrendingUp className="h-3 w-3 text-blue-700" /> {pts} pts
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${
                          espera > 15 ? 'bg-rose-50 text-rose-700 border border-rose-200/70' : 'bg-slate-100 text-slate-600'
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
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Monitor className="h-4 w-4 text-blue-700" />
              Guichês Ativos <span className="text-slate-400 font-semibold tabular-nums">({guiches.length})</span>
            </h2>
            <p className="text-xs text-slate-500">Locais abertos e status do atendimento atual</p>
          </div>

          {guiches.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-center">
              <Monitor className="h-8 w-8 text-slate-300 mb-2" />
              <p className="text-sm font-semibold text-slate-600">Nenhum local aberto</p>
              <p className="text-xs text-slate-400 mt-0.5">Os guichês aparecem aqui quando um atendente inicia sessão.</p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
              {guiches.map((g) => (
                <div
                  key={g.sessao_id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 bg-slate-50/70 px-4 py-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900">
                      {g.tipo_local_nome} {g.numero_local}
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {g.atendente_nome} • {g.unidade_nome}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {g.status === 'livre' ? (
                      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        Livre
                      </span>
                    ) : (
                      <div>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold font-mono ${
                            g.status === 'em_atendimento'
                              ? 'bg-indigo-100 text-indigo-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {g.status === 'em_atendimento' ? 'Atendendo' : 'Chamando'} {g.senha_atual}
                        </span>
                        {g.servico_atual && (
                          <div className="mt-1 text-[11px] font-medium text-slate-500">{g.servico_atual}</div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Distribuição por Serviço */}
      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
        <div className="mb-5">
          <h2 className="text-base font-bold text-slate-900">Distribuição por Serviço (Hoje)</h2>
          <p className="text-xs text-slate-500">Volume de senhas emitidas por categoria de atendimento</p>
        </div>

        {stats.por_servico.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">Nenhum atendimento registrado hoje.</p>
        ) : (
          <div className="space-y-3.5">
            {stats.por_servico.map((s) => {
              const pct = Math.round((s.total / maxServicoTotal) * 100);
              return (
                <div key={s.sigla} className="space-y-1.5">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-blue-700">
                        {s.sigla}
                      </span>
                      <span className="font-medium text-slate-800">{s.servico_nome}</span>
                    </div>
                    <span className="font-bold text-slate-900 tabular-nums">{s.total}</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-blue-600 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
