import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Building2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  Flame,
  Layers,
  Printer,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  api,
  type AtendenteAnaliticoRow,
  type Catalogos,
  type HorariosPicoResp,
  type RelatorioDetalhadoRow,
  type RelatorioResumoResp,
  type ReportFilterParams,
  type ServicoAnaliticoRow,
  type UnidadeAnaliticaRow,
} from '../api/client';
import { DualBarChart, PeakHeatmap } from '../components/AnalyticsCharts';

type ReportTab = 'resumo' | 'unidades' | 'atendentes' | 'servicos' | 'pico' | 'detalhado';

const DIAS_SEMANA_NOME = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

function isoDate(d: Date): string {
  const tzOffset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tzOffset).toISOString().slice(0, 10);
}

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

function slaColor(pct: number): string {
  if (pct >= 85) return 'text-emerald-700 bg-emerald-50 border-emerald-200';
  if (pct >= 65) return 'text-amber-800 bg-amber-50 border-amber-200';
  return 'text-rose-700 bg-rose-50 border-rose-200';
}

export function RelatoriosPage() {
  const today = useMemo(() => isoDate(new Date()), []);
  const [tab, setTab] = useState<ReportTab>('resumo');

  // Filtros
  const [dataIni, setDataIni] = useState(today);
  const [dataFim, setDataFim] = useState(today);
  const [unidadeId, setUnidadeId] = useState(0);
  const [setorId, setSetorId] = useState(0);
  const [servicoId, setServicoId] = useState(0);
  const [atendenteId, setAtendenteId] = useState(0);
  const [prioridadeId, setPrioridadeId] = useState(0);
  const [status, setStatus] = useState('');
  const [busca, setBusca] = useState('');
  const [page, setPage] = useState(1);
  const limit = 50;

  // Catálogos para filtros
  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const [atendentesOp, setAtendentesOp] = useState<{ id: number; nome: string; username: string }[]>([]);

  // Dados das abas
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resumo, setResumo] = useState<RelatorioResumoResp | null>(null);
  const [unidadesData, setUnidadesData] = useState<UnidadeAnaliticaRow[]>([]);
  const [atendentesData, setAtendentesData] = useState<AtendenteAnaliticoRow[]>([]);
  const [servicosData, setServicosData] = useState<ServicoAnaliticoRow[]>([]);
  const [picoData, setPicoData] = useState<HorariosPicoResp | null>(null);
  const [detalhado, setDetalhado] = useState<RelatorioDetalhadoRow[]>([]);
  const [totalDetalhado, setTotalDetalhado] = useState(0);

  useEffect(() => {
    Promise.all([api.catalogos(), api.relatorios.opcoes()])
      .then(([cat, ops]) => {
        setCatalogos(cat);
        setAtendentesOp(ops.atendentes || []);
      })
      .catch(() => {});
  }, []);

  const currentFilters = useMemo<ReportFilterParams>(
    () => ({
      data_inicio: dataIni,
      data_fim: dataFim,
      unidade_id: unidadeId || undefined,
      setor_id: setorId || undefined,
      servico_id: servicoId || undefined,
      atendente_id: atendenteId || undefined,
      prioridade_id: prioridadeId || undefined,
      status: status || undefined,
      q: busca.trim() || undefined,
      page,
      limit,
    }),
    [dataIni, dataFim, unidadeId, setorId, servicoId, atendenteId, prioridadeId, status, busca, page],
  );

  const carregar = useCallback(async (f: ReportFilterParams) => {
    setLoading(true);
    setError('');
    try {
      const [res, un, at, sv, pk, det] = await Promise.all([
        api.relatorios.resumo(f),
        api.relatorios.porUnidade(f),
        api.relatorios.porAtendente(f),
        api.relatorios.porServico(f),
        api.relatorios.horariosPico(f),
        api.relatorios.atendimentos(f),
      ]);
      setResumo(res);
      setUnidadesData(un.items);
      setAtendentesData(at.items);
      setServicosData(sv.items);
      setPicoData(pk);
      setDetalhado(det.items);
      setTotalDetalhado(det.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar relatórios');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregar(currentFilters);
  }, [carregar, currentFilters]);

  function aplicarPeriodo(preset: 'hoje' | '7d' | '30d' | 'mes') {
    const now = new Date();
    const fim = isoDate(now);
    let ini = fim;
    if (preset === '7d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      ini = isoDate(d);
    } else if (preset === '30d') {
      const d = new Date(now);
      d.setDate(d.getDate() - 29);
      ini = isoDate(d);
    } else if (preset === 'mes') {
      ini = isoDate(new Date(now.getFullYear(), now.getMonth(), 1));
    }
    setPage(1);
    setDataIni(ini);
    setDataFim(fim);
  }

  function limparFiltros() {
    setUnidadeId(0);
    setSetorId(0);
    setServicoId(0);
    setAtendenteId(0);
    setPrioridadeId(0);
    setStatus('');
    setBusca('');
    setPage(1);
  }

  const csvTipoAtivo: 'detalhado' | 'unidades' | 'atendentes' | 'servicos' =
    tab === 'unidades' ? 'unidades' : tab === 'atendentes' ? 'atendentes' : tab === 'servicos' ? 'servicos' : 'detalhado';

  const totalPages = Math.max(1, Math.ceil(totalDetalhado / limit));

  const tabs: { key: ReportTab; label: string; icon: typeof BarChart3 }[] = [
    { key: 'resumo', label: 'Resumo & SLA', icon: BarChart3 },
    { key: 'unidades', label: 'Comparativo por Unidade', icon: Building2 },
    { key: 'atendentes', label: 'Por Atendente', icon: Users },
    { key: 'servicos', label: 'Por Serviço (SLA)', icon: Layers },
    { key: 'pico', label: 'Horários de Pico', icon: Flame },
    { key: 'detalhado', label: `Base Detalhada (${totalDetalhado})`, icon: FileSpreadsheet },
  ];

  return (
    <div className="space-y-6">
      {/* Cabeçalho exclusivo para impressão / PDF Gerencial */}
      <div className="hidden print:block border-b-2 border-slate-900 pb-4 mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold text-slate-900">FilaFácil — Relatório Gerencial de Atendimento</h1>
            <p className="text-xs text-slate-600 mt-1">
              Período: <strong>{dataIni}</strong> a <strong>{dataFim}</strong>
              {unidadeId > 0 ? ` • Unidade: ${catalogos?.unidades.find((u) => u.id === unidadeId)?.nome || unidadeId}` : ' • Todas as Unidades'}
              {servicoId > 0 ? ` • Serviço: ${catalogos?.servicos.find((s) => s.id === servicoId)?.nome || servicoId}` : ''}
            </p>
          </div>
          <div className="text-right text-[11px] text-slate-500">
            Emitido em {new Date().toLocaleString('pt-BR')}
          </div>
        </div>
      </div>

      {/* Header */}
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Central de Relatórios & BI</h1>
          <p className="mt-1 text-sm text-slate-500">
            Extraia indicadores de SLA, comparativo entre unidades, produtividade e horários de pico
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" /> Imprimir / PDF
          </button>
          <button
            type="button"
            onClick={() => api.relatorios.downloadCSV(currentFilters, csvTipoAtivo)}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
          >
            <Download className="h-4 w-4" /> Exportar CSV ({csvTipoAtivo})
          </button>
        </div>
      </div>

      {/* Barra de Filtros Unificada */}
      <section className="no-print rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-500 mr-1">Período rápido:</span>
            {[
              { k: 'hoje' as const, label: 'Hoje' },
              { k: '7d' as const, label: 'Últimos 7 dias' },
              { k: '30d' as const, label: 'Últimos 30 dias' },
              { k: 'mes' as const, label: 'Mês atual' },
            ].map((p) => (
              <button
                key={p.k}
                type="button"
                onClick={() => aplicarPeriodo(p.k)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                {p.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={limparFiltros}
            className="text-xs font-semibold text-slate-500 hover:text-blue-700"
          >
            Limpar filtros
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Data Início</label>
            <input
              type="date"
              value={dataIni}
              onChange={(e) => { setPage(1); setDataIni(e.target.value); }}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-medium"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Data Fim</label>
            <input
              type="date"
              value={dataFim}
              onChange={(e) => { setPage(1); setDataFim(e.target.value); }}
              className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs font-medium"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Unidade</label>
            <select
              value={unidadeId}
              onChange={(e) => { setPage(1); setUnidadeId(Number(e.target.value)); }}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium"
            >
              <option value={0}>Todas</option>
              {catalogos?.unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Setor</label>
            <select
              value={setorId}
              onChange={(e) => { setPage(1); setSetorId(Number(e.target.value)); }}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium"
            >
              <option value={0}>Todos</option>
              {catalogos?.setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Serviço</label>
            <select
              value={servicoId}
              onChange={(e) => { setPage(1); setServicoId(Number(e.target.value)); }}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium"
            >
              <option value={0}>Todos</option>
              {catalogos?.servicos.map((sv) => <option key={sv.id} value={sv.id}>{sv.nome} ({sv.sigla})</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Atendente</label>
            <select
              value={atendenteId}
              onChange={(e) => { setPage(1); setAtendenteId(Number(e.target.value)); }}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium"
            >
              <option value={0}>Todos</option>
              {atendentesOp.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Prioridade</label>
            <select
              value={prioridadeId}
              onChange={(e) => { setPage(1); setPrioridadeId(Number(e.target.value)); }}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium"
            >
              <option value={0}>Todas</option>
              {catalogos?.prioridades.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-slate-500">Status</label>
            <select
              value={status}
              onChange={(e) => { setPage(1); setStatus(e.target.value); }}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium"
            >
              <option value="">Todos</option>
              <option value="emitida">Emitida</option>
              <option value="chamada">Chamada</option>
              <option value="em_atendimento">Em Atendimento</option>
              <option value="encerrada">Encerrada</option>
              <option value="nao_compareceu">Não Compareceu</option>
              <option value="cancelada">Cancelada</option>
            </select>
          </div>
        </div>
      </section>

      {/* Navegação por Abas */}
      <div className="no-print flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                active ? 'bg-blue-700 text-white shadow-xs' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {loading && !resumo && (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-8 text-center text-sm text-slate-500">
          Calculando indicadores analíticos...
        </div>
      )}

      {/* ABA 1: RESUMO EXECUTIVO & SLA */}
      {tab === 'resumo' && resumo && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <span className="text-xs font-semibold text-slate-500">Total Emitidas</span>
              <p className="mt-2 text-3xl font-extrabold text-slate-900 tabular-nums">{resumo.total_emitidas}</p>
              <p className="mt-1 text-[11px] text-slate-400">{resumo.em_aberto} em aberto</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <span className="text-xs font-semibold text-slate-500">Concluídas</span>
              <p className="mt-2 text-3xl font-extrabold text-emerald-700 tabular-nums">{resumo.encerradas}</p>
              <p className="mt-1 text-[11px] text-slate-500 font-medium">{resumo.taxa_conclusao_pct.toFixed(1)}% do total</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <span className="text-xs font-semibold text-slate-500">Abandono / No-Show</span>
              <p className="mt-2 text-3xl font-extrabold text-rose-700 tabular-nums">{resumo.taxa_abandono_pct.toFixed(1)}%</p>
              <p className="mt-1 text-[11px] text-slate-400">{resumo.nao_compareceu} não compareceram</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <span className="text-xs font-semibold text-slate-500">Espera (TME / P90)</span>
              <p className="mt-2 text-3xl font-extrabold text-slate-900 tabular-nums">
                {resumo.tme_medio_min.toFixed(1)}<span className="text-sm font-semibold text-slate-400 ml-1">m</span>
              </p>
              <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                Mediana {resumo.tme_p50_min.toFixed(1)}m • P90 {resumo.tme_p90_min.toFixed(1)}m
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <span className="text-xs font-semibold text-slate-500">Atendimento (TMA)</span>
              <p className="mt-2 text-3xl font-extrabold text-slate-900 tabular-nums">
                {resumo.tma_medio_min.toFixed(1)}<span className="text-sm font-semibold text-slate-400 ml-1">m</span>
              </p>
              <p className="mt-1 text-[11px] text-slate-400 tabular-nums">Permanência: {resumo.tmt_medio_min.toFixed(1)}m</p>
            </div>
            <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
              <span className="text-xs font-semibold text-slate-500">SLA Cumprido</span>
              <p className="mt-2 text-3xl font-extrabold text-blue-700 tabular-nums">{resumo.sla_percent.toFixed(1)}%</p>
              <p className="mt-1 text-[11px] text-slate-400 tabular-nums">Espera máx: {resumo.tme_max_min.toFixed(1)}m</p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <section className="lg:col-span-8 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Evolução Diária do Período</h2>
                <p className="text-xs text-slate-500">Senhas emitidas versus atendimentos encerrados por dia</p>
              </div>
              <DualBarChart
                items={(resumo.serie_diaria || []).map((d) => ({
                  label: d.data.slice(5).split('-').reverse().join('/'),
                  sublabel: `TME ${d.tme_medio_min.toFixed(1)}m`,
                  primary: d.emitidas,
                  secondary: d.encerradas,
                }))}
                primaryLabel="Emitidas"
                secondaryLabel="Encerradas"
              />
            </section>

            <section className="lg:col-span-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-5">
              <div>
                <h2 className="text-base font-bold text-slate-900">Comparativo por Prioridade</h2>
                <p className="text-xs text-slate-500">Volume, espera média e cumprimento de SLA</p>
              </div>
              {(resumo.por_prioridade || []).length === 0 ? (
                <p className="text-sm text-slate-500">Sem registros no período.</p>
              ) : (
                <div className="space-y-3">
                  {resumo.por_prioridade.map((p) => (
                    <div key={p.prioridade_nome} className="rounded-xl border border-slate-200/70 bg-slate-50/70 p-3.5 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="inline-flex items-center gap-2 text-sm font-bold text-slate-900">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: p.cor_hex || '#1D4ED8' }} />
                          {p.prioridade_nome}
                        </span>
                        <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">{p.total}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-500 tabular-nums">
                        <span>TME médio: <strong>{p.tme_medio_min.toFixed(1)} min</strong></span>
                        <span>SLA: <strong>{p.sla_percent.toFixed(0)}%</strong></span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-100 pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Eventos Especiais & Retrabalho
                </h3>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-slate-50 px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-600">Transferências</span>
                    <strong className="font-mono text-slate-900">{resumo.total_transferencias}</strong>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-600">Reclassificações</span>
                    <strong className="font-mono text-slate-900">{resumo.total_reclassificacoes}</strong>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-600">Cham. Específicas</span>
                    <strong className="font-mono text-slate-900">{resumo.total_fura_filas}</strong>
                  </div>
                  <div className="rounded-xl bg-slate-50 px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-600">Desfeitos</span>
                    <strong className="font-mono text-slate-900">{resumo.total_desfeitos}</strong>
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      )}

      {/* ABA 2: COMPARATIVO POR UNIDADE */}
      {tab === 'unidades' && (
        <section className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Comparativo de Desempenho por Unidade</h2>
              <p className="text-xs text-slate-500">Compare volume, tempos médios (TME/P90/TMA), taxa de abandono e cumprimento de SLA entre unidades</p>
            </div>
            <button
              type="button"
              onClick={() => api.relatorios.downloadCSV(currentFilters, 'unidades')}
              className="no-print inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> CSV Unidades
            </button>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Unidade</th>
                <th className="px-4 py-3.5 text-right">Total</th>
                <th className="px-4 py-3.5 text-right">Encerradas</th>
                <th className="px-4 py-3.5 text-right">Abandono</th>
                <th className="px-4 py-3.5 text-right">TME Médio</th>
                <th className="px-4 py-3.5 text-right">TME P90</th>
                <th className="px-4 py-3.5 text-right">TMA Médio</th>
                <th className="px-4 py-3.5 text-center">SLA Cumprido</th>
                <th className="px-5 py-3.5 text-right">Atendentes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {unidadesData.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-sm text-slate-500">
                    Nenhuma unidade com dados para os filtros informados.
                  </td>
                </tr>
              ) : (
                unidadesData.map((u) => (
                  <tr key={u.unidade_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <span className="font-bold text-slate-900">{u.unidade_nome}</span>
                      <span className="ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600">
                        {u.codigo}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-bold text-slate-900">{u.total}</td>
                    <td className="px-4 py-3.5 text-right text-emerald-700 font-semibold">
                      {u.encerradas} <span className="text-[11px] text-slate-400">({u.taxa_conclusao_pct.toFixed(0)}%)</span>
                    </td>
                    <td className="px-4 py-3.5 text-right text-rose-700 font-medium">
                      {u.taxa_abandono_pct.toFixed(1)}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-medium text-slate-800">{u.tme_medio_min.toFixed(1)}m</td>
                    <td className="px-4 py-3.5 text-right text-slate-600">{u.tme_p90_min.toFixed(1)}m</td>
                    <td className="px-4 py-3.5 text-right font-medium text-slate-800">{u.tma_medio_min.toFixed(1)}m</td>
                    <td className="px-4 py-3.5 text-center">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${slaColor(u.sla_percent)}`}>
                        {u.sla_percent.toFixed(1)}%
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right text-slate-600">{u.atendentes_ativos}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* ABA 3: DESEMPENHO POR ATENDENTE */}
      {tab === 'atendentes' && (
        <section className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Produtividade e Ocupação por Atendente</h2>
              <p className="text-xs text-slate-500">Volume atendido, tempos médios, tempo logado no guichê e taxa de ocupação</p>
            </div>
            <button
              type="button"
              onClick={() => api.relatorios.downloadCSV(currentFilters, 'atendentes')}
              className="no-print inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> CSV Atendentes
            </button>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Atendente</th>
                <th className="px-4 py-3.5">Unidade</th>
                <th className="px-4 py-3.5 text-right">Encerradas</th>
                <th className="px-4 py-3.5 text-right">No-Show</th>
                <th className="px-4 py-3.5 text-right">TMA Médio</th>
                <th className="px-4 py-3.5 text-right">Tempo Atendendo</th>
                <th className="px-4 py-3.5 text-right">Tempo Logado</th>
                <th className="px-4 py-3.5 text-center">Ocupação</th>
                <th className="px-5 py-3.5 text-right">Transf. / Esp.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {atendentesData.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-sm text-slate-500">
                    Nenhum atendimento registrado por atendentes no período.
                  </td>
                </tr>
              ) : (
                atendentesData.map((a) => (
                  <tr key={a.atendente_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-slate-900">{a.atendente_nome}</div>
                      <div className="text-[11px] font-mono text-slate-400">@{a.username}</div>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{a.unidade_nome}</td>
                    <td className="px-4 py-3.5 text-right font-bold text-emerald-700">{a.encerradas}</td>
                    <td className="px-4 py-3.5 text-right text-rose-600">{a.nao_compareceu}</td>
                    <td className="px-4 py-3.5 text-right font-semibold text-slate-800">{a.tma_medio_min.toFixed(1)}m</td>
                    <td className="px-4 py-3.5 text-right text-slate-600">{a.tempo_atendimento_total_min.toFixed(0)}m</td>
                    <td className="px-4 py-3.5 text-right text-slate-600">{a.tempo_logado_min.toFixed(0)}m</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-center gap-2">
                        <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-100">
                          <div className="h-full rounded-full bg-blue-600" style={{ width: `${Math.min(100, a.taxa_ocupacao_pct)}%` }} />
                        </div>
                        <span className="text-xs font-semibold text-slate-700 w-10 text-right">{a.taxa_ocupacao_pct.toFixed(0)}%</span>
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right text-xs text-slate-500">
                      {a.transferencias} / {a.fura_filas}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* ABA 4: GARGALOS & SLA POR SERVIÇO */}
      {tab === 'servicos' && (
        <section className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-6 py-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Análise de Gargalos & SLA por Serviço</h2>
              <p className="text-xs text-slate-500">Identifique quais serviços estão ultrapassando a meta de espera configurada</p>
            </div>
            <button
              type="button"
              onClick={() => api.relatorios.downloadCSV(currentFilters, 'servicos')}
              className="no-print inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" /> CSV Serviços
            </button>
          </div>
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Serviço</th>
                <th className="px-4 py-3.5">Setor</th>
                <th className="px-4 py-3.5 text-right">Meta SLA</th>
                <th className="px-4 py-3.5 text-right">Total</th>
                <th className="px-4 py-3.5 text-right">Abandono</th>
                <th className="px-4 py-3.5 text-right">TME Médio</th>
                <th className="px-4 py-3.5 text-right">Espera Máx</th>
                <th className="px-4 py-3.5 text-right">TMA Médio</th>
                <th className="px-5 py-3.5 text-center">SLA Cumprido</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 tabular-nums">
              {servicosData.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-sm text-slate-500">
                    Nenhum atendimento encontrado por serviço no período.
                  </td>
                </tr>
              ) : (
                servicosData.map((sv) => (
                  <tr key={sv.servico_id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <span className="mr-2 rounded-md bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold text-blue-700">
                        {sv.sigla}
                      </span>
                      <span className="font-bold text-slate-900">{sv.servico_nome}</span>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600">{sv.setor_nome}</td>
                    <td className="px-4 py-3.5 text-right text-xs font-semibold text-slate-500">{sv.sla_espera_min}m</td>
                    <td className="px-4 py-3.5 text-right font-bold text-slate-900">{sv.total}</td>
                    <td className="px-4 py-3.5 text-right text-rose-700">{sv.taxa_abandono_pct.toFixed(1)}%</td>
                    <td
                      className={`px-4 py-3.5 text-right font-semibold ${
                        sv.tme_medio_min > sv.sla_espera_min ? 'text-rose-700' : 'text-slate-800'
                      }`}
                    >
                      {sv.tme_medio_min.toFixed(1)}m
                    </td>
                    <td className="px-4 py-3.5 text-right text-slate-600">{sv.tme_max_min.toFixed(1)}m</td>
                    <td className="px-4 py-3.5 text-right text-slate-800">{sv.tma_medio_min.toFixed(1)}m</td>
                    <td className="px-5 py-3.5 text-center">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${slaColor(sv.sla_percent)}`}>
                        {sv.sla_percent.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      )}

      {/* ABA 5: HORÁRIOS DE PICO (HEATMAP) */}
      {tab === 'pico' && picoData && (
        <div className="space-y-6">
          {picoData.pico_volume > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-blue-200 bg-blue-50/70 px-6 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white">
                  <Flame className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-blue-700">Maior Pico Registrado no Período</p>
                  <p className="text-base font-extrabold text-slate-900">
                    {DIAS_SEMANA_NOME[picoData.pico_dia] || 'Dia'} às {String(picoData.pico_hora).padStart(2, '0')}h —{' '}
                    <span className="text-blue-700">{picoData.pico_volume} senha(s)</span>
                  </p>
                </div>
              </div>
              <span className="text-xs text-slate-600">Ideal para reforçar a escala de atendimento</span>
            </div>
          )}

          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Mapa de Calor — Demanda por Dia da Semana × Hora</h2>
              <p className="text-xs text-slate-500">Passe o mouse ou clique em uma célula para ver o volume exato e o TME médio da faixa</p>
            </div>
            <PeakHeatmap cells={picoData.celulas || []} />
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Activity className="h-4 w-4 text-blue-700" /> Volume Consolidado por Faixa Horária
              </h2>
              <p className="text-xs text-slate-500">Soma de senhas emitidas vs. encerradas por hora no período</p>
            </div>
            <DualBarChart
              items={(picoData.por_hora || []).map((h) => ({
                label: `${String(h.hora).padStart(2, '0')}h`,
                sublabel: `TME ${h.tme_medio_min.toFixed(1)}m`,
                primary: h.total,
                secondary: h.encerradas,
              }))}
              primaryLabel="Emitidas"
              secondaryLabel="Encerradas"
            />
          </section>
        </div>
      )}

      {/* ABA 6: BASE DETALHADA PAGINADA */}
      {tab === 'detalhado' && (
        <section className="rounded-2xl border border-slate-200/80 bg-white shadow-2xs overflow-hidden">
          <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-4">
            <div className="relative w-full sm:w-80">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={busca}
                onChange={(e) => { setPage(1); setBusca(e.target.value); }}
                placeholder="Buscar senha, cidadão, documento ou observação..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-xs focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <span className="tabular-nums">
                Mostrando página <strong>{page}</strong> de <strong>{totalPages}</strong> ({totalDetalhado} registros)
              </span>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                aria-label="Página anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                aria-label="Próxima página"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200/80 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Senha</th>
                  <th className="px-4 py-3">Unidade / Serviço</th>
                  <th className="px-4 py-3">Cidadão</th>
                  <th className="px-4 py-3">Atendente / Local</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Espera</th>
                  <th className="px-4 py-3 text-right">Atend.</th>
                  <th className="px-4 py-3 text-center">SLA</th>
                  <th className="px-4 py-3">Chegada</th>
                  <th className="px-4 py-3">Observação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {detalhado.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-5 py-10 text-center text-sm text-slate-500">
                      Nenhum registro encontrado para os filtros selecionados.
                    </td>
                  </tr>
                ) : (
                  detalhado.map((r) => {
                    const badge = statusBadge(r.status);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-sm font-bold text-slate-900 whitespace-nowrap">
                          {r.senha}
                          <div className="font-sans text-[10px] font-medium text-slate-400">{r.prioridade}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-800">{r.servico}</div>
                          <div className="text-[11px] text-slate-400">{r.unidade}</div>
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {r.cliente ? (
                            <>
                              <div className="font-medium">{r.cliente}</div>
                              <div className="text-[10px] font-mono text-slate-400">{r.documento}</div>
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          <div className="font-medium">{r.atendente || '—'}</div>
                          {r.local && <div className="text-[11px] text-slate-400">{r.local}</div>}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                          {r.espera_min !== undefined && r.espera_min !== null ? (
                            <span className="inline-flex items-center gap-0.5"><Clock className="h-3 w-3 text-slate-400" /> {r.espera_min.toFixed(1)}m</span>
                          ) : '—'}
                        </td>
                        <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
                          {r.atendimento_min !== undefined && r.atendimento_min !== null ? `${r.atendimento_min.toFixed(1)}m` : '—'}
                        </td>
                        <td className="px-4 py-3 text-center">
                          {r.sla_atingido === true ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <ShieldCheck className="h-3 w-3" /> OK
                            </span>
                          ) : r.sla_atingido === false ? (
                            <span className="inline-flex rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                              Fora
                            </span>
                          ) : (
                            <span className="text-slate-300">—</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                          {new Date(r.data_chegada).toLocaleString('pt-BR')}
                        </td>
                        <td className="px-4 py-3 max-w-[200px] truncate text-slate-600" title={r.observacao}>
                          {r.observacao || <span className="text-slate-300">—</span>}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
