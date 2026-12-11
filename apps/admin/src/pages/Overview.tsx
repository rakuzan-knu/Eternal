import { useQuery } from '@tanstack/react-query';
import type { AdminOverviewView } from '@social-network/shared-contracts';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { api } from '@/lib/api';
import { featureTitle } from '@/lib/features';
import { formatNumber, formatRelative } from '@/lib/format';
import { Badge, Dot } from '@/ui/Badge';
import { LineChart, type ChartSeries } from '@/ui/LineChart';
import { PageHeader, Panel } from '@/ui/Page';
import { ErrorState, Skeleton } from '@/ui/States';

const RANGES = [7, 30, 90] as const;

const METRIC_LABEL: Record<string, string> = {
  'users.new': 'Новые пользователи',
  'users.active': 'Активные',
  'posts.new': 'Посты',
  'comments.new': 'Комментарии',
  'reels.new': 'Рилсы',
  'reports.new': 'Жалобы',
  'restrictions.new': 'Ограничения',
  'moderation.actions': 'Действия модерации',
};

const SERVICE_TONE = { up: 'ok', down: 'danger', paused: 'neutral', unknown: 'warn' } as const;
const SERVICE_LABEL = { up: 'работает', down: 'не отвечает', paused: 'на паузе', unknown: 'нет данных' };

function useChart(data: AdminOverviewView | undefined, metrics: Array<[string, string]>) {
  return useMemo(() => {
    const first = data?.series[metrics[0]![0]] ?? [];
    const dates = first.map((point) => point.date);
    const series: ChartSeries[] = metrics.map(([metric, color]) => {
      const byDate = new Map((data?.series[metric] ?? []).map((p) => [p.date, p.value]));
      return { label: METRIC_LABEL[metric] ?? metric, color, values: dates.map((d) => byDate.get(d) ?? 0) };
    });
    return { dates, series };
  }, [data, metrics]);
}

const GROWTH: Array<[string, string]> = [
  ['users.active', '#8b5cf6'],
  ['users.new', '#34d399'],
];
const CONTENT: Array<[string, string]> = [
  ['posts.new', '#8b5cf6'],
  ['comments.new', '#60a5fa'],
  ['reels.new', '#f472b6'],
];
const SAFETY: Array<[string, string]> = [
  ['reports.new', '#fbbf24'],
  ['moderation.actions', '#34d399'],
];

function QueueCard({ label, value, to, tone }: { label: string; value: number; to: string; tone: 'warn' | 'neutral' }) {
  return (
    <Link
      to={to}
      className="group flex flex-col gap-1 rounded-2xl border border-line bg-surface p-4 transition-colors hover:border-line-strong"
    >
      <span className="text-xs text-muted">{label}</span>
      <span className={`text-2xl font-semibold tabular-nums ${tone === 'warn' && value > 0 ? 'text-warn' : 'text-ink'}`}>
        {formatNumber(value)}
      </span>
    </Link>
  );
}

export default function Overview() {
  const [days, setDays] = useState<(typeof RANGES)[number]>(30);
  const query = useQuery({
    queryKey: ['overview', days],
    queryFn: ({ signal }) => api.get<AdminOverviewView>('/admin/overview', { days }, signal),
    refetchInterval: 60_000,
  });
  const data = query.data;
  const growth = useChart(data, GROWTH);
  const content = useChart(data, CONTENT);
  const safety = useChart(data, SAFETY);

  return (
    <>
      <PageHeader
        title="Обзор"
        description={data ? `Обновлено ${formatRelative(data.generatedAt)}` : 'Состояние сети за выбранный период.'}
        actions={
          <div role="group" aria-label="Период" className="flex rounded-xl border border-line p-0.5">
            {RANGES.map((range) => (
              <button
                key={range}
                type="button"
                aria-pressed={days === range}
                onClick={() => setDays(range)}
                className={`h-7 rounded-lg px-2.5 text-xs ${days === range ? 'bg-raised text-ink' : 'text-muted hover:text-ink'}`}
              >
                {range} дн.
              </button>
            ))}
          </div>
        }
      />
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.isPending && (
        <div className="grid gap-3 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-20" />
          ))}
          <Skeleton className="h-64 md:col-span-3" />
        </div>
      )}
      {data && (
        <div className="flex flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <QueueCard label="Жалобы в очереди" value={data.queue.pendingReports} to="/reports" tone="warn" />
            <QueueCard label="Активные ограничения" value={data.queue.activeRestrictions} to="/restrictions" tone="neutral" />
            <QueueCard label="Активные баны" value={data.queue.activeBans} to="/users?status=banned" tone="neutral" />
          </div>

          <Panel title="Сегодня">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
              {Object.entries(METRIC_LABEL).map(([metric, label]) => (
                <div key={metric}>
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{formatNumber(data.today[metric] ?? 0)}</dd>
                </div>
              ))}
            </dl>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Пользователи">
              <LineChart label="Активные и новые пользователи по дням" {...growth} />
            </Panel>
            <Panel title="Контент">
              <LineChart label="Посты, комментарии и рилсы по дням" {...content} />
            </Panel>
            <Panel title="Безопасность">
              <LineChart label="Жалобы и действия модерации по дням" {...safety} />
            </Panel>
            <Panel title="Сервисы">
              <ul className="flex flex-col divide-y divide-line">
                {data.services.map((service) => (
                  <li key={service.service} className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
                    <span className="flex items-center gap-2">
                      <Dot tone={SERVICE_TONE[service.status]} />
                      <span className="capitalize">{service.service}</span>
                    </span>
                    <span className="text-xs text-muted tabular-nums">
                      {SERVICE_LABEL[service.status]}
                      {service.latencyMs !== null && ` · ${service.latencyMs} мс`}
                    </span>
                  </li>
                ))}
              </ul>
              {data.disabledFeatures.length > 0 && (
                <div className="mt-4 border-t border-line pt-3">
                  <p className="mb-2 text-xs text-muted">Выключены</p>
                  <div className="flex flex-wrap gap-1.5">
                    {data.disabledFeatures.map((key) => (
                      <Link key={key} to="/features">
                        <Badge tone="warn">{featureTitle(key)}</Badge>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
