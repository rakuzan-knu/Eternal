import {
  createTranslator,
  isRtl,
  matchLanguage,
  type Catalog,
  type LanguageCode,
  type Translator,
  type Vars,
} from '@social-network/shared-i18n';
import { create } from 'zustand';
import { getLocale } from '@/shared/lib/language/locale';
import { useLanguageStore } from '@/shared/lib/language/languageStore';

/**
 * Interface translation. Source strings are English; catalogs in src/locales
 * map them to other languages and are loaded on demand.
 */
const catalogs = import.meta.glob<Catalog>('../../../locales/*.json', { import: 'default' });

let translator: Translator = createTranslator('en');

export const useI18nStore = create<{ language: LanguageCode; revision: number }>(() => ({
  language: 'en',
  revision: 0,
}));

export function currentLanguageCode(): LanguageCode {
  return matchLanguage(getLocale());
}

async function loadCatalog(code: LanguageCode): Promise<Catalog> {
  if (code === 'en') return {};
  const loader = catalogs[`../../../locales/${code}.json`];
  if (!loader) return {};
  try {
    return await loader();
  } catch {
    return {};
  }
}

function applyDocument(code: LanguageCode) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = code;
  document.documentElement.dir = isRtl(code) ? 'rtl' : 'ltr';
}

/** Loads the catalog for the current language. Call before the first render. */
export async function initI18n(): Promise<void> {
  await switchTo(currentLanguageCode());
  useLanguageStore.subscribe(() => {
    const code = currentLanguageCode();
    if (code !== translator.language) void switchTo(code);
  });
}

async function switchTo(code: LanguageCode) {
  const catalog = await loadCatalog(code);
  translator = createTranslator(code, catalog);
  applyDocument(code);
  useI18nStore.setState((s) => ({ language: code, revision: s.revision + 1 }));
}

/** Translate an English source string. */
export function tr(key: string, vars?: Vars): string {
  return translator.t(key, vars);
}

/** Plural-aware translation; forms are English. */
export function trPlural(count: number, forms: { one: string; other: string }, vars?: Vars) {
  return translator.plural(count, forms, vars);
}

/** Re-renders the caller when the language changes. */
export function useI18nRevision(): number {
  return useI18nStore((s) => s.revision);
}

/** Short alias used in JSX; avoids clashing with local `tr` variables. */
export const l10n = tr;
