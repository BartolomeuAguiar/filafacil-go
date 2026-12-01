import { useEffect, useState } from 'react';
import { Monitor, Volume2, VolumeX, Wifi } from 'lucide-react';
import type { Atendimento } from '../api/client';
import type { PainelConfig } from '../utils/painelSpeech';

interface Props {
  config: PainelConfig;
  sampleCurrent?: Atendimento;
  sampleHistory?: Atendimento[];
}

const DEFAULT_CURRENT: Atendimento = {
  id: 1,
  unidade_id: 1,
  servico_id: 1,
  servico_nome: 'Atendimento Geral',
  prioridade_nome: 'Prioritário',
  prioridade_cor: '#DC2626',
  cliente_nome: 'MARIA SILVA SOUZA',
  atendente_nome: 'Carlos',
  tipo_local_nome: 'Guichê',
  numero_local: '03',
  senha: 'PR004',
  codigo_verificador: 'ABCD-1234',
  status: 'chamada',
  data_chegada: new Date().toISOString(),
};

const DEFAULT_HISTORY: Atendimento[] = [
  { ...DEFAULT_CURRENT, id: 2, senha: 'AG012', cliente_nome: 'JOÃO OLIVEIRA', numero_local: '01', prioridade_nome: 'Normal' },
  { ...DEFAULT_CURRENT, id: 3, senha: 'AG011', cliente_nome: 'ANA COSTA', numero_local: '02', prioridade_nome: 'Normal' },
];

export function PainelPreview({ config, sampleCurrent = DEFAULT_CURRENT, sampleHistory = DEFAULT_HISTORY }: Props) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const showPrimary = (t: Atendimento) => {
    if (config.modo_chamada === 'apenas_nome' && t.cliente_nome) return t.cliente_nome;
    return t.senha;
  };

  return (
    <div className="rounded-xl bg-slate-950 text-white p-4 shadow-lg border border-slate-800 space-y-4 select-none">
      {/* Header do Painel */}
      <div className="flex items-center justify-between gap-2 border-b-2 border-blue-500 pb-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {config.logotipo ? (
            <img src={config.logotipo} alt="Logo" className="h-8 max-w-[110px] object-contain shrink-0" />
          ) : (
            <Monitor className="h-6 w-6 text-blue-400 shrink-0" />
          )}
          <div className="truncate">
            <h4 className="text-sm font-bold tracking-tight truncate uppercase">
              {config.titulo || 'Painel de Chamadas'}
            </h4>
            <div className="flex items-center gap-2 text-[10px] text-emerald-400">
              <span className="inline-flex items-center gap-1">
                <Wifi className="h-3 w-3" /> Conectado
              </span>
              <span className="inline-flex items-center gap-1 text-slate-400">
                {config.tts_ativo ? <Volume2 className="h-3 w-3 text-emerald-400" /> : <VolumeX className="h-3 w-3" />}
                {config.tts_ativo ? 'Voz ativa' : 'Mudo'}
              </span>
            </div>
          </div>
        </div>

        {(config.exibir_data || config.exibir_hora) && (
          <div className="text-right shrink-0">
            {config.exibir_data && (
              <div className="text-[10px] text-slate-400">
                {now.toLocaleDateString('pt-BR')}
              </div>
            )}
            {config.exibir_hora && (
              <div className="font-mono text-sm font-bold tabular-nums text-white">
                {now.toLocaleTimeString('pt-BR')}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Corpo do Painel */}
      <div className="grid gap-3 sm:grid-cols-3 items-stretch">
        <div className="sm:col-span-2 rounded-xl border border-blue-500/30 bg-gradient-to-br from-blue-950 to-slate-900 p-4 text-center flex flex-col justify-center">
          <div className="mb-1">
            <span className="inline-block rounded-full bg-rose-600/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
              {sampleCurrent.prioridade_nome}
            </span>
          </div>
          <p className="text-[10px] font-semibold uppercase tracking-widest text-blue-300">
            {config.modo_chamada === 'apenas_nome' ? 'Chamando' : 'Senha Atual'}
          </p>
          <p className="mt-1 text-4xl font-black tracking-tight text-white break-words">
            {showPrimary(sampleCurrent)}
          </p>
          {config.modo_chamada === 'senha_nome' && sampleCurrent.cliente_nome && (
            <p className="mt-1 text-xs font-bold uppercase tracking-wide text-sky-300 truncate">
              {sampleCurrent.cliente_nome}
            </p>
          )}
          <p className="mt-2 text-lg font-bold text-amber-300 uppercase">
            {sampleCurrent.tipo_local_nome} {sampleCurrent.numero_local}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-300">{sampleCurrent.servico_nome}</p>
        </div>

        <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3 space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 border-b border-slate-800 pb-1 text-center">
            Últimas Chamadas
          </p>
          {sampleHistory.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between rounded-lg bg-slate-800/80 px-2.5 py-2 border-l-2 border-blue-500"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">{showPrimary(item)}</div>
                {config.modo_chamada === 'senha_nome' && item.cliente_nome && (
                  <div className="text-[10px] text-sky-300 truncate">{item.cliente_nome}</div>
                )}
              </div>
              <span className="ml-2 shrink-0 text-[10px] font-semibold text-amber-300">
                {item.tipo_local_nome} {item.numero_local}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
