import { useEffect, useState } from 'react';
import { BellRing, CheckCircle, Play, RefreshCw, XCircle } from 'lucide-react';
import { api, type Atendimento, type TipoLocal, type User } from '../api/client';

export function AtendimentoPage({ user }: { user: User }) {
  const [fila, setFila] = useState<Atendimento[]>([]);
  const [atual, setAtual] = useState<Atendimento | null>(null);
  const [tiposLocal, setTiposLocal] = useState<TipoLocal[]>([]);
  const [tipoLocalId, setTipoLocalId] = useState<number | undefined>(undefined);
  const [numeroLocal, setNumeroLocal] = useState(user.ultimo_numero_local || '01');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(false);

  async function carregarFila() {
    try {
      const res = await api.filaEspera(user.unidade_id || 1);
      setFila(res.items);
    } catch {
      // ignora erro transitório
    }
  }

  useEffect(() => {
    api.catalogos().then((c) => {
      setTiposLocal(c.tipos_local);
      if (c.tipos_local.length > 0) setTipoLocalId(c.tipos_local[0].id);
    });
    carregarFila();
    const id = setInterval(carregarFila, 5000);
    return () => clearInterval(id);
  }, []);

  async function chamarProximo() {
    setLoading(true);
    setMsg('');
    try {
      const res = await api.chamarProximo({
        unidade_id: user.unidade_id || 1,
        tipo_local_id: tipoLocalId,
        numero_local: numeroLocal,
      });
      if (res.empty) {
        setMsg(res.message || 'Fila vazia.');
      } else {
        setAtual(res);
        await carregarFila();
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao chamar senha');
    } finally {
      setLoading(false);
    }
  }

  async function mudarStatus(status: string) {
    if (!atual) return;
    setLoading(true);
    try {
      const updated = await api.atualizarStatus(atual.id, status);
      if (status === 'encerrada' || status === 'nao_compareceu' || status === 'cancelada') {
        setAtual(null);
      } else {
        setAtual(updated);
      }
      await carregarFila();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao atualizar status');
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

        <div className="flex items-center gap-2">
          <select
            value={tipoLocalId ?? ''}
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
            onClick={chamarProximo}
            disabled={loading || !!atual}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <BellRing className="h-4 w-4" /> Chamar Próximo
          </button>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{msg}</div>
      )}

      {atual && (
        <div className="rounded-2xl border border-blue-200 bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="inline-block rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700 uppercase">
                {atual.status.replace('_', ' ')}
              </span>
              <h3 className="mt-2 text-4xl font-black text-slate-900">{atual.senha}</h3>
              <p className="text-sm text-slate-600">
                {atual.servico_nome} • {atual.prioridade_nome} • {atual.tipo_local_nome} {atual.numero_local}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => mudarStatus('chamada')}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium hover:bg-slate-50"
              >
                <RefreshCw className="h-4 w-4" /> Rechamar
              </button>
              {atual.status === 'chamada' && (
                <button
                  onClick={() => mudarStatus('em_atendimento')}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <Play className="h-4 w-4" /> Iniciar
                </button>
              )}
              <button
                onClick={() => mudarStatus('encerrada')}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <CheckCircle className="h-4 w-4" /> Encerrar
              </button>
              <button
                onClick={() => mudarStatus('nao_compareceu')}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white hover:bg-rose-700"
              >
                <XCircle className="h-4 w-4" /> Não Compareceu
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-semibold text-slate-900">Fila de Espera ({fila.length})</h3>
          <button onClick={carregarFila} className="text-xs font-medium text-blue-600 hover:underline">
            Atualizar
          </button>
        </div>
        {fila.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhuma senha aguardando.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {fila.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-3">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-lg font-bold text-slate-900">{item.senha}</span>
                  <span className="text-sm text-slate-600">{item.servico_nome}</span>
                </div>
                <span
                  className="rounded-full px-2.5 py-0.5 text-xs font-semibold text-white"
                  style={{ backgroundColor: item.prioridade_cor || '#2563EB' }}
                >
                  {item.prioridade_nome}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
