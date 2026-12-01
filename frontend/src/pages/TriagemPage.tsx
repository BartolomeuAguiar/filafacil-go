import { useEffect, useState } from 'react';
import { Printer, Save, Search, Settings, Ticket, UserCheck, X } from 'lucide-react';
import { api, type Atendimento, type Catalogos, type PrintConfig } from '../api/client';
import { TicketReceipt } from '../components/TicketReceipt';

interface ClienteResumo {
  id: number;
  nome: string;
  tipo_documento: string;
  documento: string;
}

export function TriagemPage() {
  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const [unidadeId, setUnidadeId] = useState<number>(1);
  const [prioridadeId, setPrioridadeId] = useState<number>(1);

  // Busca / seleção de cliente na triagem
  const [buscaCliente, setBuscaCliente] = useState('');
  const [resultadosCliente, setResultadosCliente] = useState<ClienteResumo[]>([]);
  const [clienteSelecionado, setClienteSelecionado] = useState<ClienteResumo | null>(null);

  const [lastTicket, setLastTicket] = useState<Atendimento | null>(null);
  const [printConfig, setPrintConfig] = useState<PrintConfig | undefined>(undefined);
  const [printNotice, setPrintNotice] = useState('');
  const [showQuickPrinter, setShowQuickPrinter] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api.catalogos().then((c) => {
      setCatalogos(c);
      if (c.unidades.length > 0) setUnidadeId(c.unidades[0].id);
      if (c.prioridades.length > 0) {
        const normal = c.prioridades.find((p) => p.peso === 0) || c.prioridades[0];
        setPrioridadeId(normal.id);
      }
    }).catch((err) => setError(err.message));

    api.configuracoes.getAll().then((cfgs) => {
      if (cfgs.impressao) {
        setPrintConfig(cfgs.impressao as unknown as PrintConfig);
      }
    }).catch(() => {});
  }, []);

  async function pesquisarCliente(q: string) {
    setBuscaCliente(q);
    if (q.trim().length < 2) {
      setResultadosCliente([]);
      return;
    }
    try {
      const res = await api.clientes.list(q);
      setResultadosCliente(res.items.slice(0, 5));
    } catch {
      setResultadosCliente([]);
    }
  }

  async function dispararImpressao(ticketId: number, cfg?: PrintConfig) {
    if (cfg?.modo_conexao === 'ip_rede') {
      try {
        const res = await api.triagemImprimir(ticketId);
        setPrintNotice(res.message);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao imprimir na impressora de rede');
      }
    } else {
      setTimeout(() => window.print(), 180);
    }
  }

  async function emitir(servicoId: number) {
    setLoading(true);
    setError('');
    setPrintNotice('');
    try {
      const ticket = await api.emitirSenha(unidadeId, servicoId, prioridadeId, clienteSelecionado?.id);
      setLastTicket(ticket);
      const cupom = await api.triagemCupom(ticket.id);
      setPrintConfig(cupom.config);
      setClienteSelecionado(null);
      setBuscaCliente('');
      setResultadosCliente([]);
      if (cupom.config.auto_imprimir) {
        await dispararImpressao(ticket.id, cupom.config);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao emitir senha');
    } finally {
      setLoading(false);
    }
  }

  async function salvarQuickPrinter() {
    if (!printConfig) return;
    setError('');
    try {
      await api.configuracoes.update('impressao', printConfig as unknown as Record<string, unknown>);
      setPrintNotice('Configuração rápida de impressora salva!');
      setShowQuickPrinter(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar configuração de impressora');
    }
  }

  return (
    <div className="space-y-6">
      <div className="no-print space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Triagem & Emissão de Senhas</h1>
            <p className="mt-1 text-sm text-slate-500">
              Siga as etapas abaixo para gerar e imprimir uma nova senha na fila
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowQuickPrinter((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                showQuickPrinter
                  ? 'border-blue-300 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Settings className="h-3.5 w-3.5" />
              Impressora {printConfig?.auto_imprimir ? '(Auto)' : ''}
            </button>
            {catalogos && (
              <select
                value={unidadeId}
                onChange={(e) => setUnidadeId(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-2xs"
              >
                {catalogos.unidades.map((u) => (
                  <option key={u.id} value={u.id}>{u.nome}</option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Painel Rápido de Impressora (Quick Config) */}
        {showQuickPrinter && printConfig && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Printer className="h-4 w-4 text-blue-700" /> Configuração Rápida da Impressora
              </h2>
              <button
                onClick={() => setShowQuickPrinter(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-white hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-4 items-end">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 pb-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(printConfig.auto_imprimir)}
                  onChange={(e) => setPrintConfig({ ...printConfig, auto_imprimir: e.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-blue-700"
                />
                Auto-imprimir ao emitir
              </label>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">Conexão</label>
                <select
                  value={printConfig.modo_conexao || 'so_client'}
                  onChange={(e) => setPrintConfig({ ...printConfig, modo_conexao: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
                >
                  <option value="so_client">Navegador / SO</option>
                  <option value="ip_rede">IP de Rede (9100)</option>
                  <option value="usb_raw">USB / Spooler</option>
                </select>
              </div>
              {printConfig.modo_conexao === 'ip_rede' ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">IP da Impressora</label>
                  <input
                    value={printConfig.ip_impressora || ''}
                    onChange={(e) => setPrintConfig({ ...printConfig, ip_impressora: e.target.value })}
                    placeholder="192.168.1.200"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-mono"
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-600">Largura</label>
                  <select
                    value={printConfig.largura_papel || '80mm'}
                    onChange={(e) => setPrintConfig({ ...printConfig, largura_papel: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium"
                  >
                    <option value="80mm">80mm</option>
                    <option value="58mm">58mm</option>
                  </select>
                </div>
              )}
              <button
                type="button"
                onClick={salvarQuickPrinter}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Save className="h-3.5 w-3.5" /> Salvar
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
            {error}
          </div>
        )}
        {printNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
            {printNotice}
          </div>
        )}

        {/* Step 1 & Step 2 Side-by-Side on Desktop */}
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Passo 1: Vínculo de Cliente */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs space-y-3">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                1
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Identificar Cidadão (Opcional)
              </span>
            </div>

            {clienteSelecionado ? (
              <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5">
                <div className="flex items-center gap-2.5 text-sm text-blue-950 min-w-0">
                  <UserCheck className="h-4 w-4 text-blue-700 shrink-0" />
                  <span className="font-semibold truncate">{clienteSelecionado.nome}</span>
                  <span className="text-xs text-blue-700 shrink-0">
                    ({clienteSelecionado.tipo_documento}: {clienteSelecionado.documento})
                  </span>
                </div>
                <button
                  onClick={() => setClienteSelecionado(null)}
                  className="rounded-md p-1 text-blue-700 hover:bg-blue-100"
                  aria-label="Remover cidadão"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="relative">
                <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-2.5 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-3 focus-within:ring-blue-600/10">
                  <Search className="h-4 w-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={buscaCliente}
                    onChange={(e) => pesquisarCliente(e.target.value)}
                    placeholder="Buscar por nome ou CPF do cidadão..."
                    className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                {resultadosCliente.length > 0 && (
                  <div className="mt-1.5 rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
                    {resultadosCliente.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setClienteSelecionado(c);
                          setResultadosCliente([]);
                        }}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition hover:bg-slate-50"
                      >
                        <span className="font-semibold text-slate-900">{c.nome}</span>
                        <span className="text-xs text-slate-500">{c.tipo_documento}: {c.documento}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Passo 2: Prioridade */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs space-y-3">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                2
              </span>
              <span className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Tipo de Prioridade
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {catalogos?.prioridades.map((p) => {
                const selected = prioridadeId === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPrioridadeId(p.id)}
                    className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                      selected
                        ? 'border-blue-700 bg-blue-700 text-white shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: selected ? '#FFFFFF' : p.cor_hex || '#1D4ED8' }}
                    />
                    {p.nome}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Passo 3: Serviços */}
        <section className="space-y-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-700 text-[11px] font-bold text-white">
              3
            </span>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600">
              Clique no Serviço para Emitir a Senha
            </h2>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {catalogos?.servicos.map((sv) => (
              <button
                key={sv.id}
                disabled={loading}
                onClick={() => emitir(sv.id)}
                className="group flex items-start gap-4 rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md active:translate-y-0 disabled:opacity-50"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 font-mono text-sm font-extrabold text-blue-700 transition group-hover:bg-blue-700 group-hover:text-white">
                  {sv.sigla}
                </div>
                <div className="min-w-0">
                  <h3 className="font-bold text-slate-900 group-hover:text-blue-800 transition-colors">
                    {sv.nome}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {sv.descricao || 'Clique para gerar senha deste atendimento'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Cupom Emitido */}
      {lastTicket && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 space-y-4 print:border-0 print:bg-white print:p-0">
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-emerald-900">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
                <Ticket className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-bold">Senha {lastTicket.senha} emitida com sucesso</p>
                <p className="text-xs text-emerald-700">Pré-visualização do cupom térmico pronta para impressão</p>
              </div>
            </div>
            <button
              onClick={() => dispararImpressao(lastTicket.id, printConfig)}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-emerald-700"
            >
              <Printer className="h-4 w-4" /> Imprimir Senha
            </button>
          </div>
          <TicketReceipt ticket={lastTicket} config={printConfig} />
        </div>
      )}
    </div>
  );
}
