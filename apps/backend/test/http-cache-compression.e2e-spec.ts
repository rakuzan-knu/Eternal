import fastifyCompress from '@fastify/compress';
import { Controller, Get, Header, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { createFastifyCompressOptions } from '../src/common/http/compression.config';
import { HttpCacheInterceptor } from '../src/common/interceptors/http-cache.interceptor';

@Controller()
class CacheCompressionProbeController {
  @Get('v1/posts')
  getPosts() {
    return {
      items: Array.from({ length: 40 }, (_, i) => ({
        id: i,
        text: 'hello world payload '.repeat(3),
      })),
    };
  }

  @Get('v1/bff/feed')
  getBffFeed() {
    return { feed: [{ id: 'f1', title: 'Feed item' }] };
  }

  @Get('v1/users/profile/alice')
  getUserProfile() {
    return { id: 'u1', username: 'alice' };
  }

  @Get('v1/sitemap.xml')
  @Header('Content-Type', 'application/xml')
  getSitemap() {
    return '<urlset><url><loc>https://example.com/</loc></url></urlset>';
  }

  @Get('v1/auth/me')
  getAuthMe() {
    return { id: 'u1', email: 'alice@example.com' };
  }

  @Get('v1/e2ee/keys')
  getE2eeKeys() {
    return { publicKey: 'pk_test' };
  }

  @Get('v1/data-export/status')
  getDataExport() {
    return { status: 'ready' };
  }

  @Get('v1/events/stream')
  @Header('Content-Type', 'text/event-stream')
  getSseStream() {
    return `data: ${'event-payload-'.repeat(150)}\n\n`;
  }

  @Get('v1/media/sample.png')
  @Header('Content-Type', 'image/png')
  getImageMedia() {
    return Buffer.alloc(2048, 0x42);
  }
}

@Module({
  controllers: [CacheCompressionProbeController],
  providers: [{ provide: APP_INTERCEPTOR, useClass: HttpCacheInterceptor }],
})
class CacheCompressionProbeModule {}

describe('HTTP Cache (ETag/304, Cache-Control) & Compression (e2e)', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [CacheCompressionProbeModule],
    }).compile();

    app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
    await app.register(fastifyCompress, createFastifyCompressOptions());
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns weak ETag and 304 Not Modified with empty body on matching If-None-Match', async () => {
    const first = await app.inject({
      method: 'GET',
      url: '/v1/posts',
    });

    expect(first.statusCode).toBe(200);
    expect(first.headers['etag']).toMatch(/^W\/"[A-Za-z0-9_-]+"$/);
    expect(first.headers['cache-control']).toBe('public, max-age=30, stale-while-revalidate=60');

    const second = await app.inject({
      method: 'GET',
      url: '/v1/posts',
      headers: {
        'if-none-match': String(first.headers['etag']),
      },
    });

    expect(second.statusCode).toBe(304);
    expect(second.body).toBe('');
    expect(second.headers['etag']).toBe(first.headers['etag']);
  });

  it('sets private, no-cache (never public) on authenticated responses and still supports 304', async () => {
    const first = await app.inject({
      method: 'GET',
      url: '/v1/bff/feed',
      headers: {
        authorization: 'Bearer test-token',
      },
    });

    expect(first.statusCode).toBe(200);
    expect(first.headers['cache-control']).toBe('private, no-cache');
    expect(String(first.headers['cache-control'])).not.toContain('public');
    expect(first.headers['etag']).toMatch(/^W\/"[A-Za-z0-9_-]+"$/);

    const second = await app.inject({
      method: 'GET',
      url: '/v1/bff/feed',
      headers: {
        authorization: 'Bearer test-token',
        'if-none-match': String(first.headers['etag']),
      },
    });

    expect(second.statusCode).toBe(304);
    expect(second.body).toBe('');
    expect(String(second.headers['cache-control'])).not.toContain('public');
  });

  it('sets Cache-Control: no-store and omits ETag on auth, e2ee, and data-export routes', async () => {
    for (const url of ['/v1/auth/me', '/v1/e2ee/keys', '/v1/data-export/status']) {
      const res = await app.inject({
        method: 'GET',
        url,
        headers: { authorization: 'Bearer test-token' },
      });
      expect(res.statusCode).toBe(200);
      expect(res.headers['cache-control']).toBe('no-store');
      expect(res.headers['etag']).toBeUndefined();
    }
  });

  it('compresses JSON >= 1024 bytes with gzip/br but never compresses text/event-stream or image/*', async () => {
    const gzipRes = await app.inject({
      method: 'GET',
      url: '/v1/posts',
      headers: { 'accept-encoding': 'gzip' },
    });
    expect(gzipRes.statusCode).toBe(200);
    expect(gzipRes.headers['content-encoding']).toBe('gzip');

    const brRes = await app.inject({
      method: 'GET',
      url: '/v1/posts',
      headers: { 'accept-encoding': 'br' },
    });
    expect(brRes.statusCode).toBe(200);
    expect(brRes.headers['content-encoding']).toBe('br');

    const sseRes = await app.inject({
      method: 'GET',
      url: '/v1/events/stream',
      headers: { 'accept-encoding': 'br, gzip' },
    });
    expect(sseRes.statusCode).toBe(200);
    expect(sseRes.headers['content-encoding']).toBeUndefined();

    const imgRes = await app.inject({
      method: 'GET',
      url: '/v1/media/sample.png',
      headers: { 'accept-encoding': 'br, gzip' },
    });
    expect(imgRes.statusCode).toBe(200);
    expect(imgRes.headers['content-encoding']).toBeUndefined();
  });
});
