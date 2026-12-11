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

const KEY = ['admin', 'features'] as const;
const SERVICE_LABEL = { core: 'Core', messenger: 'Messenger', reels: 'Reels', music: 'Music' };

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

function Switch({ checked, label, disabled, onChange }: { checked: boolean; label: string; disabled: boolean; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        checked ? 'bg-gradient-to-r from-violet-500 to-cyan-500 shadow-[0_0_16px_-4px_#8b5cf6]' : 'bg-line-strong'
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
  const [service, setService] = useState<'all' | keyof typeof SERVICE_LABEL>('all');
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
      toast(`${featureTitle(key)}: ${dto.enabled ? 'включено' : 'выключено'}`);
    },
  });

  const rows = useMemo(() => {
    const all = flatten(query.data ?? []);
    const needle = filter.trim().toLowerCase();
    return all.filter(({ item }) => {
      if (needle && !`${featureTitle(item.key)} ${item.key}`.toLowerCase().includes(needle)) return false;
      if (state === 'on' && !item.effective) return false;
      if (state === 'off' && item.effective) return false;
      if (service !== 'all' && FEATURE_BY_KEY.get(item.key)?.service !== service) return false;
      return true;
    });
  }, [query.data, filter, state, service]);
  const flat = !!filter.trim() || state !== 'all' || service !== 'all';

  const off = (query.data ?? []).filter((item) => !item.enabled).length;

  return (
    <>
      <PageHeader
        icon="features"
        eyebrow="Управление"
        title="Фичи"
        description="Выключенная фича пропадает из интерфейса, её код не загружается, а сервер отклоняет её запросы ещё до базы данных. Дочерние фичи выключаются вместе с родительской."
      />
      {query.data && (
        <div className="stagger mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {(['core', 'messenger', 'reels', 'music'] as const).map((svc) => {
            const items = query.data.filter((item) => FEATURE_BY_KEY.get(item.key)?.service === svc);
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
                  {SERVICE_LABEL[svc]}
                  <span className={`h-2 w-2 rounded-full ${disabled ? 'bg-amber-400' : 'bg-emerald-400'}`} />
                </span>
                <span className="mt-1 block text-xl font-semibold tabular-nums">
                  {items.length - disabled}
                  <span className="text-sm font-normal text-faint"> / {items.length}</span>
                </span>
                <span className="text-[11px] text-faint">
                  {disabled ? `${disabled} выключено` : 'всё работает'}
                </span>
              </button>
            );
          })}
        </div>
      )}
      <Toolbar>
        <SearchInput
          label="Поиск фичи"
          placeholder="Поиск по названию или ключу"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          className="max-w-xs"
        />
        <Segmented
          label="Состояние"
          value={state}
          onChange={setState}
          options={[
            { value: 'all', label: 'Все' },
            { value: 'on', label: 'Работают' },
            { value: 'off', label: 'Выключены' },
          ]}
        />
        {query.data && (
          <span className="ml-auto pr-2 text-xs text-muted">
            {query.data.length - off} включено · {off} выключено
          </span>
        )}
      </Toolbar>
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.isPending && <TableSkeleton rows={10} />}
      {query.data && rows.length === 0 && <EmptyState title="Ничего не найдено" mood="sad">Попробуйте другой запрос или сбросьте фильтры.</EmptyState>}
      {rows.length > 0 && (
        <ul className="card divide-y divide-line/70 overflow-hidden">
          {rows.map(({ item, depth }) => {
            const definition = FEATURE_BY_KEY.get(item.key);
            const inherited = item.enabled && !item.effective;
            return (
              <li
                key={item.key}
                className="flex items-center gap-4 px-4 py-3 transition-colors hover:bg-white/[0.02]"
                style={{ paddingLeft: `${16 + (flat ? 0 : depth) * 24}px` }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`font-medium ${item.effective ? 'text-ink' : 'text-muted'}`}>
                      {featureTitle(item.key)}
                    </span>
                    {definition && definition.service !== 'core' && (
                      <Badge>{SERVICE_LABEL[definition.service]}</Badge>
                    )}
                    {!item.enabled && <Badge tone="warn">Выключено</Badge>}
                    {inherited && (
                      <Badge>Выключено через «{featureTitle(item.parent ?? '')}»</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-faint">
                    {definition?.description.ru}
                    {item.updatedAt &&
                      ` · изменено ${formatRelative(item.updatedAt)}${item.updatedBy ? ` · @${item.updatedBy.username}` : ''}`}
                  </p>
                  {!item.enabled && item.disabledMessage && (
                    <p className="mt-1 text-xs text-muted">«{item.disabledMessage}»</p>
                  )}
                </div>
                <Switch
                  checked={item.enabled}
                  label={`${featureTitle(item.key)}: ${item.enabled ? 'выключить' : 'включить'}`}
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
      )}
      <ReasonDialog
        open={target !== null}
        presets={false}
        danger={target?.enabled ?? false}
        title={target ? `${target.enabled ? 'Выключить' : 'Включить'} «${featureTitle(target.key)}»?` : ''}
        description={
          target?.enabled
            ? 'Изменение применится для всех пользователей за несколько секунд, без деплоя.'
            : 'Фича снова станет доступна всем пользователям.'
        }
        confirmLabel={target?.enabled ? 'Выключить' : 'Включить'}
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
            label="Сообщение для пользователей"
            hint="Показывается вместо раздела. Можно оставить пустым."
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
