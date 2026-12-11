import { type LanguageCode, SOURCE_LANGUAGE } from './languages.js';

export type Catalog = Readonly<Record<string, string>>;
export type Vars = Readonly<Record<string, string | number>>;

/** Replaces {name} placeholders. Unknown names stay as they are. */
export function fill(template: string, vars?: Vars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

/** Strips a "|context" suffix used to tell apart equal English strings. */
export function sourceText(key: string): string {
  const bar = key.indexOf('|');
  return bar === -1 ? key : key.slice(0, bar);
}

export interface Translator {
  language: LanguageCode;
  /** Translate an English source string, falling back to English. */
  t(key: string, vars?: Vars): string;
  /**
   * Plural form: forms are keyed by CLDR category (one, few, many, other…).
   * English forms are the source; catalogs store "key#category".
   */
  plural(count: number, forms: { one: string; other: string }, vars?: Vars): string;
}

export function createTranslator(language: LanguageCode, catalog: Catalog = {}): Translator {
  const rules = new Intl.PluralRules(language);
  const numbers = new Intl.NumberFormat(language);
  const t = (key: string, vars?: Vars) =>
    fill(language === SOURCE_LANGUAGE ? sourceText(key) : (catalog[key] ?? sourceText(key)), vars);
  return {
    language,
    t,
    plural(count, forms, vars) {
      const category = rules.select(count);
      const values = { count: numbers.format(count), ...vars };
      if (language !== SOURCE_LANGUAGE) {
        const hit = catalog[`${forms.other}#${category}`] ?? catalog[`${forms.other}#other`];
        if (hit) return fill(hit, values);
      }
      return fill(category === 'one' ? forms.one : forms.other, values);
    },
  };
}
