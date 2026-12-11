import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { FeatureSwitchView, KillSwitchUpdateDto } from '@social-network/shared-contracts';
import { FEATURE_BY_KEY, type FeatureKey } from '@social-network/shared-features';
import { useMemo, useState } from 'react';
import { ReasonDialog } from '@/features/ReasonDialog';
import { useAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { featureTitle } from '@/lib/features';
import { formatRelative } from '@/lib/format';
import { useStepUp } from '@/lib/stepUp';
import { Badge } from '@/ui/Badge';
import { TextareaField } from '@/ui/Field';
import { PageHeader, Segmented, Toolbar } from '@/ui/Page';
import { EmptyState, ErrorState, TableSkeleton } from '@/ui/States';
import { SearchInput } from '@/ui/Field';
import { toast } from '@/ui/Toast';
import { language, tr } from '@/i18n';

const KEY = ['admin', 'features'] as const;
const GROUP_LABEL = {
  core: 'Core',
  messenger: 'Messenger',
  reels: 'Reels',
  music: 'Music',
  communities: tr('Communities'),
  shop: tr('Shop'),
  integrations: tr('Integrations'),
} as const;
type Group = keyof typeof GROUP_LABEL;
const GROUPS = Object.keys(GROUP_LABEL) as Group[];
const GROUP_HINT: Record<Group, string> = {
  core: tr('Feed, posts, profile and notifications'),
  messenger: tr('Direct and group chats, calls'),
  reels: tr('Short videos'),
  music: tr('Music Hub, player and listening together'),
  communities: tr('Communities, channels, invites and moderation. Separate service'),
  shop: tr('Storefront, purchases and profile cosmetics. Separate service'),
  integrations: tr(
    'External accounts: GitHub, Steam, Twitch, Roblox, Facebook, Spotify, SoundCloud, YouTube',
  ),
};
/** Music platforms live under Music Hub on the server, but admins look for them among integrations. */
const MUSIC_INTEGRATIONS = new Set(['spotify', 'soundcloud', 'youtube']);
function groupOf(key: string): Group {
  if (MUSIC_INTEGRATIONS.has(key)) return 'integrations';
  const definition = FEATURE_BY_KEY.get(key as FeatureKey);
  if (!definition) return 'core';
  if (key === 'integrations' || definition.parent === 'integrations') return 'integrations';
  return definition.service;
}

interface Node {
  item: FeatureSwitchView;
  depth: number;
}

function flatten(items: FeatureSwitchView[]): Node[] {
  const children = new Map<FeatureKey | null, FeatureSwitchView[]>();
  for (const item of items) {
    const list = children.get(item.parent) ?? [];
    list.push(item);
    children.set(item.parent, list);
  }
  const out: Node[] = [];
  const walk = (parent: FeatureKey | null, depth: number) => {
    for (const item of children.get(parent) ?? []) {
      out.push({ item, depth });
      walk(item.key, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

function Switch({
  checked,
  label,
  disabled,
  onChange,
}: {
  checked: boolean;
  label: string;
  disabled: boolean;
  onChange: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        checked
          ? 'bg-gradient-to-r from-violet-500 to-cyan-500 shadow-[0_0_16px_-4px_#8b5cf6]'
          : 'bg-line-strong'
      }`}
    >
      <span
        aria-hidden="true"
        className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none ${
          checked ? 'translate-x-5' : ''
        }`}
      />
    </button>
  );
}

export default function Features() {
  const { can } = useAccess();
  const canWrite = can('flags.write');
  const stepUp = useStepUp();
  const client = useQueryClient();
  const [filter, setFilter] = useState('');
  const [state, setState] = useState<'all' | 'on' | 'off'>('all');
  const [service, setService] = useState<'all' | Group>('all');
  const [target, setTarget] = useState<FeatureSwitchView | null>(null);
  const [message, setMessage] = useState('');

  const query = useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => api.get<FeatureSwitchView[]>('/admin/features', undefined, signal),
  });

  const mutation = useMutation({
    mutationFn: ({ key, dto }: { key: FeatureKey; dto: KillSwitchUpdateDto }) =>
      stepUp(() => api.patch<FeatureSwitchView>(`/admin/features/${key}`, dto)),
    onSuccess: (_, { key, dto }) => {
      void client.invalidateQueries({ queryKey: KEY });
      void client.invalidateQueries({ queryKey: ['overview'] });
      toast(
        dto.enabled
          ? tr('{{v0}}: on', { v0: featureTitle(key) })
          : tr('{{v0}}: off', { v0: featureTitle(key) }),
      );
    },
  });

  const rows = useMemo(() => {
    const all = flatten(query.data ?? []);
    const needle = filter.trim().toLowerCase();
    return all.filter(({ item }) => {
      if (needle && !`${featureTitle(item.key)} ${item.key}`.toLowerCase().includes(needle))
        return false;
      if (state === 'on' && !item.effective) return false;
      if (state === 'off' && item.effective) return false;
      if (service !== 'all' && groupOf(item.key) !== service) return false;
      return true;
    });
  }, [query.data, filter, state, service]);
  const flat = !!filter.trim() || state !== 'all' || service !== 'all';

  const off = (query.data ?? []).filter((item) => !item.enabled).length;

  return (
    <>
      <PageHeader
        icon="features"
        eyebrow={tr('Management')}
        title={tr('Features')}
        description={tr(
          "A turned-off feature disappears from the interface, its code isn't loaded, and the server rejects its requests before they reach the database. Child features turn off together with their parent.",
        )}
      />
      {query.data && (
        <div className="stagger mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {GROUPS.map((svc) => {
            const items = query.data.filter((item) => groupOf(item.key) === svc);
            const disabled = items.filter((item) => !item.effective).length;
            return (
              <button
                key={svc}
                type="button"
                onClick={() => setService(service === svc ? 'all' : svc)}
                aria-pressed={service === svc}
                className={`card card-interactive p-4 text-left ${service === svc ? 'border-violet-400/50' : ''}`}
              >
                <span className="flex items-center justify-between text-xs text-muted">
                  {GROUP_LABEL[svc]}
                  <span
                    className={`h-2 w-2 rounded-full ${disabled ? 'bg-amber-400' : 'bg-emerald-400'}`}
                  />
                </span>
                <span className="mt-1 block text-xl font-semibold tabular-nums">
                  {items.length - disabled}
                  <span className="text-sm font-normal text-faint"> / {items.length}</span>
                </span>
                <span className="text-[11px] text-faint">
                  {disabled ? tr('{{v0}} turned off', { v0: disabled }) : tr('everything works')}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <Toolbar>
        <SearchInput
          label={tr('Search features')}
          placeholder={tr('Search by name or key')}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="max-w-xs"
        />
        <Segmented
          label={tr('Status')}
          value={state}
          onChange={setState}
          options={[
            { value: 'all', label: tr('All') },
            { value: 'on', label: tr('On') },
            { value: 'off', label: tr('Off') },
          ]}
        />
        {query.data && (
          <span className="ml-auto pr-2 text-xs text-muted">
            {tr('{{v0}} on · {{v1}} off', { v0: query.data.length - off, v1: off })}
          </span>
        )}
      </Toolbar>
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.isPending && <TableSkeleton rows={10} />}
      {query.data && rows.length === 0 && (
        <EmptyState title={tr('Nothing found')} mood="sad">
          {tr('Try another query or reset the filters.')}
        </EmptyState>
      )}
      {rows.length > 0 &&
        GROUPS.map((group) => {
          const groupRows = rows
            .filter(({ item }) => groupOf(item.key) === group)
            .sort(
              (x, y) =>
                Number(MUSIC_INTEGRATIONS.has(x.item.key)) -
                Number(MUSIC_INTEGRATIONS.has(y.item.key)),
            );
          if (groupRows.length === 0) return null;
          const groupOff = groupRows.filter(({ item }) => !item.effective).length;
          return (
            <section key={group} aria-labelledby={`grp-${group}`} className="mb-5">
              <header className="mb-2 flex items-baseline gap-3 px-1">
                <h2 id={`grp-${group}`} className="text-[15px] font-semibold text-ink">
                  {GROUP_LABEL[group]}
                </h2>
                <span className="truncate text-xs text-faint">{GROUP_HINT[group]}</span>
                <span className="ml-auto shrink-0 text-xs text-muted tabular-nums">
                  {tr('{{v0}} of {{v1}} working', {
                    v0: groupRows.length - groupOff,
                    v1: groupRows.length,
                  })}
                </span>
              </header>
              <ul className="card divide-y divide-line/70 overflow-hidden">
                {groupRows.map(({ item, depth }) => {
                  const definition = FEATURE_BY_KEY.get(item.key);
                  const inherited = item.enabled && !item.effective;
                  return (
                    <li
                      key={item.key}
                      className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-white/[0.02]"
                      style={{
                        paddingLeft: `${16 + (flat ? 0 : groupOf(item.key) === 'integrations' ? (item.key === 'integrations' ? 0 : 1) : depth) * 24}px`,
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-medium ${item.effective ? 'text-ink' : 'text-muted'}`}
                          >
                            {featureTitle(item.key)}
                          </span>
                          {!item.enabled && <Badge tone="warn">{tr('Off')}</Badge>}
                          {inherited && (
                            <Badge>
                              {tr('Off via “{{v0}}”', { v0: featureTitle(item.parent ?? '') })}
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-faint">
                          {definition?.description[language]}
                          {MUSIC_INTEGRATIONS.has(item.key) && tr(' · part of Music Hub')}
                          {item.updatedAt &&
                            tr(' · changed {{v0}}', { v0: formatRelative(item.updatedAt) }) +
                              (item.updatedBy ? ` · @${item.updatedBy.username}` : '')}
                        </p>
                        {!item.enabled && item.disabledMessage && (
                          <p className="mt-1 text-xs text-muted">«{item.disabledMessage}»</p>
                        )}
                      </div>
                      <Switch
                        checked={item.enabled}
                        label={
                          item.enabled
                            ? tr('{{v0}}: turn off', { v0: featureTitle(item.key) })
                            : tr('{{v0}}: turn on', { v0: featureTitle(item.key) })
                        }
                        disabled={!canWrite || mutation.isPending}
                        onChange={() => {
                          setMessage(item.disabledMessage ?? '');
                          setTarget(item);
                        }}
                      />
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      <ReasonDialog
        open={target !== null}
        presets={false}
        danger={target?.enabled ?? false}
        title={
          target
            ? target.enabled
              ? tr('Turn off “{{v0}}”?', { v0: featureTitle(target.key) })
              : tr('Turn on “{{v0}}”?', { v0: featureTitle(target.key) })
            : ''
        }
        description={
          target?.enabled
            ? tr('The change applies to all users within a few seconds, without a deploy.')
            : tr('The feature will be available to all users again.')
        }
        confirmLabel={target?.enabled ? tr('Turn off') : tr('Turn on')}
        onClose={() => setTarget(null)}
        onConfirm={(reason) =>
          mutation.mutateAsync({
            key: target!.key,
            dto: {
              enabled: !target!.enabled,
              reason,
              ...(target!.enabled ? { disabledMessage: message.trim() || null } : {}),
            },
          })
        }
      >
        {target?.enabled && (
          <TextareaField
            label={tr('Message for users')}
            hint={tr('Shown instead of the section. Can be left empty.')}
            rows={2}
            maxLength={280}
            value={message}
            onChange={(event) => setMessage(event.target.value)}
          />
        )}
      </ReasonDialog>
    </>
  );
}
