import { session } from './session';

// Production calls go through the same-origin /v1 rewrite (see vercel.json) so refresh
// cookies stay first-party; VITE_API_URL overrides it for local development.
const API_ORIGIN = (
  import.meta.env.VITE_API_URL ?? (import.meta.env.PROD ? '' : 'http://localhost:3000')
).replace(/\/+$/, '');
const API_BASE = API_ORIGIN.endsWith('/v1') ? API_ORIGIN : `${API_ORIGIN}/v1`;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;

  constructor(status: number, message: string, code: string | null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function isStepUpRequired(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'STEP_UP_REQUIRED';
}

type Query = Record<string, string | number | boolean | null | undefined>;

interface RequestOptions {
  query?: Query;
  body?: unknown;
  signal?: AbortSignal;
  raw?: boolean;
}

function buildUrl(path: string, query?: Query): string {
  const url = new URL(`${API_BASE}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

async function readError(response: Response): Promise<ApiError> {
  let message = response.statusText || 'Request failed';
  let code: string | null = null;
  try {
    const data = (await response.json()) as {
      message?: unknown;
      errorCode?: unknown;
      code?: unknown;
    };
    if (typeof data.message === 'string') message = data.message;
    else if (Array.isArray(data.message) && typeof data.message[0] === 'string')
      message = data.message[0];
    if (typeof data.errorCode === 'string') code = data.errorCode;
    else if (typeof data.code === 'string') code = data.code;
  } catch {
    message = response.statusText || message;
  }
  return new ApiError(response.status, message, code);
}

let refreshing: Promise<boolean> | null = null;

export function refreshAccessToken(): Promise<boolean> {
  refreshing ??= (async () => {
    try {
      const response = await fetch(buildUrl('/auth/refresh'), {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      if (!response.ok) return false;
      const data = (await response.json()) as { accessToken?: unknown };
      if (typeof data.accessToken !== 'string') return false;
      session.setToken(data.accessToken);
      return true;
    } catch {
      return false;
    } finally {
      queueMicrotask(() => {
        refreshing = null;
      });
    }
  })();
  return refreshing;
}

async function send(method: string, path: string, options: RequestOptions): Promise<Response> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const token = session.get().accessToken;
  if (token) headers.Authorization = `Bearer ${token}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers['X-Idempotency-Key'] = crypto.randomUUID();
  return fetch(buildUrl(path, options.query), {
    method,
    headers,
    credentials: 'include',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
  });
}

export async function request<T>(
  method: string,
  path: string,
  options: RequestOptions = {},
): Promise<T> {
  let response = await send(method, path, options);
  if (response.status === 401 && !path.startsWith('/auth/')) {
    if (await refreshAccessToken()) {
      response = await send(method, path, options);
    }
    if (response.status === 401) {
      session.signOut();
    }
  }
  if (!response.ok) throw await readError(response);
  if (options.raw) return response as T;
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) =>
    request<T>('GET', path, { query, signal }),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, { body: body ?? {} }),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, { body }),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, { body }),
  delete: <T>(path: string) => request<T>('DELETE', path),
  download: (path: string, query?: Query) => request<Response>('GET', path, { query, raw: true }),
};
