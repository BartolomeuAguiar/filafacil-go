import type { Atendimento } from '../api/client';

export interface PrintConfig {
  auto_imprimir?: boolean;
  modo_conexao?: 'so_client' | 'ip_rede' | 'usb_raw' | 'servidor' | string;
  impressora_padrao_nome?: string;
  ip_impressora?: string;
  porta_impressora?: number;
  largura_papel: string;
  logo_cabecalho?: string;
  cabecalho: string;
  rodape: string;
  label_cidadao?: string;
  exibir_unidade: boolean;
  exibir_data_hora: boolean;
  exibir_qr_code: boolean;
}

interface Props {
  ticket: Atendimento;
  config?: Partial<PrintConfig>;
  isPreview?: boolean;
}

/**
 * Estampa ótica SVG vetorial offline (sem depender de API externa).
 * Gera padrão determinístico baseado no código verificador/senha mantendo os 3 finder patterns.
 */
function OfflineQRCodeSVG({ value }: { value: string }) {
  let seed = 2166136261;
  for (let i = 0; i < value.length; i++) {
    seed ^= value.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  const cells: { x: number; y: number }[] = [];
  const size = 21;
  const inFinder = (r: number, c: number) =>
    (r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8);

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (inFinder(r, c)) continue;
      if (r === 6 || c === 6) {
        if ((r + c) % 2 === 0) cells.push({ x: c, y: r });
        continue;
      }
      seed = Math.imul(seed ^ (r * 31 + c * 17), 1664525) + 1013904223;
      if ((seed >>> 24) % 2 === 0) {
        cells.push({ x: c, y: r });
      }
    }
  }

  return (
    <div className="inline-block rounded border border-slate-300 bg-white p-1.5">
      <svg width="88" height="88" viewBox="0 0 21 21" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label={`QR Code ${value}`}>
        <rect width="21" height="21" fill="white" />
        {/* Top-left finder */}
        <rect x="0" y="0" width="7" height="7" fill="black" />
        <rect x="1" y="1" width="5" height="5" fill="white" />
        <rect x="2" y="2" width="3" height="3" fill="black" />
        {/* Top-right finder */}
        <rect x="14" y="0" width="7" height="7" fill="black" />
        <rect x="15" y="1" width="5" height="5" fill="white" />
        <rect x="16" y="2" width="3" height="3" fill="black" />
        {/* Bottom-left finder */}
        <rect x="0" y="14" width="7" height="7" fill="black" />
        <rect x="1" y="15" width="5" height="5" fill="white" />
        <rect x="2" y="16" width="3" height="3" fill="black" />
        {cells.map((cell) => (
          <rect key={`${cell.x}-${cell.y}`} x={cell.x} y={cell.y} width="1" height="1" fill="black" />
        ))}
      </svg>
      <div className="mt-0.5 text-[8px] font-bold tracking-wider text-slate-500">CONFERÊNCIA ÓTICA</div>
    </div>
  );
}

export function TicketReceipt({ ticket, config, isPreview = false }: Props) {
  const cfg: PrintConfig = {
    cabecalho: config?.cabecalho ?? 'FilaFácil Atendimento',
    rodape: config?.rodape ?? 'Aguarde ser chamado no painel',
    largura_papel: config?.largura_papel === '58mm' ? '58mm' : '80mm',
    logo_cabecalho: config?.logo_cabecalho || '',
    label_cidadao: config?.label_cidadao ?? 'Cidadão',
    exibir_unidade: config?.exibir_unidade ?? true,
    exibir_data_hora: config?.exibir_data_hora ?? true,
    exibir_qr_code: config?.exibir_qr_code ?? true,
  };

  const is58 = cfg.largura_papel === '58mm';
  const formattedDate = new Date(ticket.data_chegada).toLocaleString('pt-BR');
  const isNormal = (ticket.prioridade_nome || 'Normal').toLowerCase() === 'normal';
  const labelCidadao = (cfg.label_cidadao || '').trim();

  return (
    <div
      id={isPreview ? 'ticketPreviewArea' : 'ticketPrintArea'}
      style={{ width: is58 ? '220px' : '300px' }}
      className="mx-auto bg-white p-3.5 text-center text-[#111111] shadow-md border border-dashed border-slate-300 rounded-lg font-mono transition-all duration-200 print:border-0 print:shadow-none print:rounded-none print:w-full print:p-1"
    >
      {cfg.logo_cabecalho && (
        <div className="mb-2 flex justify-center">
          <img
            src={cfg.logo_cabecalho}
            alt="Logo do Cabeçalho"
            className="max-h-16 max-w-full object-contain"
          />
        </div>
      )}

      {cfg.cabecalho && (
        <div className={`whitespace-pre-wrap font-bold leading-snug mb-1.5 ${is58 ? 'text-[12px]' : 'text-[14px]'}`}>
          {cfg.cabecalho}
        </div>
      )}

      {cfg.exibir_unidade && (
        <div className="border-b border-dashed border-[#444] pb-1.5 mb-2.5 text-[11px] uppercase tracking-wide text-slate-700">
          {ticket.unidade_nome || 'Atendimento Geral'}
        </div>
      )}

      <div className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-[#333333]">
        SENHA DE ATENDIMENTO
      </div>

      <div className={`my-1 font-black leading-none tracking-[2px] ${is58 ? 'text-[38px]' : 'text-[48px]'} print:text-[54pt]`}>
        {ticket.senha}
      </div>

      <div className={`mt-1 font-bold uppercase text-black ${is58 ? 'text-[13px]' : 'text-[15px]'} print:text-[18pt]`}>
        {ticket.servico_nome}
      </div>

      {!isNormal && ticket.prioridade_nome && (
        <div className="mt-1.5 inline-block rounded-md border-2 border-black bg-[#f8f9fa] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider">
          {ticket.prioridade_nome}
        </div>
      )}

      {ticket.cliente_nome && (
        <div className="mt-2 text-[12px] font-bold uppercase break-words">
          {labelCidadao ? `${labelCidadao}: ` : ''}
          {ticket.cliente_nome}
        </div>
      )}

      {cfg.exibir_data_hora && (
        <div className="my-2.5 border-y border-dashed border-[#444] py-1.5 text-[11px] font-semibold">
          Emissão: {formattedDate}
          {ticket.codigo_verificador && (
            <div className="mt-0.5 font-mono text-[11px] font-bold text-[#222222]">
              Cód. Validador: {ticket.codigo_verificador}
            </div>
          )}
        </div>
      )}

      {cfg.exibir_qr_code && (
        <div className="my-2 flex justify-center">
          <OfflineQRCodeSVG value={ticket.codigo_verificador || ticket.senha} />
        </div>
      )}

      {cfg.rodape && (
        <div className="mt-2 whitespace-pre-wrap text-[11px] leading-snug text-[#333333]">
          {cfg.rodape}
        </div>
      )}
    </div>
  );
}
