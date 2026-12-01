import { useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, ShieldCheck, Ticket } from 'lucide-react';
import { api, type Atendimento } from '../api/client';

export function ValidarSenhaPage() {
  const [codigo, setCodigo] = useState('');
  const [ticket, setTicket] = useState<Atendimento | null>(null);
  const [erro, setErro] = useState('');

  async function verificar(e: FormEvent) {
    e.preventDefault();
    setErro('');
    setTicket(null);
    try {
      const res = await api.validarSenha(codigo);
      if (res.valido && res.ticket) {
        setTicket(res.ticket);
      } else {
        setErro('Senha ou código verificador não encontrado.');
      }
    } catch {
      setErro('Senha ou código verificador não encontrado.');
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F4F6F9] px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-700 text-white">
            <Ticket className="h-4.5 w-4.5" />
          </div>
          <span className="text-lg font-extrabold tracking-tight text-slate-900">FilaFácil</span>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-white p-7 shadow-sm space-y-5">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight text-slate-900">Validar Senha / Código</h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Consulte a autenticidade e o status atual de uma senha emitida
              </p>
            </div>
          </div>

          <form onSubmit={verificar} className="flex gap-2">
            <input
              value={codigo}
              onChange={(e) => setCodigo(e.target.value)}
              placeholder="Ex: AG001 ou ABCD-1234"
              required
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 font-mono text-sm uppercase focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-3 focus:ring-blue-600/10"
            />
            <button
              type="submit"
              className="rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800"
            >
              Validar
            </button>
          </form>

          {erro && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{erro}</span>
            </div>
          )}

          {ticket && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-4 text-sm space-y-2">
              <div className="flex items-center gap-2 text-emerald-800 font-bold">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Senha Válida:</span>
                <span className="font-mono">{ticket.senha}</span>
              </div>
              <div className="grid gap-1 text-xs text-slate-700 pt-1 border-t border-emerald-200/70">
                <p><span className="text-slate-500">Unidade:</span> <strong>{ticket.unidade_nome}</strong></p>
                <p><span className="text-slate-500">Serviço:</span> <strong>{ticket.servico_nome}</strong> ({ticket.prioridade_nome})</p>
                <p>
                  <span className="text-slate-500">Status atual:</span>{' '}
                  <span className="font-semibold uppercase text-emerald-800">{ticket.status.replace('_', ' ')}</span>
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
