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
import { tr } from '@/i18n';

const KEY = ['admin', 'security'] as const;
type Tab = 'posture' | 'staff' | 'staffSessions' | 'activity' | 'sessions';

const CONTROL_TITLE: Record<string, string> = {
  staff_passkeys: tr('Passkeys for all staff'),
  step_up: tr('Re-verification for sensitive actions'),
  bot_protection: tr('Bot protection'),
  break_glass: tr('Owner break-glass access'),
  registration: tr('Sign-up policy'),
  audit_privacy: tr('Audit log privacy'),
  expiring_roles: tr('Expiring roles'),
  off_hours: tr('Staff night-time activity'),
};

function roleNames(roles: string[]) {
  return roles.map((role) => ROLE_LABEL[role as keyof typeof ROLE_LABEL] ?? role).join(', ');
}

function Score({ value }: { value: number }) {
  const tone = value >= 90 ? 'text-emerald-400' : value >= 70 ? 'text-amber-300' : 'text-red-400';
  const word = value >= 90 ? tr('Good') : value >= 70 ? tr('At risk') : tr('Action needed');
  return (
    <div className="card flex flex-col justify-between gap-2 p-5">
      <span className="text-[13px] text-muted">{tr('Security score')}</span>
      <span className="flex items-baseline gap-2">
        <span
          className={`text-[40px] leading-none font-semibold tracking-[-0.03em] tabular-nums ${tone}`}
        >
          {value}
        </span>
        <span className="text-sm text-faint">{tr('of 100')}</span>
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
      toast(tr('Sessions ended: {{v0}}', { v0: result.revoked }));
      void client.invalidateQueries({ queryKey: KEY });
    },
    onError: (err) => {
      if (!(err instanceof StepUpCancelled)) toast(tr("Couldn't end sessions"), 'danger');
    },
  });
  const canRevoke = can('security.sessions.revoke');
  const data = query.data;

  const staffColumns: Column<SecurityStaffMember>[] = useMemo(
    () => [
      {
        accessorKey: 'username',
        header: tr('Staff member'),
        cell: ({ row }) => (
          <Link
            to={`/users/${row.original.userId}`}
            className="font-medium text-ink hover:underline"
          >
            @{row.original.username}
          </Link>
        ),
      },
      { id: 'roles', accessorFn: (r) => roleNames(r.roles), header: tr('Roles') },
      {
        accessorKey: 'passkeys',
        header: 'Passkey',
        cell: ({ row }) =>
          row.original.passkeys > 0 ? (
            <span className="text-emerald-400">{row.original.passkeys}</span>
          ) : (
            <span className="font-medium text-red-400">{tr('none')}</span>
          ),
      },
      { accessorKey: 'sessions', header: tr('Sessions') },
      {
        id: 'countries',
        accessorFn: (r) => r.countries.join(', ') || '—',
        header: tr('Countries'),
      },
      {
        accessorKey: 'lastActiveAt',
        header: tr('Activity'),
        cell: ({ row }) =>
          row.original.lastActiveAt ? formatRelative(row.original.lastActiveAt) : '—',
      },
      { accessorKey: 'actions7d', header: tr('Actions in 7 d') },
      {
        accessorKey: 'expiresAt',
        header: tr('Role until'),
        cell: ({ row }) =>
          row.original.expiresAt ? formatDateTime(row.original.expiresAt) : tr('permanent'),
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
                  {tr('End sessions')}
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
            name: tr('Controls'),
            rows: [
              [tr('Control'), tr('Status'), tr('Details')],
              ...data.controls.map((c) => [
                CONTROL_TITLE[c.key] ?? c.key,
                c.ok ? 'OK' : tr('Risk'),
                c.detail,
              ]),
            ],
          },
          {
            name: tr('Staff'),
            rows: [
              [
                tr('User'),
                tr('Roles'),
                'Passkey',
                tr('Sessions'),
                tr('Countries'),
                tr('Activity'),
                tr('Actions 7 d'),
                tr('Role until'),
              ],
              ...data.staff.map((s) => [
                s.username,
                roleNames(s.roles),
                s.passkeys,
                s.sessions,
                s.countries.join(', '),
                s.lastActiveAt ?? '',
                s.actions7d,
                s.expiresAt ?? tr('permanent'),
              ]),
            ],
          },
          {
            name: tr('Sensitive actions'),
            rows: [
              [tr('Time'), tr('Action'), tr('Who'), tr('Object'), tr('Reason')],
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
            name: tr('Shared IPs'),
            rows: [
              [tr('Network'), tr('Accounts'), tr('Sessions'), tr('Last seen')],
              ...data.anomalies.sharedIps.map((r) => [
                r.ipMasked,
                r.accounts,
                r.sessions,
                r.lastSeenAt,
              ]),
            ],
          },
          {
            name: tr('Anomalous accounts'),
            rows: [
              [tr('User'), tr('Sessions'), tr('Countries')],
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
          label={tr('Section')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'posture', label: tr('Status') },
            { value: 'staff', label: tr('Staff') },
            ...(can('security.sessions.read')
              ? [{ value: 'staffSessions' as const, label: tr('Staff sessions') }]
              : []),
            { value: 'activity', label: tr('Staff actions') },
            { value: 'sessions', label: tr('Sessions and anomalies') },
          ]}
        />
        <span className="ml-auto text-xs text-faint">
          {tr('Updated {{v0}}', { v0: formatRelative(data.generatedAt) })}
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
              label={tr('Staff without a passkey')}
              value={data.anomalies.staffWithoutPasskey}
              hint={tr('of {{v0}} staff members', { v0: data.staff.length })}
            />
            <StatCard
              label={tr('Staff actions in 7 days')}
              value={p.total7d}
              previous={p.previous7d}
              hint={tr('{{v0}} at night UTC', { v0: p.offHours7d })}
            />
            <StatCard
              label={tr('Suspicious networks')}
              value={data.anomalies.sharedIps.length}
              hint={tr('5 or more accounts from one IP')}
              invert
            />
          </div>
          {failing.length > 0 && (
            <Panel title={tr('What to fix')} subtitle={tr('Most important first')}>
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
          <Panel title={tr('Controls')} subtitle={tr('Checked on the server on every refresh')}>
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
                    {c.ok ? tr('OK') : tr('Risk')}
                  </span>
                </li>
              ))}
            </ul>
          </Panel>
        </>
      )}

      {tab === 'staff' && (
        <Panel
          title={tr('Staff with panel access')}
          subtitle={tr('Who, with which roles, with or without a passkey, and from where')}
        >
          <DataTable
            label={tr('Staff')}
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
          <Panel
            title={tr('Staff actions by day')}
            subtitle={tr('Last 14 days, from the audit log')}
          >
            <BarChart
              label={tr('Staff actions by day')}
              data={p.daily.map((d) => ({
                label: d.date,
                value: d.value,
                detail: tr('{{v0}} sensitive', { v0: d.sensitive }),
              }))}
            />
          </Panel>
          <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 lg:grid-cols-2">
            <Panel title={tr('Who acts')} subtitle={tr('Last 7 days')}>
              <Donut
                label={tr('Actions by staff member')}
                center={
                  <span className="text-xl font-semibold tabular-nums">
                    {formatNumber(p.total7d)}
                  </span>
                }
                slices={p.byActor.slice(0, 4).map((a, i) => ({
                  label: a.username ? `@${a.username}` : tr('system'),
                  value: a.count,
                  color: SERIES[i]!,
                }))}
              />
            </Panel>
            <Panel title={tr('Which actions')} subtitle={tr('Last 7 days')}>
              <RankList
                label={tr('Actions by type')}
                rows={p.byAction.map((a) => ({ label: a.action, value: a.count }))}
              />
            </Panel>
          </div>
          <Panel
            title={tr('Sensitive actions')}
            subtitle={tr('Roles, kill switches, bans, exports and session resets')}
          >
            {p.recentSensitive.length === 0 ? (
              <p className="text-sm text-muted">{tr('No such actions in the last two weeks.')}</p>
            ) : (
              <ul className="divide-y divide-line/70">
                {p.recentSensitive.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5 text-sm"
                  >
                    <span className="font-mono text-xs text-ink">{r.action}</span>
                    <span className="text-muted">{r.actor ? `@${r.actor}` : tr('system')}</span>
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
            <StatCard label={tr('Active sessions, 30 days')} value={data.sessions.active30d} />
            <StatCard label={tr('Active sessions, 24 hours')} value={data.sessions.active24h} />
            <StatCard label={tr('New sign-ins, 24 hours')} value={data.sessions.created24h} />
          </div>
          <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 lg:grid-cols-2">
            <Panel title={tr('Countries')} subtitle={tr('Sessions in 30 days')}>
              <RankList
                label={tr('Sessions by country')}
                rows={data.sessions.countries.map((c) => ({ label: c.country, value: c.count }))}
              />
            </Panel>
            <Panel title={tr('Platforms')} subtitle={tr('By user agent')}>
              <RankList
                label={tr('Sessions by platform')}
                rows={data.sessions.platforms.map((c) => ({ label: c.platform, value: c.count }))}
              />
            </Panel>
          </div>
          <Panel
            title={tr('Shared networks')}
            subtitle={tr(
              'One IP, 5 or more accounts: bot farms, multi-accounts or NAT. The address is truncated to the network.',
            )}
          >
            {data.anomalies.sharedIps.length === 0 ? (
              <p className="text-sm text-muted">{tr('No suspicious networks.')}</p>
            ) : (
              <ul className="divide-y divide-line/70">
                {data.anomalies.sharedIps.map((r) => (
                  <li key={r.ipMasked} className="flex items-baseline gap-3 py-2.5 text-sm">
                    <span className="font-mono text-ink">{r.ipMasked}</span>
                    <span className="text-red-300 tabular-nums">
                      {tr('{{v0}} accounts', { v0: r.accounts })}
                    </span>
                    <span className="text-faint tabular-nums">
                      {tr('{{v0}} sessions', { v0: r.sessions })}
                    </span>
                    <span className="ml-auto text-xs text-faint">
                      {formatRelative(r.lastSeenAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
          <Panel
            title={tr('Accounts with anomalous sessions')}
            subtitle={tr(
              '15 or more sessions or 4 or more countries in 30 days: a sign of a hijacked or sold account',
            )}
          >
            {data.anomalies.sessionHeavyUsers.length === 0 ? (
              <p className="text-sm text-muted">{tr('No such accounts.')}</p>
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
                    <span className="text-faint tabular-nums">
                      {tr('{{v0}} sessions', { v0: r.sessions })}
                    </span>
                    <span className="text-faint tabular-nums">
                      {tr('{{v0}} countries', { v0: r.countries })}
                    </span>
                    {canRevoke && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className="ml-auto"
                        onClick={() => setTarget({ userId: r.userId, username: r.username })}
                      >
                        {tr('End sessions')}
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
        title={tr('End all sessions?')}
        description={
          target
            ? tr(
                '@{{v0}} will be signed out on all devices and all issued tokens will be revoked. The action goes to the audit log.',
                { v0: target.username },
              )
            : undefined
        }
        confirmLabel={tr('End')}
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
            : tr('Unknown');
  const browser = ua.includes('edg/')
    ? 'Edge'
    : ua.includes('chrome')
      ? 'Chrome'
      : ua.includes('firefox')
        ? 'Firefox'
        : ua.includes('safari')
          ? 'Safari'
          : ua.includes('electron')
            ? tr('App')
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
      if (!(err instanceof StepUpCancelled)) setError(tr("Couldn't load sessions"));
    } finally {
      setBusy(false);
    }
  };
  // Drop the data when the tab closes, so it never lingers in memory or the query cache.
  useEffect(() => () => setRows(null), []);

  const columns: Column<StaffSessionView>[] = [
    {
      accessorKey: 'username',
      header: tr('Staff member'),
      cell: ({ row }) => (
        <Link to={`/users/${row.original.userId}`} className="font-medium text-ink hover:underline">
          @{row.original.username}
        </Link>
      ),
    },
    {
      id: 'role',
      accessorFn: (r) => ROLE_LABEL[r.role as keyof typeof ROLE_LABEL] ?? r.role,
      header: tr('Role'),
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
      header: tr('City'),
      cell: ({ row }) => row.original.city ?? '—',
    },
    {
      id: 'country',
      accessorFn: (r) => r.country ?? '',
      header: tr('Country'),
      cell: ({ row }) => row.original.country ?? '—',
    },
    { id: 'device', accessorFn: deviceOf, header: tr('Device') },
    {
      accessorKey: 'createdAt',
      header: tr('Signed in'),
      cell: ({ row }) => formatDateTime(row.original.createdAt),
    },
    {
      accessorKey: 'lastActiveAt',
      header: tr('Activity'),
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
                {tr('End all')}
              </Button>
            ),
          } satisfies Column<StaffSessionView>,
        ]
      : []),
  ];

  if (!rows)
    return (
      <Panel
        title={tr('Staff sessions')}
        subtitle={tr('Exact IP, city, country and device of every session')}
      >
        <div className="flex flex-col items-start gap-3">
          <p className="max-w-xl text-sm text-muted">
            {tr(
              "This is sensitive data. To open it, you need to verify your sign-in again. Every view is recorded in the audit log with your name. The data isn't cached and disappears when you leave the tab.",
            )}
          </p>
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          <Button variant="primary" busy={busy} onClick={() => void load()}>
            {tr('Verify and show')}
          </Button>
        </div>
      </Panel>
    );

  return (
    <Panel
      title={tr('Staff sessions')}
      subtitle={tr('{{v0}} sessions. The view was recorded in the audit log.', { v0: rows.length })}
      actions={
        <span className="flex gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setReveal((v) => !v)}
            aria-pressed={reveal}
          >
            {reveal ? tr('Hide IP') : tr('Show full IP')}
          </Button>
          <Button size="sm" variant="secondary" busy={busy} onClick={() => void load()}>
            {tr('Refresh')}
          </Button>
        </span>
      }
    >
      <DataTable label={tr('Staff sessions')} columns={columns} data={rows} rowKey={(r) => r.id} />
    </Panel>
  );
}

function maskIp(ip: string): string {
  if (ip.includes(':')) return `${ip.split(':').slice(0, 3).join(':')}:…`;
  const parts = ip.split('.');
  return parts.length === 4 ? `${parts.slice(0, 3).join('.')}.•••` : ip;
}
