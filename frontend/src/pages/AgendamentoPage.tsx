import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, CalendarCheck, CheckSquare } from 'lucide-react';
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
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Agendamentos & Check-in</h1>
        <p className="mt-1 text-sm text-slate-500">Agende horários de atendimento e realize o check-in presencial na chegada</p>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          {msg}
        </div>
      )}

      <form
        onSubmit={criar}
        className="grid gap-4 sm:grid-cols-6 items-end rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs"
      >
        <div className="sm:col-span-2">
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Nome do Cidadão</label>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Nome completo"
            required
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Documento</label>
          <input
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            placeholder="CPF ou RG"
            required
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
          />
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Serviço</label>
          <select
            value={servicoId}
            onChange={(e) => setServicoId(Number(e.target.value))}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
          >
            {catalogos?.servicos.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Data / Hora</label>
          <div className="flex gap-1.5">
            <input
              type="date"
              value={dataAg}
              onChange={(e) => setDataAg(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
            />
            <input
              type="time"
              value={horario}
              onChange={(e) => setHorario(e.target.value)}
              className="w-24 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
            />
          </div>
        </div>
        <button
          type="submit"
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800"
        >
          <CalendarCheck className="h-4 w-4" /> Agendar
        </button>
      </form>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            Agendamentos Registrados <span className="text-slate-400 font-semibold tabular-nums">({items.length})</span>
          </h2>
        </div>
        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-center">
            <Calendar className="h-8 w-8 text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-600">Nenhum agendamento registrado</p>
            <p className="text-xs text-slate-400 mt-0.5">Use o formulário acima para criar o primeiro agendamento.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((a) => (
              <div key={a.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md">
                      {a.codigo_confirmacao}
                    </span>
                    <span className="font-bold text-slate-900">{a.nome_cidadao}</span>
                  </div>
                  <p className="text-xs text-slate-500">
                    {a.servico_nome} • {a.data_agendamento} às {a.horario}
                  </p>
                </div>
                {a.status === 'agendado' ? (
                  <button
                    onClick={() => checkin(a.id)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-emerald-700"
                  >
                    <CheckSquare className="h-3.5 w-3.5" /> Fazer Check-in
                  </button>
                ) : (
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600 capitalize">
                    {a.status}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
