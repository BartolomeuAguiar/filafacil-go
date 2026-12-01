import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  BellRing,
  CheckCircle,
  Clock,
  Layers,
  Lock,
  Play,
  Power,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  TrendingUp,
  Wifi,
  WifiOff,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { api, type Atendimento, type Prioridade, type Servico, type SessaoAtendimento, type TipoLocal, type User } from '../api/client';
import { useQueueRealtime } from '../hooks/useQueueRealtime';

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

  const carregarDados = useCallback(async () => {
    const seq = ++requestSeqRef.current;
    try {
      const [s, f, h] = await Promise.all([
        api.sessao.get(),
        api.filaEspera(user.unidade_id || 1),
        api.historicoOperador(),
      ]);
      if (seq !== requestSeqRef.current) return;
      const ticketAtivo = s.active_ticket ?? null;
      setSessao(s.session);
      setAtual(ticketAtivo);
      if (!ticketAtivo) {
        setShowTransfer(false);
        setShowReclassificar(false);
      }
      setFila(f.items);
      setHistorico(h.items);
    } catch {
      // ignora erro transitório
    } finally {
      if (seq === requestSeqRef.current) {
        setInicializado(true);
      }
    }
  }, [user.unidade_id]);

  const { connected: wsConnected } = useQueueRealtime(carregarDados, user.unidade_id || 1);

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
    if (atual) return;
    setLoading(true);
    setMsg('');
    requestSeqRef.current++;
    try {
      const res = await api.chamarProximo({ unidade_id: user.unidade_id || 1 });
      if (res.empty) {
        showNotice(res.message || 'Fila vazia.', 'warning');
      } else {
        setAtual(res);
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
      setAtual(res);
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

  async function mudarStatus(status: string) {
    if (!atual) return;
    const senhaAtual = atual.senha;
    setLoading(true);
    setMsg('');
    requestSeqRef.current++;
    try {
      const updated = await api.atualizarStatus(atual.id, status);
      if (status === 'encerrada' || status === 'nao_compareceu' || status === 'cancelada') {
        setAtual(null);
        setShowTransfer(false);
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

  async function transferir() {
    if (!atual || !transferServicoId) return;
    const senhaAtual = atual.senha;
    setLoading(true);
    setMsg('');
    requestSeqRef.current++;
    try {
      await api.transferir(atual.id, transferServicoId);
      setAtual(null);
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
    const pts = item.prioridade_dinamica ?? item.prioridade_peso ?? 0;
    return (
      <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-base font-bold text-slate-900">{item.senha}</span>
            {!agruparPorServico && <span className="text-sm text-slate-600">{item.servico_nome}</span>}
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
              style={{ backgroundColor: item.prioridade_cor || '#2563EB' }}
            >
              {item.prioridade_nome}
            </span>
          </div>
          {item.cliente_nome && <p className="text-xs text-slate-500 truncate">{item.cliente_nome}</p>}
        </div>
        <div className="flex items-center gap-2">
          <span
            title="Prioridade dinâmica acumulada por envelhecimento"
            className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700"
          >
            <TrendingUp className="h-3 w-3 text-blue-600" /> {pts} pts
          </span>
          <span
            title="Tempo de espera na fila"
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
              espera > 15 ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-600'
            }`}
          >
            <Clock className="h-3 w-3" /> {espera}m
          </span>
          <button
            onClick={() => abrirFuraFila(item)}
            disabled={!inicializado || loading || !!atual || !sessao}
            title="Chamar esta senha específica com justificativa"
            className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-40"
          >
            <Zap className="h-3 w-3" /> Chamar
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-2xl font-bold text-slate-900">Mesa de Atendimento</h2>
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
          <p className="text-sm text-slate-500">Atendente: {user.nome_atendimento || user.username}</p>
        </div>

        {sessao ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
              <Lock className="h-3.5 w-3.5" /> {sessao.tipo_local_nome} {sessao.numero_local} (Ativo)
            </span>
            <button
              onClick={chamarProximo}
              disabled={!inicializado || loading || !!atual}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              <BellRing className="h-4 w-4" /> Chamar Próximo
            </button>
            <button
              onClick={encerrarSessao}
              disabled={!inicializado || loading || !!atual}
              title="Liberar local de atendimento"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <Power className="h-3.5 w-3.5" /> Sair do Local
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <select
              value={tipoLocalId}
              onChange={(e) => setTipoLocalId(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {tiposLocal.map((tl) => (
                <option key={tl.id} value={tl.id}>{tl.nome}</option>
              ))}
            </select>
            <input
              type="text"
              value={numeroLocal}
              onChange={(e) => setNumeroLocal(e.target.value)}
              className="w-20 rounded-lg border border-slate-300 px-3 py-2 text-sm text-center font-semibold"
              placeholder="01"
            />
            <button
              onClick={iniciarSessao}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <Lock className="h-4 w-4" /> Abrir Local
            </button>
          </div>
        )}
      </div>

      {msg && (
        <div
          className={`rounded-lg border px-4 py-3 text-sm ${
            msgType === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          {msg}
        </div>
      )}

      {atual && (
        <div className="rounded-2xl border border-blue-200 bg-white p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span
                className={`inline-block rounded-full px-3 py-1 text-xs font-semibold uppercase ${
                  atual.status === 'em_atendimento'
                    ? 'bg-indigo-100 text-indigo-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {atual.status === 'em_atendimento' ? 'Em Atendimento' : 'Chamada — Aguardando cidadão'}
              </span>
              <h3 className="mt-2 text-4xl font-black text-slate-900">{atual.senha}</h3>
              {atual.cliente_nome && (
                <p className="text-base font-bold text-slate-800">{atual.cliente_nome}</p>
              )}
              <p className="text-sm text-slate-600">
                {atual.servico_nome} • {atual.prioridade_nome} • {atual.tipo_local_nome} {atual.numero_local}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {atual.status === 'chamada' && (
                <>
                  <button
                    onClick={() => mudarStatus('chamada')}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw className="h-4 w-4" /> Rechamar
                  </button>
                  <button
                    onClick={() => mudarStatus('em_atendimento')}
                    disabled={loading}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    <Play className="h-4 w-4" /> Iniciar
                  </button>
                </>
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                <SlidersHorizontal className="h-4 w-4" /> Reclassificar
              </button>
              <button
                onClick={() => {
                  setShowTransfer((v) => !v);
                  setShowReclassificar(false);
                }}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"
              >
                <ArrowRightLeft className="h-4 w-4" /> Transferir
              </button>
              <button
                onClick={() => mudarStatus('encerrada')}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle className="h-4 w-4" /> Encerrar
              </button>
              {atual.status === 'chamada' && (
                <button
                  onClick={() => mudarStatus('nao_compareceu')}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  <XCircle className="h-4 w-4" /> Não Compareceu
                </button>
              )}
            </div>
          </div>

          {showReclassificar && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-indigo-50/60 p-3 border border-indigo-200">
              <span className="text-xs font-semibold text-indigo-800">Reclassificar na mesa:</span>
              <select
                value={reclassServicoId}
                onChange={(e) => setReclassServicoId(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                {servicos.map((s) => (
                  <option key={s.id} value={s.id}>{s.nome} ({s.sigla})</option>
                ))}
              </select>
              <select
                value={reclassPrioridadeId}
                onChange={(e) => setReclassPrioridadeId(Number(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                {prioridades.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
              </select>
              <button
                onClick={reclassificar}
                disabled={loading}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Confirmar Reclassificação
              </button>
            </div>
          )}

          {showTransfer && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl bg-slate-50 p-3 border border-slate-200">
              <span className="text-xs font-medium text-slate-600">Transferir para serviço:</span>
              <select value={transferServicoId} onChange={(e) => setTransferServicoId(Number(e.target.value))} className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm">
                {servicos.map((s) => <option key={s.id} value={s.id}>{s.nome} ({s.sigla})</option>)}
              </select>
              <button onClick={transferir} disabled={loading} className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700">
                Confirmar Transferência
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-semibold text-slate-900">Fila de Espera ({fila.length})</h3>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAgruparPorServico((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
              >
                <Layers className="h-3 w-3" /> {agruparPorServico ? 'Ver Lista Geral' : 'Agrupar por Serviço'}
              </button>
              <button onClick={carregarDados} className="text-xs font-medium text-blue-600 hover:underline">
                Atualizar
              </button>
            </div>
          </div>
          {fila.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma senha aguardando para seus serviços.</p>
          ) : agruparPorServico ? (
            <div className="space-y-4">
              {filaAgrupada.map(([servicoNome, items]) => (
                <div key={servicoNome} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                  <div className="mb-1 flex items-center justify-between border-b border-slate-200/70 pb-1.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-600">{servicoNome}</span>
                    <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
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
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="mb-4 font-semibold text-slate-900">Meu Histórico Recente</h3>
          {historico.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhum atendimento recente.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {historico.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-3">
                  <div>
                    <span className="font-mono font-bold text-slate-900">{item.senha}</span>
                    <span className="ml-2 text-xs text-slate-500">{item.servico_nome} • {formatStatusLabel(item.status)}</span>
                  </div>
                  <button
                    onClick={() => desfazer(item.id)}
                    disabled={loading}
                    title="Devolver para a fila"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3 w-3" /> Desfazer
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Modal Fura-Fila (Chamada Específica com Justificativa Obrigatória) */}
      {furaFilaTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div className="flex items-center gap-2">
                <Zap className="h-5 w-5 text-amber-500" />
                <h3 className="font-bold text-slate-900">Chamada Específica ({furaFilaTarget.senha})</h3>
              </div>
              <button onClick={() => setFuraFilaTarget(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600">
                Você está chamando a senha <strong>{furaFilaTarget.senha}</strong> ({furaFilaTarget.servico_nome}) fora da ordem automática. Esta ação será registrada na trilha de auditoria.
              </p>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Justificativa obrigatória</label>
                <textarea
                  rows={3}
                  value={furaFilaJustificativa}
                  onChange={(e) => setFuraFilaJustificativa(e.target.value)}
                  placeholder="Ex: Retorno de documentação, atendimento prioritário urgente..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  autoFocus
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button
                type="button"
                onClick={() => setFuraFilaTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmarFuraFila}
                disabled={loading || !furaFilaJustificativa.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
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
