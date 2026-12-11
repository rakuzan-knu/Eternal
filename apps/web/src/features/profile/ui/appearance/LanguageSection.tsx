import { Languages } from 'lucide-react';
import { l10n } from '@/shared/lib/i18n';
import {
  SUPPORTED_LANGUAGES,
  useLanguageStore,
  type SupportedLanguage,
} from '@/shared/lib/language/languageStore';

/** Interface language, saved on the account and used by every Eternal app. */
export function LanguageSection() {
  const currentLanguage = useLanguageStore((s) => s.currentLanguage);
  const setLanguage = useLanguageStore((s) => s.setLanguage);

  return (
    <div id="sec-language" className="flex flex-col gap-4">
      <div className="flex items-center justify-between border-b border-black/10 dark:border-white/[0.06] pb-3.5">
        <h3 className="text-xl font-bold flex items-center gap-2 text-gray-950 dark:text-white">
          <Languages size={20} className="text-indigo-600 dark:text-indigo-400" />
          {l10n('Language')}
        </h3>
      </div>
      <label className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <span className="flex flex-col">
          <span className="text-sm font-semibold text-gray-900 dark:text-gray-200">
            {l10n('Interface language')}
          </span>
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {l10n(
              'Saved to your account and used on the website, in the apps and in the admin panel.',
            )}
          </span>
        </span>
        <select
          value={currentLanguage}
          onChange={(event) => setLanguage(event.target.value as SupportedLanguage)}
          className="min-w-[200px] rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-white/[0.04] px-3 py-2 text-sm text-gray-900 dark:text-white"
        >
          {SUPPORTED_LANGUAGES.map((language) => (
            <option key={language} value={language}>
              {language}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
