import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Clock,
  Monitor,
  RefreshCw,
  ShieldCheck,
  Ticket,
  Timer,
  TrendingUp,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { api, type Atendimento, type DashboardStats, type GuicheAtivo, type Unidade } from '../api/client';
import { useQueueRealtime } from '../hooks/useQueueRealtime';
import { DualBarChart } from '../components/AnalyticsCharts';

export function DashboardPage() {
  const [unidades, setUnidades] = useState<Unidade[]>([]);
  const [unidadeId, setUnidadeId] = useState<number>(0);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [fila, setFila] = useState<Atendimento[]>([]);
  const [guiches, setGuiches] = useState<GuicheAtivo[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.catalogos().then((c) => setUnidades(c.unidades)).catch(() => {});
  }, []);

  const carregar = useCallback(async () => {
    try {
      const [res, mon] = await Promise.all([
        api.dashboardStats(unidadeId),
        api.monitorFila(unidadeId),
      ]);
      setStats(res);
      setFila(mon.fila);
      setGuiches(mon.guiches);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar estatísticas');
    }
  }, [unidadeId]);

  const { connected } = useQueueRealtime(carregar, unidadeId);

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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-28 rounded-2xl border border-slate-200/80 bg-white p-5" />
          ))}
        </div>
      </div>
    );
  }

  const maxServicoTotal = Math.max(...stats.por_servico.map((s) => s.total), 1);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Dashboard Operacional</h1>
          <p className="mt-1 text-sm text-slate-500">
            Indicadores de SLA, ritmo por hora, fila de espera e guichês ativos em tempo real
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-2xs">
            <Building2 className="h-3.5 w-3.5 text-slate-400" />
            <select
              value={unidadeId}
              onChange={(e) => setUnidadeId(Number(e.target.value))}
              aria-label="Filtrar por unidade"
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none"
            >
              <option value={0}>Todas as Unidades</option>
              {unidades.map((u) => (
                <option key={u.id} value={u.id}>{u.nome}</option>
              ))}
            </select>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${
              connected
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                : 'border-amber-200 bg-amber-50 text-amber-700'
            }`}
          >
            {connected ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            {connected ? 'Tempo real' : 'Reconectando...'}
          </span>
          <button
            onClick={carregar}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Atualizar
          </button>
        </div>
      </div>

      {/* Alerta de Gargalo de SLA */}
      {stats.senhas_alerta_sla > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50/90 px-5 py-3.5 text-sm text-rose-900">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0" />
            <span>
              <strong>{stats.senhas_alerta_sla} senha(s)</strong> aguardando na fila acima da meta de espera (SLA) do serviço.
            </span>
          </div>
          <span className="text-xs font-semibold text-rose-700">Priorize o reforço de guichês</span>
        </div>
      )}

      {/* KPI Strip (6 indicadores chave) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Emitidas Hoje</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Ticket className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">{stats.total_hoje}</p>
          <p className="mt-1 text-[11px] text-slate-400">{stats.em_atendimento} em atendimento agora</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Na Fila Agora</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">{stats.aguardando}</p>
          <p className={`mt-1 text-[11px] font-semibold ${stats.senhas_alerta_sla > 0 ? 'text-rose-600' : 'text-slate-400'}`}>
            {stats.senhas_alerta_sla > 0 ? `${stats.senhas_alerta_sla} acima do SLA` : 'Dentro do prazo'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Encerradas</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">{stats.encerradas}</p>
          <p className="mt-1 text-[11px] text-slate-400">
            Abandono: <strong className="text-slate-600">{stats.taxa_abandono_pct.toFixed(1)}%</strong> ({stats.nao_compareceu})
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Espera Média (TME)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
            {stats.tempo_medio_espera_min.toFixed(1)}<span className="text-base font-semibold text-slate-400 ml-1">min</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Entre emissão e chamada</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">Atendimento (TMA)</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <Timer className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
            {stats.tempo_medio_atendimento_min.toFixed(1)}<span className="text-base font-semibold text-slate-400 ml-1">min</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Duração média no guichê</p>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">SLA Cumprido</span>
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                stats.sla_percent >= 80 || stats.total_hoje === 0
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 tabular-nums">
            {stats.sla_percent.toFixed(0)}<span className="text-base font-semibold text-slate-400 ml-0.5">%</span>
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Chamadas dentro da meta</p>
        </div>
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
                const metaSLA = item.sla_espera_min || 15;
                const estourouSLA = espera > metaSLA;
                const pts = item.prioridade_dinamica ?? item.prioridade_peso ?? 0;
                return (
                  <div
                    key={item.id}
                    className={`flex flex-wrap items-center justify-between gap-3 py-3 rounded-lg px-2 -mx-2 transition ${
                      estourouSLA ? 'bg-rose-50/60' : 'hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] font-bold tabular-nums ${
                          estourouSLA ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'
                        }`}
                      >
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
                        title={`Meta SLA de espera: ${metaSLA} min`}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums ${
                          estourouSLA
                            ? 'bg-rose-100 text-rose-800 border border-rose-200'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Clock className="h-3 w-3" /> {espera}m
                        {estourouSLA && <span className="text-[10px] font-bold">!</span>}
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
            <p className="text-xs text-slate-500">Locais abertos, senha atual e tempo no estado corrente</p>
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
                      <div>
                        <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                          Livre
                        </span>
                        <div className="mt-1 text-[11px] text-slate-400 tabular-nums">
                          há {g.minutos_no_status ?? 0}m
                        </div>
                      </div>
                    ) : (
                      <div>
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold font-mono ${
                            g.status === 'em_atendimento'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {g.status === 'em_atendimento' ? 'Atendendo' : 'Chamando'} {g.senha_atual}
                        </span>
                        <div className="mt-1 text-[11px] font-medium text-slate-500 tabular-nums">
                          {g.servico_atual ? `${g.servico_atual} • ` : ''}há {g.minutos_no_status ?? 0}m
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Ritmo por Hora (Hoje) + Distribuição por Serviço */}
      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Activity className="h-4 w-4 text-blue-700" /> Demanda por Hora (Hoje)
              </h2>
              <p className="text-xs text-slate-500">Comparação entre senhas emitidas e concluídas ao longo do dia</p>
            </div>
          </div>
          <DualBarChart
            items={(stats.por_hora || []).map((h) => ({
              label: `${String(h.hora).padStart(2, '0')}h`,
              primary: h.emitidas,
              secondary: h.encerradas,
            }))}
            primaryLabel="Emitidas"
            secondaryLabel="Encerradas"
            emptyText="Ainda não há movimentação registrada hoje."
          />
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
          <div className="mb-5">
            <h2 className="text-base font-bold text-slate-900">Distribuição por Serviço (Hoje)</h2>
            <p className="text-xs text-slate-500">Volume de senhas emitidas por categoria</p>
          </div>

          {stats.por_servico.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">Nenhum atendimento registrado hoje.</p>
          ) : (
            <div className="space-y-3.5">
              {stats.por_servico.map((s) => {
                const pct = Math.round((s.total / maxServicoTotal) * 100);
                return (
                  <div key={s.sigla} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-blue-700 shrink-0">
                          {s.sigla}
                        </span>
                        <span className="font-medium text-slate-800 truncate">{s.servico_nome}</span>
                      </div>
                      <span className="font-bold text-slate-900 tabular-nums shrink-0">{s.total}</span>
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
    </div>
  );
}
