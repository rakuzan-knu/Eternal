import { HttpException, HttpStatus, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { getServiceRole } from '../config/service-role';
import {
  CORE_SSE_BROADCAST_EVENT,
  CORE_SSE_USER_EVENT,
  type BufferedSseEvent,
  type CoreSseBroadcastEventPayload,
  type CoreSseEventType,
  type CoreSseUserEventPayload,
  type SseReply,
  type SseRequest,
} from './core-event-stream.types';

export const MAX_SSE_CONNECTIONS_PER_USER = 3;
export const DEFAULT_SSE_HEARTBEAT_MS = 25_000;
export const SSE_RING_BUFFER_TTL_MS = 60_000;
const MAX_USER_BUFFER_SIZE = 200;
const MAX_GLOBAL_BUFFER_SIZE = 100;

interface SseClient {
  id: string;
  userId: string;
  reply: SseReply;
  heartbeatTimer: NodeJS.Timeout;
  closed: boolean;
}

@Injectable()
export class CoreEventStreamService implements OnModuleDestroy {
  private readonly logger = new Logger(CoreEventStreamService.name);
  private readonly clientsByUser = new Map<string, Set<SseClient>>();
  private readonly userBuffers = new Map<string, BufferedSseEvent[]>();
  private readonly globalBuffer: BufferedSseEvent[] = [];
  private seq = 0;
  private clientSeq = 0;
  private readonly heartbeatMs: number;
  private readonly bufferTtlMs: number;

  constructor() {
    const envHeartbeat = Number(process.env.SSE_HEARTBEAT_MS);
    this.heartbeatMs =
      Number.isFinite(envHeartbeat) && envHeartbeat >= 50 ? envHeartbeat : DEFAULT_SSE_HEARTBEAT_MS;
    const envTtl = Number(process.env.SSE_BUFFER_TTL_MS);
    this.bufferTtlMs = Number.isFinite(envTtl) && envTtl >= 1_000 ? envTtl : SSE_RING_BUFFER_TTL_MS;
  }

  onModuleDestroy(): void {
    for (const clients of this.clientsByUser.values()) {
      for (const client of clients) {
        this.cleanupClient(client, true);
      }
    }
    this.clientsByUser.clear();
    this.userBuffers.clear();
    this.globalBuffer.length = 0;
  }

  getActiveConnectionCount(userId?: string): number {
    if (userId) {
      return this.clientsByUser.get(userId)?.size ?? 0;
    }
    let total = 0;
    for (const set of this.clientsByUser.values()) {
      total += set.size;
    }
    return total;
  }

  connect(userId: string, req: SseRequest, reply: SseReply, lastEventId?: string): void {
    const existing = this.clientsByUser.get(userId);
    if (existing && existing.size >= MAX_SSE_CONNECTIONS_PER_USER) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: `Maximum ${MAX_SSE_CONNECTIONS_PER_USER} concurrent SSE connections per user exceeded`,
          error: 'Too Many Requests',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const headers: Record<string, string | number | string[]> = {};
    for (const [key, value] of Object.entries(reply.getHeaders())) {
      if (value !== undefined) {
        headers[key] = value;
      }
    }
    headers['content-type'] = 'text/event-stream; charset=utf-8';
    headers['cache-control'] = 'no-cache, no-transform';
    headers['connection'] = 'keep-alive';
    headers['x-accel-buffering'] = 'no';
    headers['x-service-role'] = getServiceRole();

    reply.hijack();
    reply.raw.writeHead(HttpStatus.OK, headers);
    reply.raw.write('retry: 3000\n\n');

    const client: SseClient = {
      id: `sse-${++this.clientSeq}`,
      userId,
      reply,
      closed: false,
      heartbeatTimer: setInterval(() => {
        this.writeRaw(client, ': ping\n\n');
      }, this.heartbeatMs),
    };
    client.heartbeatTimer.unref?.();

    let userSet = this.clientsByUser.get(userId);
    if (!userSet) {
      userSet = new Set<SseClient>();
      this.clientsByUser.set(userId, userSet);
    }
    userSet.add(client);

    req.raw.on('close', () => {
      this.cleanupClient(client, false);
    });
    reply.raw.on('close', () => {
      this.cleanupClient(client, false);
    });
    reply.raw.on('error', () => {
      this.cleanupClient(client, false);
    });

    if (lastEventId) {
      this.replayMissedEvents(client, lastEventId);
    }
  }

  @OnEvent(CORE_SSE_USER_EVENT)
  handleUserEvent(payload: CoreSseUserEventPayload): void {
    this.emitToUser(payload.userId, payload.event, payload.data);
  }

  @OnEvent(CORE_SSE_BROADCAST_EVENT)
  handleBroadcastEvent(payload: CoreSseBroadcastEventPayload): void {
    this.broadcast(payload.event, payload.data);
  }

  emitToUser(
    userId: string,
    event: CoreSseEventType,
    data: Record<string, unknown>,
  ): BufferedSseEvent {
    const entry = this.createBufferedEvent(event, data);
    this.pushUserBuffer(userId, entry);

    const clients = this.clientsByUser.get(userId);
    if (!clients || clients.size === 0) {
      return entry;
    }

    const frame = this.formatFrame(entry);
    for (const client of Array.from(clients)) {
      this.writeRaw(client, frame);
      if (event === 'session.revoked') {
        this.cleanupClient(client, true);
      }
    }

    return entry;
  }

  broadcast(event: CoreSseEventType, data: Record<string, unknown>): BufferedSseEvent {
    const entry = this.createBufferedEvent(event, data);
    this.pushGlobalBuffer(entry);

    const frame = this.formatFrame(entry);
    for (const clients of this.clientsByUser.values()) {
      for (const client of Array.from(clients)) {
        this.writeRaw(client, frame);
      }
    }

    return entry;
  }

  private createBufferedEvent(
    event: CoreSseEventType,
    data: Record<string, unknown>,
  ): BufferedSseEvent {
    const seq = ++this.seq;
    return {
      id: String(seq),
      seq,
      event,
      data,
      timestamp: Date.now(),
    };
  }

  private pushUserBuffer(userId: string, entry: BufferedSseEvent): void {
    let buffer = this.userBuffers.get(userId);
    if (!buffer) {
      buffer = [];
      this.userBuffers.set(userId, buffer);
    }
    this.pruneBuffer(buffer);
    buffer.push(entry);
    if (buffer.length > MAX_USER_BUFFER_SIZE) {
      buffer.splice(0, buffer.length - MAX_USER_BUFFER_SIZE);
    }
  }

  private pushGlobalBuffer(entry: BufferedSseEvent): void {
    this.pruneBuffer(this.globalBuffer);
    this.globalBuffer.push(entry);
    if (this.globalBuffer.length > MAX_GLOBAL_BUFFER_SIZE) {
      this.globalBuffer.splice(0, this.globalBuffer.length - MAX_GLOBAL_BUFFER_SIZE);
    }
  }

  private pruneBuffer(buffer: BufferedSseEvent[]): void {
    const cutoff = Date.now() - this.bufferTtlMs;
    while (buffer.length > 0 && buffer[0].timestamp < cutoff) {
      buffer.shift();
    }
  }

  private replayMissedEvents(client: SseClient, lastEventId: string): void {
    const parsedSeq = Number.parseInt(lastEventId, 10);
    if (!Number.isFinite(parsedSeq)) {
      return;
    }

    const userBuf = this.userBuffers.get(client.userId) ?? [];
    this.pruneBuffer(userBuf);
    this.pruneBuffer(this.globalBuffer);

    const missed: BufferedSseEvent[] = [];
    for (const ev of userBuf) {
      if (ev.seq > parsedSeq) missed.push(ev);
    }
    for (const ev of this.globalBuffer) {
      if (ev.seq > parsedSeq) missed.push(ev);
    }
    missed.sort((a, b) => a.seq - b.seq);

    for (const ev of missed) {
      this.writeRaw(client, this.formatFrame(ev));
      if (ev.event === 'session.revoked') {
        this.cleanupClient(client, true);
        return;
      }
    }
  }

  private formatFrame(entry: BufferedSseEvent): string {
    return `id: ${entry.id}\nevent: ${entry.event}\ndata: ${JSON.stringify(entry.data)}\n\n`;
  }

  private writeRaw(client: SseClient, chunk: string): void {
    if (client.closed || client.reply.raw.writableEnded || client.reply.raw.destroyed) {
      this.cleanupClient(client, false);
      return;
    }
    try {
      client.reply.raw.write(chunk);
    } catch (err) {
      this.logger.debug(`SSE write failed for client ${client.id}: ${String(err)}`);
      this.cleanupClient(client, false);
    }
  }

  private cleanupClient(client: SseClient, endStream: boolean): void {
    if (client.closed) return;
    client.closed = true;
    clearInterval(client.heartbeatTimer);

    const userSet = this.clientsByUser.get(client.userId);
    if (userSet) {
      userSet.delete(client);
      if (userSet.size === 0) {
        this.clientsByUser.delete(client.userId);
      }
    }

    if (endStream && !client.reply.raw.writableEnded && !client.reply.raw.destroyed) {
      try {
        client.reply.raw.end();
      } catch {
        // ignore close errors
      }
    }
  }
}
