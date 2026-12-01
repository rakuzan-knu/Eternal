import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import jwt from './jwt.js';

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signHs256(payload, secret) {
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64Url(JSON.stringify(payload));
  const data = `${header}.${body}`;
  const sig = crypto.createHmac('sha256', secret).update(data).digest();
  return `${data}.${base64Url(sig)}`;
}

function signEs256(payload, privateKey) {
  const header = base64Url(JSON.stringify({ alg: 'ES256', typ: 'JWT' }));
  const body = base64Url(JSON.stringify(payload));
  const data = `${header}.${body}`;
  const sig = crypto.sign('sha256', Buffer.from(data), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${data}.${base64Url(sig)}`;
}

test('clientIp parses last valid IPv4/IPv6 from X-Forwarded-For without crashing', () => {
  const ipv4Req = {
    headersIn: { 'x-forwarded-for': '203.0.113.1, 198.51.100.2' },
    remoteAddress: '127.0.0.1',
  };
  assert.equal(jwt.clientIp(ipv4Req), '198.51.100.2');

  const ipv6Req = {
    headersIn: { 'x-forwarded-for': 'bad-ip, 2001:db8::1, not_an_ip' },
    remoteAddress: '127.0.0.1',
  };
  assert.equal(jwt.clientIp(ipv6Req), '2001:db8::1');

  const fallbackReq = {
    headersIn: { 'x-forwarded-for': 'invalid-only' },
    remoteAddress: '10.0.0.5',
  };
  assert.equal(jwt.clientIp(fallbackReq), '10.0.0.5');
});

test('rateKey uses user id for valid token and clientIp for anonymous', () => {
  const anonReq = {
    headersIn: { 'x-forwarded-for': '198.51.100.7' },
    remoteAddress: '127.0.0.1',
  };
  assert.equal(jwt.rateKey(anonReq), 'i:198.51.100.7');
});

test('verifyHmac validates HS256 access token when JWT_ACCESS_PUBLIC_KEY is unset', () => {
  const prevPub = process.env.JWT_ACCESS_PUBLIC_KEY;
  const prevSec = process.env.JWT_ACCESS_SECRET;
  delete process.env.JWT_ACCESS_PUBLIC_KEY;
  process.env.JWT_ACCESS_SECRET = 'test-hs256-secret';

  try {
    const token = signHs256(
      { sub: 'user-1', type: 'access', exp: Math.floor(Date.now() / 1000) + 60 },
      'test-hs256-secret',
    );
    const req = { headersIn: { authorization: `Bearer ${token}` }, remoteAddress: '127.0.0.1' };
    assert.equal(jwt.state(req), 'valid');
    assert.equal(jwt.userId(req), 'user-1');
  } finally {
    if (prevPub !== undefined) process.env.JWT_ACCESS_PUBLIC_KEY = prevPub;
    else delete process.env.JWT_ACCESS_PUBLIC_KEY;
    if (prevSec !== undefined) process.env.JWT_ACCESS_SECRET = prevSec;
    else delete process.env.JWT_ACCESS_SECRET;
  }
});

test('verifyEs256 validates ES256 access token using JWT_ACCESS_PUBLIC_KEY without JWT_ACCESS_SECRET', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', {
    namedCurve: 'prime256v1',
  });
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' }).toString();

  const prevPub = process.env.JWT_ACCESS_PUBLIC_KEY;
  const prevSec = process.env.JWT_ACCESS_SECRET;
  process.env.JWT_ACCESS_PUBLIC_KEY = pubPem;
  delete process.env.JWT_ACCESS_SECRET;

  try {
    const token = signEs256(
      { sub: 'user-es256', type: 'access', exp: Math.floor(Date.now() / 1000) + 60 },
      privateKey,
    );
    const result = await jwt.verifyEs256(token);
    assert.deepEqual(result, { state: 'valid', sub: 'user-es256' });
    const req = { headersIn: { authorization: `Bearer ${token}` }, remoteAddress: '127.0.0.1' };
    assert.equal(jwt.userId(req), 'user-es256');
    assert.equal(jwt.rateKey(req), 'u:user-es256');
  } finally {
    if (prevPub !== undefined) process.env.JWT_ACCESS_PUBLIC_KEY = prevPub;
    else delete process.env.JWT_ACCESS_PUBLIC_KEY;
    if (prevSec !== undefined) process.env.JWT_ACCESS_SECRET = prevSec;
    else delete process.env.JWT_ACCESS_SECRET;
  }
});

test('verifyEs256 supports dual-key grace period via JWT_ACCESS_PUBLIC_KEY_PREVIOUS', async () => {
  const oldPair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const newPair = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const oldPubPem = oldPair.publicKey.export({ type: 'spki', format: 'pem' }).toString();
  const newPubPem = newPair.publicKey.export({ type: 'spki', format: 'pem' }).toString();

  const prevPub = process.env.JWT_ACCESS_PUBLIC_KEY;
  const prevOldPub = process.env.JWT_ACCESS_PUBLIC_KEY_PREVIOUS;
  process.env.JWT_ACCESS_PUBLIC_KEY = newPubPem;
  process.env.JWT_ACCESS_PUBLIC_KEY_PREVIOUS = oldPubPem;

  try {
    const oldToken = signEs256(
      { sub: 'user-grace', type: 'access', exp: Math.floor(Date.now() / 1000) + 60 },
      oldPair.privateKey,
    );
    const validResult = await jwt.verifyEs256(oldToken);
    assert.deepEqual(validResult, { state: 'valid', sub: 'user-grace' });
    const req = { headersIn: { authorization: `Bearer ${oldToken}` }, remoteAddress: '127.0.0.1' };
    assert.equal(jwt.userId(req), 'user-grace');

    delete process.env.JWT_ACCESS_PUBLIC_KEY_PREVIOUS;
    const invalidResult = await jwt.verifyEs256(oldToken);
    assert.deepEqual(invalidResult, { state: 'invalid' });
  } finally {
    if (prevPub !== undefined) process.env.JWT_ACCESS_PUBLIC_KEY = prevPub;
    else delete process.env.JWT_ACCESS_PUBLIC_KEY;
    if (prevOldPub !== undefined) process.env.JWT_ACCESS_PUBLIC_KEY_PREVIOUS = prevOldPub;
    else delete process.env.JWT_ACCESS_PUBLIC_KEY_PREVIOUS;
  }
});
