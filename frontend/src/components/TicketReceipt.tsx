import type { Atendimento } from '../api/client';

export interface PrintConfig {
  cabecalho: string;
  rodape: string;
  largura_papel: string;
  exibir_unidade: boolean;
  exibir_data_hora: boolean;
  exibir_qr_code: boolean;
}

interface Props {
  ticket: Atendimento;
  config?: PrintConfig;
}

export function TicketReceipt({ ticket, config }: Props) {
  const cfg: PrintConfig = {
    cabecalho: config?.cabecalho || 'FilaFácil Atendimento',
    rodape: config?.rodape || 'Aguarde ser chamado no painel',
    largura_papel: config?.largura_papel === '58mm' ? '58mm' : '80mm',
    exibir_unidade: config?.exibir_unidade ?? true,
    exibir_data_hora: config?.exibir_data_hora ?? true,
    exibir_qr_code: config?.exibir_qr_code ?? true,
  };

  const formattedDate = new Date(ticket.data_chegada).toLocaleString('pt-BR');
  const isNormal = (ticket.prioridade_nome || 'Normal').toLowerCase() === 'normal';

  return (
    <div
      id="ticketPrintArea"
      style={{ width: cfg.largura_papel }}
      className="mx-auto bg-white p-3 text-center text-[#111111] shadow-sm border border-slate-200 rounded-lg print:border-0 print:shadow-none print:rounded-none print:w-full print:p-1"
    >
      <div className="whitespace-pre-wrap text-[14px] font-bold leading-snug mb-2">
        {cfg.cabecalho}
      </div>

      {cfg.exibir_unidade && (
        <div className="border-b border-dashed border-[#444] pb-1.5 mb-2.5 text-[12px] uppercase tracking-wide">
          {ticket.unidade_nome || 'Atendimento Geral'}
        </div>
      )}

      <div className="mt-1.5 text-[12px] font-semibold uppercase tracking-wider text-[#333333]">
        SENHA DE ATENDIMENTO
      </div>

      <div className="my-1 text-[46px] font-black leading-none tracking-[3px] print:text-[54pt]">
        {ticket.senha}
      </div>

      <div className="mt-1 text-[15px] font-bold uppercase text-black print:text-[18pt]">
        {ticket.servico_nome}
      </div>

      {!isNormal && ticket.prioridade_nome && (
        <div className="mt-1.5 inline-block rounded-md border-2 border-black bg-[#f8f9fa] px-2.5 py-0.5 text-[12px] font-extrabold uppercase tracking-wider">
          {ticket.prioridade_nome}
        </div>
      )}

      {ticket.cliente_nome && (
        <div className="mt-1.5 text-[13px] font-bold uppercase break-words">
          {ticket.cliente_nome}
        </div>
      )}

      {cfg.exibir_data_hora && (
        <div className="my-3 border-y border-dashed border-[#444] py-1.5 text-[12px] font-semibold">
          Emissão: {formattedDate}
          {ticket.codigo_verificador && (
            <div className="mt-0.5 font-mono text-[11px] font-normal text-[#333333]">
              Cód. Verificador: {ticket.codigo_verificador}
            </div>
          )}
        </div>
      )}

      {cfg.exibir_qr_code && (
        <div className="my-2 flex justify-center">
          <img
            src={`https://api.qrserver.com/v1/create-qr-code/?size=100x100&data=${encodeURIComponent(ticket.codigo_verificador || ticket.senha)}`}
            alt="QR Code"
            className="h-[90px] w-[90px]"
          />
        </div>
      )}

      <div className="mt-2.5 whitespace-pre-wrap text-[11px] leading-snug text-[#333333]">
        {cfg.rodape}
      </div>
    </div>
  );
}
