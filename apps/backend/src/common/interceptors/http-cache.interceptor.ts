import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { Observable, map } from 'rxjs';

interface HttpRequestLike {
  method?: string;
  url?: string;
  originalUrl?: string;
  headers: Record<string, string | string[] | undefined>;
  user?: unknown;
}

interface HttpReplyLike {
  statusCode?: number;
  header?: (name: string, value: string) => unknown;
  setHeader?: (name: string, value: string) => unknown;
  getHeader?: (name: string) => string | string[] | number | undefined;
  code?: (statusCode: number) => unknown;
  status?: (statusCode: number) => unknown;
}

const NO_STORE_SEGMENTS = [
  'auth',
  'e2ee',
  'crypto',
  'data-export',
  'sessions',
  'account-recovery',
] as const;

const ETAG_PREFIXES = [
  'bff',
  'bff-feed',
  'posts',
  'reels',
  'users',
  'communities',
  'decorations',
  'nameplates',
  'showcase',
  'music',
  'search',
  'sitemap',
  'integrations/spotify',
  'integrations/soundcloud',
] as const;

const PUBLIC_CACHE_CONTROL = 'public, max-age=30, stale-while-revalidate=60';
const PRIVATE_CACHE_CONTROL = 'private, no-cache';
const NO_STORE_CACHE_CONTROL = 'no-store';

function normalizePath(rawUrl: string | undefined): string {
  if (!rawUrl) return '/';
  const pathOnly = rawUrl.split('?', 1)[0] ?? '/';
  const stripped = pathOnly.replace(/^\/(?:api\/)?v\d+(?=\/|$)/i, '');
  return stripped.startsWith('/') ? stripped : `/${stripped}`;
}

function isNoStorePath(path: string): boolean {
  const lower = path.toLowerCase();
  if (lower.includes('/oauth') || lower.includes('/callback')) {
    return true;
  }
  const firstSegment = lower.replace(/^\/+/, '').split('/', 1)[0] ?? '';
  return (NO_STORE_SEGMENTS as readonly string[]).includes(firstSegment);
}

function isEtagEligiblePath(path: string): boolean {
  const clean = path.toLowerCase().replace(/^\/+/, '');
  if (!clean) return false;
  if (clean.includes('/search')) {
    return true;
  }
  for (const prefix of ETAG_PREFIXES) {
    if (clean === prefix || clean.startsWith(`${prefix}/`)) {
      return true;
    }
  }
  return false;
}

function hasAuthContext(req: HttpRequestLike): boolean {
  if (req.user !== undefined && req.user !== null) {
    return true;
  }
  const authHeader = req.headers['authorization'];
  if (typeof authHeader === 'string' && authHeader.trim().length > 0) {
    return true;
  }
  const cookieHeader = req.headers['cookie'];
  if (typeof cookieHeader === 'string' && cookieHeader.trim().length > 0) {
    return true;
  }
  return false;
}

function setResponseHeader(reply: HttpReplyLike, name: string, value: string): void {
  if (typeof reply.header === 'function') {
    reply.header(name, value);
  } else if (typeof reply.setHeader === 'function') {
    reply.setHeader(name, value);
  }
}

function getResponseHeader(reply: HttpReplyLike, name: string): string | undefined {
  if (typeof reply.getHeader !== 'function') {
    return undefined;
  }
  const value = reply.getHeader(name) ?? reply.getHeader(name.toLowerCase());
  if (Array.isArray(value)) {
    return value.join(', ');
  }
  return value !== undefined ? String(value) : undefined;
}

function setResponseStatus(reply: HttpReplyLike, statusCode: number): void {
  if (typeof reply.code === 'function') {
    reply.code(statusCode);
  } else if (typeof reply.status === 'function') {
    reply.status(statusCode);
  } else {
    reply.statusCode = statusCode;
  }
}

