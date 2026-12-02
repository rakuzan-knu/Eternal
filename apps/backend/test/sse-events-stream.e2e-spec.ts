import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Test } from '@nestjs/testing';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { EventEmitterModule, EventEmitter2 } from '@nestjs/event-emitter';
import { type ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { EventsController } from '../src/events/events.controller';
import { EventsService } from '../src/events/events.service';
import { CoreEventStreamService } from '../src/events/core-event-stream.service';
import { CORE_SSE_USER_EVENT } from '../src/events/core-event-stream.types';
import { AuthGuard } from '../src/auth/guards/jwt-auth.guard';
import { ReelsController } from '../src/reels/reels.controller';
import { ReelsService } from '../src/reels/reels.service';
import {
  REEL_TRANSCODE_STATUS_EVENT,
  ReelStatusStreamService,
} from '../src/reels/reel-status-stream.service';

describe('SSE Events & Reels Status Stream (e2e)', () => {
  let app: NestFastifyApplication;
  let baseUrl: string;
  let eventEmitter: EventEmitter2;

  beforeAll(async () => {
    process.env.SSE_HEARTBEAT_MS = '120';

    const moduleRef = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      controllers: [EventsController, ReelsController],
      providers: [
        CoreEventStreamService,
        ReelStatusStreamService,
        { provide: EventsService, useValue: {} },
        { provide: ReelsService, useValue: {} },
      ],
    })
      .overrideGuard(AuthGuard)
      .useValue({
        canActivate: (ctx: ExecutionContext) => {
          const req = ctx.switchToHttp().getRequest();
          const auth = req.headers?.authorization as string | undefined;
          if (!auth || !auth.startsWith('Bearer valid-')) {
            throw new UnauthorizedException('Unauthorized');
          }
          req.user = { id: auth.replace('Bearer valid-', '') };
          return true;
        },
      })
      .compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    app.setGlobalPrefix('v1');
    await app.init();
    await app.listen(0, '127.0.0.1');
    const addr = app.getHttpServer().address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    baseUrl = `http://127.0.0.1:${port}`;
    eventEmitter = app.get(EventEmitter2);
  });

  afterAll(async () => {
    delete process.env.SSE_HEARTBEAT_MS;
    await app?.close();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await fetch(`${baseUrl}/v1/events/stream`);
    expect(res.status).toBe(401);
  });

  it('streams heartbeat, Last-Event-ID replay, and closes on session.revoked', async () => {
    const coreStream = app.get(CoreEventStreamService);
    const first = coreStream.emitToUser('u-e2e', 'notification.created', { id: 'n-old' });
    coreStream.emitToUser('u-e2e', 'family.updated', { linkId: 'fam-1' });

    const ac = new AbortController();
    const res = await fetch(`${baseUrl}/v1/events/stream`, {
      headers: {
        Authorization: 'Bearer valid-u-e2e',
        'Last-Event-ID': first.id,
      },
      signal: ac.signal,
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('x-accel-buffering')).toBe('no');

    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let collected = '';

    // Wait for replay + heartbeat
    setTimeout(() => {
      eventEmitter.emit(CORE_SSE_USER_EVENT, {
        userId: 'u-e2e',
        event: 'session.revoked',
        data: { reason: 'logout' },
      });
    }, 200);

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      collected += decoder.decode(value, { stream: true });
    }

    expect(collected).toContain('event: family.updated');
    expect(collected).toContain(': ping');
    expect(collected).toContain('event: session.revoked');
  });

  it('enforces max 3 concurrent SSE connections per user (4th -> 429)', async () => {
    const controllers = [new AbortController(), new AbortController(), new AbortController()];
    const responses = await Promise.all(
      controllers.map((ac) =>
        fetch(`${baseUrl}/v1/events/stream`, {
          headers: { Authorization: 'Bearer valid-u-limit' },
          signal: ac.signal,
        }),
      ),
    );
    for (const r of responses) {
      expect(r.status).toBe(200);
    }

    const fourth = await fetch(`${baseUrl}/v1/events/stream`, {
      headers: { Authorization: 'Bearer valid-u-limit' },
    });
    expect(fourth.status).toBe(429);

    for (const ac of controllers) ac.abort();
  });

  it('streams reels transcode status and auto-closes on ready', async () => {
    const res = await fetch(`${baseUrl}/v1/reels/reel-e2e/status/stream`, {
      headers: { Authorization: 'Bearer valid-u-reels' },
    });
    expect(res.status).toBe(200);

    setTimeout(() => {
      eventEmitter.emit(REEL_TRANSCODE_STATUS_EVENT, {
        reelId: 'reel-e2e',
        status: 'processing',
        progress: 50,
      });
      eventEmitter.emit(REEL_TRANSCODE_STATUS_EVENT, {
        reelId: 'reel-e2e',
        status: 'ready',
        progress: 100,
        masterPlaylistUrl: 'https://cdn.example/reel-e2e/master.m3u8',
      });
    }, 50);

    const text = await res.text();
    expect(text).toContain('"status":"processing"');
    expect(text).toContain('"status":"ready"');
  });
});
