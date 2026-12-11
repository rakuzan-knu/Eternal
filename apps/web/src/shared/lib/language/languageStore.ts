import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { syncLanguageCookie } from '@/shared/lib/cookieUtils';

import { LANGUAGES } from '@social-network/shared-i18n';

/** Interface languages, named in the language itself. */
export type SupportedLanguage = (typeof LANGUAGES)[number]['native'] | 'English (UK)';

export const SUPPORTED_LANGUAGES: SupportedLanguage[] = [
  ...LANGUAGES.map((language) => language.native),
  'English (UK)',
].sort((a, b) => a.localeCompare(b)) as SupportedLanguage[];

interface LanguageState {
  currentLanguage: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
}

export const useLanguageStore = create<LanguageState>()(
  persist(
    (set) => ({
      currentLanguage: 'English',
      setLanguage: (lang: SupportedLanguage) => {
        syncLanguageCookie(lang);
        set({ currentLanguage: lang });
      },
    }),
    {
      name: 'eternal_language_preference',
    },
  ),
);
