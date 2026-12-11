import { ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import { useMyPermissions } from '../model/useMyPermissions';
import { RESTRICTION_LABEL } from '../model/labels';
import { l10n } from '@/shared/lib/i18n';

const formatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export default function RestrictionBanner() {
  const { restrictions } = useMyPermissions();
  const [hiddenKey, setHiddenKey] = useState<string | null>(null);
  const key = restrictions.map((restriction) => restriction.id).join(',');
  if (restrictions.length === 0 || hiddenKey === key) return null;
  return (
    <section
      aria-label={l10n('Account restrictions')}
      className="rounded-2xl border border-amber-400/25 bg-[#1a1408]/95 px-4 py-3 text-sm text-amber-100 shadow-2xl backdrop-blur-xl"
    >
      <div className="flex items-start gap-3">
        <ShieldAlert aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-amber-300" />
        <div className="min-w-0 flex-1 space-y-1.5">
          <p className="font-medium text-amber-50">
            {l10n('Some actions are limited on your account')}
          </p>
          <ul className="space-y-1 text-amber-100/90">
            {restrictions.map((restriction) => (
              <li key={restriction.id}>
                <span className="font-medium">{RESTRICTION_LABEL[restriction.type]}</span>
                {restriction.expiresAt
                  ? ` until ${formatter.format(new Date(restriction.expiresAt))}`
                  : ' until a moderator lifts it'}
                <span className="text-amber-100/70"> · {restriction.reason}</span>
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          onClick={() => setHiddenKey(key)}
          aria-label={l10n('Hide for now')}
          className="-mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-amber-200/70 transition hover:bg-white/10 hover:text-amber-50"
        >
          <X size={14} />
        </button>
      </div>
    </section>
  );
}
