import { useEffect, useRef, useState } from 'react';
import { ArrowRightLeft, BellRing, CheckCircle, Lock, Play, Power, RefreshCw, RotateCcw, XCircle } from 'lucide-react';
import { api, type Atendimento, type Servico, type SessaoAtendimento, type TipoLocal, type User } from '../api/client';

export function AtendimentoPage({ user }: { user: User }) {
  const [sessao, setSessao] = useState<SessaoAtendimento | null>(null);
  const [fila, setFila] = useState<Atendimento[]>([]);
  const [historico, setHistorico] = useState<Atendimento[]>([]);
  const [atual, setAtual] = useState<Atendimento | null>(null);
  const [tiposLocal, setTiposLocal] = useState<TipoLocal[]>([]);
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [tipoLocalId, setTipoLocalId] = useState<number>(1);
  const [numeroLocal, setNumeroLocal] = useState(user.ultimo_numero_local || '01');
  const [transferServicoId, setTransferServicoId] = useState<number>(0);
  const [showTransfer, setShowTransfer] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgType, setMsgType] = useState<'success' | 'warning'>('warning');
  const [loading, setLoading] = useState(false);
  const [inicializado, setInicializado] = useState(false);
  const requestSeqRef = useRef(0);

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

  async function carregarDados() {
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
  }

  useEffect(() => {
    api.catalogos().then((c) => {
      setTiposLocal(c.tipos_local);
      setServicos(c.servicos);
      if (c.tipos_local.length > 0) setTipoLocalId(c.tipos_local[0].id);
      if (c.servicos.length > 0) setTransferServicoId(c.servicos[0].id);
    });
    carregarDados();
    const id = setInterval(carregarDados, 5000);
    return () => clearInterval(id);
  }, []);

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

  async function chamarEspecifico(id: number) {
    if (atual) return;
    setLoading(true);
    setMsg('');
    requestSeqRef.current++;
    try {
      const res = await api.chamarEspecifico(id, {});
      setAtual(res);
      showNotice(`Senha ${res.senha} chamada no painel.`, 'success');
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
      showNotice(`Senha ${senhaAtual} transferida com sucesso.`, 'success');
      await carregarDados();
    } catch (err) {
      showNotice(err instanceof Error ? err.message : 'Erro ao transferir senha', 'warning');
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Mesa de Atendimento</h2>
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
                onClick={() => setShowTransfer((v) => !v)}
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
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Fila de Espera ({fila.length})</h3>
            <button onClick={carregarDados} className="text-xs font-medium text-blue-600 hover:underline">Atualizar</button>
          </div>
          {fila.length === 0 ? (
            <p className="text-sm text-slate-500">Nenhuma senha aguardando para seus serviços.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {fila.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-lg font-bold text-slate-900">{item.senha}</span>
                      <span className="text-sm text-slate-600">{item.servico_nome}</span>
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-white" style={{ backgroundColor: item.prioridade_cor || '#2563EB' }}>
                        {item.prioridade_nome}
                      </span>
                    </div>
                    {item.cliente_nome && <p className="text-xs text-slate-500">{item.cliente_nome}</p>}
                  </div>
                  <button
                    onClick={() => chamarEspecifico(item.id)}
                    disabled={!inicializado || loading || !!atual || !sessao}
                    className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-40"
                  >
                    Chamar
                  </button>
                </div>
              ))}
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
    </div>
  );
}
