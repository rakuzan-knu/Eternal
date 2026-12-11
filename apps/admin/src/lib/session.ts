import { useSyncExternalStore } from 'react';

export interface SessionUser {
  id: string;
  username: string;
  displayName: string | null;
}

interface SessionState {
  status: 'loading' | 'signed-out' | 'signed-in';
  accessToken: string | null;
  user: SessionUser | null;
}

let state: SessionState = { status: 'loading', accessToken: null, user: null };
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export const session = {
  get: (): SessionState => state,
  signIn(accessToken: string, user: SessionUser | null): void {
    state = { status: 'signed-in', accessToken, user: user ?? state.user };
    emit();
  },
  setToken(accessToken: string): void {
    state = { ...state, accessToken };
    emit();
  },
  signOut(): void {
    state = { status: 'signed-out', accessToken: null, user: null };
    emit();
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

export function useSession(): SessionState {
  return useSyncExternalStore(session.subscribe, session.get, session.get);
}
