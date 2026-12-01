import { useEffect, useState, type FormEvent } from 'react';
import { UserPlus } from 'lucide-react';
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
        <h2 className="text-2xl font-bold text-slate-900">Clientes / Cidadãos</h2>
        <p className="text-sm text-slate-500">Cadastro e consulta rápida por nome ou documento</p>
      </div>

      <form onSubmit={salvar} className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Nome</label>
          <input value={nome} onChange={(e) => setNome(e.target.value)} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">CPF / Documento</label>
          <input value={documento} onChange={(e) => setDocumento(e.target.value)} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-600">Telefone</label>
          <input value={telefone} onChange={(e) => setTelefone(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
          <UserPlus className="h-4 w-4" /> Salvar Cliente
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex gap-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nome ou documento..." className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button onClick={() => carregar(q)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium hover:bg-slate-50">Buscar</button>
        </div>
        <div className="divide-y divide-slate-100">
          {items.map((c) => (
            <div key={c.id} className="flex items-center justify-between py-2.5 text-sm">
              <div><span className="font-semibold">{c.nome}</span> <span className="ml-2 text-slate-500">{c.tipo_documento}: {c.documento}</span></div>
              <span className="text-xs text-slate-500">{c.telefone}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
