#!/usr/bin/env node
// Read-only gateway checks. Origins are explicit so this also verifies production.
const args = process.argv.slice(2);
const origin = args.find((value) => !value.startsWith('--'));
const accessToken = args.find((value) => value.startsWith('--token='))?.slice('--token='.length);
const rateLimitEnabled = args.includes('--rate-limit');

if (!origin)
  throw new Error('Provide the gateway origin, e.g. https://eternal-gateway.onrender.com');

const base = origin.replace(/\/+$/, '');

async function request(path, headers = {}) {
  const response = await fetch(base + path, {
    redirect: 'manual',
    headers,
    signal: AbortSignal.timeout(30000),
  });
  return {
    status: response.status,
    role: response.headers.get('x-service-role'),
    body: await response.text(),
  };
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

async function checkHealth() {
  for (const path of ['/healthz', '/health/liveness', '/health/ready']) {
    const result = await request(path);
    expect(result.status === 200, `${path}: expected 200, got ${result.status}`);
    expect(result.body.includes('"status":"ok"'), `${path}: unexpected body ${result.body}`);
  }
  console.log('health: liveness and readiness passed');
}

async function checkRouting() {
  const matrix = [
    ['/api/v1/posts?limit=1', 'core'],
    ['/api/v1/core/posts?limit=1', 'core'],
    ['/api/v1/conversations', 'messenger'],
    ['/api/v1/soundboard/my', 'messenger'],
    ['/api/v1/reels/feed?limit=1', 'reels'],
    ['/api/v1/integrations/music/liked-tracks', 'music'],
    ['/api/v1/auth/spotify/?userId=smoke', 'music'],
    ['/api/v1/integrations/github/callback', 'core'],
  ];

  for (const [path, role] of matrix) {
    const result = await request(path);
    expect(
      result.role === role,
      `${path}: expected ${role}, got ${result.role ?? 'no role header'}`,
    );
    expect(result.status < 500, `${path}: upstream failure ${result.status}`);
  }

  const reelsRoot = await request('/api/v1/reels');
  expect(reelsRoot.role === 'reels', `/api/v1/reels: expected reels, got ${reelsRoot.role}`);

  console.log('routing: every namespace reached its owning role');
}

async function checkAuthBoundary() {
  const invalid = await request('/api/v1/users/me', {
    Authorization: 'Bearer not.a.valid.token',
  });
  expect(invalid.status === 401, `invalid token: expected 401, got ${invalid.status}`);
  expect(
    invalid.role === null,
    'invalid token: the request reached an upstream, the gateway did not reject it',
  );

  const spoofed = await request('/api/v1/users/me', { 'X-User-Id': 'attacker-controlled' });
  expect(spoofed.status === 401, `spoofed header: expected 401, got ${spoofed.status}`);
  expect(spoofed.role === 'core', 'spoofed header: request did not reach core');

  console.log('auth: invalid tokens stop at the gateway and X-User-Id is not trusted');
}

async function checkAuthenticated() {
  if (!accessToken) return;
  const me = await request('/api/v1/users/me', { Authorization: `Bearer ${accessToken}` });
  expect(me.status === 200, `authenticated /users/me: expected 200, got ${me.status}`);
  expect(me.role === 'core', `authenticated /users/me: expected core, got ${me.role}`);
  console.log('auth: a valid access token is forwarded and accepted');
}

async function checkRateLimit() {
  if (!rateLimitEnabled) return;
  const total = 400;
  let limited = 0;
  for (let batch = 0; batch < total / 20; batch += 1) {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => request('/api/v1/ping').catch(() => ({ status: 0 }))),
    );
    limited += results.filter((result) => result.status === 429).length;
  }
  expect(limited > 0, 'rate limit: 400 rapid requests never returned 429');
  console.log(`rate limit: 429 returned for ${limited}/${total} requests`);
}

(async () => {
  await checkHealth();
  await checkRouting();
  await checkAuthBoundary();
  await checkAuthenticated();
  await checkRateLimit();
  console.log(`gateway smoke passed: ${base}`);
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
