import { useQuery } from '@tanstack/react-query';
import type {
  BusinessMetricKey,
  BusinessOverviewView,
  RevenueCategory,
} from '@social-network/shared-contracts';
import { useMemo, useState } from 'react';
import { api } from '@/lib/api';
import { downloadXlsx, printPdf } from '@/lib/export';
import { formatNumber, formatRelative } from '@/lib/format';
import { Button } from '@/ui/Button';
import { BarChart, CountUp, DeltaBadge, Donut, SERIES, StatCard, delta } from '@/ui/Charts';
import { Icon, type IconName } from '@/ui/Icon';
import { LineChart } from '@/ui/LineChart';
import { Mascot } from '@/ui/Mascot';
import { PageHeader, Panel, Segmented } from '@/ui/Page';
import { EmptyState, ErrorState, Skeleton } from '@/ui/States';
import { locale, tr } from '@/i18n';

const RANGES = [
  { value: 7, label: tr('7 d') },
  { value: 30, label: tr('30 d') },
  { value: 90, label: tr('90 d') },
  { value: 365, label: tr('Year') },
] as const;

const TOTALS: Record<BusinessMetricKey, { label: string; icon: IconName }> = {
  users: { label: tr('Users'), icon: 'users' },
  messages: { label: tr('Messages'), icon: 'message' },
  posts: { label: tr('Posts'), icon: 'image' },
  reels: { label: tr('Reels'), icon: 'film' },
  comments: { label: tr('Comments'), icon: 'message' },
  stories: { label: tr('Stories'), icon: 'spark' },
  conversations: { label: tr('Chats'), icon: 'message' },
  communities: { label: tr('Communities'), icon: 'globe' },
};

const CATEGORY: Record<RevenueCategory, string> = {
  decorations: tr('Avatar decorations'),
  nameplates: tr('Nameplates'),
  effects: tr('Profile effects'),
  frames: tr('Profile frames'),
};

const RARITY: Record<string, string> = {
  common: tr('Common'),
  rare: tr('Rare'),
  epic: tr('Epic'),
  legendary: tr('Legendary'),
};

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const usdCents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const money = (cents: number) => usd.format(cents / 100);
const moneyExact = (cents: number) => usdCents.format(cents / 100);
const shortDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

function toCsv(data: BusinessOverviewView): string {
  const rows: string[][] = [['section', 'key', 'total', 'period', 'previous']];
  for (const t of data.totals)
    rows.push(['totals', t.key, `${t.total}`, `${t.period}`, `${t.previous}`]);
  rows.push(['audience', 'dau', `${data.audience.dau}`, '', '']);
  rows.push(['audience', 'wau', `${data.audience.wau}`, '', '']);
  rows.push(['audience', 'mau', `${data.audience.mau}`, '', '']);
  rows.push(['revenue_usd', 'lifetime', (data.revenue.lifetimeCents / 100).toFixed(2), '', '']);
  rows.push([
    'revenue_usd',
    'period',
    '',
    (data.revenue.periodCents / 100).toFixed(2),
    (data.revenue.previousCents / 100).toFixed(2),
  ]);
  for (const c of data.revenue.byCategory)
    rows.push(['revenue_category_usd', c.category, '', (c.cents / 100).toFixed(2), '']);
  for (const d of data.revenue.daily)
    rows.push(['revenue_daily_usd', d.date, '', (d.cents / 100).toFixed(2), '']);
  for (const d of data.audience.signups) rows.push(['signups_daily', d.date, '', `${d.value}`, '']);
  return rows.map((r) => r.map((v) => `"${v.replaceAll('"', '""')}"`).join(',')).join('\n');
}

