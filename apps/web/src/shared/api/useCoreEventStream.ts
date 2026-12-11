import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuthStore } from '@/shared/model/useAuthStore';
import { getInMemoryAccessToken } from './httpClient';
import {
  FEED_KEY,
  NOTIFICATIONS_KEY,
  SESSIONS_KEY,
  STORIES_FEED_KEY,
  UNREAD_NOTIFICATIONS_COUNT_KEY,
} from './queryKeys';

export type CoreSseEventType =
  | 'notification.created'
  | 'notification.read'
  | 'data_export.updated'
  | 'media.preview_ready'
  | 'family.updated'
  | 'session.revoked'
  | 'moderation.updated'
  | 'feature_flags.updated'
  | 'announcements.updated';

export interface CoreSseMessage {
  id?: string;
  event: CoreSseEventType | string;
  data: Record<string, unknown>;
}

const INITIAL_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;

function getCoreEventsStreamUrl(): string {
  const raw = (import.meta.env.VITE_API_URL || 'http://localhost:3000').trim().replace(/\/+$/, '');
  const base = raw.endsWith('/v1') ? raw : `${raw}/v1`;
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
  const clearAuth = useAuthStore((s) => s.clearAuth);

  useEffect(() => {
    if (!enabled || !isAuthenticated) return;

    let cancelled = false;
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
          void queryClient.invalidateQueries({ queryKey: [NOTIFICATIONS_KEY] });
          void queryClient.invalidateQueries({ queryKey: [UNREAD_NOTIFICATIONS_COUNT_KEY] });
          break;
        case 'data_export.updated':
          void queryClient.invalidateQueries({ queryKey: ['data-export'] });
          break;
        case 'media.preview_ready':
          void queryClient.invalidateQueries({ queryKey: [FEED_KEY] });
          void queryClient.invalidateQueries({ queryKey: [STORIES_FEED_KEY] });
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
        case 'announcements.updated':
          void queryClient.invalidateQueries({ queryKey: ['announcements'] });
          break;
        case 'session.revoked':
          void queryClient.invalidateQueries({ queryKey: [SESSIONS_KEY] });
          cancelled = true;
          abortController?.abort();
          clearAuth();
          break;
        default:
          break;
      }
    };

    const scheduleReconnect = () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

      const baseDelay = Math.min(INITIAL_BACKOFF_MS * 2 ** attempt, MAX_BACKOFF_MS);
      const jitter = Math.floor(Math.random() * 250);
      attempt += 1;

      reconnectTimer = setTimeout(() => {
        void connect();
      }, baseDelay + jitter);
    };

    const connect = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

      const token = getInMemoryAccessToken();
      if (!token) {
        scheduleReconnect();
        return;
      }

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
          credentials: 'include',
          signal: abortController.signal,
        });

        if (response.status === 401) {
          cancelled = true;
          clearAuth();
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

    const handleVisibilityChange = () => {
      if (typeof document === 'undefined') return;
      if (document.visibilityState === 'hidden') {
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
    };

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityChange);
    }

    void connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      abortController?.abort();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityChange);
      }
    };
  }, [enabled, isAuthenticated, clearAuth, queryClient]);
}
