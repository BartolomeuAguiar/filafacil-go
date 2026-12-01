import { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { api } from '../api/client';

export function ConfiguracoesPage() {
  const [configs, setConfigs] = useState<Record<string, Record<string, unknown>>>({});
  const [msg, setMsg] = useState('');

  useEffect(() => {
    api.configuracoes.getAll().then(setConfigs).catch(() => {});
  }, []);

  async function salvar(chave: string) {
    setMsg('');
    await api.configuracoes.update(chave, configs[chave] || {});
    setMsg(`Configuração "${chave}" salva com sucesso!`);
  }

  function updateField(chave: string, campo: string, valor: unknown) {
    setConfigs((prev) => ({
      ...prev,
      [chave]: { ...(prev[chave] || {}), [campo]: valor },
    }));
  }

  const painel = configs.painel || {};
  const impressao = configs.impressao || {};
  const ad = configs.active_directory || {};

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Configurações do Sistema</h2>
        <p className="text-sm text-slate-500">Painel TV, Impressão Térmica e Active Directory / LDAP</p>
      </div>

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{msg}</div>}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h3 className="font-semibold text-slate-900">Painel TV & TTS</h3>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Título do Painel</label>
            <input value={String(painel.titulo || '')} onChange={(e) => updateField('painel', 'titulo', e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Template de Voz</label>
            <input value={String(painel.template_vocalizacao || '')} onChange={(e) => updateField('painel', 'template_vocalizacao', e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={Boolean(painel.tts_ativo)} onChange={(e) => updateField('painel', 'tts_ativo', e.target.checked)} />
            Síntese de Voz (TTS) ativa
          </label>
          <button onClick={() => salvar('painel')} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            <Save className="h-3.5 w-3.5" /> Salvar Painel
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h3 className="font-semibold text-slate-900">Impressão Térmica</h3>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Cabeçalho do Cupom</label>
            <input value={String(impressao.cabecalho || '')} onChange={(e) => updateField('impressao', 'cabecalho', e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Rodapé do Cupom</label>
            <input value={String(impressao.rodape || '')} onChange={(e) => updateField('impressao', 'rodape', e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <button onClick={() => salvar('impressao')} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            <Save className="h-3.5 w-3.5" /> Salvar Impressão
          </button>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <h3 className="font-semibold text-slate-900">Active Directory / LDAP</h3>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Servidor LDAP</label>
            <input value={String(ad.servidor || '')} onChange={(e) => updateField('active_directory', 'servidor', e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="ldap.empresa.local" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600">Domínio</label>
            <input value={String(ad.dominio || '')} onChange={(e) => updateField('active_directory', 'dominio', e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="EMPRESA" />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={Boolean(ad.habilitado)} onChange={(e) => updateField('active_directory', 'habilitado', e.target.checked)} />
            Autenticação AD habilitada
          </label>
          <button onClick={() => salvar('active_directory')} className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700">
            <Save className="h-3.5 w-3.5" /> Salvar AD
          </button>
        </div>
      </div>
    </div>
  );
}
