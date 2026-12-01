import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  getApiService,
  getServiceBaseUrl,
  type ApiService,
} from '@social-network/shared-api-client';

describe('deployment routing', () => {
  it.each([
    ['/decorations/frames', 'core'],
    ['/families', 'core'],
    ['/nameplates', 'core'],
    ['/new-feature', 'core'],
    ['/auth/refresh', 'core'],
    ['/users/me', 'core'],
    ['/integrations/github/callback?code=example', 'core'],
    ['/api/v1/integrations/github/callback', 'core'],
    ['/api/integrations/github/callback', 'core'],
    ['/v1/integrations/github/callback', 'core'],
    ['/integrations/github/auth', 'core'],
    ['/integrations/github/exchange-code', 'core'],
    ['/integrations/github-other', 'music'],
    ['/messenger/channels', 'messenger'],
    ['/messenger/bots', 'messenger'],
    ['/soundboard/my', 'messenger'],
    ['/api/v1/watch-together/history', 'messenger'],
    ['/auth/github/oauth/start', 'core'],
    ['/v1/conversations?limit=20', 'messenger'],
    ['v1/calls/123', 'messenger'],
    ['/api/v1/crypto/prekeys', 'messenger'],
    ['/e2ee/keys', 'messenger'],
    ['/reels/feed', 'reels'],
    ['/api/integrations/soundcloud/stream/12', 'music'],
    ['/auth/spotify/callback', 'music'],
  ])('routes %s to %s', (url, service) => {
    expect(getApiService(url)).toBe(service);
  });

  it('preserves legacy routing until a feature origin is configured', () => {
    expect(getServiceBaseUrl('/conversations', {}, '/v1')).toBe('/v1');
  });
  it('normalizes long slash suffixes and preserves nonterminal slashes', () => {
    expect(
      getServiceBaseUrl('/reels', { reels: `https://reels.example${'/'.repeat(20_000)}` }, '/v1'),
    ).toBe('https://reels.example/v1');
    expect(getServiceBaseUrl('/reels', { reels: '/'.repeat(20_000) }, '/v1')).toBe('/v1');
    expect(getServiceBaseUrl('/reels', { reels: 'https://reels.example/a//b/' }, '/v1')).toBe(
      'https://reels.example/a//b/v1',
    );
  });
  it('keeps refresh on core when requests alternate between services', () => {
    const origins = { messenger: 'https://messenger.example/v1/', reels: 'https://reels.example' };
    expect(getServiceBaseUrl('/conversations', origins, 'https://core.example/v1')).toBe(
      'https://messenger.example/v1',
    );
    expect(getServiceBaseUrl('/reels', origins, 'https://core.example/v1')).toBe(
      'https://reels.example/v1',
    );
    expect(getServiceBaseUrl('/auth/refresh', origins, 'https://core.example/v1')).toBe(
      'https://core.example/v1',
    );
  });
  it('does not reroute explicit external URLs or similar namespace names', () => {
    expect(
      getServiceBaseUrl(
        'https://external.example/reels',
        { reels: 'https://reels.example' },
        '/v1',
      ),
    ).toBe('/v1');
    expect(getApiService('/reels-settings')).toBe('core');
    expect(getApiService('/messenger-tools')).toBe('core');
  });
});

describe('routing parity across all 4 layers', () => {
  const repoRoot = path.resolve(__dirname, '../../../../../..');
  const rootVercel = JSON.parse(fs.readFileSync(path.join(repoRoot, 'vercel.json'), 'utf8')) as {
    rewrites: Array<{ source: string; destination: string }>;
  };
  const mobileVercel = JSON.parse(
    fs.readFileSync(path.join(repoRoot, 'apps/mobile/vercel.json'), 'utf8'),
  ) as {
    rewrites: Array<{ source: string; destination: string }>;
  };
  const nginxConf = fs.readFileSync(
    path.join(repoRoot, 'infrastructure/gateway/nginx/templates/default.conf.template'),
    'utf8',
  );

  function resolveVercelService(
    rewrites: Array<{ source: string; destination: string }>,
    reqPath: string,
  ): ApiService | null {
    for (const rule of rewrites) {
      if (!rule.destination.startsWith('https://')) continue;
      // Convert Vercel `:path*` pattern to RegExp
      const regexStr =
        '^' +
        rule.source.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\/:path\*/g, '(?:/.*)?') +
        '$';
      if (new RegExp(regexStr).test(reqPath)) {
        if (rule.destination.includes('eternal-messenger.onrender.com')) return 'messenger';
        if (rule.destination.includes('eternal-reels.onrender.com')) return 'reels';
        if (rule.destination.includes('eternal-music-hub.onrender.com')) return 'music';
        if (rule.destination.includes('social-network-backend-4h47.onrender.com')) return 'core';
      }
    }
    return null;
  }

  function resolveNginxService(reqPath: string): ApiService | null {
    const apiPath = reqPath.startsWith('/api/v1') ? reqPath : `/api/v1${reqPath}`;
    const locationBlocks = [
      ...nginxConf.matchAll(/^\s*location\s+(?:~\s+)?(\S+)\s*\{([\s\S]*?)^\s*\}/gm),
    ];
    for (const [, pattern, body] of locationBlocks) {
      const isRegex = pattern.startsWith('^');
      const matched = isRegex ? new RegExp(pattern).test(apiPath) : apiPath.startsWith(pattern);
      if (!matched) continue;
      if (body.includes('eternal_core')) return 'core';
      if (body.includes('eternal_messenger')) return 'messenger';
      if (body.includes('eternal_reels')) return 'reels';
      if (body.includes('eternal_music')) return 'music';
    }
    return null;
  }

  it.each<[string, ApiService]>([
    ['/integrations/github/callback', 'core'],
    ['/integrations/github/auth', 'core'],
    ['/integrations/github-other', 'music'],
    ['/conversations/123', 'messenger'],
    ['/calls/123', 'messenger'],
    ['/crypto/prekeys', 'messenger'],
    ['/crypto/other', 'core'],
    ['/e2ee/keys', 'messenger'],
    ['/messenger/channels', 'messenger'],
    ['/soundboard/my', 'messenger'],
    ['/watch-together/history', 'messenger'],
    ['/reels/feed', 'reels'],
    ['/integrations/soundcloud/stream/12', 'music'],
    ['/spotify/me', 'music'],
    ['/auth/spotify/callback', 'music'],
    ['/auth/refresh', 'core'],
    ['/users/me', 'core'],
  ])(
    'routes %s consistently to %s across client, vercel, mobile vercel, and nginx',
    (p, expected) => {
      const apiV1Path = `/api/v1${p}`;
      expect(getApiService(apiV1Path)).toBe(expected);
      expect(resolveVercelService(rootVercel.rewrites, apiV1Path)).toBe(expected);
      expect(resolveVercelService(mobileVercel.rewrites, apiV1Path)).toBe(expected);
      expect(resolveNginxService(apiV1Path)).toBe(expected);
    },
  );
});
