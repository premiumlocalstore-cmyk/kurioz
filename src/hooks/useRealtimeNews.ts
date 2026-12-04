import { useEffect, useRef, useState } from 'react';
import type { RealtimeEvent } from '../types/news';

export function useRealtimeNews(onEvent: (event: RealtimeEvent) => void) {
  const [connected, setConnected] = useState(false);
  const [activeReaders, setActiveReaders] = useState(1);
  const onEventRef = useRef(onEvent);

  useEffect(() => {
    onEventRef.current = onEvent;
  }, [onEvent]);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByCleanup = false;
    let attempt = 0;

    const connect = () => {
      if (closedByCleanup) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;

      try {
        socket = new WebSocket(wsUrl);
      } catch {
        return;
      }

      socket.onopen = () => {
        attempt = 0;
        setConnected(true);
      };

      socket.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(msg.data) as RealtimeEvent;
          if (
            (parsed.type === 'connected' || parsed.type === 'presence:count') &&
            typeof parsed.payload?.activeReaders === 'number'
          ) {
            setActiveReaders(parsed.payload.activeReaders);
          }
          onEventRef.current(parsed);
        } catch {
          // Ignore malformed frame
        }
      };

      socket.onclose = () => {
        setConnected(false);
        if (!closedByCleanup) {
          const delay = Math.min(10000, 1200 * Math.pow(1.5, attempt));
          attempt += 1;
          reconnectTimer = setTimeout(connect, delay);
        }
      };

      socket.onerror = () => {
        socket?.close();
      };
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, []);

  return { connected, activeReaders };
}
