import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  SecurityOverviewView,
  SecurityStaffMember,
  StaffSessionView,
} from '@social-network/shared-contracts';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { ReasonDialog } from '@/features/ReasonDialog';
import { useAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { downloadXlsx, printPdf } from '@/lib/export';
import { formatDateTime, formatNumber, formatRelative } from '@/lib/format';
import { ROLE_LABEL } from '@/lib/labels';
import { StepUpCancelled, useStepUp } from '@/lib/stepUp';
import { Button } from '@/ui/Button';
import { BarChart, Donut, SERIES, StatCard } from '@/ui/Charts';
import { DataTable, type Column } from '@/ui/DataTable';
import { Panel, Segmented } from '@/ui/Page';
import { ErrorState, Skeleton } from '@/ui/States';
import { toast } from '@/ui/Toast';

const KEY = ['admin', 'security'] as const;
type Tab = 'posture' | 'staff' | 'staffSessions' | 'activity' | 'sessions';

const CONTROL_TITLE: Record<string, string> = {
  staff_passkeys: 'Passkey у всего персонала',
  step_up: 'Повторное подтверждение опасных действий',
  bot_protection: 'Защита от ботов',
  break_glass: 'Аварийный доступ владельцев',
  registration: 'Политика регистрации',
  audit_privacy: 'Приватность журнала аудита',
  expiring_roles: 'Истекающие роли',
  off_hours: 'Ночная активность персонала',
};

function roleNames(roles: string[]) {
  return roles.map((role) => ROLE_LABEL[role as keyof typeof ROLE_LABEL] ?? role).join(', ');
}

function Score({ value }: { value: number }) {
  const tone = value >= 90 ? 'text-emerald-400' : value >= 70 ? 'text-amber-300' : 'text-red-400';
  const word = value >= 90 ? 'Хорошо' : value >= 70 ? 'Есть риски' : 'Нужны действия';
  return (
    <div className="card flex flex-col justify-between gap-2 p-5">
      <span className="text-[13px] text-muted">Оценка защищённости</span>
      <span className="flex items-baseline gap-2">
        <span
          className={`text-[40px] leading-none font-semibold tracking-[-0.03em] tabular-nums ${tone}`}
        >
          {value}
        </span>
        <span className="text-sm text-faint">из 100</span>
      </span>
      <span className={`text-xs font-medium ${tone}`}>{word}</span>
    </div>
  );
}

/** Ranked horizontal bars with every label visible: categories read better than a time axis. */
function RankList({
  label,
  rows,
}: {
  label: string;
  rows: Array<{ label: string; value: number }>;
}) {
  const total = rows.reduce((sum, r) => sum + r.value, 0) || 1;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul aria-label={label} className="flex flex-col gap-2.5">
      {rows.map((r) => (
        <li key={r.label} className="group">
          <div className="mb-1 flex items-baseline gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate text-ink">{r.label}</span>
            <span className="text-ink tabular-nums">{formatNumber(r.value)}</span>
            <span className="w-12 text-right text-xs text-faint tabular-nums">
              {Math.round((r.value / total) * 100)}%
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.05]">
            <div
              className="bar-grow h-full rounded-full bg-[#9887ef] transition-[filter] group-hover:brightness-125"
              style={{ width: `${(r.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function SecurityCenter() {
  const { can } = useAccess();
  const client = useQueryClient();
  const stepUp = useStepUp();
  const [tab, setTab] = useState<Tab>('posture');
  const [target, setTarget] = useState<{ userId: string; username: string } | null>(null);
  const query = useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => api.get<SecurityOverviewView>('/admin/security', undefined, signal),
    refetchInterval: 60_000,
  });
  const revoke = useMutation({
    mutationFn: ({ userId, reason }: { userId: string; reason: string }) =>
      stepUp(() =>
        api.post<{ revoked: number }>(`/admin/security/users/${userId}/revoke-sessions`, {
          reason,
        }),
      ),
    onSuccess: (result) => {
      toast(`Сессии завершены: ${result.revoked}`);
      void client.invalidateQueries({ queryKey: KEY });
    },
    onError: (err) => {
      if (!(err instanceof StepUpCancelled)) toast('Не удалось завершить сессии', 'danger');
    },
  });
  const canRevoke = can('security.sessions.revoke');
  const data = query.data;

  const staffColumns: Column<SecurityStaffMember>[] = useMemo(
    () => [
      {
        accessorKey: 'username',
        header: 'Сотрудник',
        cell: ({ row }) => (
          <Link
            to={`/users/${row.original.userId}`}
            className="font-medium text-ink hover:underline"
          >
            @{row.original.username}
          </Link>
        ),
      },
      { id: 'roles', accessorFn: (r) => roleNames(r.roles), header: 'Роли' },
      {
        accessorKey: 'passkeys',
        header: 'Passkey',
        cell: ({ row }) =>
          row.original.passkeys > 0 ? (
            <span className="text-emerald-400">{row.original.passkeys}</span>
          ) : (
            <span className="font-medium text-red-400">нет</span>
          ),
      },
      { accessorKey: 'sessions', header: 'Сессии' },
      { id: 'countries', accessorFn: (r) => r.countries.join(', ') || '—', header: 'Страны' },
      {
        accessorKey: 'lastActiveAt',
        header: 'Активность',
        cell: ({ row }) =>
          row.original.lastActiveAt ? formatRelative(row.original.lastActiveAt) : '—',
      },
      { accessorKey: 'actions7d', header: 'Действий за 7 дн.' },
      {
        accessorKey: 'expiresAt',
        header: 'Роль до',
        cell: ({ row }) =>
          row.original.expiresAt ? formatDateTime(row.original.expiresAt) : 'бессрочно',
      },
      ...(canRevoke
        ? [
            {
              id: 'actions',
              header: '',
              enableSorting: false,
              cell: ({ row }: { row: { original: SecurityStaffMember } }) => (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={(event) => {
                    event.stopPropagation();
                    setTarget({ userId: row.original.userId, username: row.original.username });
                  }}
                >
                  Завершить сессии
                </Button>
              ),
            } satisfies Column<SecurityStaffMember>,
          ]
        : []),
    ],
    [canRevoke],
  );

  const exportAll = () => {
    if (!data) return;
    downloadXlsx(
      'eternal-security',
      (
        [
          {
            name: 'Контроли',
            rows: [
              ['Контроль', 'Статус', 'Детали'],
              ...data.controls.map((c) => [
                CONTROL_TITLE[c.key] ?? c.key,
                c.ok ? 'OK' : 'Риск',
                c.detail,
              ]),
            ],
          },
          {
            name: 'Персонал',
            rows: [
              [
                'Пользователь',
                'Роли',
                'Passkey',
                'Сессии',
                'Страны',
                'Активность',
                'Действий 7 дн.',
                'Роль до',
              ],
              ...data.staff.map((s) => [
                s.username,
                roleNames(s.roles),
                s.passkeys,
                s.sessions,
                s.countries.join(', '),
                s.lastActiveAt ?? '',
                s.actions7d,
                s.expiresAt ?? 'бессрочно',
              ]),
            ],
          },
          {
            name: 'Чувствительные действия',
            rows: [
              ['Время', 'Действие', 'Кто', 'Объект', 'Причина'],
              ...data.privileged.recentSensitive.map((r) => [
                r.createdAt,
                r.action,
                r.actor ?? '',
                `${r.targetType} ${r.targetId ?? ''}`,
                r.reason ?? '',
              ]),
            ],
          },
          {
            name: 'Общие IP',
            rows: [
              ['Сеть', 'Аккаунтов', 'Сессий', 'Последний раз'],
              ...data.anomalies.sharedIps.map((r) => [
                r.ipMasked,
                r.accounts,
                r.sessions,
                r.lastSeenAt,
              ]),
            ],
          },
          {
            name: 'Аномальные аккаунты',
            rows: [
              ['Пользователь', 'Сессий', 'Стран'],
              ...data.anomalies.sessionHeavyUsers.map((r) => [r.username, r.sessions, r.countries]),
            ],
          },
        ] as Array<{ name: string; rows: Array<Array<string | number>> }>
      ).map(({ name, rows }) => ({
        name,
        header: rows[0]!.map(String),
        rows: rows.slice(1),
      })),
    );
  };

  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />;
  if (!data)
    return (
      <div className="grid gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-28" />
        ))}
        <Skeleton className="h-72 md:col-span-4" />
      </div>
    );

  const failing = data.controls.filter((c) => !c.ok);
  const p = data.privileged;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <Segmented
          label="Раздел"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'posture', label: 'Состояние' },
            { value: 'staff', label: 'Персонал' },
            ...(can('security.sessions.read')
              ? [{ value: 'staffSessions' as const, label: 'Сессии персонала' }]
              : []),
            { value: 'activity', label: 'Действия персонала' },
            { value: 'sessions', label: 'Сессии и аномалии' },
          ]}
        />
        <span className="ml-auto text-xs text-faint">
          Обновлено {formatRelative(data.generatedAt)}
        </span>
        <Button size="sm" variant="secondary" onClick={exportAll}>
          Excel
        </Button>
        <Button size="sm" variant="secondary" onClick={() => printPdf('eternal-security')}>
          PDF
        </Button>
      </div>

      {tab === 'posture' && (
        <>
          <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Score value={data.score} />
            <StatCard
              label="Персонал без passkey"
              value={data.anomalies.staffWithoutPasskey}
              hint={`из ${data.staff.length} сотрудников`}
            />
            <StatCard
              label="Действия персонала за 7 дней"
              value={p.total7d}
              previous={p.previous7d}
              hint={`${p.offHours7d} ночью по UTC`}
            />
            <StatCard
              label="Подозрительные сети"
              value={data.anomalies.sharedIps.length}
              hint="5 и больше аккаунтов с одного IP"
              invert
            />
          </div>
          {failing.length > 0 && (
            <Panel title="Что исправить" subtitle="Сначала самое важное">
              <ol className="flex flex-col gap-2">
                {failing.map((c, i) => (
                  <li key={c.key} className="flex gap-3 text-sm">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-red-500/15 text-xs font-semibold text-red-300">
                      {i + 1}
                    </span>
                    <span>
                      <span className="font-medium text-ink">{CONTROL_TITLE[c.key] ?? c.key}.</span>{' '}
                      <span className="text-muted">{c.detail}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </Panel>
          )}
          <Panel title="Контроли" subtitle="Проверяются на сервере при каждом обновлении">
            <ul className="divide-y divide-line/70">
              {data.controls.map((c) => (
                <li key={c.key} className="flex items-start gap-3 py-3">
                  <span
                    aria-hidden="true"
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${c.ok ? 'bg-emerald-400' : 'bg-red-400'}`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">
                      {CONTROL_TITLE[c.key] ?? c.key}
                    </span>
                    <span className="block text-xs text-faint">{c.detail}</span>
                  </span>
                  <span
                    className={`text-xs font-medium ${c.ok ? 'text-emerald-400' : 'text-red-400'}`}
                  >
                    {c.ok ? 'В норме' : 'Риск'}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}

      {tab === 'staff' && (
        <Panel
          title="Персонал с доступом к панели"
          subtitle="Кто, с какими ролями, с passkey ли и откуда входит"
        >
          <DataTable
            label="Персонал"
            columns={staffColumns}
            data={data.staff}
            rowKey={(r) => r.userId}
            exportName="eternal-staff"
          />
        </Panel>
      )}

      {tab === 'staffSessions' && (
        <StaffSessions
          onRevoke={(userId, username) => setTarget({ userId, username })}
          canRevoke={canRevoke}
        />
      )}

      {tab === 'activity' && (
        <>
          <Panel title="Действия персонала по дням" subtitle="За 14 дней, по журналу аудита">
            <BarChart
              label="Действия персонала по дням"
              data={p.daily.map((d) => ({
                label: d.date,
                value: d.value,
                detail: `${d.sensitive} чувствительных`,
              }))}
            />
          </Panel>
          <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 lg:grid-cols-2">
            <Panel title="Кто действует" subtitle="За 7 дней">
              <Donut
                label="Действия по сотрудникам"
                center={
                  <span className="text-xl font-semibold tabular-nums">
                    {formatNumber(p.total7d)}
                  </span>
                }
                slices={p.byActor.slice(0, 4).map((a, i) => ({
                  label: a.username ? `@${a.username}` : 'система',
                  value: a.count,
                  color: SERIES[i]!,
                }))}
              />
            </Panel>
            <Panel title="Какие действия" subtitle="За 7 дней">
              <RankList
                label="Действия по типу"
                rows={p.byAction.map((a) => ({ label: a.action, value: a.count }))}
              />
            </Panel>
          </div>
          <Panel
            title="Чувствительные действия"
            subtitle="Роли, рубильники, баны, выгрузки и сбросы сессий"
          >
            {p.recentSensitive.length === 0 ? (
              <p className="text-sm text-muted">За две недели таких действий не было.</p>
            ) : (
              <ul className="divide-y divide-line/70">
                {p.recentSensitive.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-sm"
                  >
                    <span className="font-mono text-xs text-ink">{r.action}</span>
                    <span className="text-muted">{r.actor ? `@${r.actor}` : 'система'}</span>
                    <span className="text-faint">{r.targetType}</span>
                    {r.reason && (
                      <span className="min-w-0 flex-1 truncate text-faint">«{r.reason}»</span>
                    )}
                    <span className="ml-auto text-xs text-faint tabular-nums">
                      {formatDateTime(r.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}

      {tab === 'sessions' && (
        <>
          <div className="stagger grid grid-cols-1 gap-3 sm:grid-cols-3">
            <StatCard label="Активные сессии, 30 дней" value={data.sessions.active30d} />
            <StatCard label="Активные сессии, 24 часа" value={data.sessions.active24h} />
            <StatCard label="Новые входы, 24 часа" value={data.sessions.created24h} />
          </div>
          <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 lg:grid-cols-2">
            <Panel title="Страны" subtitle="Сессии за 30 дней">
              <RankList
                label="Сессии по странам"
                rows={data.sessions.countries.map((c) => ({ label: c.country, value: c.count }))}
              />
            </Panel>
            <Panel title="Платформы" subtitle="По user agent">
              <RankList
                label="Сессии по платформам"
                rows={data.sessions.platforms.map((c) => ({ label: c.platform, value: c.count }))}
              />
            </Panel>
          </div>
          <Panel
            title="Общие сети"
            subtitle="Один IP, 5 и больше аккаунтов: фермы ботов, мультиаккаунты или NAT. Адрес обрезан до сети."
          >
            {data.anomalies.sharedIps.length === 0 ? (
              <p className="text-sm text-muted">Подозрительных сетей нет.</p>
            ) : (
              <ul className="divide-y divide-line/70">
                {data.anomalies.sharedIps.map((r) => (
                  <li key={r.ipMasked} className="flex items-baseline gap-3 py-2.5 text-sm">
                    <span className="font-mono text-ink">{r.ipMasked}</span>
                    <span className="text-red-300 tabular-nums">{r.accounts} аккаунтов</span>
                    <span className="text-faint tabular-nums">{r.sessions} сессий</span>
                    <span className="ml-auto text-xs text-faint">
                      {formatRelative(r.lastSeenAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel
            title="Аккаунты с аномальными сессиями"
            subtitle="15 и больше сессий или 4 и больше стран за 30 дней: признак угона или продажи аккаунта"
          >
            {data.anomalies.sessionHeavyUsers.length === 0 ? (
              <p className="text-sm text-muted">Таких аккаунтов нет.</p>
            ) : (
              <ul className="divide-y divide-line/70">
                {data.anomalies.sessionHeavyUsers.map((r) => (
                  <li key={r.userId} className="flex flex-wrap items-center gap-3 py-2.5 text-sm">
                    <Link
                      to={`/users/${r.userId}`}
                      className="font-medium text-ink hover:underline"
                    >
                      @{r.username}
                    </Link>
                    <span className="text-faint tabular-nums">{r.sessions} сессий</span>
                    <span className="text-faint tabular-nums">{r.countries} стран</span>
                    {canRevoke && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="ml-auto"
                        onClick={() => setTarget({ userId: r.userId, username: r.username })}
                      >
                        Завершить сессии
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </>
      )}

      <ReasonDialog
        open={target !== null}
        danger
        presets={false}
        title="Завершить все сессии?"
        description={
          target
            ? `@${target.username} выйдет на всех устройствах, все выданные токены будут отозваны. Действие попадёт в аудит.`
            : undefined
        }
        confirmLabel="Завершить"
        onClose={() => setTarget(null)}
        onConfirm={(reason) => revoke.mutateAsync({ userId: target!.userId, reason })}
      />
    </div>
  );
}

function deviceOf(s: StaffSessionView): string {
  if (s.deviceName) return s.deviceName;
  const ua = (s.userAgent ?? '').toLowerCase();
  const os = ua.includes('iphone')
    ? 'iPhone'
    : ua.includes('android')
      ? 'Android'
      : ua.includes('windows')
        ? 'Windows'
        : ua.includes('mac os')
          ? 'macOS'
          : ua.includes('linux')
            ? 'Linux'
            : 'Неизвестно';
  const browser = ua.includes('edg/')
    ? 'Edge'
    : ua.includes('chrome')
      ? 'Chrome'
      : ua.includes('firefox')
        ? 'Firefox'
        : ua.includes('safari')
          ? 'Safari'
          : ua.includes('electron')
            ? 'Приложение'
            : '';
  return browser ? `${browser}, ${os}` : os;
}

/**
 * Exact IP and city of staff sessions. Loaded only on an explicit click after step-up,
 * never cached, and every load is written to the audit log on the server.
 */
function StaffSessions({
  onRevoke,
  canRevoke,
}: {
  onRevoke: (userId: string, username: string) => void;
  canRevoke: boolean;
}) {
  const stepUp = useStepUp();
  const [rows, setRows] = useState<StaffSessionView[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);

  const load = async () => {
    setBusy(true);
    setError(null);
    try {
      setRows(await stepUp(() => api.get<StaffSessionView[]>('/admin/security/staff-sessions')));
    } catch (err) {
      if (!(err instanceof StepUpCancelled)) setError('Не удалось загрузить сессии');
    } finally {
      setBusy(false);
    }
  };
  // Drop the data when the tab closes, so it never lingers in memory or the query cache.
  useEffect(() => () => setRows(null), []);

  const columns: Column<StaffSessionView>[] = [
    {
      accessorKey: 'username',
      header: 'Сотрудник',
      cell: ({ row }) => (
        <Link to={`/users/${row.original.userId}`} className="font-medium text-ink hover:underline">
          @{row.original.username}
        </Link>
      ),
    },
    {
      id: 'role',
      accessorFn: (r) => ROLE_LABEL[r.role as keyof typeof ROLE_LABEL] ?? r.role,
      header: 'Роль',
    },
    {
      id: 'ip',
      accessorFn: (r) => r.ip ?? '',
      header: 'IP',
      cell: ({ row }) => (
        <span className="font-mono text-xs">
          {row.original.ip ? (reveal ? row.original.ip : maskIp(row.original.ip)) : '—'}
        </span>
      ),
    },
    {
      id: 'city',
      accessorFn: (r) => r.city ?? '',
      header: 'Город',
      cell: ({ row }) => row.original.city ?? '—',
    },
    {
      id: 'country',
      accessorFn: (r) => r.country ?? '',
      header: 'Страна',
      cell: ({ row }) => row.original.country ?? '—',
    },
    { id: 'device', accessorFn: deviceOf, header: 'Устройство' },
    {
      accessorKey: 'createdAt',
      header: 'Вход',
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      accessorKey: 'lastActiveAt',
      header: 'Активность',
      cell: ({ row }) => formatRelative(row.original.lastActiveAt),
    },
    ...(canRevoke
      ? [
          {
            id: 'actions',
            header: '',
            enableSorting: false,
            cell: ({ row }: { row: { original: StaffSessionView } }) => (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onRevoke(row.original.userId, row.original.username)}
              >
                Завершить все
              </Button>
            ),
          } satisfies Column<StaffSessionView>,
        ]
      : []),
  ];

  if (!rows)
    return (
      <Panel
        title="Сессии персонала"
        subtitle="Точный IP, город, страна и устройство каждой сессии"
      >
        <div className="flex flex-col items-start gap-3">
          <p className="max-w-xl text-sm text-muted">
            Это чувствительные данные. Чтобы их открыть, нужно повторно подтвердить вход. Каждый
            просмотр записывается в журнал аудита с вашим именем. Данные не кэшируются и исчезают,
            когда вы уходите со вкладки.
          </p>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button variant="primary" busy={busy} onClick={() => void load()}>
            Подтвердить и показать
          </Button>
        </div>
      </Panel>
    );

  return (
    <Panel
      title="Сессии персонала"
      subtitle={`${rows.length} сессий. Просмотр записан в аудит.`}
      actions={
        <span className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setReveal((v) => !v)}
            aria-pressed={reveal}
          >
            {reveal ? 'Скрыть IP' : 'Показать полный IP'}
          </Button>
          <Button size="sm" variant="secondary" busy={busy} onClick={() => void load()}>
            Обновить
          </Button>
        </span>
      }
    >
      <DataTable label="Сессии персонала" columns={columns} data={rows} rowKey={(r) => r.id} />
    </Panel>
  );
}

function maskIp(ip: string): string {
  if (ip.includes(':')) return `${ip.split(':').slice(0, 3).join(':')}:…`;
  const parts = ip.split('.');
  return parts.length === 4 ? `${parts.slice(0, 3).join('.')}.•••` : ip;
}
