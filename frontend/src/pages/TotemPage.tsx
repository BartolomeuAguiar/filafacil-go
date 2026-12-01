import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, Printer, Ticket } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { api, type Atendimento, type Catalogos, type PrintConfig } from '../api/client';
import { TicketReceipt } from '../components/TicketReceipt';

export function TotemPage() {
  const [searchParams] = useSearchParams();
  const unidadeParam = Number(searchParams.get('unidade_id') || 0);

  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const [unidadeId, setUnidadeId] = useState<number>(unidadeParam || 1);
  const [step, setStep] = useState<'prioridade' | 'servico' | 'confirmacao'>('prioridade');
  const [prioridadeId, setPrioridadeId] = useState<number | null>(null);
  const [ticket, setTicket] = useState<Atendimento | null>(null);
  const [printCfg, setPrintCfg] = useState<PrintConfig | undefined>(undefined);
  const [countdown, setCountdown] = useState(8);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.catalogos().then((c) => {
      setCatalogos(c);
      if (!unidadeParam && c.unidades.length > 0) {
        setUnidadeId(c.unidades[0].id);
      }
    }).catch((err) => setError(err instanceof Error ? err.message : 'Erro ao carregar serviços'));
  }, [unidadeParam]);

  useEffect(() => {
    if (step !== 'confirmacao') return;
    if (countdown <= 0) {
      reiniciar();
      return;
    }
    const t = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [step, countdown]);

  function reiniciar() {
    setStep('prioridade');
    setPrioridadeId(null);
    setTicket(null);
    setError('');
    setCountdown(8);
  }

  async function emitirNoTotem(servicoId: number) {
    if (!prioridadeId) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.totemEmitir(unidadeId, servicoId, prioridadeId);
      setTicket(res.ticket);
      setPrintCfg(res.config);
      setCountdown(8);
      setStep('confirmacao');
      if (res.config?.auto_imprimir && res.config?.modo_conexao !== 'ip_rede') {
        setTimeout(() => window.print(), 200);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao emitir senha');
    } finally {
      setLoading(false);
    }
  }

  const unidadeAtual = catalogos?.unidades.find((u) => u.id === unidadeId);
  const prioridadeAtual = catalogos?.prioridades.find((p) => p.id === prioridadeId);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 text-white p-6 flex flex-col justify-between">
      <div className="no-print mx-auto w-full max-w-4xl flex-1 flex flex-col justify-center space-y-8">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-400/30 bg-blue-500/10 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-blue-300">
            <Ticket className="h-4 w-4" /> Autoatendimento — Totem
          </div>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight">
            {unidadeAtual?.nome || 'Retire sua Senha'}
          </h1>
          <p className="text-sm sm:text-base text-slate-300">
            {step === 'prioridade' && 'Passo 1 de 2 — Toque no tipo de atendimento desejado'}
            {step === 'servico' && `Passo 2 de 2 — Selecione o serviço (${prioridadeAtual?.nome || ''})`}
            {step === 'confirmacao' && 'Senha emitida com sucesso! Retire seu comprovante.'}
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-400/40 bg-rose-950/60 px-4 py-3 text-center text-sm text-rose-200">
            {error}
          </div>
        )}

        {step === 'prioridade' && (
          <div className="grid gap-5 sm:grid-cols-2">
            {catalogos?.prioridades.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  setPrioridadeId(p.id);
                  setStep('servico');
                }}
                className="group rounded-3xl border-2 border-white/15 bg-white/10 p-8 text-center backdrop-blur-sm transition hover:scale-[1.02] hover:border-blue-400 hover:bg-white/15 active:scale-[0.99]"
              >
                <span
                  className="mx-auto mb-4 block h-4 w-16 rounded-full"
                  style={{ backgroundColor: p.cor_hex || '#3B82F6' }}
                />
                <div className="text-2xl sm:text-3xl font-black uppercase tracking-wide">{p.nome}</div>
                <div className="mt-2 text-xs text-slate-300">
                  {p.peso > 0 ? 'Atendimento prioritário conforme legislação' : 'Atendimento convencional'}
                </div>
              </button>
            ))}
          </div>
        )}

        {step === 'servico' && (
          <div className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {catalogos?.servicos.map((sv) => (
                <button
                  key={sv.id}
                  disabled={loading}
                  onClick={() => emitirNoTotem(sv.id)}
                  className="rounded-3xl border-2 border-white/15 bg-white/10 p-6 text-left backdrop-blur-sm transition hover:scale-[1.02] hover:border-emerald-400 hover:bg-white/15 disabled:opacity-50"
                >
                  <div className="inline-block rounded-xl bg-blue-500/30 px-3 py-1 font-mono text-sm font-black text-blue-200">
                    {sv.sigla}
                  </div>
                  <div className="mt-3 text-xl font-bold">{sv.nome}</div>
                  {sv.descricao && <p className="mt-1 text-xs text-slate-300">{sv.descricao}</p>}
                </button>
              ))}
            </div>
            <div className="text-center">
              <button
                onClick={() => setStep('prioridade')}
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-6 py-3 text-sm font-semibold text-white hover:bg-white/20"
              >
                <ArrowLeft className="h-4 w-4" /> Voltar
              </button>
            </div>
          </div>
        )}

        {step === 'confirmacao' && ticket && (
          <div className="rounded-3xl border border-emerald-400/30 bg-white/10 p-8 text-center backdrop-blur-sm space-y-6">
            <div className="inline-flex items-center gap-2 text-emerald-300 font-bold text-lg">
              <CheckCircle2 className="h-6 w-6" /> Senha Gerada!
            </div>
            <div className="text-7xl sm:text-8xl font-black tracking-widest text-white">{ticket.senha}</div>
            <div className="text-lg font-semibold text-blue-200 uppercase">
              {ticket.servico_nome} • {ticket.prioridade_nome}
            </div>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-6 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400"
              >
                <Printer className="h-4 w-4" /> Imprimir Comprovante
              </button>
              <button
                onClick={reiniciar}
                className="rounded-xl border border-white/20 bg-white/10 px-6 py-3 text-sm font-semibold text-white hover:bg-white/20"
              >
                Nova Senha ({countdown}s)
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Área de impressão oculta na tela normal, visível apenas ao imprimir */}
      {ticket && (
        <div className="hidden print:block print:bg-white">
          <TicketReceipt ticket={ticket} config={printCfg} />
        </div>
      )}

      <footer className="no-print text-center text-xs text-slate-500 pt-6">
        FilaFácil Go — Autoatendimento
      </footer>
    </div>
  );
}
