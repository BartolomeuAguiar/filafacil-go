import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  BellRing,
  CheckCircle,
  Clock,
  FileText,
  Headset,
  History,
  Keyboard,
  Layers,
  Lock,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Timer,
  TrendingUp,
  User as UserIcon,
  Wifi,
  WifiOff,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { api, type Atendimento, type Prioridade, type Servico, type SessaoAtendimento, type TipoLocal, type User } from '../api/client';
import { useQueueRealtime } from '../hooks/useQueueRealtime';

function formatElapsed(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mm = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function AtendimentoPage({ user }: { user: User }) {
  const [sessao, setSessao] = useState<SessaoAtendimento | null>(null);
  const [fila, setFila] = useState<Atendimento[]>([]);
  const [historico, setHistorico] = useState<Atendimento[]>([]);
  const [atual, setAtual] = useState<Atendimento | null>(null);
  const [tiposLocal, setTiposLocal] = useState<TipoLocal[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [prioridades, setPrioridades] = useState<Prioridade[]>([]);
  const [tipoLocalId, setTipoLocalId] = useState<number>(1);
  const [numeroLocal, setNumeroLocal] = useState(user.ultimo_numero_local || '01');
  const [transferServicoId, setTransferServicoId] = useState<number>(0);
  const [showTransfer, setShowTransfer] = useState(false);
  const [showReclassificar, setShowReclassificar] = useState(false);
  const [reclassServicoId, setReclassServicoId] = useState<number>(0);
  const [reclassPrioridadeId, setReclassPrioridadeId] = useState<number>(0);
  const [agruparPorServico, setAgruparPorServico] = useState(true);
  const [msg, setMsg] = useState('');
  const [msgType, setMsgType] = useState<'success' | 'warning'>('warning');
  const [loading, setLoading] = useState(false);
  const [inicializado, setInicializado] = useState(false);
  const requestSeqRef = useRef(0);

  // Pillar 3: Produtividade na Mesa (Observação, Cronômetro, Histórico do Cidadão, Métricas do Dia)
  const [observacao, setObservacao] = useState('');
  const [savingObs, setSavingObs] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [minhasMetricas, setMinhasMetricas] = useState<{ encerradas_hoje: number; nao_compareceu_hoje: number; tma_medio_min: number } | null>(null);
  const [showClienteHist, setShowClienteHist] = useState(false);
  const [clienteHist, setClienteHist] = useState<{ id: number; senha: string; servico: string; status: string; data_chegada: string; observacao: string }[]>([]);
  const lastLoadedTicketIdRef = useRef<number | null>(null);

  // Modal de Chamada Específica (Fura-Fila com justificativa obrigatória)
  const [furaFilaTarget, setFuraFilaTarget] = useState<Atendimento | null>(null);
  const [furaFilaJustificativa, setFuraFilaJustificativa] = useState('');

  function showNotice(text: string, type: 'success' | 'warning' = 'warning') {
    setMsg(text);
    setMsgType(type);
  }

  function formatStatusLabel(status: string): string {
    switch (status) {
      case 'chamada':
        return 'Chamada';
      case 'em_atendimento':
        return 'Em atendimento';
      case 'encerrada':
        return 'Encerrada';
      case 'nao_compareceu':
        return 'Não compareceu';
      case 'cancelada':
        return 'Cancelada';
      default:
        return status.replace('_', ' ');
    }
  }

  function historyStatusStyle(status: string): string {
    switch (status) {
      case 'encerrada':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200/70';
      case 'nao_compareceu':
        return 'bg-rose-50 text-rose-700 border-rose-200/70';
      default:
        return 'bg-slate-100 text-slate-600 border-slate-200/70';
    }
  }

  const carregarDados = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      const [s, f, h, m] = await Promise.all([
        api.sessao.get(),
        api.filaEspera(user.unidade_id || 1),
        api.historicoOperador(),
        api.minhasMetricas().catch(() => null),
      ]);
      if (seq !== requestSeqRef.current) return;
      const ticketAtivo = s.active_ticket ?? null;
      setSessao(s.session);
      setAtual(ticketAtivo);
      if (ticketAtivo) {
        if (lastLoadedTicketIdRef.current !== ticketAtivo.id) {
          lastLoadedTicketIdRef.current = ticketAtivo.id;
          setObservacao(ticketAtivo.observacao || '');
          setShowClienteHist(false);
          setClienteHist([]);
        }
      } else {
        lastLoadedTicketIdRef.current = null;
        setObservacao('');
        setShowTransfer(false);
        setShowReclassificar(false);
        setShowClienteHist(false);
        setClienteHist([]);
      }
      setFila(f.items);
      setHistorico(h.items);
      if (m) setMinhasMetricas(m);
    } catch {
      // ignora erro transitório
    } finally {
      if (seq === requestSeqRef.current) {
        setInicializado(true);
      }
    }
  }, [user.unidade_id]);

  const { connected: wsConnected } = useQueueRealtime(carregarDados, user.unidade_id || 1);

  // Cronômetro ao vivo (1s) enquanto houver senha ativa
  useEffect(() => {
    if (!atual) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [atual]);

  // Carrega histórico rápido do cidadão quando expandido
  useEffect(() => {
    if (!showClienteHist || !atual?.cliente_id) return;
    api.clientes
      .historico(atual.cliente_id, 6)
      .then((res) => setClienteHist(res.items.filter((i) => i.id !== atual.id).slice(0, 5)))
      .catch(() => setClienteHist([]));
  }, [showClienteHist, atual?.cliente_id, atual?.id]);

  useEffect(() => {
    api.catalogos().then((c) => {
      setTiposLocal(c.tipos_local);
      setServicos(c.servicos);
      setPrioridades(c.prioridades);
      if (c.tipos_local.length > 0) setTipoLocalId(c.tipos_local[0].id);
      if (c.servicos.length > 0) {
        setTransferServicoId(c.servicos[0].id);
        setReclassServicoId(c.servicos[0].id);
      }
      if (c.prioridades.length > 0) setReclassPrioridadeId(c.prioridades[0].id);
    });
    carregarDados();
    const id = setInterval(carregarDados, 15000);
    return () => clearInterval(id);
  }, [carregarDados]);

  async function iniciarSessao() {
    setLoading(true);
    setMsg('');
    try {
      const res = await api.sessao.start(user.unidade_id || 1, tipoLocalId, numeroLocal);
      setSessao(res.session);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Erro ao iniciar sessão', 'warning');
    } finally {
      setLoading(false);
    }
  }

  async function encerrarSessao() {
    setLoading(true);
    setMsg('');
    requestSeqRef.current++;
    try {
      await api.sessao.end();
      setSessao(null);
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Erro ao encerrar sessão', 'warning');
    } finally {
      setLoading(false);
    }
  }

  async function chamarProximo() {
    if (atual || !sessao || loading) return;
    setLoading(true);
    setMsg('');
    requestSeqRef.current++;
    try {
      const res = await api.chamarProximo({ unidade_id: user.unidade_id || 1 });
      if (res.empty) {
        showNotice(res.message || 'Fila vazia.', 'warning');
      } else {
        lastLoadedTicketIdRef.current = res.id;
        setAtual(res);
        setObservacao(res.observacao || '');
        showNotice(`Senha ${res.senha} chamada no painel.`, 'success');
        await carregarDados();
      }
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Erro ao chamar senha', 'warning');
    } finally {
      setLoading(false);
    }
  }

  function abrirFuraFila(item: Atendimento) {
    if (atual || !sessao) return;
    setFuraFilaTarget(item);
    setFuraFilaJustificativa('');
  }

  async function confirmarFuraFila() {
    if (!furaFilaTarget || atual) return;
    const just = furaFilaJustificativa.trim();
    if (!just) {
      showNotice('Informe uma justificativa para chamar uma senha fora da ordem da fila.', 'warning');
      return;
    }
    setLoading(true);
    setMsg('');
    requestSeqRef.current++;
    try {
      const res = await api.chamarEspecifico(furaFilaTarget.id, { justificativa: just });
      lastLoadedTicketIdRef.current = res.id;
      setAtual(res);
      setObservacao(res.observacao || '');
      setFuraFilaTarget(null);
      setFuraFilaJustificativa('');
      showNotice(`Senha ${res.senha} chamada especificamente no painel.`, 'success');
      await carregarDados();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Erro ao chamar senha específica', 'warning');
    } finally {
      setLoading(false);
    }
  }

  async function salvarObsManual() {
    if (!atual) return;
    setSavingObs(true);
    try {
      const updated = await api.salvarObservacao(atual.id, observacao.trim());
      setAtual(updated);
      showNotice('Observação salva no atendimento.', 'success');
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Erro ao salvar observação', 'warning');
    } finally {
      setSavingObs(false);
    }
  }

  async function mudarStatus(status: string) {
    if (!atual || loading) return;
    const senhaAtual = atual.senha;
    setLoading(true);
    setMsg('');
    requestSeqRef.current++;
    try {
      const updated = await api.atualizarStatus(atual.id, status, observacao.trim());
      if (status === 'encerrada' || status === 'nao_compareceu' || status === 'cancelada') {
        lastLoadedTicketIdRef.current = null;
        setAtual(null);
        setObservacao('');
        setShowTransfer(false);
        setShowReclassificar(false);
        if (status === 'encerrada') {
          showNotice(`Atendimento da senha ${senhaAtual} encerrado com sucesso.`, 'success');
        } else if (status === 'nao_compareceu') {
          showNotice(`Senha ${senhaAtual} marcada como não compareceu.`, 'warning');
        }
      } else {
        setAtual(updated);
        if (status === 'em_atendimento') {
          showNotice(`Atendimento da senha ${senhaAtual} iniciado.`, 'success');
        } else if (status === 'chamada') {
          showNotice(`Senha ${senhaAtual} rechamada no painel.`, 'success');
        }
      }
      await carregarDados();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Erro ao atualizar status', 'warning');
    } finally {
      setLoading(false);
    }
  }

  // Atalhos de teclado: Alt+C (Chamar), Alt+I (Iniciar), Alt+E (Encerrar), Alt+R (Rechamar)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!e.altKey || e.ctrlKey || e.metaKey) return;
      const key = e.key.toLowerCase();
      if (key === 'c' && sessao && !atual && !loading) {
        e.preventDefault();
        chamarProximo();
      } else if (key === 'i' && atual?.status === 'chamada' && !loading) {
        e.preventDefault();
        mudarStatus('em_atendimento');
      } else if (key === 'e' && atual && !loading) {
        e.preventDefault();
        mudarStatus('encerrada');
      } else if (key === 'r' && atual?.status === 'chamada' && !loading) {
        e.preventDefault();
        mudarStatus('chamada');
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  async function transferir() {
    if (!atual || !transferServicoId) return;
    const senhaAtual = atual.senha;
    setLoading(true);
    setMsg('');
    requestSeqRef.current++;
    try {
      await api.transferir(atual.id, transferServicoId);
      lastLoadedTicketIdRef.current = null;
      setAtual(null);
      setObservacao('');
      setShowTransfer(false);
      setShowReclassificar(false);
      showNotice(`Senha ${senhaAtual} transferida com sucesso.`, 'success');
      await carregarDados();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Erro ao transferir senha', 'warning');
    } finally {
      setLoading(false);
    }
  }

  async function reclassificar() {
    if (!atual || (!reclassServicoId && !reclassPrioridadeId)) return;
    const senhaAtual = atual.senha;
    setLoading(true);
    setMsg('');
    requestSeqRef.current++;
    try {
      const updated = await api.reclassificar(atual.id, reclassServicoId, reclassPrioridadeId);
      setAtual(updated);
      setShowReclassificar(false);
      showNotice(`Senha ${senhaAtual} reclassificada com sucesso.`, 'success');
      await carregarDados();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Erro ao reclassificar senha', 'warning');
    } finally {
      setLoading(false);
    }
  }

  async function desfazer(id: number) {
    setLoading(true);
    setMsg('');
    requestSeqRef.current++;
    try {
      await api.desfazer(id);
      if (atual?.id === id) setAtual(null);
      showNotice('Senha devolvida para a fila de espera.', 'success');
      await carregarDados();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Erro ao desfazer', 'warning');
    } finally {
      setLoading(false);
    }
  }

  // Cálculo do cronômetro ao vivo
  const waitSec = atual
    ? Math.max(
        0,
        ((atual.data_chamada ? new Date(atual.data_chamada).getTime() : nowMs) - new Date(atual.data_chegada).getTime()) /
          1000,
      )
    : 0;
  const serviceRefIso = atual?.data_inicio || atual?.data_chamada;
  const serviceSec = atual && serviceRefIso ? Math.max(0, (nowMs - new Date(serviceRefIso).getTime()) / 1000) : 0;
  const slaAtendMin = atual?.sla_atendimento_min || 20;
  const serviceOverSLA = serviceSec / 60 > slaAtendMin;

  const filaAgrupada = (() => {
    const map = new Map<string, Atendimento[]>();
    for (const item of fila) {
      const key = item.servico_nome || 'Geral';
      const arr = map.get(key) || [];
      arr.push(item);
      map.set(key, arr);
    }
    return Array.from(map.entries());
  })();

  const renderFilaRow = (item: Atendimento) => {
    const espera = item.tempo_espera_min ?? 0;
    const metaSLA = item.sla_espera_min || 15;
    const pts = item.prioridade_dinamica ?? item.prioridade_peso ?? 0;
    return (
      <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm font-bold text-slate-900">{item.senha}</span>
            {!agruparPorServico && <span className="text-sm text-slate-600">{item.servico_nome}</span>}
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
              style={{ backgroundColor: item.prioridade_cor || '#1D4ED8' }}
            >
              {item.prioridade_nome}
            </span>
          </div>
          {item.cliente_nome && <p className="text-xs text-slate-500 truncate mt-0.5">{item.cliente_nome}</p>}
        </div>
        <div className="flex items-center gap-2">
          <span
            title="Prioridade dinâmica acumulada por envelhecimento"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 tabular-nums"
          >
            <TrendingUp className="h-3 w-3 text-blue-700" /> {pts} pts
          </span>
          <span
            title={`Tempo de espera (Meta SLA: ${metaSLA}m)`}
            className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
              espera > metaSLA ? 'bg-rose-50 text-rose-700 border border-rose-200/70' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <Clock className="h-3 w-3" /> {espera}m
          </span>
          <button
            onClick={() => abrirFuraFila(item)}
            disabled={!inicializado || loading || !!atual || !sessao}
            title="Chamar esta senha específica com justificativa"
            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-40"
          >
            <Zap className="h-3 w-3" /> Chamar
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header + Local Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Mesa de Atendimento</h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                wsConnected
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-amber-200 bg-amber-50 text-amber-700'
              }`}
            >
              {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {wsConnected ? 'Ao Vivo' : 'Reconectando'}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>
              Atendente: <strong className="text-slate-700">{user.nome_atendimento || user.username}</strong>
            </span>
            {minhasMetricas && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-0.5 font-medium text-slate-600 tabular-nums">
                Hoje: <strong className="text-emerald-700">{minhasMetricas.encerradas_hoje} atendidos</strong>
                <span className="text-slate-300">•</span>
                TMA <strong className="text-slate-800">{minhasMetricas.tma_medio_min.toFixed(1)} min</strong>
              </span>
            )}
          </div>
        </div>

        {sessao ? (
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-800">
              <Lock className="h-3.5 w-3.5" /> {sessao.tipo_local_nome} {sessao.numero_local}
            </span>
            <button
              onClick={chamarProximo}
              disabled={!inicializado || loading || !!atual}
              title="Atalho: Alt+C"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-45"
            >
              <BellRing className="h-4 w-4" /> Chamar Próximo
            </button>
            <button
              onClick={encerrarSessao}
              disabled={!inicializado || loading || !!atual}
              title="Liberar local de atendimento"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-40"
            >
              <Power className="h-3.5 w-3.5" /> Sair do Local
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-2xs">
            <select
              value={tipoLocalId}
              onChange={(e) => setTipoLocalId(Number(e.target.value))}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
            >
              {tiposLocal.map((tl) => (
                <option key={tl.id} value={tl.id}>{tl.nome}</option>
              ))}
            </select>
            <input
              type="text"
              value={numeroLocal}
              onChange={(e) => setNumeroLocal(e.target.value)}
              className="w-20 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-center font-mono font-bold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              placeholder="01"
            />
            <button
              onClick={iniciarSessao}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" /> Abrir Local
            </button>
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {msg && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium ${
            msgType === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-900'
          }`}
        >
          <span>{msg}</span>
          <button
            type="button"
            onClick={() => setMsg('')}
            className="rounded-md p-0.5 opacity-60 hover:opacity-100"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Active Ticket Stage OR Contextual Idle State */}
      {atual ? (
        <section
          className={`relative overflow-hidden rounded-2xl border bg-white p-6 shadow-sm space-y-5 ${
            atual.status === 'em_atendimento' ? 'border-blue-200' : 'border-amber-200'
          }`}
        >
          <div
            className={`absolute inset-y-0 left-0 w-1.5 ${
              atual.status === 'em_atendimento' ? 'bg-blue-700' : 'bg-amber-500'
            }`}
          />

          <div className="flex flex-wrap items-start justify-between gap-6 pl-2">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${
                    atual.status === 'em_atendimento'
                      ? 'bg-blue-50 text-blue-800 border border-blue-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {atual.status === 'em_atendimento' ? 'Em Atendimento' : 'Chamada — Aguardando cidadão'}
                </span>

                {/* Cronômetros ao vivo */}
                <span
                  title="Tempo que o cidadão aguardou na fila"
                  className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-600 tabular-nums"
                >
                  <Clock className="h-3.5 w-3.5 text-slate-400" /> Espera {formatElapsed(waitSec)}
                </span>
                <span
                  title={`Tempo no guichê (Meta: ${slaAtendMin} min)`}
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-xs font-bold tabular-nums ${
                    serviceOverSLA
                      ? 'border-rose-200 bg-rose-50 text-rose-700'
                      : 'border-blue-200 bg-blue-50 text-blue-800'
                  }`}
                >
                  <Timer className="h-3.5 w-3.5" /> {atual.status === 'em_atendimento' ? 'Atendendo' : 'Chamado há'} {formatElapsed(serviceSec)}
                </span>
              </div>

              <div className="flex flex-wrap items-baseline gap-3">
                <h2 className="font-mono text-5xl font-extrabold tracking-tight text-slate-900">{atual.senha}</h2>
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                  {atual.tipo_local_nome} {atual.numero_local}
                </span>
              </div>

              {atual.cliente_nome && (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="flex items-center gap-1.5 text-base font-bold text-slate-800">
                    <UserIcon className="h-4 w-4 text-slate-400" /> {atual.cliente_nome}
                  </p>
                  {atual.cliente_id && (
                    <button
                      type="button"
                      onClick={() => setShowClienteHist((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <History className="h-3 w-3" /> {showClienteHist ? 'Ocultar histórico' : 'Últimos atendimentos'}
                    </button>
                  )}
                </div>
              )}

              <p className="text-sm text-slate-600">
                <span className="font-semibold text-slate-800">{atual.servico_nome}</span>
                <span className="mx-2 text-slate-300">•</span>
                <span>{atual.prioridade_nome}</span>
              </p>
            </div>

            {/* Action Groups: Primary workflow vs Secondary tools */}
            <div className="flex flex-col items-stretch sm:items-end gap-3">
              <div className="flex flex-wrap gap-2">
                {atual.status === 'chamada' && (
                  <button
                    onClick={() => mudarStatus('em_atendimento')}
                    disabled={loading}
                    title="Atalho: Alt+I"
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-50"
                  >
                    <Play className="h-4 w-4" /> Iniciar Atendimento
                  </button>
                )}
                <button
                  onClick={() => mudarStatus('encerrada')}
                  disabled={loading}
                  title="Atalho: Alt+E"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle className="h-4 w-4" /> Encerrar Atendimento
                </button>
                {atual.status === 'chamada' && (
                  <button
                    onClick={() => mudarStatus('nao_compareceu')}
                    disabled={loading}
                    className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:opacity-50"
                  >
                    <XCircle className="h-4 w-4" /> Não Compareceu
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                {atual.status === 'chamada' && (
                  <button
                    onClick={() => mudarStatus('chamada')}
                    disabled={loading}
                    title="Atalho: Alt+R"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Rechamar no Painel
                  </button>
                )}
                <button
                  onClick={() => {
                    setShowReclassificar((v) => !v);
                    setShowTransfer(false);
                    if (atual) {
                      setReclassServicoId(atual.servico_id);
                    }
                  }}
                  disabled={loading}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                    showReclassificar
                      ? 'border-blue-300 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" /> Reclassificar
                </button>
                <button
                  onClick={() => {
                    setShowTransfer((v) => !v);
                    setShowReclassificar(false);
                  }}
                  disabled={loading}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                    showTransfer
                      ? 'border-blue-300 bg-blue-50 text-blue-800'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" /> Transferir
                </button>
              </div>
            </div>
          </div>

          {/* Histórico Rápido do Cidadão */}
          {showClienteHist && atual.cliente_id && (
            <div className="ml-2 rounded-xl border border-blue-100 bg-blue-50/40 p-4 space-y-2">
              <p className="text-xs font-bold text-blue-900">Histórico recente de {atual.cliente_nome}</p>
              {clienteHist.length === 0 ? (
                <p className="text-xs text-slate-500">Primeiro atendimento registrado para este cidadão.</p>
              ) : (
                <div className="divide-y divide-blue-100/70 text-xs">
                  {clienteHist.map((h) => (
                    <div key={h.id} className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-slate-900 mr-2">{h.senha}</span>
                        <span className="font-semibold text-slate-700">{h.servico}</span>
                        <span className="ml-2 text-slate-500">({formatStatusLabel(h.status)})</span>
                        {h.observacao && <p className="text-slate-600 mt-0.5">Obs: {h.observacao}</p>}
                      </div>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {new Date(h.data_chegada).toLocaleDateString('pt-BR')}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Campo de Observação / Desfecho do Atendimento */}
          <div className="ml-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <FileText className="h-3.5 w-3.5 text-slate-400" /> Observação / Desfecho do Atendimento
              </label>
              <button
                type="button"
                onClick={salvarObsManual}
                disabled={savingObs}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <Save className="h-3 w-3" /> {savingObs ? 'Salvando...' : 'Salvar nota'}
              </button>
            </div>
            <textarea
              rows={2}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
              placeholder="Ex: Protocolo nº 4521 entregue, pendência orientada... (salvo automaticamente ao encerrar)"
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
            />
          </div>

          {showReclassificar && (
            <div className="ml-2 flex flex-wrap items-center gap-3 rounded-xl border border-blue-200 bg-blue-50/60 p-3.5">
              <span className="text-xs font-bold text-blue-900">Reclassificar na mesa:</span>
              <select
                value={reclassServicoId}
                onChange={(e) => setReclassServicoId(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
              >
                {servicos.map((s) => (
                  <option key={s.id} value={s.id}>{s.nome} ({s.sigla})</option>
                ))}
              </select>
              <select
                value={reclassPrioridadeId}
                onChange={(e) => setReclassPrioridadeId(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
              >
                {prioridades.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
              </select>
              <button
                onClick={reclassificar}
                disabled={loading}
                className="rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Confirmar Reclassificação
              </button>
            </div>
          )}

          {showTransfer && (
            <div className="ml-2 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <span className="text-xs font-bold text-slate-700">Transferir para serviço:</span>
              <select
                value={transferServicoId}
                onChange={(e) => setTransferServicoId(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm"
              >
                {servicos.map((s) => <option key={s.id} value={s.id}>{s.nome} ({s.sigla})</option>)}
              </select>
              <button
                onClick={transferir}
                disabled={loading}
                className="rounded-xl bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
              >
                Confirmar Transferência
              </button>
            </div>
          )}
        </section>
      ) : (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-dashed border-slate-300/90 bg-white/80 px-6 py-5">
          <div className="flex items-center gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
              <Headset className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-slate-800">
                {sessao ? 'Guichê livre — pronto para atender' : 'Nenhum local de atendimento aberto'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5">
                {sessao
                  ? fila.length > 0
                    ? `Há ${fila.length} senha(s) aguardando na sua fila. Pressione Alt+C ou clique em "Chamar Próximo".`
                    : 'Não há senhas aguardando no momento. A lista atualiza automaticamente.'
                  : 'Selecione o tipo e número do local acima e clique em "Abrir Local" para começar a chamar senhas.'}
              </p>
            </div>
          </div>
          {sessao && fila.length > 0 && (
            <button
              onClick={chamarProximo}
              disabled={!inicializado || loading}
              className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800 disabled:opacity-50"
            >
              <BellRing className="h-4 w-4" /> Chamar Próximo
            </button>
          )}
        </section>
      )}

      {/* Legenda discreta de atalhos */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1 font-semibold text-slate-500">
          <Keyboard className="h-3.5 w-3.5" /> Atalhos:
        </span>
        <span><kbd className="rounded bg-white border border-slate-200 px-1.5 py-0.5 font-mono text-slate-600">Alt+C</kbd> Chamar Próximo</span>
        <span><kbd className="rounded bg-white border border-slate-200 px-1.5 py-0.5 font-mono text-slate-600">Alt+I</kbd> Iniciar</span>
        <span><kbd className="rounded bg-white border border-slate-200 px-1.5 py-0.5 font-mono text-slate-600">Alt+E</kbd> Encerrar</span>
        <span><kbd className="rounded bg-white border border-slate-200 px-1.5 py-0.5 font-mono text-slate-600">Alt+R</kbd> Rechamar</span>
      </div>

      {/* Waiting Queue & Operator History */}
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-slate-900">
              Fila de Espera <span className="text-slate-400 font-semibold tabular-nums">({fila.length})</span>
            </h2>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAgruparPorServico((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
              >
                <Layers className="h-3.5 w-3.5" /> {agruparPorServico ? 'Lista Geral' : 'Agrupar por Serviço'}
              </button>
              <button
                onClick={carregarDados}
                className="rounded-lg px-2 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
              >
                Atualizar
              </button>
            </div>
          </div>
          {fila.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-10 text-center">
              <p className="text-sm font-medium text-slate-500">Nenhuma senha aguardando para seus serviços.</p>
            </div>
          ) : agruparPorServico ? (
            <div className="space-y-4">
              {filaAgrupada.map(([servicoNome, items]) => (
                <div key={servicoNome} className="rounded-xl border border-slate-200/70 bg-slate-50/60 p-3.5">
                  <div className="mb-1.5 flex items-center justify-between border-b border-slate-200/70 pb-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">{servicoNome}</span>
                    <span className="rounded-full bg-blue-700 px-2 py-0.5 text-[10px] font-bold text-white tabular-nums">
                      {items.length}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-200/60">
                    {items.map(renderFilaRow)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {fila.map(renderFilaRow)}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
          <h2 className="mb-4 text-base font-bold text-slate-900">Meu Histórico Recente</h2>
          {historico.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-10 text-center">
              <p className="text-sm font-medium text-slate-500">Nenhum atendimento finalizado nesta sessão.</p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {historico.map((item) => (
                <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="font-mono text-sm font-bold text-slate-900">{item.senha}</span>
                    <span className="text-xs text-slate-600 truncate">{item.servico_nome}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${historyStatusStyle(item.status)}`}>
                      {formatStatusLabel(item.status)}
                    </span>
                  </div>
                  <button
                    onClick={() => desfazer(item.id)}
                    disabled={loading}
                    title="Devolver para a fila"
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
                  >
                    <RotateCcw className="h-3 w-3" /> Desfazer
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Modal Fura-Fila (Chamada Específica com Justificativa Obrigatória) */}
      {furaFilaTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                  <Zap className="h-4 w-4" />
                </div>
                <h3 className="font-bold text-slate-900">Chamada Específica ({furaFilaTarget.senha})</h3>
              </div>
              <button
                onClick={() => setFuraFilaTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Fechar modal"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-6 space-y-4">
              <p className="text-xs leading-relaxed text-slate-600">
                Você está chamando a senha <strong className="font-mono text-slate-900">{furaFilaTarget.senha}</strong> ({furaFilaTarget.servico_nome}) fora da ordem automática. Esta ação será registrada na trilha de auditoria.
              </p>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">Justificativa obrigatória</label>
                <textarea
                  rows={3}
                  value={furaFilaJustificativa}
                  onChange={(e) => setFuraFilaJustificativa(e.target.value)}
                  placeholder="Ex: Retorno de documentação, atendimento prioritário urgente..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
                  autoFocus
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-100 bg-slate-50/80 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setFuraFilaTarget(null)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarFuraFila}
                disabled={loading || !furaFilaJustificativa.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-45"
              >
                <Zap className="h-3.5 w-3.5" /> Confirmar Chamada
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
