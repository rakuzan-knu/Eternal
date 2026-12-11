import { grantablePermissionsFor, type PlatformRole } from '@social-network/shared-permissions';
import { PERMISSION_GROUPS } from '@/lib/labels';
import { tr } from '@/i18n';

/**
 * Checkboxes for one role's permissions. Unchecking switches a permission off for this
 * person only; the list never offers anything the role does not already include.
 */
export function PermissionToggles({
  role,
  denied,
  onChange,
}: {
  role: PlatformRole;
  denied: string[];
  onChange: (denied: string[]) => void;
}) {
  const available = new Set<string>(grantablePermissionsFor(role));
  const off = new Set(denied);
  const groups = PERMISSION_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter(([key]) => available.has(key)),
  })).filter((group) => group.items.length > 0);
  const toggle = (key: string) => {
    const next = new Set(off);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange([...next].sort());
  };
  const enabled = available.size - [...off].filter((k) => available.has(k)).length;
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 flex w-full items-baseline justify-between text-xs font-medium text-muted">
        <span>{tr('Permissions')}</span>
        <span className="tabular-nums">
          {tr('{{v0}} of {{v1}} on', { v0: enabled, v1: available.size })}
        </span>
      </legend>
      <div className="flex max-h-[42vh] flex-col gap-4 overflow-y-auto rounded-xl border border-line p-3">
        {groups.map((group) => (
          <div key={group.title}>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="text-[11px] font-semibold tracking-wide text-faint uppercase">
                {group.title}
              </p>
              <button
                type="button"
                className="text-[11px] text-muted hover:text-ink"
                onClick={() => {
                  const keys = group.items.map(([k]) => k);
                  const allOn = keys.every((k) => !off.has(k));
                  const next = new Set(off);
                  for (const k of keys) {
                    if (allOn) next.add(k);
                    else next.delete(k);
                  }
                  onChange([...next].sort());
                }}
              >
                {group.items.every(([k]) => !off.has(k)) ? tr('Clear all') : tr('Enable all')}
              </button>
            </div>
            <ul className="grid gap-1 sm:grid-cols-2">
              {group.items.map(([key, label]) => (
                <li key={key}>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-white/[0.03]">
                    <input
                      type="checkbox"
                      checked={!off.has(key)}
                      onChange={() => toggle(key)}
                      className="h-4 w-4 accent-violet-500"
                    />
                    <span className={off.has(key) ? 'text-faint line-through' : 'text-ink'}>
                      {label}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </fieldset>
  );
}