function appendVary(reply: HttpReplyLike, tokens: string[]): void {
  const existing = getResponseHeader(reply, 'Vary');
  const set = new Set<string>(
    existing
      ? existing
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean)
      : [],
  );
  for (const token of tokens) {
    set.add(token);
  }
  setResponseHeader(reply, 'Vary', Array.from(set).join(', '));
}

function serializeForEtag(body: unknown): Buffer | null {
  if (body === undefined || body === null) {
    return null;
  }
  if (body instanceof StreamableFile || body instanceof Readable) {
    return null;
  }
  if (Buffer.isBuffer(body)) {
    return body;
  }
  if (typeof body === 'string') {
    return Buffer.from(body, 'utf8');
  }
  if (typeof body === 'object') {
    try {
      return Buffer.from(JSON.stringify(body), 'utf8');
    } catch {
      return null;
    }
  }
  if (typeof body === 'number' || typeof body === 'boolean' || typeof body === 'bigint') {
    return Buffer.from(String(body), 'utf8');
  }
  return null;
}

function computeWeakEtag(payload: Buffer): string {
  const digest = createHash('sha256').update(payload).digest('base64url').slice(0, 27);
  return `W/"${digest}"`;
}

function matchesIfNoneMatch(
  ifNoneMatchHeader: string | string[] | undefined,
  etag: string,
): boolean {
  if (!ifNoneMatchHeader) return false;
  const raw = Array.isArray(ifNoneMatchHeader) ? ifNoneMatchHeader.join(',') : ifNoneMatchHeader;
  const normalizedTarget = etag.replace(/^W\//i, '').trim();
  const candidates = raw.split(',').map((item) => item.trim());
  for (const candidate of candidates) {
    if (candidate === '*') {
      return true;
    }
    if (candidate.replace(/^W\//i, '').trim() === normalizedTarget) {
      return true;
    }
  }
  return false;
}

@Injectable()
export class HttpCacheInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const http = context.switchToHttp();
    const req = http.getRequest<HttpRequestLike>();
    const reply = http.getResponse<HttpReplyLike>();
    const method = (req.method ?? 'GET').toUpperCase();
    const path = normalizePath(req.originalUrl ?? req.url);
    const noStore = isNoStorePath(path);

    if (noStore) {
      setResponseHeader(reply, 'Cache-Control', NO_STORE_CACHE_CONTROL);
    }

    if (method !== 'GET' && method !== 'HEAD') {
      return next.handle();
    }

    return next.handle().pipe(
      map((body: unknown) => {
        const contentType = (getResponseHeader(reply, 'Content-Type') ?? '').toLowerCase();
        if (contentType.includes('text/event-stream')) {
          return body;
        }

        if (noStore) {
          setResponseHeader(reply, 'Cache-Control', NO_STORE_CACHE_CONTROL);
          return body;
        }

        const isAuthenticated = hasAuthContext(req);
        const existingCacheControl = getResponseHeader(reply, 'Cache-Control');

        if (isAuthenticated) {
          // Never allow `public` on authenticated/personal responses
          if (!existingCacheControl || /\bpublic\b/i.test(existingCacheControl)) {
            setResponseHeader(reply, 'Cache-Control', PRIVATE_CACHE_CONTROL);
          }
          appendVary(reply, ['Authorization', 'Cookie', 'Accept-Encoding']);
        } else {
          if (!existingCacheControl) {
            setResponseHeader(reply, 'Cache-Control', PUBLIC_CACHE_CONTROL);
          }
          appendVary(reply, ['Authorization', 'Accept-Encoding']);
        }

        const statusCode = reply.statusCode ?? 200;
        if (statusCode !== 200 || !isEtagEligiblePath(path)) {
          return body;
        }

        const payload = serializeForEtag(body);
        if (!payload) {
          return body;
        }

        const etag = computeWeakEtag(payload);
        setResponseHeader(reply, 'ETag', etag);

        if (matchesIfNoneMatch(req.headers['if-none-match'], etag)) {
          setResponseStatus(reply, 304);
          return '';
        }

        return body;
      }),
    );
  }
}