function download(data: BusinessOverviewView) {
  const blob = new Blob([toCsv(data)], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `eternal-metrics-${data.generatedAt.slice(0, 10)}-${data.days}d.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportExcel(data: BusinessOverviewView) {
  const r = data.revenue;
  downloadXlsx(`eternal-business-${data.days}d`, [
    {
      name: tr('Summary'),
      header: [tr('Metric'), tr('Value')],
      rows: [
        [tr('Period, days'), data.days],
        [tr('Revenue for the period, USD'), r.periodCents / 100],
        [tr('Revenue for the previous period, USD'), r.previousCents / 100],
        [tr('Lifetime revenue, USD'), r.lifetimeCents / 100],
        [tr('Purchases in the period'), r.purchases],
        [tr('Paying users in the period'), r.payingUsers],
        [tr('Paying users all time'), r.lifetimePayingUsers],
        ['DAU', data.audience.dau],
        ['WAU', data.audience.wau],
        ['MAU', data.audience.mau],
      ],
    },
    {
      name: tr('Volumes'),
      header: [tr('Metric'), tr('Total'), tr('In the period'), tr('Previous period')],
      rows: data.totals.map((t) => [TOTALS[t.key].label, t.total, t.period, t.previous]),
    },
    {
      name: tr('Revenue by day'),
      header: [tr('Date'), tr('Revenue, USD'), tr('Purchases')],
      rows: r.daily.map((d) => [d.date, d.cents / 100, d.purchases]),
    },
    {
      name: tr('Categories'),
      header: [tr('Category'), tr('Revenue, USD'), tr('Purchases')],
      rows: r.byCategory.map((c) => [CATEGORY[c.category], c.cents / 100, c.purchases]),
    },
    {
      name: tr('Top items'),
      header: [tr('Item'), tr('Category'), tr('Rarity'), tr('Purchases'), tr('Revenue, USD')],
      rows: r.topItems.map((i) => [
        i.name,
        CATEGORY[i.category],
        RARITY[i.rarity] ?? i.rarity,
        i.purchases,
        i.cents / 100,
      ]),
    },
    {
      name: tr('Sign-ups'),
      header: [tr('Date'), tr('New'), tr('Total')],
      rows: data.audience.signups.map((p, i) => [
        p.date,
        p.value,
        data.audience.cumulative[i]?.value ?? null,
      ]),
    },
  ]);
}

export default function Business() {
  const [days, setDays] = useState<number>(30);
  const [sort, setSort] = useState<{ key: 'cents' | 'purchases' | 'name'; desc: boolean }>({
    key: 'cents',
    desc: true,
  });
  const query = useQuery({
    queryKey: ['business', days],
    queryFn: ({ signal }) => api.get<BusinessOverviewView>('/admin/business', { days }, signal),
    refetchInterval: 5 * 60_000,
  });
  const data = query.data;

  const derived = useMemo(() => {
    if (!data) return null;
    const r = data.revenue;
    const users = data.totals.find((t) => t.key === 'users');
    const arppu = r.payingUsers ? r.periodCents / r.payingUsers : 0;
    const conversion = users?.total ? (r.lifetimePayingUsers / users.total) * 100 : 0;
    const stickiness = data.audience.mau ? (data.audience.dau / data.audience.mau) * 100 : 0;
    const avgCheck = r.purchases ? r.periodCents / r.purchases : 0;
    // Run-rate from the period average, labelled as an estimate everywhere it shows.
    const runRate = (r.periodCents / data.days) * 365;
    return { users, arppu, conversion, stickiness, avgCheck, runRate };
  }, [data]);

  const userChart = useMemo(
    () =>
      data
        ? {
            dates: data.audience.cumulative.map((p) => p.date),
            series: [
              {
                label: tr('Total users'),
                color: SERIES[0],
                values: data.audience.cumulative.map((p) => p.value),
              },
            ],
          }
        : null,
    [data],
  );

  return (
    <>
      <PageHeader
        title={tr('Business')}
        description={
          data
            ? tr(
                'Growth, engagement and revenue. Compared with the previous {{v0}} days. Updated {{v1}}.',
                { v0: data.days, v1: formatRelative(data.generatedAt) },
              )
            : tr('Platform growth, engagement and revenue.')
        }
        actions={
          <>
            <Segmented label={tr('Period')} value={days} options={RANGES} onChange={setDays} />
            <Button size="sm" onClick={() => data && exportExcel(data)} disabled={!data}>
              <Icon name="download" size={14} /> Excel
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => data && download(data)}
              disabled={!data}
            >
              CSV
            </Button>
            <Button
              size="sm"
              onClick={() => printPdf(tr('Eternal — business metrics'))}
              disabled={!data}
            >
              PDF
            </Button>
          </>
        }
      />
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.isPending && (
        <div className="grid gap-3 md:grid-cols-4">
          <Skeleton className="h-44 md:col-span-2" />
          <Skeleton className="h-44" />
          <Skeleton className="h-44" />
          <Skeleton className="h-80 md:col-span-4" />
        </div>
      )}
      {data && derived && (
        <div className="flex flex-col gap-5">
          {/* Hero */}
          <div className="stagger grid gap-4 lg:grid-cols-[1.4fr_1fr_1fr]">
            <div className="card relative overflow-hidden p-6">
              <p className="relative text-[13px] text-muted">
                {tr('Revenue for {{v0}} d', { v0: data.days })}
              </p>
              <div className="relative mt-2 flex flex-wrap items-end gap-3">
                <span className="text-[56px] leading-none font-semibold tracking-[-0.04em] text-ink tabular-nums">
                  <CountUp value={data.revenue.periodCents} format={money} />
                </span>
                <DeltaBadge value={delta(data.revenue.periodCents, data.revenue.previousCents)} />
              </div>
              <dl className="relative mt-6 grid grid-cols-3 gap-4 border-t border-white/[0.06] pt-4">
                <div>
                  <dt className="text-[11px] text-faint">{tr('All time')}</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {money(data.revenue.lifetimeCents)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[11px] text-faint">{tr('Annual run rate, estimate')}</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">{money(derived.runRate)}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-faint">{tr('Purchases')}</dt>
                  <dd className="mt-0.5 font-semibold tabular-nums">
                    {formatNumber(data.revenue.purchases)}
                  </dd>
                </div>
              </dl>
            </div>
            <StatCard
              label={tr('Total users')}
              icon="users"
              value={derived.users?.total ?? 0}
              hint={tr('+{{v0}} in the period', { v0: formatNumber(derived.users?.period ?? 0) })}
              trend={data.audience.cumulative.map((p) => p.value)}
            />
            <div className="card flex flex-col justify-between gap-3 p-4">
              <p className="text-xs font-medium text-muted">{tr('Active audience')}</p>
              <dl className="grid grid-cols-3 gap-2">
                {(
                  [
                    ['DAU', data.audience.dau, tr('per day')],
                    ['WAU', data.audience.wau, tr('per week')],
                    ['MAU', data.audience.mau, tr('per month')],
                  ] as const
                ).map(([k, v, hint]) => (
                  <div key={k} className="rounded-xl bg-white/[0.03] p-2.5">
                    <dt className="text-[11px] font-medium text-muted">{k}</dt>
                    <dd className="text-lg font-semibold tabular-nums">
                      <CountUp value={v} />
                    </dd>
                    <dd className="text-[10px] text-faint">{hint}</dd>
                  </div>
                ))}
              </dl>
              <div>
                <div className="flex justify-between text-xs">
                  <span className="text-muted">{tr('DAU/MAU stickiness')}</span>
                  <span className="font-semibold tabular-nums">
                    {derived.stickiness.toFixed(1)}%
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/5">
                  <div
                    className="h-full rounded-full bg-[#9887ef] transition-all duration-700"
                    style={{ width: `${Math.min(100, derived.stickiness)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Unit economics */}
          <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              label={tr('Paying users in the period')}
              icon="coins"
              value={data.revenue.payingUsers}
              hint={tr('{{v0}} all time', { v0: formatNumber(data.revenue.lifetimePayingUsers) })}
            />
            <StatCard
              label="ARPPU"
              icon="business"
              value={derived.arppu}
              format={moneyExact}
              hint={tr('Revenue per paying user')}
            />
            <StatCard
              label={tr('Average order')}
              icon="coins"
              value={derived.avgCheck}
              format={moneyExact}
              hint={tr('Per purchase')}
            />
            <StatCard
              label={tr('Paid conversion')}
              icon="spark"
              value={derived.conversion * 100}
              format={(n) => `${(n / 100).toFixed(2)}%`}
              hint={tr('Share of users with a purchase')}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 lg:grid-cols-[1.6fr_1fr]">
            <Panel title={tr('Revenue by day')} subtitle={tr('Hover over a bar to see the day')}>
              <BarChart
                label={tr('Revenue by day')}
                format={money}
                data={data.revenue.daily.map((d) => ({
                  label: shortDate(d.date),
                  value: d.cents,
                  detail: tr('{{v0}} purchases', { v0: formatNumber(d.purchases) }),
                }))}
              />
            </Panel>
            <Panel title={tr('Revenue mix')} subtitle={tr('By decoration type for the period')}>
              <Donut
                label={tr('Revenue share by category')}
                format={money}
                slices={data.revenue.byCategory.map((c, i) => ({
                  label: CATEGORY[c.category],
                  value: c.cents,
                  color: SERIES[i % SERIES.length]!,
                }))}
                center={
                  <span>
                    <span className="block text-lg font-semibold tabular-nums">
                      {money(data.revenue.periodCents)}
                    </span>
                    <span className="block text-[10px] text-faint">{tr('total')}</span>
                  </span>
                }
              />
            </Panel>
          </div>

          <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 lg:grid-cols-2">
            <Panel
              title={tr('User base growth')}
              subtitle={tr('Registered at the end of each day')}
            >
              {userChart && <LineChart label={tr('Total users by day')} {...userChart} />}
            </Panel>
            <Panel title={tr('Sign-ups by day')} subtitle={tr('New accounts')}>
              <BarChart
                label={tr('New sign-ups by day')}
                color={SERIES[2]}
                data={data.audience.signups.map((p) => ({
                  label: shortDate(p.date),
                  value: p.value,
                }))}
              />
            </Panel>
          </div>

          <Panel
            title={tr('Platform volume')}
            subtitle={tr('Total and growth over {{v0}} days vs the previous {{v1}} days', {
              v0: data.days,
              v1: data.days,
            })}
          >
            <div className="stagger grid grid-cols-2 gap-3 md:grid-cols-4">
              {data.totals.map((t) => (
                <div
                  key={t.key}
                  className="rounded-2xl border border-white/[0.05] bg-white/[0.02] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-2 text-xs text-muted">
                      {TOTALS[t.key].label}
                    </span>
                    <DeltaBadge value={delta(t.period, t.previous)} />
                  </div>
                  <p className="mt-2 text-2xl font-semibold tabular-nums">
                    <CountUp value={t.total} />
                  </p>
                  <p className="text-[11px] text-faint">
                    {tr('+{{v0}} this period', { v0: formatNumber(t.period) })}
                  </p>
                </div>
              ))}
            </div>
          </Panel>

          <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 lg:grid-cols-[1.6fr_1fr]">
            <Panel title={tr('Top items')} subtitle={tr('Best by revenue for the period')} flush>
              {data.revenue.topItems.length === 0 ? (
                <div className="p-5">
                  <EmptyState title={tr('No purchases in the period')} mood="sleep">
                    {tr('As soon as someone buys a decoration, the ranking will appear here.')}
                  </EmptyState>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead>
                      <tr className="text-left text-[11px] tracking-wide text-faint uppercase">
                        <th className="px-5 py-2.5 font-medium">#</th>
                        <th
                          className="py-2.5 font-medium"
                          aria-sort={
                            sort.key === 'name' ? (sort.desc ? 'descending' : 'ascending') : 'none'
                          }
                        >
                          <button
                            type="button"
                            className="uppercase hover:text-ink"
                            onClick={() =>
                              setSort((p) => ({
                                key: 'name',
                                desc: p.key === 'name' ? !p.desc : true,
                              }))
                            }
                          >
                            {tr('Item')}
                            {sort.key === 'name' ? (sort.desc ? ' ↓' : ' ↑') : ''}
                          </button>
                        </th>
                        <th className="py-2.5 font-medium">{tr('Category')}</th>
                        <th
                          className="py-2.5 text-right font-medium"
                          aria-sort={
                            sort.key === 'purchases'
                              ? sort.desc
                                ? 'descending'
                                : 'ascending'
                              : 'none'
                          }
                        >
                          <button
                            type="button"
                            className="uppercase hover:text-ink"
                            onClick={() =>
                              setSort((p) => ({
                                key: 'purchases',
                                desc: p.key === 'purchases' ? !p.desc : true,
                              }))
                            }
                          >
                            {tr('Purchases')}
                            {sort.key === 'purchases' ? (sort.desc ? ' ↓' : ' ↑') : ''}
                          </button>
                        </th>
                        <th
                          className="px-5 py-2.5 text-right font-medium"
                          aria-sort={
                            sort.key === 'cents' ? (sort.desc ? 'descending' : 'ascending') : 'none'
                          }
                        >
                          <button
                            type="button"
                            className="uppercase hover:text-ink"
                            onClick={() =>
                              setSort((p) => ({
                                key: 'cents',
                                desc: p.key === 'cents' ? !p.desc : true,
                              }))
                            }
                          >
                            {tr('Revenue')}
                            {sort.key === 'cents' ? (sort.desc ? ' ↓' : ' ↑') : ''}
                          </button>
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...data.revenue.topItems]
                        .sort((a, b) => {
                          const d =
                            sort.key === 'name'
                              ? a.name.localeCompare(b.name, 'ru')
                              : a[sort.key] - b[sort.key];
                          return sort.desc ? -d : d;
                        })
                        .map((item, i) => (
                          <tr
                            key={`${item.category}-${item.name}`}
                            className="border-t border-white/[0.05] hover:bg-white/[0.02]"
                          >
                            <td className="px-5 py-3 text-faint tabular-nums">{i + 1}</td>
                            <td className="py-3">
                              <span className="font-medium">{item.name}</span>
                              <span className="ml-2 text-[11px] text-faint">
                                {RARITY[item.rarity] ?? item.rarity}
                              </span>
                            </td>
                            <td className="py-3 text-muted">{CATEGORY[item.category]}</td>
                            <td className="py-3 text-right tabular-nums">
                              {formatNumber(item.purchases)}
                            </td>
                            <td className="px-5 py-3 text-right font-semibold tabular-nums">
                              {moneyExact(item.cents)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
            <Panel title={tr('Subscription')} subtitle={tr('Soon')}>
              <div className="flex flex-col items-center py-2 text-center">
                <Mascot mood="sleep" size={110} />
                <p className="mt-2 font-medium">{tr("Subscriptions haven't launched yet")}</p>
                <p className="mt-1 max-w-xs text-sm text-muted">
                  {tr(
                    'After launch, MRR, churn, active subscribers and retention cohorts will appear here.',
                  )}
                </p>
              </div>
            </Panel>
          </div>

          <p className="text-[11px] leading-relaxed text-faint">
            {tr(
              "Revenue is counted at the item's current price for each purchase, before payment processor fees and taxes. The annual run rate is the average revenue for the period multiplied by 365, not a forecast. Activity is based on each user's last visit.",
            )}
          </p>
        </div>
      )}
    </>
  );
}
