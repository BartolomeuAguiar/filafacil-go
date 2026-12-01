import { useEffect, useState, type FormEvent } from 'react';
import { CalendarCheck, CheckSquare } from 'lucide-react';
import { api, type Catalogos } from '../api/client';

export function AgendamentoPage() {
  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const [items, setItems] = useState<{ id: number; unidade_nome: string; servico_nome: string; nome_cidadao: string; documento: string; data_agendamento: string; horario: string; codigo_confirmacao: string; status: string }[]>([]);
  const [unidadeId, setUnidadeId] = useState(1);
  const [servicoId, setServicoId] = useState(1);
  const [nome, setNome] = useState('');
  const [documento, setDocumento] = useState('');
  const [dataAg, setDataAg] = useState(new Date().toISOString().slice(0, 10));
  const [horario, setHorario] = useState('09:00');
  const [msg, setMsg] = useState('');

  async function carregar() {
    const [cat, ags] = await Promise.all([api.catalogos(), api.agendamentos.list()]);
    setCatalogos(cat);
    if (cat.unidades.length > 0) setUnidadeId(cat.unidades[0].id);
    if (cat.servicos.length > 0) setServicoId(cat.servicos[0].id);
    setItems(ags.items);
  }

  useEffect(() => {
    carregar().catch(() => {});
  }, []);

  async function criar(e: FormEvent) {
    e.preventDefault();
    setMsg('');
    try {
      const res = await api.agendamentos.criarPublico({
        unidade_id: unidadeId,
        servico_id: servicoId,
        nome_cidadao: nome,
        documento,
        telefone: '',
        data_agendamento: dataAg,
        horario,
      });
      setMsg(`Agendamento criado! Código: ${res.codigo_confirmacao}`);
      setNome('');
      setDocumento('');
      await carregar();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao agendar');
    }
  }

  async function checkin(id: number) {
    const res = await api.agendamentos.checkin(id);
    setMsg(`Check-in realizado! Senha gerada: ${res.ticket.senha}`);
    await carregar();
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Agendamentos & Check-in</h2>
        <p className="text-sm text-slate-500">Agende atendimentos e realize o check-in presencial</p>
      </div>

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{msg}</div>}

      <form onSubmit={criar} className="grid gap-3 sm:grid-cols-6 items-end rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-slate-600">Nome do Cidadão</label>
          <input value={nome} onChange={(e) => setNome(e.target.value)} required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Documento</label>
          <input value={documento} onChange={(e) => setDocumento(e.target.value)} required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Serviço</label>
          <select value={servicoId} onChange={(e) => setServicoId(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
            {catalogos?.servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Data / Hora</label>
          <div className="flex gap-1">
            <input type="date" value={dataAg} onChange={(e) => setDataAg(e.target.value)} className="w-full rounded-lg border border-slate-300 px-2 py-2 text-xs" />
            <input type="time" value={horario} onChange={(e) => setHorario(e.target.value)} className="w-24 rounded-lg border border-slate-300 px-2 py-2 text-xs" />
          </div>
        </div>
        <button type="submit" className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
          <CalendarCheck className="h-4 w-4" /> Agendar
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm divide-y divide-slate-100">
        {items.length === 0 ? (
          <p className="text-sm text-slate-500">Nenhum agendamento registrado.</p>
        ) : items.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded mr-2">{a.codigo_confirmacao}</span>
              <span className="font-semibold text-slate-900">{a.nome_cidadao}</span>
              <span className="ml-2 text-xs text-slate-500">{a.servico_nome} • {a.data_agendamento} {a.horario}</span>
            </div>
            {a.status === 'agendado' ? (
              <button onClick={() => checkin(a.id)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700">
                <CheckSquare className="h-3.5 w-3.5" /> Check-in
              </button>
            ) : (
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">{a.status}</span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
