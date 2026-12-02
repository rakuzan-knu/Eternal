import { EventEmitter } from 'node:events';
import { HttpException, HttpStatus } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SseReply, SseRequest } from '../core-event-stream.types';
import { CoreEventStreamService, MAX_SSE_CONNECTIONS_PER_USER } from '../core-event-stream.service';
import { ReelStatusStreamService } from '../../reels/reel-status-stream.service';

function createMockConnection() {
  const reqRaw = new EventEmitter();
  const emitter = new EventEmitter();
  const replyRaw = Object.assign(emitter, {
    writableEnded: false,
    destroyed: false,
    statusCode: 200,
    headers: {} as Record<string, unknown>,
    chunks: [] as string[],
    writeHead(status: number, headers: Record<string, unknown>) {
      this.statusCode = status;
      this.headers = headers;
    },
    write(chunk: string) {
      this.chunks.push(chunk);
      return true;
    },
    end() {
      this.writableEnded = true;
      emitter.emit('close');
    },
  });

  const req = { raw: reqRaw } as unknown as SseRequest;
  const reply = {
    getHeaders: () => ({}),
    hijack: vi.fn(),
    raw: replyRaw,
  } as unknown as SseReply;

  return { req, reply, reqRaw, replyRaw };
}

describe('CoreEventStreamService', () => {
  let service: CoreEventStreamService;

  beforeEach(() => {
    vi.useFakeTimers();
    process.env.SSE_HEARTBEAT_MS = '25000';
    process.env.SSE_BUFFER_TTL_MS = '60000';
    service = new CoreEventStreamService();
  });

  afterEach(() => {
    service.onModuleDestroy();
    vi.useRealTimers();
    delete process.env.SSE_HEARTBEAT_MS;
    delete process.env.SSE_BUFFER_TTL_MS;
  });

  it('enforces max 3 concurrent SSE connections per user and frees slot on close', () => {
    const conns = Array.from({ length: MAX_SSE_CONNECTIONS_PER_USER }, () =>
      createMockConnection(),
    );
    for (const c of conns) {
      service.connect('user-1', c.req, c.reply);
    }
    expect(service.getActiveConnectionCount('user-1')).toBe(3);

    const fourth = createMockConnection();
    expect(() => service.connect('user-1', fourth.req, fourth.reply)).toThrow(HttpException);
    try {
      service.connect('user-1', fourth.req, fourth.reply);
    } catch (err) {
      expect((err as HttpException).getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }

    // Closing one frees a slot
    conns[0].reqRaw.emit('close');
    expect(service.getActiveConnectionCount('user-1')).toBe(2);
    expect(() => service.connect('user-1', fourth.req, fourth.reply)).not.toThrow();
    expect(service.getActiveConnectionCount('user-1')).toBe(3);
  });

  it('sends : ping heartbeat every 25s', () => {
    const conn = createMockConnection();
    service.connect('user-hb', conn.req, conn.reply);

    vi.advanceTimersByTime(25_000);
    expect(conn.replyRaw.chunks).toContain(': ping\n\n');
  });

  it('replays missed events within 60s via Last-Event-ID', () => {
    const first = service.emitToUser('user-replay', 'notification.created', { id: 'n1' });
    service.emitToUser('user-replay', 'data_export.updated', { status: 'ready' });
    service.broadcast('feature_flags.updated', { key: 'sse_v1', isEnabled: true });

    const conn = createMockConnection();
    service.connect('user-replay', conn.req, conn.reply, first.id);

    const payload = conn.replyRaw.chunks.join('');
    expect(payload).not.toContain('"id":"n1"');
    expect(payload).toContain('event: data_export.updated');
    expect(payload).toContain('event: feature_flags.updated');
  });

  it('emits session.revoked and closes the stream immediately', () => {
    const conn = createMockConnection();
    service.connect('user-revoke', conn.req, conn.reply);
    expect(service.getActiveConnectionCount('user-revoke')).toBe(1);

    service.emitToUser('user-revoke', 'session.revoked', { sessionId: 's1' });

    const payload = conn.replyRaw.chunks.join('');
    expect(payload).toContain('event: session.revoked');
    expect(conn.replyRaw.writableEnded).toBe(true);
    expect(service.getActiveConnectionCount('user-revoke')).toBe(0);
  });
});

describe('ReelStatusStreamService', () => {
  let service: ReelStatusStreamService;

  beforeEach(() => {
    vi.useFakeTimers();
    service = new ReelStatusStreamService();
  });

  afterEach(() => {
    service.onModuleDestroy();
    vi.useRealTimers();
  });

  it('streams progress and auto-closes on ready/failed', () => {
    const conn = createMockConnection();
    service.connect('reel-1', conn.req, conn.reply);

    service.handleTranscodeStatus({ reelId: 'reel-1', status: 'processing', progress: 40 });
    expect(conn.replyRaw.writableEnded).toBe(false);
    expect(conn.replyRaw.chunks.join('')).toContain('"progress":40');

    service.handleTranscodeStatus({
      reelId: 'reel-1',
      status: 'ready',
      progress: 100,
      masterPlaylistUrl: 'https://cdn.example/reel-1/master.m3u8',
    });
    expect(conn.replyRaw.writableEnded).toBe(true);
    expect(conn.replyRaw.chunks.join('')).toContain('"status":"ready"');
  });
});
