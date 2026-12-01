import crypto from 'crypto';

const STATE_ANONYMOUS = 'anonymous';
const STATE_INVALID = 'invalid';
const STATE_VALID = 'valid';
const BEARER = /^Bearer\s+(\S+)$/i;

function decodeSegment(segment) {
  let normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const remainder = normalized.length % 4;
  if (remainder === 1) return null;
  if (remainder === 2) normalized += '==';
  else if (remainder === 3) normalized += '=';
  try {
    return Buffer.from(normalized, 'base64');
  } catch (error) {
    return null;
  }
}

function parseJson(buffer) {
  if (!buffer) return null;
  try {
    return JSON.parse(buffer.toString('utf8'));
  } catch (error) {
    return null;
  }
}

function equalBytes(left, right) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

// --- ES256 public key (PEM) from environment, set by nginx entrypoint ----
function accessPublicKey() {
  return process.env.JWT_PUBLIC_KEY || '';
}

// --- Optional HS256 shared secret for backward compatibility ----
function accessSecret() {
  return process.env.JWT_ACCESS_SECRET || '';
}

// ES256 verification using the public key
function verifyEs256(token) {
  const publicKey = accessPublicKey();
  if (!publicKey) return { state: STATE_INVALID };

  const segments = token.split('.');
  if (segments.length !== 3) return { state: STATE_INVALID };

  const header = parseJson(decodeSegment(segments[0]));
  if (!header) return { state: STATE_INVALID };
  // Accept only ES256 when a public key is configured; reject HS256 headers.
  if (header.alg !== 'ES256') return { state: STATE_INVALID };

  const payload = parseJson(decodeSegment(segments[1]));
  if (!payload) return { state: STATE_INVALID };

  const signature = decodeSegment(segments[2]);
  if (!signature) return { state: STATE_INVALID };

  // crypto.verify for ES256: (algorithm, data, signature, key)
  // data is the UTF-8 concatenation of header and payload segments.
  const data = `${segments[0]}.${segments[1]}`;
  const isValid = crypto.verify('ES256', Buffer.from(data), signature, publicKey);
  if (!isValid) return { state: STATE_INVALID };

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) return { state: STATE_INVALID };
  if (payload.type !== 'access') return { state: STATE_INVALID };
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    return { state: STATE_INVALID };
  }

  return { state: STATE_VALID, sub: payload.sub };
}

// HS256 verification using the shared secret (fallback backward compat)
function verifyHmac(token) {
  const secret = accessSecret();
  if (!secret) return { state: STATE_INVALID };

  const segments = token.split('.');
  if (segments.length !== 3) return { state: STATE_INVALID };

  const header = parseJson(decodeSegment(segments[0]));
  if (!header || header.alg !== 'HS256') return { state: STATE_INVALID };

  const payload = parseJson(decodeSegment(segments[1]));
  if (!payload) return { state: STATE_INVALID };

  const signature = decodeSegment(segments[2]);
  if (!signature) return { state: STATE_INVALID };

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${segments[0]}.${segments[1]}`)
    .digest();
  if (!equalBytes(expected, signature)) return { state: STATE_INVALID };

  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== 'number' || payload.exp <= now) return { state: STATE_INVALID };
  if (payload.type !== 'access') return { state: STATE_INVALID };
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    return { state: STATE_INVALID };
  }

  return { state: STATE_VALID, sub: payload.sub };
}

// --- Core verification entrypoint ---
function resolve(request) {
  const authorization = request.headersIn['authorization'];
  if (!authorization) return { state: STATE_ANONYMOUS };
  const match = BEARER.exec(authorization.trim());
  if (!match) return { state: STATE_INVALID };

  // If a public key is configured, prefer ES256; otherwise fall back to HMAC.
  if (accessPublicKey()) return verifyEs256(match[1]);
  return verifyHmac(match[1]);
}

// Render appends the real client address, so the last entry is the only one a
// client cannot forge. The first entry would be attacker-controlled.
function clientAddress(request) {
  const forwarded = request.headersIn['x-forwarded-for'];
  if (forwarded) {
    const entries = forwarded.split(',');
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      const candidate = entries[index].trim();
      if (candidate && IPV4_OR_IPV6.test(candidate)) return candidate;
    }
  }
  return request.remoteAddress || 'unknown';
}

function state(request) {
  return resolve(request).state;
}

function userId(request) {
  const claims = resolve(request);
  return claims.state === STATE_VALID ? claims.sub : '';
}

function rateKey(request) {
  const claims = resolve(request);
  if (claims.state === STATE_VALID) return `u:${claims.sub}`;
  return `i:${clientAddress(request)}`;
}

function clientIp(request) {
  return clientAddress(request);
}

// Runs as an nginx auth_request subrequest. The access phase is evaluated after
// limit_req, so rejected tokens are still counted by the rate limiter.
function requireAccess(request) {
  const authorization = request.headersIn['authorization'];
  if (!authorization) {
    request.return(204);
    return;
  }
  if (resolve(request).state === STATE_INVALID) {
    request.headersOut['WWW-Authenticate'] = 'Bearer error="invalid_token"';
    request.return(401);
    return;
  }
  request.return(204);
}

// Expose the verification function for nginx auth_request js_content
export default { state, userId, rateKey, clientIp, requireAccess, verifyEs256, verifyHmac };
