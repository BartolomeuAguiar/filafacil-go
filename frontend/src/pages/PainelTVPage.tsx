import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { api, type Atendimento, type PainelEvent } from '../api/client';

type ModoChamada = 'senha_nome' | 'apenas_senha' | 'apenas_nome';

export function PainelTVPage() {
  const [searchParams] = useSearchParams();
  const unidadeId = Number(searchParams.get('unidade_id') || 0);
  const setorId = Number(searchParams.get('setor_id') || 0);

  const [current, setCurrent] = useState<Atendimento | null>(null);
  const [history, setHistory] = useState<Atendimento[]>([]);
  const [modoChamada, setModoChamada] = useState<ModoChamada>('senha_nome');
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [connected, setConnected] = useState(false);

  const ttsRef = useRef(ttsEnabled);
  ttsRef.current = ttsEnabled;
  const modoRef = useRef(modoChamada);
  modoRef.current = modoChamada;

  // Fila sequencial de áudio/TTS para chamadas simultâneas não se atropelarem
  const speechQueueRef = useRef<Atendimento[]>([]);
  const isSpeakingRef = useRef(false);

  function processSpeechQueue() {
    if (isSpeakingRef.current || speechQueueRef.current.length === 0) return;
    if (!ttsRef.current || !('speechSynthesis' in window)) {
      speechQueueRef.current = [];
      return;
    }

    const t = speechQueueRef.current.shift()!;
    isSpeakingRef.current = true;

    const local = `${t.tipo_local_nome || 'Guichê'} ${t.numero_local}`.trim();
    const senhaFalada = `Senha ${t.senha.split('').join(' ')}`;
    const nome = t.cliente_nome?.trim();

    let text = `${senhaFalada}, ${local}`;
    if (modoRef.current === 'senha_nome' && nome) {
      text = `${senhaFalada}, ${nome}, ${local}`;
    } else if (modoRef.current === 'apenas_nome' && nome) {
      text = `${nome}, ${local}`;
    }

    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'pt-BR';
    utter.rate = 0.95;
    utter.onend = () => {
      isSpeakingRef.current = false;
      processSpeechQueue();
    };
    utter.onerror = () => {
      isSpeakingRef.current = false;
      processSpeechQueue();
    };
    window.speechSynthesis.speak(utter);
  }

  function enqueueSpeech(t: Atendimento) {
    speechQueueRef.current.push(t);
    processSpeechQueue();
  }

  useEffect(() => {
    api.painelSnapshot(unidadeId, setorId).then((snap) => {
      if (snap.current) setCurrent(snap.current);
      if (snap.history) setHistory(snap.history);
      if (snap.config?.modo_chamada) setModoChamada(snap.config.modo_chamada);
      if (typeof snap.config?.tts_ativo === 'boolean') setTtsEnabled(snap.config.tts_ativo);
    }).catch(() => {});

    let ws: WebSocket | null = null;
    let retryTimer: number | undefined;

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
          // Filtra eventos em tempo real por unidade/setor quando o painel está segmentado
          if (ev.type === 'chamada' && ev.current) {
            if (unidadeId > 0 && ev.current.unidade_id !== unidadeId) return;
            if (setorId > 0 && ev.current.setor_id !== setorId) return;
          }
          if (ev.current) setCurrent(ev.current);
          if (ev.history) setHistory(ev.history);
          if (ev.type === 'chamada' && ev.current) {
            enqueueSpeech(ev.current);
          }
        } catch {
          // ignora payload inválido
        }
      };
    }

    connect();
    return () => {
      if (retryTimer) clearTimeout(retryTimer);
      ws?.close();
    };
  }, [unidadeId, setorId]);

  const showPrimary = (t: Atendimento) => {
    if (modoChamada === 'apenas_nome' && t.cliente_nome) return t.cliente_nome;
    return t.senha;
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 flex flex-col justify-between">
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Painel de Chamadas — FilaFácil</h1>
          <p className="text-xs text-slate-400">
            WebSocket: <span className={connected ? 'text-emerald-400' : 'text-amber-400'}>{connected ? 'Conectado' : 'Reconectando...'}</span>
            {unidadeId > 0 && ` • Unidade #${unidadeId}`}
            {setorId > 0 && ` • Setor #${setorId}`}
          </p>
        </div>
        <button
          onClick={() => setTtsEnabled((v) => !v)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm hover:bg-slate-800"
        >
          {ttsEnabled ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
          {ttsEnabled ? 'Voz Ativa' : 'Voz Silenciada'}
        </button>
      </div>

      <div className="my-8 grid gap-6 lg:grid-cols-3 flex-1 items-center">
        <div className="lg:col-span-2 rounded-3xl border border-blue-500/30 bg-gradient-to-br from-blue-950 to-slate-900 p-10 text-center shadow-2xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-300">
            {modoChamada === 'apenas_nome' && current?.cliente_nome ? 'Chamando' : 'Senha Atual'}
          </p>
          <p className="mt-4 text-6xl sm:text-8xl font-black tracking-tight text-white break-words">
            {current ? showPrimary(current) : '---'}
          </p>
          {current && modoChamada === 'senha_nome' && current.cliente_nome && (
            <p className="mt-3 text-2xl sm:text-3xl font-bold text-slate-100 uppercase">
              {current.cliente_nome}
            </p>
          )}
          <p className="mt-6 text-2xl sm:text-4xl font-bold text-amber-300">
            {current ? `${current.tipo_local_nome || 'Guichê'} ${current.numero_local}` : 'Aguardando chamada'}
          </p>
          {current && (
            <p className="mt-3 text-base text-slate-300">
              {current.servico_nome} • {current.prioridade_nome}
            </p>
          )}
        </div>

        <div className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 h-full">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400 mb-4">Últimas Chamadas</h2>
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">Sem histórico recente.</p>
          ) : (
            <div className="space-y-3">
              {history.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded-xl bg-slate-800/80 px-4 py-3">
                  <div>
                    <span className="text-xl font-bold">{showPrimary(item)}</span>
                    {modoChamada === 'senha_nome' && item.cliente_nome && (
                      <p className="text-xs text-slate-300">{item.cliente_nome}</p>
                    )}
                  </div>
                  <span className="text-sm font-medium text-amber-300">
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
