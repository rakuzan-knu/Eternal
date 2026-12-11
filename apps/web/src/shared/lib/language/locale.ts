import { LANGUAGES } from '@social-network/shared-i18n';
import { useLanguageStore, type SupportedLanguage } from './languageStore';

const LOCALES = Object.fromEntries([
  ...LANGUAGES.map((language) => [language.native, language.code]),
  ['English', 'en-US'],
  ['English (UK)', 'en-GB'],
]) as Record<SupportedLanguage, string>;

export function getLocale(language = useLanguageStore.getState().currentLanguage): string {
  return LOCALES[language] ?? 'en-US';
}

export function useLocale(): string {
  return getLocale(useLanguageStore((state) => state.currentLanguage));
}

export function getLanguageName(languageCode: string, locale = getLocale()): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(languageCode) ?? languageCode;
  } catch {
    return languageCode;
  }
}
