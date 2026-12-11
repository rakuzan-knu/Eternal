/**
 * Every interface language Eternal ships. English is the source language:
 * catalogs map English source strings to translations.
 */
export interface LanguageInfo {
  /** BCP 47 code used for catalogs and Intl. */
  code: string;
  /** Name in the language itself. */
  native: string;
  /** Name in English. */
  english: string;
  rtl?: true;
}

export const LANGUAGES = [
  { code: 'en', native: 'English', english: 'English' },
  { code: 'af', native: 'Afrikaans', english: 'Afrikaans' },
  { code: 'am', native: 'አማርኛ', english: 'Amharic' },
  { code: 'ar', native: 'العربية', english: 'Arabic', rtl: true },
  { code: 'az', native: 'Azərbaycan', english: 'Azerbaijani' },
  { code: 'be', native: 'Беларуская', english: 'Belarusian' },
  { code: 'bg', native: 'Български', english: 'Bulgarian' },
  { code: 'bn', native: 'বাংলা', english: 'Bengali' },
  { code: 'bs', native: 'Bosanski', english: 'Bosnian' },
  { code: 'ca', native: 'Català', english: 'Catalan' },
  { code: 'cs', native: 'Čeština', english: 'Czech' },
  { code: 'cy', native: 'Cymraeg', english: 'Welsh' },
  { code: 'da', native: 'Dansk', english: 'Danish' },
  { code: 'de', native: 'Deutsch', english: 'German' },
  { code: 'el', native: 'Ελληνικά', english: 'Greek' },
  { code: 'es', native: 'Español', english: 'Spanish' },
  { code: 'et', native: 'Eesti', english: 'Estonian' },
  { code: 'eu', native: 'Euskara', english: 'Basque' },
  { code: 'fa', native: 'فارسی', english: 'Persian', rtl: true },
  { code: 'fi', native: 'Suomi', english: 'Finnish' },
  { code: 'fil', native: 'Filipino', english: 'Filipino' },
  { code: 'fr', native: 'Français', english: 'French' },
  { code: 'ga', native: 'Gaeilge', english: 'Irish' },
  { code: 'gl', native: 'Galego', english: 'Galician' },
  { code: 'gu', native: 'ગુજરાતી', english: 'Gujarati' },
  { code: 'ha', native: 'Hausa', english: 'Hausa' },
  { code: 'he', native: 'עברית', english: 'Hebrew', rtl: true },
  { code: 'hi', native: 'हिन्दी', english: 'Hindi' },
  { code: 'hr', native: 'Hrvatski', english: 'Croatian' },
  { code: 'hu', native: 'Magyar', english: 'Hungarian' },
  { code: 'hy', native: 'Հայերեն', english: 'Armenian' },
  { code: 'id', native: 'Bahasa Indonesia', english: 'Indonesian' },
  { code: 'is', native: 'Íslenska', english: 'Icelandic' },
  { code: 'it', native: 'Italiano', english: 'Italian' },
  { code: 'ja', native: '日本語', english: 'Japanese' },
  { code: 'ka', native: 'ქართული', english: 'Georgian' },
  { code: 'kk', native: 'Қазақ', english: 'Kazakh' },
  { code: 'km', native: 'ខ្មែរ', english: 'Khmer' },
  { code: 'kn', native: 'ಕನ್ನಡ', english: 'Kannada' },
  { code: 'ko', native: '한국어', english: 'Korean' },
  { code: 'ky', native: 'Кыргызча', english: 'Kyrgyz' },
  { code: 'lo', native: 'ລາວ', english: 'Lao' },
  { code: 'lt', native: 'Lietuvių', english: 'Lithuanian' },
  { code: 'lv', native: 'Latviešu', english: 'Latvian' },
  { code: 'mk', native: 'Македонски', english: 'Macedonian' },
  { code: 'ml', native: 'മലയാളം', english: 'Malayalam' },
  { code: 'mn', native: 'Монгол', english: 'Mongolian' },
  { code: 'mr', native: 'मराठी', english: 'Marathi' },
  { code: 'ms', native: 'Bahasa Melayu', english: 'Malay' },
  { code: 'my', native: 'မြန်မာ', english: 'Burmese' },
  { code: 'nb', native: 'Norsk bokmål', english: 'Norwegian' },
  { code: 'ne', native: 'नेपाली', english: 'Nepali' },
  { code: 'nl', native: 'Nederlands', english: 'Dutch' },
  { code: 'pa', native: 'ਪੰਜਾਬੀ', english: 'Punjabi' },
  { code: 'pl', native: 'Polski', english: 'Polish' },
  { code: 'pt-BR', native: 'Português (Brasil)', english: 'Portuguese (Brazil)' },
  { code: 'pt-PT', native: 'Português (Portugal)', english: 'Portuguese (Portugal)' },
  { code: 'ro', native: 'Română', english: 'Romanian' },
  { code: 'ru', native: 'Русский', english: 'Russian' },
  { code: 'si', native: 'සිංහල', english: 'Sinhala' },
  { code: 'sk', native: 'Slovenčina', english: 'Slovak' },
  { code: 'sl', native: 'Slovenščina', english: 'Slovenian' },
  { code: 'sq', native: 'Shqip', english: 'Albanian' },
  { code: 'sr', native: 'Српски', english: 'Serbian' },
  { code: 'sv', native: 'Svenska', english: 'Swedish' },
  { code: 'sw', native: 'Kiswahili', english: 'Swahili' },
  { code: 'ta', native: 'தமிழ்', english: 'Tamil' },
  { code: 'te', native: 'తెలుగు', english: 'Telugu' },
  { code: 'th', native: 'ไทย', english: 'Thai' },
  { code: 'tr', native: 'Türkçe', english: 'Turkish' },
  { code: 'uk', native: 'Українська', english: 'Ukrainian' },
  { code: 'ur', native: 'اردو', english: 'Urdu', rtl: true },
  { code: 'uz', native: 'Oʻzbek', english: 'Uzbek' },
  { code: 'vi', native: 'Tiếng Việt', english: 'Vietnamese' },
  { code: 'yo', native: 'Yorùbá', english: 'Yoruba' },
  { code: 'zh-CN', native: '简体中文', english: 'Chinese (Simplified)' },
  { code: 'zh-TW', native: '繁體中文', english: 'Chinese (Traditional)' },
  { code: 'zu', native: 'isiZulu', english: 'Zulu' },
] as const satisfies readonly LanguageInfo[];

