import { useEffect, useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { api, type Prioridade, type Role, type Servico, type Setor, type Unidade, type User } from '../api/client';

type Tab = 'unidades' | 'setores' | 'servicos' | 'prioridades' | 'usuarios';

export function CadastrosPage() {
  const [tab, setTab] = useState<Tab>('unidades');
  const [unidades, setUnidades] = useState<(Unidade & { ativo: boolean })[]>([]);
  const [setores, setSetores] = useState<Setor[]>([]);
  const [servicos, setServicos] = useState<(Servico & { ativo: boolean })[]>([]);
  const [prioridades, setPrioridades] = useState<(Prioridade & { fator_envelhecimento: number; ativo: boolean })[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [msg, setMsg] = useState('');

  // Form states
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [unidadeId, setUnidadeId] = useState(1);
  const [setorId, setSetorId] = useState<number | undefined>(undefined);
  const [peso, setPeso] = useState(0);
  const [corHex, setCorHex] = useState('#2563EB');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState<number | undefined>(undefined);

  async function carregarTudo() {
    try {
      const [u, st, sv, pr, us, rl] = await Promise.all([
        api.crud.listUnidades(),
        api.crud.listSetores(),
        api.crud.listServicos(),
        api.crud.listPrioridades(),
        api.crud.listUsers(),
        api.crud.listRoles(),
      ]);
      setUnidades(u.items);
      setSetores(st.items);
      setServicos(sv.items);
      setPrioridades(pr.items);
      setUsers(us.items);
      setRoles(rl.items);
      if (u.items.length > 0) setUnidadeId(u.items[0].id);
      if (st.items.length > 0) setSetorId(st.items[0].id);
      if (rl.items.length > 0) setRoleId(rl.items[0].id);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao carregar cadastros');
    }
  }

  useEffect(() => {
    carregarTudo();
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setMsg('');
    try {
      if (tab === 'unidades') {
        await api.crud.createUnidade({ nome, codigo: codigo.toUpperCase(), ativo: true });
      } else if (tab === 'setores') {
        await api.crud.createSetor({ unidade_id: unidadeId, nome, ativo: true });
      } else if (tab === 'servicos') {
        await api.crud.createServico({ setor_id: setorId, nome, sigla: codigo.toUpperCase(), descricao: '', ativo: true });
      } else if (tab === 'prioridades') {
        await api.crud.createPrioridade({ nome, peso, fator_envelhecimento: 10, cor_hex: corHex, ativo: true });
      } else if (tab === 'usuarios') {
        await api.crud.createUser({
          username,
          password,
          nome_completo: nome,
          nome_atendimento: nome.split(' ')[0] || username,
          email: '',
          role_id: roleId,
          unidade_id: unidadeId,
          is_superuser: false,
        });
      }
      setNome('');
      setCodigo('');
      setUsername('');
      setPassword('');
      await carregarTudo();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao salvar');
    }
  }

  async function handleDelete(kind: Tab, id: number) {
    setMsg('');
    try {
      if (kind === 'unidades') await api.crud.deleteUnidade(id);
      else if (kind === 'setores') await api.crud.deleteSetor(id);
      else if (kind === 'servicos') await api.crud.deleteServico(id);
      else if (kind === 'prioridades') await api.crud.deletePrioridade(id);
      await carregarTudo();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao excluir');
    }
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'unidades', label: 'Unidades' },
    { key: 'setores', label: 'Setores' },
    { key: 'servicos', label: 'Serviços' },
    { key: 'prioridades', label: 'Prioridades' },
    { key: 'usuarios', label: 'Usuários' },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Cadastros & Estrutura</h2>
        <p className="text-sm text-slate-500">Gerencie unidades, setores, serviços, prioridades e usuários</p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition ${
              tab === t.key ? 'bg-blue-600 text-white' : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{msg}</div>
      )}

      <form onSubmit={handleSubmit} className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {tab === 'usuarios' ? (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Usuário</label>
              <input value={username} onChange={(e) => setUsername(e.target.value)} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="atendente1" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Senha</label>
              <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="••••••" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Nome Completo</label>
              <input value={nome} onChange={(e) => setNome(e.target.value)} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Maria Silva" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Perfil (Role)</label>
              <select value={roleId ?? ''} onChange={(e) => setRoleId(Number(e.target.value))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                {roles.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
              </select>
            </div>
          </>
        ) : (
          <>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Nome</label>
              <input value={nome} onChange={(e) => setNome(e.target.value)} required className="rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Nome" />
            </div>
            {(tab === 'unidades' || tab === 'servicos') && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">{tab === 'unidades' ? 'Código' : 'Sigla'}</label>
                <input value={codigo} onChange={(e) => setCodigo(e.target.value)} required className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase" placeholder="EX" />
              </div>
            )}
            {tab === 'setores' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Unidade</label>
                <select value={unidadeId} onChange={(e) => setUnidadeId(Number(e.target.value))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  {unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                </select>
              </div>
            )}
            {tab === 'servicos' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Setor</label>
                <select value={setorId ?? ''} onChange={(e) => setSetorId(Number(e.target.value))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                </select>
              </div>
            )}
            {tab === 'prioridades' && (
              <>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Peso</label>
                  <input type="number" value={peso} onChange={(e) => setPeso(Number(e.target.value))} className="w-24 rounded-lg border border-slate-300 px-3 py-2 text-sm" />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Cor</label>
                  <input type="color" value={corHex} onChange={(e) => setCorHex(e.target.value)} className="h-9 w-14 rounded-lg border border-slate-300 p-1" />
                </div>
              </>
            )}
          </>
        )}

        <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700">
          <Plus className="h-4 w-4" /> Adicionar
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="divide-y divide-slate-100">
          {tab === 'unidades' && unidades.map((u) => (
            <div key={u.id} className="flex items-center justify-between py-3">
              <div><span className="font-semibold">{u.nome}</span> <span className="ml-2 font-mono text-xs text-slate-500">({u.codigo})</span></div>
              <button onClick={() => handleDelete('unidades', u.id)} className="text-rose-600 hover:text-rose-800"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          {tab === 'setores' && setores.map((s) => (
            <div key={s.id} className="flex items-center justify-between py-3">
              <span className="font-semibold">{s.nome}</span>
              <button onClick={() => handleDelete('setores', s.id)} className="text-rose-600 hover:text-rose-800"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          {tab === 'servicos' && servicos.map((sv) => (
            <div key={sv.id} className="flex items-center justify-between py-3">
              <div><span className="font-mono text-xs font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded mr-2">{sv.sigla}</span><span className="font-semibold">{sv.nome}</span></div>
              <button onClick={() => handleDelete('servicos', sv.id)} className="text-rose-600 hover:text-rose-800"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          {tab === 'prioridades' && prioridades.map((p) => (
            <div key={p.id} className="flex items-center justify-between py-3">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full" style={{ backgroundColor: p.cor_hex }} />
                <span className="font-semibold">{p.nome}</span>
                <span className="text-xs text-slate-500">Peso: {p.peso}</span>
              </div>
              <button onClick={() => handleDelete('prioridades', p.id)} className="text-rose-600 hover:text-rose-800"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
          {tab === 'usuarios' && users.map((u) => (
            <div key={u.id} className="py-3 space-y-2">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-semibold">{u.username}</span>
                  <span className="ml-2 text-sm text-slate-500">{u.nome_completo}</span>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">{u.role_nome || 'Sem perfil'}</span>
              </div>
              {!u.is_superuser && (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-500">Serviços autorizados:</span>
                  {servicos.map((sv) => {
                    const checked = (u.servico_ids || []).includes(sv.id);
                    return (
                      <label key={sv.id} className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 cursor-pointer ${checked ? 'border-blue-500 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={async () => {
                            const current = u.servico_ids || [];
                            const next = checked ? current.filter((x) => x !== sv.id) : [...current, sv.id];
                            await api.crud.setUserServicos(u.id, next);
                            await carregarTudo();
                          }}
                        />
                        {sv.nome}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
