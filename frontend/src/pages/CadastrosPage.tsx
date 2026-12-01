import { useEffect, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckSquare, ListChecks, Plus, Save, Search, Shield, Square, Trash2, X } from 'lucide-react';
import { api, type ModulePermission, type Prioridade, type Role, type Servico, type Setor, type TipoLocal, type Unidade, type User } from '../api/client';

type Tab = 'unidades' | 'setores' | 'servicos' | 'tipos_local' | 'prioridades' | 'usuarios' | 'atendentes' | 'roles';

const MODULE_LABELS: Record<string, string> = {
  dashboard: 'Dashboard & Monitor',
  triagem: 'Triagem & Emissão de Senhas',
  atendimento: 'Mesa de Atendimento & Clientes',
  relatorios: 'Relatórios & Exportação',
  estrutura: 'Estrutura & Cadastros',
  usuarios: 'Usuários & Perfis RBAC',
  configuracoes: 'Configurações & Auditoria',
};

export function CadastrosPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as Tab) || 'unidades';
  const [tab, setTab] = useState<Tab>(initialTab);

  const [unidades, setUnidades] = useState<(Unidade & { ativo: boolean })[]>([]);
  const [setores, setSetores] = useState<Setor[]>([]);
  const [servicos, setServicos] = useState<(Servico & { ativo: boolean })[]>([]);
  const [tiposLocal, setTiposLocal] = useState<TipoLocal[]>([]);
  const [prioridades, setPrioridades] = useState<(Prioridade & { fator_envelhecimento: number; ativo: boolean })[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [msg, setMsg] = useState('');
  const [msgType, setMsgType] = useState<'success' | 'error'>('error');

  // Form states
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [descricao, setDescricao] = useState('');
  const [unidadeId, setUnidadeId] = useState(1);
  const [setorId, setSetorId] = useState<number | undefined>(undefined);
  const [peso, setPeso] = useState(0);
  const [corHex, setCorHex] = useState('#2563EB');
  const [slaEsperaMin, setSlaEsperaMin] = useState(15);
  const [slaAtendimentoMin, setSlaAtendimentoMin] = useState(20);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [roleId, setRoleId] = useState<number | undefined>(undefined);

  // Gestão de serviços por atendente
  const [buscaAtendente, setBuscaAtendente] = useState('');
  const [filtroUnidadeAtendente, setFiltroUnidadeAtendente] = useState<number>(0);
  const [editingUserServicos, setEditingUserServicos] = useState<User | null>(null);
  const [selectedServicoIds, setSelectedServicoIds] = useState<number[]>([]);
  const [savingServicos, setSavingServicos] = useState(false);

  // Matriz de Permissões RBAC
  const [editingRole, setEditingRole] = useState<Role | null>(null);
  const [rolePerms, setRolePerms] = useState<ModulePermission[]>([]);
  const [savingPerms, setSavingPerms] = useState(false);

  function notify(text: string, type: 'success' | 'error' = 'success') {
    setMsg(text);
    setMsgType(type);
  }

  function selectTab(next: Tab) {
    setTab(next);
    setSearchParams(next === 'unidades' ? {} : { tab: next });
    setMsg('');
  }

  async function carregarTudo() {
    try {
      const [u, st, sv, tl, pr, us, rl] = await Promise.all([
        api.crud.listUnidades(),
        api.crud.listSetores(),
        api.crud.listServicos(),
        api.crud.listTiposLocal(),
        api.crud.listPrioridades(),
        api.crud.listUsers(),
        api.crud.listRoles(),
      ]);
      setUnidades(u.items);
      setSetores(st.items);
      setServicos(sv.items);
      setTiposLocal(tl.items);
      setPrioridades(pr.items);
      setUsers(us.items);
      setRoles(rl.items);
      if (u.items.length > 0) setUnidadeId((prev) => prev || u.items[0].id);
      if (st.items.length > 0) setSetorId((prev) => prev ?? st.items[0].id);
      if (rl.items.length > 0) setRoleId((prev) => prev ?? rl.items[0].id);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar cadastros', 'error');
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
        await api.crud.createServico({
          setor_id: setorId,
          nome,
          sigla: codigo.toUpperCase(),
          descricao: '',
          sla_espera_min: slaEsperaMin,
          sla_atendimento_min: slaAtendimentoMin,
          ativo: true,
        });
      } else if (tab === 'tipos_local') {
        await api.crud.createTipoLocal({ nome });
      } else if (tab === 'prioridades') {
        await api.crud.createPrioridade({ nome, peso, fator_envelhecimento: 10, cor_hex: corHex, ativo: true });
      } else if (tab === 'roles') {
        await api.crud.createRole({ nome, descricao });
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
      setDescricao('');
      setUsername('');
      setPassword('');
      notify('Registro adicionado com sucesso!', 'success');
      await carregarTudo();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar', 'error');
    }
  }

  async function atualizarSLAServico(sv: Servico & { ativo: boolean }, nextEspera: number, nextAtend: number) {
    try {
      await api.crud.updateServico(sv.id, {
        setor_id: sv.setor_id,
        nome: sv.nome,
        sigla: sv.sigla,
        descricao: sv.descricao,
        sla_espera_min: Math.max(1, nextEspera),
        sla_atendimento_min: Math.max(1, nextAtend),
        ativo: sv.ativo,
      });
      notify(`Metas de SLA do serviço "${sv.nome}" atualizadas.`, 'success');
      await carregarTudo();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao atualizar SLA do serviço', 'error');
    }
  }

  async function handleDelete(kind: Tab, id: number) {
    setMsg('');
    try {
      if (kind === 'unidades') await api.crud.deleteUnidade(id);
      else if (kind === 'setores') await api.crud.deleteSetor(id);
      else if (kind === 'servicos') await api.crud.deleteServico(id);
      else if (kind === 'tipos_local') await api.crud.deleteTipoLocal(id);
      else if (kind === 'prioridades') await api.crud.deletePrioridade(id);
      notify('Registro removido.', 'success');
      await carregarTudo();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao excluir', 'error');
    }
  }

  function abrirModalServicos(u: User) {
    setEditingUserServicos(u);
    setSelectedServicoIds([...(u.servico_ids || [])]);
  }

  function toggleServicoId(id: number) {
    setSelectedServicoIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function salvarServicosAtendente() {
    if (!editingUserServicos) return;
    setSavingServicos(true);
    try {
      await api.crud.setUserServicos(editingUserServicos.id, selectedServicoIds);
      notify(`Serviços de "${editingUserServicos.nome_completo || editingUserServicos.username}" atualizados!`, 'success');
      setEditingUserServicos(null);
      await carregarTudo();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar serviços do atendente', 'error');
    } finally {
      setSavingServicos(false);
    }
  }

  async function abrirMatrizRole(r: Role) {
    setEditingRole(r);
    try {
      const res = await api.crud.getRolePermissions(r.id);
      setRolePerms(res.permissions);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar permissões do perfil', 'error');
      setEditingRole(null);
    }
  }

  function togglePerm(modulo: string, campo: keyof Omit<ModulePermission, 'modulo'>) {
    setRolePerms((prev) =>
      prev.map((p) => (p.modulo === modulo ? { ...p, [campo]: !p[campo] } : p)),
    );
  }

  function alternarTodasPerms(marcar: boolean) {
    setRolePerms((prev) =>
      prev.map((p) => ({
        ...p,
        pode_visualizar: marcar,
        pode_criar: marcar,
        pode_editar: marcar,
        pode_excluir: marcar,
      })),
    );
  }

  async function salvarMatrizRole() {
    if (!editingRole) return;
    setSavingPerms(true);
    try {
      await api.crud.saveRolePermissions(editingRole.id, rolePerms);
      notify(`Permissões do perfil "${editingRole.nome}" atualizadas com sucesso!`, 'success');
      setEditingRole(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar permissões', 'error');
    } finally {
      setSavingPerms(false);
    }
  }

  async function alterarUnidadeOuPerfil(u: User, nextUnidadeId?: number, nextRoleId?: number) {
    try {
      await api.crud.updateUser(u.id, {
        nome_completo: u.nome_completo,
        nome_atendimento: u.nome_atendimento,
        email: u.email || '',
        unidade_id: nextUnidadeId ?? u.unidade_id,
        role_id: nextRoleId ?? u.role_id,
      });
      notify(`Usuário "${u.username}" atualizado.`, 'success');
      await carregarTudo();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao atualizar usuário', 'error');
    }
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'unidades', label: 'Unidades' },
    { key: 'setores', label: 'Setores' },
    { key: 'servicos', label: 'Serviços' },
    { key: 'tipos_local', label: 'Tipos de Local' },
    { key: 'prioridades', label: 'Prioridades' },
    { key: 'usuarios', label: 'Usuários' },
    { key: 'atendentes', label: 'Serviços por Atendente' },
    { key: 'roles', label: 'Perfis (RBAC)' },
  ];

  // Agrupamento de serviços por setor para o modal
  const servicosPorSetor = (() => {
    const mapa = new Map<string, (Servico & { ativo: boolean })[]>();
    for (const sv of servicos) {
      const setor = setores.find((s) => s.id === sv.setor_id);
      const nomeGrupo = setor ? setor.nome : 'Sem Setor';
      const arr = mapa.get(nomeGrupo) || [];
      arr.push(sv);
      mapa.set(nomeGrupo, arr);
    }
    return Array.from(mapa.entries());
  })();

  const usuariosFiltrados = users.filter((u) => {
    const q = buscaAtendente.trim().toLowerCase();
    const matchBusca =
      !q ||
      u.username.toLowerCase().includes(q) ||
      (u.nome_completo || '').toLowerCase().includes(q) ||
      (u.email || '').toLowerCase().includes(q);
    const matchUnidade = filtroUnidadeAtendente === 0 || u.unidade_id === filtroUnidadeAtendente;
    return matchBusca && matchUnidade;
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Cadastros & Estrutura</h1>
        <p className="mt-1 text-sm text-slate-500">
          Gerencie unidades, setores, serviços, tipos de local, prioridades, usuários e permissões de atendimento
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => selectTab(t.key)}
            className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === t.key
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            msgType === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          {msg}
        </div>
      )}

      {/* Formulário de criação (não exibido na aba atendentes) */}
      {tab !== 'atendentes' && (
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
                <label className="mb-1 block text-xs font-medium text-slate-600">Unidade</label>
                <select value={unidadeId} onChange={(e) => setUnidadeId(Number(e.target.value))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                  {unidades.map((u) => <option key={u.id} value={u.id}>{u.nome}</option>)}
                </select>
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
                <input
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  required
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder={tab === 'tipos_local' ? 'Ex: Guichê, Sala, Mesa' : 'Nome'}
                />
              </div>
              {(tab === 'unidades' || tab === 'servicos') && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">{tab === 'unidades' ? 'Código' : 'Sigla'}</label>
                  <input value={codigo} onChange={(e) => setCodigo(e.target.value)} required className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase" placeholder="EX" />
                </div>
              )}
              {tab === 'roles' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Descrição</label>
                  <input value={descricao} onChange={(e) => setDescricao(e.target.value)} className="w-64 rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Descrição do perfil" />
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
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">Setor</label>
                    <select value={setorId ?? ''} onChange={(e) => setSetorId(Number(e.target.value))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
                      {setores.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">SLA Espera (min)</label>
                    <input
                      type="number"
                      min={1}
                      max={240}
                      value={slaEsperaMin}
                      onChange={(e) => setSlaEsperaMin(Number(e.target.value))}
                      className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">SLA Atend. (min)</label>
                    <input
                      type="number"
                      min={1}
                      max={240}
                      value={slaAtendimentoMin}
                      onChange={(e) => setSlaAtendimentoMin(Number(e.target.value))}
                      className="w-28 rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </>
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
      )}

      {/* ABA DEDICADA: SERVIÇOS POR ATENDENTE */}
      {tab === 'atendentes' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-1 min-w-[220px] items-center gap-2 rounded-lg border border-slate-300 px-3 py-2">
              <Search className="h-4 w-4 text-slate-400" />
              <input
                value={buscaAtendente}
                onChange={(e) => setBuscaAtendente(e.target.value)}
                placeholder="Buscar atendente por nome, usuário ou e-mail..."
                className="w-full text-sm focus:outline-none"
              />
            </div>
            <select
              value={filtroUnidadeAtendente}
              onChange={(e) => setFiltroUnidadeAtendente(Number(e.target.value))}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value={0}>Todas as Unidades</option>
              {unidades.map((u) => (
                <option key={u.id} value={u.id}>{u.nome}</option>
              ))}
            </select>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3">Atendente</th>
                  <th className="px-5 py-3">Lotação / Unidade</th>
                  <th className="px-5 py-3">Serviços Autorizados</th>
                  <th className="px-5 py-3 text-right">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {usuariosFiltrados.map((u) => {
                  const assigned = servicos.filter((sv) => (u.servico_ids || []).includes(sv.id));
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-slate-900">{u.nome_completo || u.username}</div>
                        <div className="text-xs text-slate-500">@{u.username} • {u.role_nome || 'Sem perfil'}</div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="inline-flex rounded-full bg-sky-50 border border-sky-200 px-2.5 py-0.5 text-xs font-medium text-sky-800">
                          {u.unidade_nome || 'Não definida'}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        {u.is_superuser ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                            <Shield className="h-3 w-3" /> Acesso total (Superusuário)
                          </span>
                        ) : assigned.length === 0 ? (
                          <span className="text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2.5 py-0.5">
                            0 serviços habilitados
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {assigned.map((sv) => (
                              <span key={sv.id} className="rounded-md bg-blue-50 border border-blue-200 px-2 py-0.5 text-xs font-semibold text-blue-700">
                                {sv.sigla} — {sv.nome}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => abrirModalServicos(u)}
                          disabled={u.is_superuser}
                          title={u.is_superuser ? 'Superusuários já possuem acesso a todos os serviços' : 'Configurar serviços permitidos'}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
                        >
                          <ListChecks className="h-3.5 w-3.5" /> Configurar Serviços
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {usuariosFiltrados.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-sm text-slate-500">
                      Nenhum atendente encontrado para o filtro informado.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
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
              <div key={sv.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <span className="font-mono text-xs font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded mr-2">{sv.sigla}</span>
                  <span className="font-semibold text-slate-900">{sv.nome}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <label className="inline-flex items-center gap-1 text-slate-500">
                    SLA Espera:
                    <input
                      type="number"
                      min={1}
                      max={240}
                      defaultValue={sv.sla_espera_min || 15}
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (v > 0 && v !== (sv.sla_espera_min || 15)) {
                          atualizarSLAServico(sv, v, sv.sla_atendimento_min || 20);
                        }
                      }}
                      className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-center font-mono font-semibold text-slate-800 focus:bg-white"
                    />
                    min
                  </label>
                  <label className="inline-flex items-center gap-1 text-slate-500">
                    SLA Atend.:
                    <input
                      type="number"
                      min={1}
                      max={240}
                      defaultValue={sv.sla_atendimento_min || 20}
                      onBlur={(e) => {
                        const v = Number(e.target.value);
                        if (v > 0 && v !== (sv.sla_atendimento_min || 20)) {
                          atualizarSLAServico(sv, sv.sla_espera_min || 15, v);
                        }
                      }}
                      className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-center font-mono font-semibold text-slate-800 focus:bg-white"
                    />
                    min
                  </label>
                  <button onClick={() => handleDelete('servicos', sv.id)} className="ml-2 text-rose-600 hover:text-rose-800" title="Excluir serviço">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
            {tab === 'tipos_local' && tiposLocal.map((tl) => (
              <div key={tl.id} className="flex items-center justify-between py-3">
                <span className="font-semibold">{tl.nome}</span>
                <button onClick={() => handleDelete('tipos_local', tl.id)} className="text-rose-600 hover:text-rose-800"><Trash2 className="h-4 w-4" /></button>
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
              <div key={u.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="font-semibold">{u.username}</span>
                  <span className="ml-2 text-sm text-slate-500">{u.nome_completo}</span>
                  {u.is_superuser && (
                    <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">Superusuário</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={u.unidade_id ?? ''}
                    onChange={(e) => alterarUnidadeOuPerfil(u, Number(e.target.value), undefined)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
                    title="Unidade"
                  >
                    <option value="">Sem unidade</option>
                    {unidades.map((un) => <option key={un.id} value={un.id}>{un.nome}</option>)}
                  </select>
                  <select
                    value={u.role_id ?? ''}
                    onChange={(e) => alterarUnidadeOuPerfil(u, undefined, Number(e.target.value))}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs"
                    title="Perfil"
                  >
                    <option value="">Sem perfil</option>
                    {roles.map((r) => <option key={r.id} value={r.id}>{r.nome}</option>)}
                  </select>
                  {!u.is_superuser && (
                    <button
                      type="button"
                      onClick={() => abrirModalServicos(u)}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <ListChecks className="h-3.5 w-3.5" /> Serviços ({(u.servico_ids || []).length})
                    </button>
                  )}
                </div>
              </div>
            ))}
            {tab === 'roles' && roles.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div>
                  <span className="font-semibold text-slate-900">{r.nome}</span>
                  {r.descricao && <p className="text-xs text-slate-500">{r.descricao}</p>}
                </div>
                <button
                  type="button"
                  onClick={() => abrirMatrizRole(r)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  <Shield className="h-3.5 w-3.5" /> Matriz de Permissões
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Modal Configurar Serviços do Atendente */}
      {editingUserServicos && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Configurar Serviços do Atendente</h3>
                <p className="text-xs text-slate-500">
                  {editingUserServicos.nome_completo || editingUserServicos.username} (@{editingUserServicos.username})
                </p>
              </div>
              <button onClick={() => setEditingUserServicos(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 px-3.5 py-2.5 border border-slate-200">
                <span className="text-xs font-semibold text-slate-700">
                  {selectedServicoIds.length} de {servicos.length} serviço(s) selecionado(s)
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedServicoIds(servicos.map((s) => s.id))}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                  >
                    <CheckSquare className="h-3.5 w-3.5" /> Marcar Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedServicoIds([])}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                  >
                    <Square className="h-3.5 w-3.5" /> Desmarcar Todos
                  </button>
                </div>
              </div>

              {servicosPorSetor.map(([grupo, lista]) => (
                <div key={grupo} className="space-y-2">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-1">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">{grupo}</h4>
                    <button
                      type="button"
                      onClick={() => {
                        const ids = lista.map((s) => s.id);
                        const allChecked = ids.every((id) => selectedServicoIds.includes(id));
                        setSelectedServicoIds((prev) =>
                          allChecked ? prev.filter((id) => !ids.includes(id)) : Array.from(new Set([...prev, ...ids])),
                        );
                      }}
                      className="text-[11px] font-semibold text-blue-600 hover:underline"
                    >
                      Alternar setor
                    </button>
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {lista.map((sv) => {
                      const checked = selectedServicoIds.includes(sv.id);
                      return (
                        <label
                          key={sv.id}
                          className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm cursor-pointer transition ${
                            checked ? 'border-blue-500 bg-blue-50 text-blue-900' : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleServicoId(sv.id)}
                            className="h-4 w-4 rounded border-slate-300 text-blue-600"
                          />
                          <div className="min-w-0">
                            <span className="font-mono text-xs font-bold text-blue-700 mr-1.5">{sv.sigla}</span>
                            <span className="font-medium">{sv.nome}</span>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setEditingUserServicos(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={salvarServicosAtendente}
                disabled={savingServicos}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" /> {savingServicos ? 'Salvando...' : 'Salvar Serviços'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Matriz de Permissões RBAC */}
      {editingRole && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-3xl rounded-2xl bg-white shadow-xl border border-slate-200 overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Matriz de Permissões — {editingRole.nome}</h3>
                <p className="text-xs text-slate-500">Defina os acessos permitidos por módulo para este perfil.</p>
              </div>
              <button onClick={() => setEditingRole(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto p-6">
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 border-b border-slate-200 text-xs font-semibold uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3 text-left">Módulo</th>
                      <th className="px-3 py-3 text-center">Visualizar</th>
                      <th className="px-3 py-3 text-center">Criar</th>
                      <th className="px-3 py-3 text-center">Editar</th>
                      <th className="px-3 py-3 text-center">Excluir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {rolePerms.map((p) => (
                      <tr key={p.modulo} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-medium text-slate-800">
                          {MODULE_LABELS[p.modulo] || p.modulo}
                        </td>
                        {(['pode_visualizar', 'pode_criar', 'pode_editar', 'pode_excluir'] as const).map((campo) => (
                          <td key={campo} className="px-3 py-3 text-center">
                            <input
                              type="checkbox"
                              checked={p[campo]}
                              onChange={() => togglePerm(p.modulo, campo)}
                              className="h-4 w-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => alternarTodasPerms(true)}
                  className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                >
                  <CheckSquare className="h-3.5 w-3.5" /> Marcar Todos
                </button>
                <button
                  type="button"
                  onClick={() => alternarTodasPerms(false)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                >
                  <Square className="h-3.5 w-3.5" /> Desmarcar Todos
                </button>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingRole(null)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={salvarMatrizRole}
                  disabled={savingPerms}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" /> {savingPerms ? 'Salvando...' : 'Salvar Permissões'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
