import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { getServiceRole } from '../config/service-role';
import type { SseReply, SseRequest } from '../events/core-event-stream.types';

export const REEL_TRANSCODE_STATUS_EVENT = 'reels.transcode.status';

export type ReelTranscodeState = 'queued' | 'processing' | 'ready' | 'failed';

export interface ReelTranscodeStatusEvent {
  reelId: string;
  status: ReelTranscodeState;
  progress: number;
  masterPlaylistUrl?: string | null;
  thumbnailUrl?: string | null;
  error?: string;
}

interface ReelSseClient {
  reelId: string;
  reply: SseReply;
  heartbeatTimer: NodeJS.Timeout;
  closed: boolean;
}

@Injectable()
export class ReelStatusStreamService implements OnModuleDestroy {
  private readonly logger = new Logger(ReelStatusStreamService.name);
  private readonly clientsByReel = new Map<string, Set<ReelSseClient>>();
  private readonly latestStatus = new Map<string, ReelTranscodeStatusEvent>();
  private readonly heartbeatMs: number;

  constructor() {
    const envHeartbeat = Number(process.env.SSE_HEARTBEAT_MS);
    this.heartbeatMs = Number.isFinite(envHeartbeat) && envHeartbeat >= 50 ? envHeartbeat : 25_000;
  }

  onModuleDestroy(): void {
    for (const clients of this.clientsByReel.values()) {
      for (const client of clients) {
        this.cleanupClient(client, true);
      }
    }
    this.clientsByReel.clear();
    this.latestStatus.clear();
  }

  connect(reelId: string, req: SseRequest, reply: SseReply): void {
    const headers: Record<string, string | number | string[]> = {};
    for (const [key, value] of Object.entries(reply.getHeaders())) {
      if (value !== undefined) {
        headers[key] = value as string | number | string[];
      }
    }
    headers['content-type'] = 'text/event-stream; charset=utf-8';
    headers['cache-control'] = 'no-cache, no-transform';
    headers['connection'] = 'keep-alive';
    headers['x-accel-buffering'] = 'no';
    headers['x-service-role'] = getServiceRole();

    reply.hijack();
    reply.raw.writeHead(200, headers);
    reply.raw.write('retry: 3000\n\n');

    const client: ReelSseClient = {
      reelId,
      reply,
      closed: false,
      heartbeatTimer: setInterval(() => {
        this.writeRaw(client, ': ping\n\n');
      }, this.heartbeatMs),
    };
    client.heartbeatTimer.unref?.();

    let set = this.clientsByReel.get(reelId);
    if (!set) {
      set = new Set<ReelSseClient>();
      this.clientsByReel.set(reelId, set);
    }
    set.add(client);

    req.raw.on('close', () => this.cleanupClient(client, false));
    reply.raw.on('close', () => this.cleanupClient(client, false));
    reply.raw.on('error', () => this.cleanupClient(client, false));

    const cached = this.latestStatus.get(reelId);
    if (cached) {
      this.writeRaw(client, this.formatFrame(cached));
      if (cached.status === 'ready' || cached.status === 'failed') {
        this.cleanupClient(client, true);
      }
    }
  }

  @OnEvent(REEL_TRANSCODE_STATUS_EVENT)
  handleTranscodeStatus(payload: ReelTranscodeStatusEvent): void {
    this.latestStatus.set(payload.reelId, payload);
    const clients = this.clientsByReel.get(payload.reelId);
    if (!clients || clients.size === 0) return;

    const frame = this.formatFrame(payload);
    const isTerminal = payload.status === 'ready' || payload.status === 'failed';
    for (const client of Array.from(clients)) {
      this.writeRaw(client, frame);
      if (isTerminal) {
        this.cleanupClient(client, true);
      }
    }
  }

  private formatFrame(payload: ReelTranscodeStatusEvent): string {
    return `event: reel.status\ndata: ${JSON.stringify(payload)}\n\n`;
  }

  private writeRaw(client: ReelSseClient, chunk: string): void {
    if (client.closed || client.reply.raw.writableEnded || client.reply.raw.destroyed) {
      this.cleanupClient(client, false);
      return;
    }
    try {
      client.reply.raw.write(chunk);
    } catch (err) {
      this.logger.debug(`Reel SSE write failed for ${client.reelId}: ${String(err)}`);
      this.cleanupClient(client, false);
    }
  }

  private cleanupClient(client: ReelSseClient, endStream: boolean): void {
    if (client.closed) return;
    client.closed = true;
    clearInterval(client.heartbeatTimer);

    const set = this.clientsByReel.get(client.reelId);
    if (set) {
      set.delete(client);
      if (set.size === 0) {
        this.clientsByReel.delete(client.reelId);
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
