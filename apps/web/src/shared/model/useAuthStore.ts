import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { resetSessionStores } from './resetSession';
import { notifyAuthChange } from '@/shared/lib/broadcastSync';

interface AuthState {
  userId: string | null;
  isAuthenticated: boolean;
  setAuth: (userId: string) => void;
  clearAuth: () => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      userId: null,
      isAuthenticated: false,
      setAuth: (userId) => set({ userId, isAuthenticated: true }),
      clearAuth: () => {
        const owner = {
          userId: get().userId,
          previousAccessToken: localStorage.getItem('accessToken'),
        };
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        if (
          typeof navigator !== 'undefined' &&
          'serviceWorker' in navigator &&
          navigator.serviceWorker.controller
        ) {
          navigator.serviceWorker.controller.postMessage({ type: 'LOGOUT' });
        }
        set({ userId: null, isAuthenticated: false });
        resetSessionStores();
        notifyAuthChange('LOGOUT', owner);
      },
    }),
    {
      name: 'auth-session',
    },
  ),
);
