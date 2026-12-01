import { useEffect, useState, type FormEvent } from 'react';
import { Search, UserPlus, Users } from 'lucide-react';
import { api } from '../api/client';

export function ClientesPage() {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<{ id: number; nome: string; tipo_documento: string; documento: string; telefone: string; email: string }[]>([]);
  const [nome, setNome] = useState('');
  const [documento, setDocumento] = useState('');
  const [telefone, setTelefone] = useState('');

  async function carregar(query = q) {
    const res = await api.clientes.list(query);
    setItems(res.items);
  }

  useEffect(() => {
    carregar('').catch(() => {});
  }, []);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    await api.clientes.create({ nome, tipo_documento: 'CPF', documento, telefone, email: '' });
    setNome('');
    setDocumento('');
    setTelefone('');
    await carregar('');
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Clientes & Cidadãos</h1>
        <p className="mt-1 text-sm text-slate-500">Cadastro simplificado e consulta rápida por nome ou documento</p>
      </div>

      <form
        onSubmit={salvar}
        className="grid gap-4 sm:grid-cols-12 items-end rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs"
      >
        <div className="sm:col-span-4">
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Nome completo</label>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="Ex: Maria da Silva"
            required
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">CPF / Documento</label>
          <input
            value={documento}
            onChange={(e) => setDocumento(e.target.value)}
            placeholder="000.000.000-00"
            required
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-mono focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
          />
        </div>
        <div className="sm:col-span-3">
          <label className="mb-1.5 block text-xs font-semibold text-slate-600">Telefone</label>
          <input
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            placeholder="(00) 00000-0000"
            className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-3 focus:ring-blue-600/10"
          />
        </div>
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-800"
          >
            <UserPlus className="h-4 w-4" /> Salvar
          </button>
        </div>
      </form>

      <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-2xs space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900">
            Base de Cidadãos <span className="text-slate-400 font-semibold tabular-nums">({items.length})</span>
          </h2>
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && carregar(q)}
                placeholder="Buscar por nome ou documento..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-3 text-sm focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
            <button
              onClick={() => carregar(q)}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Buscar
            </button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/60 py-12 text-center">
            <Users className="h-8 w-8 text-slate-300 mb-2" />
            <p className="text-sm font-semibold text-slate-600">Nenhum cliente encontrado</p>
            <p className="text-xs text-slate-400 mt-0.5">Cadastre um cidadão acima ou refine os termos da busca.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((c) => (
              <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div>
                  <span className="font-semibold text-slate-900">{c.nome}</span>
                  <span className="ml-2.5 rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs text-slate-600">
                    {c.tipo_documento}: {c.documento}
                  </span>
                </div>
                <span className="text-xs font-medium text-slate-500">{c.telefone || '—'}</span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
