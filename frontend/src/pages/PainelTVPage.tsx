import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { api, type Atendimento, type PainelEvent } from '../api/client';

export function PainelTVPage() {
  const [current, setCurrent] = useState<Atendimento | null>(null);
  const [history, setHistory] = useState<Atendimento[]>([]);
  const [ttsEnabled, setTtsEnabled] = useState(true);
  const [connected, setConnected] = useState(false);
  const ttsRef = useRef(ttsEnabled);
  ttsRef.current = ttsEnabled;

  function speakTicket(t: Atendimento) {
    if (!ttsRef.current || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const local = `${t.tipo_local_nome || 'Guichê'} ${t.numero_local}`.trim();
    const text = `Senha ${t.senha.split('').join(' ')}, ${local}`;
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'pt-BR';
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  }

  useEffect(() => {
    api.painelSnapshot(0).then((snap) => {
      if (snap.current) setCurrent(snap.current);
      if (snap.history) setHistory(snap.history);
    }).catch(() => {});

    let ws: WebSocket | null = null;
    let retryTimer: number | undefined;

    function connect() {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws/painel`);
      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        retryTimer = window.setTimeout(connect, 3000);
      };
      ws.onmessage = (e) => {
        try {
          const ev = JSON.parse(e.data) as PainelEvent;
          if (ev.current) setCurrent(ev.current);
          if (ev.history) setHistory(ev.history);
          if (ev.type === 'chamada' && ev.current) {
            speakTicket(ev.current);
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
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-white p-6 flex flex-col justify-between">
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Painel de Chamadas — FilaFácil</h1>
          <p className="text-xs text-slate-400">
            WebSocket: <span className={connected ? 'text-emerald-400' : 'text-amber-400'}>{connected ? 'Conectado' : 'Reconectando...'}</span>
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
          <p className="text-sm font-semibold uppercase tracking-widest text-blue-300">Senha Atual</p>
          <p className="mt-4 text-7xl sm:text-9xl font-black tracking-tight text-white">
            {current ? current.senha : '---'}
          </p>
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
                  <span className="text-2xl font-bold">{item.senha}</span>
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
