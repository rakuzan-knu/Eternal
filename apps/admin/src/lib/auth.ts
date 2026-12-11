import { api, refreshAccessToken, request } from './api';
import { session, type SessionUser } from './session';

interface LoginResponse {
  accessToken: string;
  user: { id: string; username: string; displayName?: string | null };
}

function toUser(value: { id: string; username: string; displayName?: string | null }): SessionUser {
  return { id: value.id, username: value.username, displayName: value.displayName ?? null };
}

export async function signIn(
  identity: string,
  password: string,
  turnstileToken?: string | null,
): Promise<void> {
  const data = await request<LoginResponse>('POST', '/auth/login', {
    body: { identity: identity.trim(), password, turnstileToken: turnstileToken ?? undefined },
  });
  session.signIn(data.accessToken, toUser(data.user));
}

export async function restoreSession(): Promise<void> {
  if (!(await refreshAccessToken())) {
    session.signOut();
    return;
  }
  try {
    const me = await api.get<{ id: string; username: string; displayName?: string | null }>(
      '/users/me',
    );
    const token = session.get().accessToken;
    if (token) session.signIn(token, toUser(me));
  } catch {
    session.signOut();
  }
}

export async function signOut(): Promise<void> {
  try {
    await api.post('/auth/logout');
  } finally {
    session.signOut();
  }
}