export type LanguageCode = (typeof LANGUAGES)[number]['code'];
export const SOURCE_LANGUAGE: LanguageCode = 'en';

const BY_CODE = new Map<string, LanguageInfo>(LANGUAGES.map((l) => [l.code.toLowerCase(), l]));

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === 'string' && BY_CODE.has(value.toLowerCase());
}

export function languageInfo(code: LanguageCode): LanguageInfo {
  return BY_CODE.get(code.toLowerCase()) ?? LANGUAGES[0];
}

export function isRtl(code: LanguageCode): boolean {
  return languageInfo(code).rtl === true;
}

/** Best supported language for a BCP 47 tag such as navigator.language. */
export function matchLanguage(tag: string | undefined | null): LanguageCode {
  if (!tag) return SOURCE_LANGUAGE;
  const lower = tag.toLowerCase().replace('_', '-');
  const exact = BY_CODE.get(lower);
  if (exact) return exact.code as LanguageCode;
  const base = lower.split('-')[0] ?? '';
  if (base === 'zh') return /tw|hk|mo|hant/.test(lower) ? 'zh-TW' : 'zh-CN';
  if (base === 'pt') return lower.includes('pt-pt') ? 'pt-PT' : 'pt-BR';
  if (base === 'no' || base === 'nn') return 'nb';
  if (base === 'iw') return 'he';
  if (base === 'tl') return 'fil';
  return (BY_CODE.get(base)?.code as LanguageCode | undefined) ?? SOURCE_LANGUAGE;
}

/** First supported language from a preference list (navigator.languages). */
export function matchLanguages(tags: readonly string[] | undefined): LanguageCode {
  for (const tag of tags ?? []) {
    const match = matchLanguage(tag);
    if (match !== SOURCE_LANGUAGE || tag.toLowerCase().startsWith('en')) return match;
  }
  return SOURCE_LANGUAGE;
}
