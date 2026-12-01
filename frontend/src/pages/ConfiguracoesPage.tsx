import { useEffect, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Eye, ListChecks, Monitor, Play, Printer, RefreshCw, Save, Server, ShieldCheck, Smartphone, Trash2, Upload, Volume2 } from 'lucide-react';
import { api, type Atendimento, type PrintConfig, type User } from '../api/client';
import { TicketReceipt } from '../components/TicketReceipt';
import { PainelPreview } from '../components/PainelPreview';
import { buildVocalizationText, normalizePainelConfig, playAlertSound, speakText } from '../utils/painelSpeech';

type ConfigTab = 'impressao' | 'painel' | 'ad' | 'sistema';

const MOCK_TICKET: Atendimento = {
  id: 0,
  unidade_id: 1,
  unidade_nome: 'UNIDADE SEDE - ATENDIMENTO',
  servico_id: 1,
  servico_nome: 'Emissão de Passaporte',
  prioridade_nome: 'PRIORITÁRIO',
  prioridade_peso: 10,
  prioridade_cor: '#DC2626',
  cliente_nome: 'NOME DO CLIENTE DA SILVA',
  numero_local: '01',
  senha: 'A001',
  codigo_verificador: 'ABCD-1234',
  status: 'emitida',
  data_chegada: new Date().toISOString(),
};

function resizeImageToDataUrl(file: File, maxWidth = 320, maxHeight = 140): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas indisponível'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => reject(new Error('Arquivo de imagem inválido'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo'));
    reader.readAsDataURL(file);
  });
}

