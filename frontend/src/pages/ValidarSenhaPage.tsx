import { useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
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
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-lg space-y-5">
        <div className="flex items-center gap-2 text-blue-600">
          <ShieldCheck className="h-6 w-6" />
          <h1 className="text-xl font-bold text-slate-900">Validar Senha / Código</h1>
        </div>
        <form onSubmit={verificar} className="flex gap-2">
          <input
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
            placeholder="Ex: AG001 ou ABCD-1234"
            required
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
          />
          <button type="submit" className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
            Validar
          </button>
        </form>
        {erro && <p className="text-sm text-rose-600">{erro}</p>}
        {ticket && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm space-y-1">
            <p className="font-bold text-emerald-800">Senha Válida: {ticket.senha}</p>
            <p>Unidade: {ticket.unidade_nome}</p>
            <p>Serviço: {ticket.servico_nome} ({ticket.prioridade_nome})</p>
            <p>Status atual: <span className="font-semibold uppercase">{ticket.status}</span></p>
          </div>
        )}
      </div>
    </div>
  );
}
