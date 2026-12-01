import { useEffect, useRef, useState } from 'react';
import { Monitor, Volume2, VolumeX } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { api, type Atendimento, type PainelEvent } from '../api/client';
import {
  DEFAULT_PAINEL_CONFIG,
  buildVocalizationText,
  normalizePainelConfig,
  playAlertSound,
  speakText,
  type PainelConfig,
} from '../utils/painelSpeech';

export function PainelTVPage() {
  const [searchParams] = useSearchParams();
  const unidadeId = Number(searchParams.get('unidade_id') || 0);
  const setorId = Number(searchParams.get('setor_id') || 0);

  const [audioBlocked, setAudioBlocked] = useState(false);
  const [current, setCurrent] = useState<Atendimento | null>(null);
  const [history, setHistory] = useState<Atendimento[]>([]);
  const [config, setConfig] = useState<PainelConfig>(DEFAULT_PAINEL_CONFIG);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [connected, setConnected] = useState(false);
  const [flashing, setFlashing] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const configRef = useRef<PainelConfig>(config);
  configRef.current = config;
  const ttsRef = useRef(ttsEnabled);
  ttsRef.current = ttsEnabled;

  // Fila sequencial de áudio/TTS para chamadas simultâneas não se atropelarem
  const speechQueueRef = useRef<Atendimento[]>([]);
  const isSpeakingRef = useRef(false);

  async function processSpeechQueue() {
    if (isSpeakingRef.current || speechQueueRef.current.length === 0) return;

    const t = speechQueueRef.current.shift()!;
    isSpeakingRef.current = true;
    const cfg = configRef.current;

    try {
      const played = await playAlertSound(cfg.tipo_som);
      if (!played) {
        setAudioBlocked(true);
      } else {
        setAudioBlocked(false);
      }
      if (ttsRef.current && cfg.tts_ativo) {
        const text = buildVocalizationText(t, cfg);
        await speakText(text, cfg.tts_rate, cfg.tts_repeticoes);
      }
    } finally {
      isSpeakingRef.current = false;
      processSpeechQueue();
    }
  }

  function enqueueSpeech(t: Atendimento) {
    if (speechQueueRef.current.length < 15) {
      speechQueueRef.current.push(t);
    }
    processSpeechQueue();
  }

  function desbloquearAudio() {
    setAudioBlocked(false);
    try {
      if ('speechSynthesis' in window) {
        const unlock = new SpeechSynthesisUtterance(' ');
        unlock.volume = 0;
        window.speechSynthesis.speak(unlock);
      }
    } catch {
      // ignora erro de unlock
    }
  }

  // Se o navegador bloquear autoplay, qualquer clique/toque/tecla na página libera o áudio automaticamente
  useEffect(() => {
    if (!audioBlocked) return;
    const handler = () => desbloquearAudio();
    window.addEventListener('pointerdown', handler, { once: true });
    window.addEventListener('keydown', handler, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handler);
      window.removeEventListener('keydown', handler);
    };
  }, [audioBlocked]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    api.painelSnapshot(unidadeId, setorId).then((snap) => {
      if (snap.current) setCurrent(snap.current);
      if (snap.history) setHistory(snap.history);
      if (snap.config) {
        const normalized = normalizePainelConfig(snap.config);
        setConfig(normalized);
        setTtsEnabled(normalized.tts_ativo);
      }
    }).catch(() => {});

    let ws: WebSocket | null = null;
    let retryTimer: number | undefined;
    let flashTimer: number | undefined;

    function connect() {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws/painel?unidade_id=${unidadeId}&setor_id=${setorId}`);
      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        retryTimer = window.setTimeout(connect, 3000);
      };
      ws.onmessage = (e) => {
        try {
          const ev = JSON.parse(e.data) as PainelEvent;
          if (ev.type === 'config_updated' && ev.config) {
            const normalized = normalizePainelConfig(ev.config);
            setConfig(normalized);
            setTtsEnabled(normalized.tts_ativo);
            return;
          }
          if (ev.type === 'chamada' && ev.current) {
            if (unidadeId > 0 && ev.current.unidade_id !== unidadeId) return;
            if (setorId > 0 && ev.current.setor_id !== setorId) return;
            setCurrent(ev.current);
            if (ev.history) setHistory(ev.history);
            setFlashing(true);
            if (flashTimer) clearTimeout(flashTimer);
            flashTimer = window.setTimeout(() => setFlashing(false), 3000);
            enqueueSpeech(ev.current);
            return;
          }
          if (ev.type === 'snapshot') {
            if (ev.current) setCurrent(ev.current);
            if (ev.history) setHistory(ev.history);
          }
        } catch {
          // ignora payload inválido
        }
      };
    }

    connect();
    return () => {
      if (retryTimer) clearTimeout(retryTimer);
      if (flashTimer) clearTimeout(flashTimer);
      ws?.close();
    };
  }, [unidadeId, setorId]);

  const showPrimary = (t: Atendimento) => {
    if (config.modo_chamada === 'apenas_nome' && t.cliente_nome) return t.cliente_nome;
    return t.senha;
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 flex flex-col justify-between relative">
      {/* Aviso discreto apenas se o navegador bloquear o autoplay do áudio */}
      {audioBlocked && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-sm text-amber-200">
          <span>O navegador bloqueou o som automático. Clique em qualquer lugar ou no botão ao lado para ativar o áudio e a voz.</span>
          <button
            onClick={desbloquearAudio}
            className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300"
          >
            Ativar Som e Voz
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b-2 border-blue-500 pb-4">
        <div className="flex items-center gap-3">
          {config.logotipo ? (
            <img src={config.logotipo} alt="Logo" className="max-h-12 max-w-[200px] object-contain" />
          ) : (
            <Monitor className="h-9 w-9 text-blue-400" />
          )}
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight uppercase">{config.titulo}</h1>
            <p className="text-xs text-slate-400">
              WebSocket:{' '}
              <span className={connected ? 'text-emerald-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {connected ? 'Conectado' : 'Reconectando...'}
              </span>
              {unidadeId > 0 && ` • Unidade #${unidadeId}`}
              {setorId > 0 && ` • Setor #${setorId}`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          {(config.exibir_data || config.exibir_hora) && (
            <div className="text-right">
              {config.exibir_data && (
                <div className="text-sm text-slate-400">{now.toLocaleDateString('pt-BR')}</div>
              )}
              {config.exibir_hora && (
                <div className="font-mono text-2xl font-bold tabular-nums text-white">
                  {now.toLocaleTimeString('pt-BR')}
                </div>
              )}
            </div>
          )}

          <button
            onClick={() => {
              desbloquearAudio();
              setTtsEnabled((v) => !v);
            }}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm hover:bg-slate-800"
          >
            {ttsEnabled ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
            {ttsEnabled ? 'Voz Ativa' : 'Voz Silenciada'}
          </button>
        </div>
      </div>

      {/* Corpo */}
      <div className="my-8 grid gap-6 lg:grid-cols-3 flex-1 items-center">
        <div
          className={`lg:col-span-2 rounded-3xl border p-10 text-center shadow-2xl transition-all duration-300 ${
            flashing
              ? 'border-blue-400 bg-blue-900/90 ring-4 ring-blue-400/50 scale-[1.01]'
              : 'border-blue-500/30 bg-gradient-to-br from-blue-950 to-slate-900'
          }`}
        >
          {current?.prioridade_nome && current.prioridade_nome.toLowerCase() !== 'normal' && (
            <div className="mb-3">
              <span
                className="inline-block rounded-full px-5 py-1.5 text-sm font-black uppercase tracking-widest text-white shadow"
                style={{ backgroundColor: current.prioridade_cor || '#DC2626' }}
              >
                {current.prioridade_nome}
              </span>
            </div>
          )}
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-300">
            {config.modo_chamada === 'apenas_nome' && current?.cliente_nome ? 'Chamando' : 'Senha Atual'}
          </p>
          <p className={`mt-4 text-6xl sm:text-8xl font-black tracking-tight text-white break-words transition-transform ${flashing ? 'scale-105 text-blue-200' : ''}`}>
            {current ? showPrimary(current) : '---'}
          </p>
          {current && config.modo_chamada === 'senha_nome' && current.cliente_nome && (
            <p className="mt-3 text-2xl sm:text-3xl font-bold text-sky-300 uppercase">
              {current.cliente_nome}
            </p>
          )}
          <p className="mt-6 text-3xl sm:text-5xl font-bold text-amber-300 uppercase">
            {current ? `${current.tipo_local_nome || 'Guichê'} ${current.numero_local}` : 'Aguardando chamada'}
          </p>
          {current && (
            <p className="mt-3 text-lg text-slate-300 uppercase">
              {current.servico_nome} • {current.prioridade_nome}
              {current.atendente_nome ? ` • ${current.atendente_nome}` : ''}
            </p>
          )}
        </div>

        <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 h-full">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-4 text-center border-b border-slate-800 pb-2">
            Últimas Chamadas
          </h2>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">Sem histórico recente.</p>
          ) : (
            <div className="space-y-3">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-xl bg-slate-800/80 px-4 py-3 border-l-4 border-blue-500"
                >
                  <div className="min-w-0">
                    <span className="text-2xl font-bold block truncate">{showPrimary(item)}</span>
                    {config.modo_chamada === 'senha_nome' && item.cliente_nome && (
                      <p className="text-xs text-sky-300 uppercase truncate">{item.cliente_nome}</p>
                    )}
                  </div>
                  <span className="ml-3 shrink-0 text-sm font-semibold text-amber-300 uppercase">
                    {item.tipo_local_nome || 'Guichê'} {item.numero_local}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