export function ConfiguracoesPage({ user }: { user: User }) {
  const [tab, setTab] = useState<ConfigTab>('impressao');
  const [configs, setConfigs] = useState<Record<string, Record<string, unknown>>>({});
  const [msg, setMsg] = useState('');
  const [msgType, setMsgType] = useState<'success' | 'error'>('success');

  // Estados de impressora
  const [printers, setPrinters] = useState<string[]>([]);
  const [listingPrinters, setListingPrinters] = useState(false);
  const [testingPrinter, setTestingPrinter] = useState(false);
  const [printerFeedback, setPrinterFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  // Estados LDAP & Zona de Perigo
  const [testingLDAP, setTestingLDAP] = useState(false);
  const [ldapFeedback, setLdapFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [dangerConfirm, setDangerConfirm] = useState<'hoje' | 'tudo' | null>(null);
  const [dangerBusy, setDangerBusy] = useState(false);

  useEffect(() => {
    api.configuracoes.getAll().then(setConfigs).catch(() => {});
  }, []);

  function notify(text: string, type: 'success' | 'error' = 'success') {
    setMsg(text);
    setMsgType(type);
  }

  async function salvar(chave: string) {
    setMsg('');
    try {
      await api.configuracoes.update(chave, configs[chave] || {});
      notify(`Configuração "${chave}" salva com sucesso!`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar configuração', 'error');
    }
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

  const printCfg: PrintConfig = {
    auto_imprimir: Boolean(impressao.auto_imprimir),
    modo_conexao: String(impressao.modo_conexao || 'so_client'),
    impressora_padrao_nome: String(impressao.impressora_padrao_nome || ''),
    ip_impressora: String(impressao.ip_impressora || ''),
    porta_impressora: Number(impressao.porta_impressora || 9100),
    largura_papel: String(impressao.largura_papel || '80mm'),
    logo_cabecalho: String(impressao.logo_cabecalho || ''),
    cabecalho: String(impressao.cabecalho ?? 'FilaFácil Atendimento'),
    rodape: String(impressao.rodape ?? 'Aguarde ser chamado no painel'),
    label_cidadao: String(impressao.label_cidadao ?? 'Cidadão'),
    exibir_unidade: impressao.exibir_unidade !== false,
    exibir_data_hora: impressao.exibir_data_hora !== false,
    exibir_qr_code: impressao.exibir_qr_code !== false,
  };

  const painelCfg = normalizePainelConfig(painel);
  const [playingAudio, setPlayingAudio] = useState(false);

  async function handleLogoImpressaoUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 320, 120);
      updateField('impressao', 'logo_cabecalho', dataUrl);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar logo', 'error');
    }
  }

  async function handleLogoPainelUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file, 360, 100);
      updateField('painel', 'logotipo', dataUrl);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar logotipo do painel', 'error');
    }
  }

  async function ouvirPreviaSom() {
    if (painelCfg.tipo_som === 'nenhum') return;
    setPlayingAudio(true);
    try {
      await playAlertSound(painelCfg.tipo_som);
    } finally {
      setPlayingAudio(false);
    }
  }

  async function testarVozPainel() {
    setPlayingAudio(true);
    try {
      await playAlertSound(painelCfg.tipo_som);
      const frase = buildVocalizationText(
        { ...MOCK_TICKET, tipo_local_nome: 'Guichê', numero_local: '03', atendente_nome: 'Carlos', senha: 'PR004' },
        painelCfg,
      );
      await speakText(frase, painelCfg.tts_rate, 1);
    } finally {
      setPlayingAudio(false);
    }
  }

  async function listarImpressoras() {
    setListingPrinters(true);
    setPrinterFeedback(null);
    try {
      const res = await api.impressora.listar();
      setPrinters(res.impressoras || []);
      if ((res.impressoras || []).length === 0) {
        setPrinterFeedback({
          text: `Nenhuma impressora detectada no servidor (${res.metodo}). Você pode digitar o nome manualmente ou usar o modo Navegador / IP de Rede.`,
          ok: true,
        });
      } else {
        setPrinterFeedback({
          text: `${res.count} impressora(s) detectada(s) via ${res.metodo}. Selecione abaixo.`,
          ok: true,
        });
      }
    } catch (err) {
      setPrinterFeedback({ text: err instanceof Error ? err.message : 'Erro ao listar impressoras', ok: false });
    } finally {
      setListingPrinters(false);
    }
  }

  async function testarImpressao() {
    setTestingPrinter(true);
    setPrinterFeedback(null);
    try {
      const res = await api.impressora.testar(printCfg);
      setPrinterFeedback({ text: res.message, ok: true });
      if (res.modo !== 'ip_rede') {
        setTimeout(() => window.print(), 150);
      }
    } catch (err) {
      setPrinterFeedback({ text: err instanceof Error ? err.message : 'Falha ao testar impressora', ok: false });
    } finally {
      setTestingPrinter(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-5">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Configurações do Sistema</h1>
          <p className="mt-1 text-sm text-slate-500">
            Personalize impressão térmica, painel TV com voz, integração LDAP e rotinas administrativas
          </p>
        </div>

        <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-2xs">
          <button
            onClick={() => setTab('impressao')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'impressao'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Printer className="h-4 w-4" /> Impressão & Impressora
          </button>
          <button
            onClick={() => setTab('painel')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'painel'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Monitor className="h-4 w-4" /> Painel TV & Voz
          </button>
          <button
            onClick={() => setTab('ad')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'ad'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Server className="h-4 w-4" /> Active Directory / LDAP
          </button>
          <button
            onClick={() => setTab('sistema')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              tab === 'sistema'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-rose-50 hover:text-rose-700'
            }`}
          >
            <AlertTriangle className="h-4 w-4" /> Gestão & Zona de Perigo
          </button>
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
      </div>

      {/* ABA: IMPRESSÃO & IMPRESSORA COM LIVE PREVIEW */}
      {tab === 'impressao' && (
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <div className="no-print lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">Parâmetros de Impressão Térmica & Impressora</h3>
              <p className="text-xs text-slate-500">As alterações de layout são refletidas instantaneamente no Live Preview ao lado.</p>
            </div>

            {/* Bloco Conexão da Impressora */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(printCfg.auto_imprimir)}
                  onChange={(e) => updateField('impressao', 'auto_imprimir', e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600"
                />
                Modo Automático / Silencioso (Imprimir automaticamente ao emitir senha)
              </label>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Modo de Conexão da Impressora</label>
                <select
                  value={printCfg.modo_conexao}
                  onChange={(e) => updateField('impressao', 'modo_conexao', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="so_client">Impressora do SO (Client-side / Nativa do Navegador)</option>
                  <option value="ip_rede">Impressora Térmica via IP de Rede (TCP/IP 9100 ESC/POS)</option>
                  <option value="usb_raw">Impressora Térmica via USB / Spooler Direto (RAW / ESC-POS)</option>
                  <option value="servidor">Impressora do Servidor (Local)</option>
                </select>
              </div>

              {printCfg.modo_conexao === 'ip_rede' ? (
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Endereço IP da Impressora</label>
                    <input
                      value={printCfg.ip_impressora}
                      onChange={(e) => updateField('impressao', 'ip_impressora', e.target.value)}
                      placeholder="192.168.1.200"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Porta TCP</label>
                    <input
                      type="number"
                      value={printCfg.porta_impressora}
                      onChange={(e) => updateField('impressao', 'porta_impressora', Number(e.target.value) || 9100)}
                      placeholder="9100"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
                    />
                  </div>
                  <p className="sm:col-span-3 text-[11px] text-slate-500">
                    Envio direto via socket TCP/IP (ESC/POS com corte automático e QR Code nativo) na porta 9100.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">Impressora Destino (USB / Spooler / Sistema)</label>
                  <div className="flex gap-2">
                    <input
                      value={printCfg.impressora_padrao_nome}
                      onChange={(e) => updateField('impressao', 'impressora_padrao_nome', e.target.value)}
                      placeholder="Ex: EPSON TM-T20, Bematech MP-4200, Elgin i9"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                    <button
                      type="button"
                      onClick={listarImpressoras}
                      disabled={listingPrinters}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${listingPrinters ? 'animate-spin' : ''}`} />
                      Listar Impressoras
                    </button>
                  </div>
                  {printers.length > 0 && (
                    <select
                      value={printCfg.impressora_padrao_nome}
                      onChange={(e) => updateField('impressao', 'impressora_padrao_nome', e.target.value)}
                      className="w-full rounded-lg border border-blue-300 bg-blue-50 px-3 py-2 text-sm text-blue-900"
                    >
                      <option value="">-- Selecione uma impressora detectada --</option>
                      {printers.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  )}
                </div>
              )}
            </div>

            {/* Layout do Cupom */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Largura do Papel Térmico</label>
                <select
                  value={printCfg.largura_papel}
                  onChange={(e) => updateField('impressao', 'largura_papel', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="80mm">80mm (Bobina Larga Padrão)</option>
                  <option value="58mm">58mm (Compacta)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Rótulo do Cidadão</label>
                <input
                  value={printCfg.label_cidadao}
                  onChange={(e) => updateField('impressao', 'label_cidadao', e.target.value)}
                  placeholder="Cidadão, Paciente, Cliente..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Logo do Cabeçalho (Opcional)</label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" /> Selecionar Imagem (PNG/JPG/SVG)
                  <input type="file" accept="image/*" onChange={handleLogoImpressaoUpload} className="hidden" />
                </label>
                {printCfg.logo_cabecalho && (
                  <button
                    type="button"
                    onClick={() => updateField('impressao', 'logo_cabecalho', '')}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remover Logo
                  </button>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Texto do Cabeçalho</label>
              <textarea
                rows={2}
                value={printCfg.cabecalho}
                onChange={(e) => updateField('impressao', 'cabecalho', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Nome da Instituição&#10;Sistema de Atendimento"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Texto do Rodapé</label>
              <textarea
                rows={2}
                value={printCfg.rodape}
                onChange={(e) => updateField('impressao', 'rodape', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Aguarde ser chamado no painel"
              />
            </div>

            <div className="flex flex-wrap gap-5 pt-1">
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printCfg.exibir_unidade}
                  onChange={(e) => updateField('impressao', 'exibir_unidade', e.target.checked)}
                />
                Exibir Unidade
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printCfg.exibir_data_hora}
                  onChange={(e) => updateField('impressao', 'exibir_data_hora', e.target.checked)}
                />
                Exibir Data/Hora e Verificador
              </label>
              <label className="flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={printCfg.exibir_qr_code}
                  onChange={(e) => updateField('impressao', 'exibir_qr_code', e.target.checked)}
                />
                Exibir QR Code (Offline)
              </label>
            </div>

            {printerFeedback && (
              <div
                className={`rounded-lg border px-3 py-2 text-xs ${
                  printerFeedback.ok
                    ? 'border-blue-200 bg-blue-50 text-blue-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {printerFeedback.text}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={testarImpressao}
                disabled={testingPrinter}
                className="inline-flex items-center gap-2 rounded-lg border border-blue-300 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
              >
                <Printer className="h-4 w-4" />
                {testingPrinter ? 'Testando...' : 'Testar Impressão'}
              </button>
              <button
                type="button"
                onClick={() => salvar('impressao')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Save className="h-4 w-4" /> Salvar Impressão
              </button>
            </div>
          </div>

          {/* Live Preview do Cupom */}
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden print:border-0 print:shadow-none">
            <div className="no-print flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Eye className="h-4 w-4 text-emerald-600" />
                Pré-visualização (Live Preview)
              </div>
              <span className="rounded-full bg-slate-200 px-2.5 py-0.5 font-mono text-[11px] font-bold text-slate-700">
                {printCfg.largura_papel}
              </span>
            </div>
            <div className="flex justify-center bg-slate-100/80 p-6 print:bg-white print:p-0">
              <TicketReceipt ticket={MOCK_TICKET} config={printCfg} />
            </div>
          </div>
        </div>
      )}

      {/* ABA: PAINEL TV & VOZ COM LIVE PREVIEW */}
      {tab === 'painel' && (
        <div className="no-print grid gap-6 lg:grid-cols-12 items-start">
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">Personalização do Painel TV & Voz</h3>
              <p className="text-xs text-slate-500">Alterações salvas atualizam painéis abertos em tempo real via WebSocket.</p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Título do Painel</label>
              <input
                value={painelCfg.titulo}
                onChange={(e) => updateField('painel', 'titulo', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="Painel de Chamadas — FilaFácil"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Logotipo do Painel (Opcional)</label>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" /> Selecionar Logotipo
                  <input type="file" accept="image/*" onChange={handleLogoPainelUpload} className="hidden" />
                </label>
                {painelCfg.logotipo && (
                  <button
                    type="button"
                    onClick={() => updateField('painel', 'logotipo', '')}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remover Logo
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-6">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={painelCfg.exibir_data}
                  onChange={(e) => updateField('painel', 'exibir_data', e.target.checked)}
                />
                Exibir Data no Cabeçalho
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={painelCfg.exibir_hora}
                  onChange={(e) => updateField('painel', 'exibir_hora', e.target.checked)}
                />
                Exibir Relógio no Cabeçalho
              </label>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Modo de Exibição da Chamada</label>
              <select
                value={painelCfg.modo_chamada}
                onChange={(e) => updateField('painel', 'modo_chamada', e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="senha_nome">Senha e Nome do Cidadão (+ Local)</option>
                <option value="apenas_senha">Apenas Senha (+ Local)</option>
                <option value="apenas_nome">Apenas Nome do Cidadão (+ Local)</option>
              </select>
            </div>

            {/* Sinal Sonoro */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-700">Sinal Sonoro / Alerta de Chamada</label>
              <div className="flex gap-2">
                <select
                  value={painelCfg.tipo_som}
                  onChange={(e) => updateField('painel', 'tipo_som', e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="nenhum">Sem Som</option>
                  <option value="alerta1">Alerta 1 (Simples)</option>
                  <option value="alerta2">Alerta 2 (Duplo)</option>
                  <option value="alerta3">Alerta 3 (Triplo)</option>
                  <option value="alerta4">Alerta 4 (Ascendente)</option>
                  <option value="alerta5">Alerta 5 (Suave / Inclusivo)</option>
                </select>
                {painelCfg.tipo_som !== 'nenhum' && (
                  <button
                    type="button"
                    onClick={ouvirPreviaSom}
                    disabled={playingAudio}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50"
                  >
                    <Play className="h-3.5 w-3.5" /> Ouvir Prévia
                  </button>
                )}
              </div>
            </div>

            {/* Vocalização & TTS */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
              <label className="flex items-center gap-2 text-sm font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={painelCfg.tts_ativo}
                  onChange={(e) => updateField('painel', 'tts_ativo', e.target.checked)}
                />
                Síntese de Voz (TTS) ativa
              </label>

              <div className="grid gap-2 sm:grid-cols-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={painelCfg.vocalizar_senha}
                    onChange={(e) => updateField('painel', 'vocalizar_senha', e.target.checked)}
                  />
                  Vocalizar Código da Senha
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={painelCfg.vocalizar_cliente}
                    onChange={(e) => updateField('painel', 'vocalizar_cliente', e.target.checked)}
                  />
                  Vocalizar Nome do Cidadão
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={painelCfg.vocalizar_local}
                    onChange={(e) => updateField('painel', 'vocalizar_local', e.target.checked)}
                  />
                  Vocalizar Guichê / Local
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={painelCfg.vocalizar_atendente}
                    onChange={(e) => updateField('painel', 'vocalizar_atendente', e.target.checked)}
                  />
                  Vocalizar Nome do Atendente
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={painelCfg.vocalizar_servico}
                    onChange={(e) => updateField('painel', 'vocalizar_servico', e.target.checked)}
                  />
                  Vocalizar Tipo de Serviço
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Template da Frase de Vocalização</label>
                <input
                  value={painelCfg.template_vocalizacao}
                  onChange={(e) => updateField('painel', 'template_vocalizacao', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                />
                <p className="mt-1 text-[11px] text-slate-500">
                  Tokens: <code>{'{senha}'}</code>, <code>{'{cliente}'}</code>, <code>{'{local}'}</code>, <code>{'{atendente}'}</code>, <code>{'{servico}'}</code>
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Velocidade da Voz ({painelCfg.tts_rate.toFixed(2)}x)
                  </label>
                  <input
                    type="range"
                    min="0.6"
                    max="1.4"
                    step="0.05"
                    value={painelCfg.tts_rate}
                    onChange={(e) => updateField('painel', 'tts_rate', Number(e.target.value))}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Repetições por Chamada</label>
                  <select
                    value={painelCfg.tts_repeticoes}
                    onChange={(e) => updateField('painel', 'tts_repeticoes', Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value={1}>1 vez</option>
                    <option value={2}>2 vezes</option>
                    <option value={3}>3 vezes</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={testarVozPainel}
                disabled={playingAudio}
                className="inline-flex items-center gap-2 rounded-lg border border-indigo-300 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
              >
                <Volume2 className="h-4 w-4" /> Testar Alerta + Voz
              </button>
              <button
                type="button"
                onClick={() => salvar('painel')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Save className="h-4 w-4" /> Salvar Painel
              </button>
            </div>
          </div>

          {/* Live Preview do Painel TV */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-5 py-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                <Eye className="h-4 w-4 text-emerald-600" />
                Pré-visualização do Painel TV (Live Preview)
              </div>
              <a
                href="/painel"
                target="_blank"
                rel="noreferrer"
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                Abrir Painel Real ↗
              </a>
            </div>
            <div className="p-4 bg-slate-100/80 space-y-3">
              <PainelPreview config={painelCfg} />
              <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600">
                <span className="font-semibold text-slate-800">Frase que será vocalizada: </span>
                <span className="italic text-indigo-700">
                  "{buildVocalizationText(
                    { ...MOCK_TICKET, tipo_local_nome: 'Guichê', numero_local: '03', atendente_nome: 'Carlos', senha: 'PR004' },
                    painelCfg,
                  ) || '(silenciado)'}"
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ABA: ACTIVE DIRECTORY / LDAP */}
      {tab === 'ad' && (
        <div className="no-print max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h3 className="text-lg font-semibold text-slate-900">Active Directory / LDAP</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-semibold text-slate-700">Servidor LDAP</label>
              <input
                value={String(ad.servidor || '')}
                onChange={(e) => updateField('active_directory', 'servidor', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="ldap.empresa.local"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Porta</label>
              <input
                type="number"
                value={Number(ad.porta || 389)}
                onChange={(e) => updateField('active_directory', 'porta', Number(e.target.value) || 389)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Domínio</label>
              <input
                value={String(ad.dominio || '')}
                onChange={(e) => updateField('active_directory', 'dominio', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="EMPRESA"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Base DN</label>
              <input
                value={String(ad.base_dn || '')}
                onChange={(e) => updateField('active_directory', 'base_dn', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="dc=empresa,dc=local"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Search DN (Opcional)</label>
              <input
                value={String(ad.search_dn || '')}
                onChange={(e) => updateField('active_directory', 'search_dn', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="cn=service,dc=empresa,dc=local"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Senha do Search DN</label>
              <input
                type="password"
                value={String(ad.search_password || '')}
                onChange={(e) => updateField('active_directory', 'search_password', e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                placeholder="••••••"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-6">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(ad.usar_ssl)}
                onChange={(e) => updateField('active_directory', 'usar_ssl', e.target.checked)}
              />
              Usar SSL / TLS (LDAPS)
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(ad.habilitado)}
                onChange={(e) => updateField('active_directory', 'habilitado', e.target.checked)}
              />
              Autenticação AD habilitada
            </label>
          </div>
          {ldapFeedback && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                ldapFeedback.ok
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              {ldapFeedback.text}
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
            <button
              type="button"
              disabled={testingLDAP}
              onClick={async () => {
                setTestingLDAP(true);
                setLdapFeedback(null);
                try {
                  const res = await api.configuracoes.testarLDAP({
                    servidor: String(ad.servidor || ''),
                    porta: Number(ad.porta || (ad.usar_ssl ? 636 : 389)),
                    search_dn: String(ad.search_dn || ''),
                    search_password: String(ad.search_password || ''),
                    usar_ssl: Boolean(ad.usar_ssl),
                  });
                  setLdapFeedback({ text: res.message, ok: true });
                } catch (err) {
                  setLdapFeedback({ text: err instanceof Error ? err.message : 'Erro ao testar LDAP', ok: false });
                } finally {
                  setTestingLDAP(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-50"
            >
              <Server className="h-4 w-4" /> {testingLDAP ? 'Testando...' : 'Testar Conexão LDAP'}
            </button>
            <button
              onClick={() => salvar('active_directory')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Save className="h-4 w-4" /> Salvar AD
            </button>
          </div>
        </div>
      )}

      {/* ABA: GESTÃO & ZONA DE PERIGO */}
      {tab === 'sistema' && (
        <div className="no-print space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/cadastros?tab=atendentes"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-400 transition space-y-1.5"
            >
              <ListChecks className="h-5 w-5 text-blue-600" />
              <h4 className="font-bold text-slate-900 text-sm">Serviços por Atendente</h4>
              <p className="text-xs text-slate-500">Defina quais serviços cada atendente pode chamar na fila.</p>
            </Link>
            <Link
              to="/cadastros?tab=roles"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-400 transition space-y-1.5"
            >
              <ShieldCheck className="h-5 w-5 text-indigo-600" />
              <h4 className="font-bold text-slate-900 text-sm">Perfis de Acesso (RBAC)</h4>
              <p className="text-xs text-slate-500">Configure a matriz de permissões por módulo e perfil.</p>
            </Link>
            <Link
              to="/auditoria"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-400 transition space-y-1.5"
            >
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              <h4 className="font-bold text-slate-900 text-sm">Auditoria LGPD</h4>
              <p className="text-xs text-slate-500">Consulte a trilha de ações críticas com hash SHA-256.</p>
            </Link>
            <Link
              to="/totem"
              target="_blank"
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-blue-400 transition space-y-1.5"
            >
              <Smartphone className="h-5 w-5 text-amber-600" />
              <h4 className="font-bold text-slate-900 text-sm">Totem de Autoatendimento ↗</h4>
              <p className="text-xs text-slate-500">Abrir tela cheia pública para o cidadão retirar senha.</p>
            </Link>
          </div>

          {user.is_superuser && (
            <div className="rounded-2xl border-2 border-rose-200 bg-white shadow-sm overflow-hidden">
              <div className="flex items-center gap-2 bg-rose-600 px-5 py-3 text-white">
                <AlertTriangle className="h-5 w-5" />
                <h3 className="font-bold">Zona de Perigo (Exclusivo Superusuário)</h3>
              </div>
              <div className="p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-200 bg-amber-50/60 p-4">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">Zerar Somente Senhas de Hoje</h4>
                    <p className="text-xs text-slate-600">
                      Apaga apenas as senhas emitidas na data atual e reinicia a contagem diária (001).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDangerConfirm('hoje')}
                    className="rounded-lg border border-amber-500 bg-white px-4 py-2 text-xs font-bold text-amber-800 hover:bg-amber-100"
                  >
                    Zerar Senhas de Hoje
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-rose-200 bg-rose-50/60 p-4">
                  <div>
                    <h4 className="font-bold text-rose-800 text-sm">Zerar TODAS as Senhas (Histórico Completo)</h4>
                    <p className="text-xs text-slate-600">
                      Remove permanentemente todos os atendimentos e sequenciais de todos os dias.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDangerConfirm('tudo')}
                    className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
                  >
                    Zerar TUDO
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Modal de Confirmação da Zona de Perigo */}
      {dangerConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-xl space-y-4">
            <div className="flex items-center gap-2 text-rose-700">
              <AlertTriangle className="h-6 w-6" />
              <h3 className="text-lg font-bold">
                {dangerConfirm === 'hoje' ? 'Confirmar Zerar Senhas de Hoje?' : 'Confirmar Zerar TODO o Histórico?'}
              </h3>
            </div>
            <p className="text-sm text-slate-600">
              {dangerConfirm === 'hoje'
                ? 'Esta operação apagará todas as senhas emitidas hoje e reiniciará o sequencial diário. A ação será registrada na auditoria.'
                : 'ATENÇÃO: Esta operação apagará irreversivelmente TODOS os atendimentos de todos os dias. A ação será registrada na auditoria.'}
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDangerConfirm(null)}
                disabled={dangerBusy}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={dangerBusy}
                onClick={async () => {
                  setDangerBusy(true);
                  try {
                    const res =
                      dangerConfirm === 'hoje'
                        ? await api.sistema.zerarSenhasHoje()
                        : await api.sistema.zerarSenhasTudo();
                    notify(res.message, 'success');
                    setDangerConfirm(null);
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Erro ao executar operação', 'error');
                  } finally {
                    setDangerBusy(false);
                  }
                }}
                className="rounded-lg bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {dangerBusy ? 'Executando...' : 'Confirmar Exclusão'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
