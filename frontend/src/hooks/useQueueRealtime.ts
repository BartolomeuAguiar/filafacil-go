import { useEffect, useRef, useState } from 'react';
import type { PainelEvent } from '../api/client';

/**
 * Conecta ao canal WebSocket `/ws/painel` e dispara `onUpdate` sempre que
 * houver eventos de fila (`fila_atualizada` ou `chamada`), com reconexão automática.
 */
export function useQueueRealtime(onUpdate: () => void, unidadeId = 0) {
  const [connected, setConnected] = useState(false);
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => {
    let ws: WebSocket | null = null;
    let retryTimer: number | undefined;
    let closedByCleanup = false;

    function connect() {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws/painel?unidade_id=${unidadeId}`);
      ws.onopen = () => setConnected(true);
      ws.onclose = () => {
        setConnected(false);
        if (!closedByCleanup) {
          retryTimer = window.setTimeout(connect, 3000);
        }
      };
      ws.onmessage = (e) => {
        try {
          const ev = JSON.parse(e.data) as PainelEvent;
          if (ev.type === 'fila_atualizada' || ev.type === 'chamada') {
            if (unidadeId > 0 && ev.unidade_id && ev.unidade_id !== unidadeId) return;
            onUpdateRef.current();
          }
        } catch {
          // ignora payload inválido
        }
      };
    }

    connect();
    return () => {
      closedByCleanup = true;
      if (retryTimer) clearTimeout(retryTimer);
      ws?.close();
    };
  }, [unidadeId]);

  return { connected };
}
