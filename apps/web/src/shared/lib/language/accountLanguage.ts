import { LANGUAGES } from '@social-network/shared-i18n';
import { apiClient } from '@/shared/api/httpClient';
import { useAuthStore } from '@/shared/model/useAuthStore';
import { useLanguageStore, type SupportedLanguage } from './languageStore';

/**
 * Keeps the interface language on the account, so the site, the apps and the
 * admin panel open in the same language on every device after sign-in.
 * The account value wins over the browser value; with none saved the
 * interface stays English unless the person picks a language.
 */
const ENDPOINT = '/users/me/language';

export function languageToCode(language: SupportedLanguage): string {
  if (language === 'English (UK)') return 'en-GB';
  return LANGUAGES.find((entry) => entry.native === language)?.code ?? 'en';
}

export function codeToLanguage(code: string): SupportedLanguage | null {
  if (code === 'en-GB') return 'English (UK)';
  const entry =
    LANGUAGES.find((item) => item.code === code) ??
    LANGUAGES.find((item) => item.code === code.split('-')[0]);
  return (entry?.native as SupportedLanguage | undefined) ?? null;
}

let applyingFromAccount = false;

export async function pullAccountLanguage(): Promise<void> {
  if (!useAuthStore.getState().isAuthenticated) return;
  try {
    const { data } = await apiClient.get<{ language: string | null }>(ENDPOINT);
    const language = data.language ? codeToLanguage(data.language) : null;
    if (language && language !== useLanguageStore.getState().currentLanguage) {
      applyingFromAccount = true;
      useLanguageStore.getState().setLanguage(language);
      applyingFromAccount = false;
    }
  } catch {
    // Offline or signed out: keep the language this browser already uses.
  }
}

export function pushAccountLanguage(language: SupportedLanguage): void {
  if (!useAuthStore.getState().isAuthenticated) return;
  void apiClient.put(ENDPOINT, { language: languageToCode(language) }).catch(() => undefined);
}

let started = false;

export function initAccountLanguageSync(): void {
  if (started) return;
  started = true;
  void pullAccountLanguage();
  useAuthStore.subscribe((state, previous) => {
    if (state.isAuthenticated && !previous.isAuthenticated) void pullAccountLanguage();
  });
  useLanguageStore.subscribe((state, previous) => {
    if (applyingFromAccount || state.currentLanguage === previous.currentLanguage) return;
    pushAccountLanguage(state.currentLanguage);
  });
}
