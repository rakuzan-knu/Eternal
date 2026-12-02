import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus, Platform } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@social-network/shared-stores';

export type CoreSseEventType =
  | 'notification.created'
  | 'notification.read'
  | 'data_export.updated'
  | 'media.preview_ready'
  | 'family.updated'
  | 'session.revoked'
  | 'moderation.updated'
  | 'feature_flags.updated';

export interface CoreSseMessage {
  id?: string;
  event: CoreSseEventType | string;
  data: Record<string, unknown>;
}

const INITIAL_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;

function getCoreEventsStreamUrl(): string {
  const origin = (
    process.env.EXPO_PUBLIC_API_URL ||
    (Platform.OS === 'android' ? 'http://10.0.2.2:3000' : 'http://localhost:3000')
  )
    .trim()
    .replace(/\/+$/, '');
  const base = origin.endsWith('/v1') ? origin : `${origin}/v1`;
  return `${base}/events/stream`;
}

function parseSseChunk(buffer: string, onMessage: (msg: CoreSseMessage) => void): string {
  const blocks = buffer.split('\n\n');
  const remainder = blocks.pop() ?? '';

  for (const block of blocks) {
    const trimmed = block.trim();
    if (!trimmed || trimmed.startsWith(':')) continue;

    let id: string | undefined;
    let event = 'message';
    const dataLines: string[] = [];

    for (const line of trimmed.split('\n')) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('id:')) {
        id = line.slice(3).trim();
      } else if (line.startsWith('event:')) {
        event = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length > 0) {
      try {
        const parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
        onMessage({ id, event, data: parsed });
      } catch {
        // ignore malformed JSON frames
      }
    }
  }

  return remainder;
}

export function useCoreEventStream(options?: {
  enabled?: boolean;
  onEvent?: (msg: CoreSseMessage) => void;
}): void {
  const enabled = options?.enabled ?? true;
  const onEventRef = useRef(options?.onEvent);
  onEventRef.current = options?.onEvent;

  const queryClient = useQueryClient();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const accessToken = useAuthStore((s) => s.accessToken);
  const clearSession = useAuthStore((s) => s.clearSession);

  useEffect(() => {
    if (!enabled || !isAuthenticated || !accessToken) return;

    let cancelled = false;
    let isBackground = AppState.currentState !== 'active';
    let abortController: AbortController | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;
    let lastEventId: string | undefined;

    const handleMessage = (msg: CoreSseMessage) => {
      if (msg.id) {
        lastEventId = msg.id;
      }

      onEventRef.current?.(msg);

      switch (msg.event) {
        case 'notification.created':
        case 'notification.read':
          void queryClient.invalidateQueries({ queryKey: ['notifications'] });
          void queryClient.invalidateQueries({ queryKey: ['unread-notifications-count'] });
          break;
        case 'data_export.updated':
          void queryClient.invalidateQueries({ queryKey: ['data-export'] });
          break;
        case 'media.preview_ready':
          void queryClient.invalidateQueries({ queryKey: ['feed'] });
          void queryClient.invalidateQueries({ queryKey: ['stories-feed'] });
          break;
        case 'family.updated':
          void queryClient.invalidateQueries({ queryKey: ['family'] });
          break;
        case 'moderation.updated':
          void queryClient.invalidateQueries({ queryKey: ['moderation'] });
          break;
        case 'feature_flags.updated':
          void queryClient.invalidateQueries({ queryKey: ['feature-flags'] });
          break;
        case 'session.revoked':
          void queryClient.invalidateQueries({ queryKey: ['sessions'] });
          cancelled = true;
          abortController?.abort();
          clearSession();
          break;
        default:
          break;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled || isBackground) return;
      const baseDelay = Math.min(INITIAL_BACKOFF_MS * 2 ** attempt, MAX_BACKOFF_MS);
      const jitter = Math.floor(Math.random() * 250);
      attempt += 1;

      reconnectTimer = setTimeout(() => {
        void connect();
      }, baseDelay + jitter);
    };

    const connect = async () => {
      if (cancelled || isBackground) return;
      const token = useAuthStore.getState().accessToken;
      if (!token) return;

      abortController?.abort();
      abortController = new AbortController();

      const headers: Record<string, string> = {
        Accept: 'text/event-stream',
        Authorization: `Bearer ${token}`,
      };
      if (lastEventId) {
        headers['Last-Event-ID'] = lastEventId;
      }

      try {
        const response = await fetch(getCoreEventsStreamUrl(), {
          method: 'GET',
          headers,
          signal: abortController.signal,
        });

        if (response.status === 401) {
          cancelled = true;
          clearSession();
          return;
        }

        if (!response.ok || !response.body) {
          scheduleReconnect();
          return;
        }

        attempt = 0;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          buffer = parseSseChunk(buffer, handleMessage);
        }

        if (!cancelled) {
          scheduleReconnect();
        }
      } catch {
        if (!cancelled) {
          scheduleReconnect();
        }
      }
    };

    const appStateSub = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const nextBackground = nextState !== 'active';
      if (nextBackground === isBackground) return;
      isBackground = nextBackground;

      if (isBackground) {
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        abortController?.abort();
        abortController = null;
      } else if (!cancelled) {
        attempt = 0;
        void connect();
      }
    });

    if (!isBackground) {
      void connect();
    }

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      abortController?.abort();
      appStateSub.remove();
    };
  }, [enabled, isAuthenticated, accessToken, clearSession, queryClient]);
}
