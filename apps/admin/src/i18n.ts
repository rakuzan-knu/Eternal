import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import ru from './locales/ru.json';

/** Interface languages of the admin panel. English is the default and the source. */
export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'ru', label: 'Русский' },
] as const;
export type Language = (typeof LANGUAGES)[number]['code'];

const STORAGE_KEY = 'eternal.admin.lang';

function readLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGUAGES.some((l) => l.code === saved)) return saved as Language;
  } catch {
    /* storage unavailable */
  }
  return 'en';
}

export const language: Language = readLanguage();
/** BCP 47 locale for dates and numbers. */
export const locale = language === 'ru' ? 'ru-RU' : 'en-US';

void i18next.use(initReactI18next).init({
  lng: language,
  fallbackLng: 'en',
  initAsync: false,
  keySeparator: false,
  nsSeparator: false,
  interpolation: { escapeValue: false },
  resources: { en: { translation: {} }, ru: { translation: ru } },
});
document.documentElement.lang = language;

/** Translate an English source string. */
export function tr(key: string, values?: Record<string, unknown>): string {
  return i18next.t(key, values ?? {}) as string;
}

/** Labels are resolved at import time, so switching reloads the panel. The browser copy only avoids a flash before the account language arrives. */
export function setLanguage(next: Language) {
  if (next === language) return;
  localStorage.setItem(STORAGE_KEY, next);
  window.location.reload();
}
