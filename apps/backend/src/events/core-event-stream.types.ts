import type { IncomingMessage, ServerResponse } from 'node:http';

export interface SseRequest {
  raw: IncomingMessage;
}

export interface SseReply {
  getHeaders(): Record<string, unknown>;
  hijack(): void;
  raw: ServerResponse;
}

export type CoreSseEventType =
  | 'notification.created'
  | 'notification.read'
  | 'data_export.updated'
  | 'media.preview_ready'
  | 'family.updated'
  | 'session.revoked'
  | 'moderation.updated'
  | 'feature_flags.updated';

export const CORE_SSE_USER_EVENT = 'core.sse.user';
export const CORE_SSE_BROADCAST_EVENT = 'core.sse.broadcast';

export interface CoreSseUserEventPayload {
  userId: string;
  event: CoreSseEventType;
  data: Record<string, unknown>;
}

export interface CoreSseBroadcastEventPayload {
  event: CoreSseEventType;
  data: Record<string, unknown>;
}

import type { IncomingMessage, ServerResponse } from 'node:http';

export interface SseRequest {
  raw: IncomingMessage;
  headers?: Record<string, string | string[] | undefined>;
}

export interface SseReply {
  raw: ServerResponse;
  getHeaders(): Record<string, number | string | string[] | undefined>;
  hijack(): void;
}

export interface BufferedSseEvent {
  id: string;
  seq: number;
  event: CoreSseEventType;
  data: Record<string, unknown>;
  timestamp: number;
}
