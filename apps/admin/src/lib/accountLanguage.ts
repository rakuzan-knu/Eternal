import { api } from './api';
import { session } from './session';
import { language, LANGUAGES, setLanguage, type Language } from '@/i18n';

/**
 * The panel follows the language saved on the staff member's account (set in
 * the app under Settings → Appearance → Language). With none saved, or with a
 * language the panel has no catalog for, it stays English.
 */
function toPanelLanguage(code: string | null): Language {
  const base = code?.split('-')[0];
  return (LANGUAGES.find((entry) => entry.code === base)?.code ?? 'en') as Language;
}

let synced = false;

async function sync(): Promise<void> {
  if (synced) return;
  synced = true;
  try {
    const { language: code } = await api.get<{ language: string | null }>('/users/me/language');
    const next = toPanelLanguage(code);
    if (next !== language) setLanguage(next);
  } catch {
    synced = false;
  }
}

export function initAccountLanguage(): void {
  if (session.get().status === 'signed-in') void sync();
  session.subscribe(() => {
    if (session.get().status === 'signed-in') void sync();
    else if (session.get().status === 'signed-out') synced = false;
  });
}
