import { useQuery } from '@tanstack/react-query';
import type { AdminOverviewView } from '@social-network/shared-contracts';
import { useMemo, useState } from 'react';
import { Link } from 'react-router';
import { api } from '@/lib/api';
import { featureTitle } from '@/lib/features';
import { formatNumber, formatRelative } from '@/lib/format';
import { useSession } from '@/lib/session';
import { Badge } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { SERIES, StatCard } from '@/ui/Charts';
import { Icon, type IconName } from '@/ui/Icon';
import { LineChart, type ChartSeries } from '@/ui/LineChart';
import { PageHeader, Panel, Segmented } from '@/ui/Page';
import { ErrorState, Skeleton } from '@/ui/States';

const ALL_TIME = 3650;
const RANGES = [
  { value: 1, label: '24 ч' },
  { value: 7, label: '7 дн.' },
  { value: 30, label: '30 дн.' },
  { value: 90, label: '90 дн.' },
  { value: 365, label: 'Год' },
  { value: ALL_TIME, label: 'Всё время' },
] as const;
const PERIOD_TITLE: Record<number, string> = {
  1: 'За 24 часа',
  7: 'За 7 дней',
  30: 'За 30 дней',
  90: 'За 90 дней',
  365: 'За год',
  [ALL_TIME]: 'За всё время',
};
const COMPARE_TO: Record<number, string> = {
  1: 'к предыдущим 24 часам',
  7: 'к предыдущим 7 дням',
  30: 'к предыдущим 30 дням',
  90: 'к предыдущим 90 дням',
  365: 'к прошлому году',
};
/** Colors that carry meaning: green = good direction, red = bad, gray = no change. */
const TONE = { good: '#34d399', bad: '#f87171', flat: '#8b8b99' } as const;

const METRICS: Array<{ key: string; label: string; icon: IconName; invert?: boolean }> = [
  { key: 'users.active', label: 'Активные', icon: 'users' },
  { key: 'users.new', label: 'Новые пользователи', icon: 'spark' },
  { key: 'posts.new', label: 'Посты', icon: 'image' },
  { key: 'comments.new', label: 'Комментарии', icon: 'message' },
  { key: 'reels.new', label: 'Рилсы', icon: 'film' },
  { key: 'reports.new', label: 'Жалобы', icon: 'reports', invert: true },
  { key: 'restrictions.new', label: 'Ограничения', icon: 'restrictions', invert: true },
  { key: 'moderation.actions', label: 'Действия модерации', icon: 'audit' },
];
const LABEL = Object.fromEntries(METRICS.map((m) => [m.key, m.label]));

const SERVICE_STYLE = {
  up: {
    text: 'работает',
    cls: 'text-emerald-300',
    dot: 'bg-emerald-400 text-emerald-400 live-dot',
  },
  down: { text: 'не отвечает', cls: 'text-red-300', dot: 'bg-red-400' },
  paused: { text: 'на паузе', cls: 'text-muted', dot: 'bg-faint' },
  unknown: { text: 'нет данных', cls: 'text-amber-200', dot: 'bg-amber-400' },
} as const;
const SERVICE_NAME: Record<string, string> = {
  core: 'Ядро и API',
  messenger: 'Мессенджер',
  reels: 'Рилсы',
  music: 'Музыка',
};

function useChart(data: AdminOverviewView | undefined, metrics: string[]) {
  return useMemo(() => {
    const first = data?.series[metrics[0]!] ?? [];
    const dates = first.map((point) => point.date);
    const series: ChartSeries[] = metrics.map((metric, index) => {
      const byDate = new Map((data?.series[metric] ?? []).map((p) => [p.date, p.value]));
      return {
        label: LABEL[metric] ?? metric,
        color: SERIES[index]!,
        values: dates.map((d) => byDate.get(d) ?? 0),
      };
    });
    return { dates, series };
  }, [data, metrics]);
}

const GROWTH = ['users.active', 'users.new'];
const CONTENT = ['posts.new', 'comments.new', 'reels.new'];
const SAFETY = ['reports.new', 'moderation.actions'];

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 5) return 'Доброй ночи';
  if (hour < 12) return 'Доброе утро';
  if (hour < 18) return 'Добрый день';
  return 'Добрый вечер';
}

function QueueCard({
  label,
  value,
  to,
  icon: _icon,
  urgent,
  hint,
}: {
  label: string;
  value: number;
  to: string;
  icon: IconName;
  urgent?: boolean;
  hint: string;
}) {
  const hot = urgent && value > 0;
  return (
    <Link
      to={to}
      className={`card card-interactive group flex items-center gap-4 p-5 ${hot ? 'border-amber-400/40' : ''}`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] text-muted">{label}</span>
        <span
          className={`mt-1 block text-[34px] leading-none font-semibold tracking-[-0.03em] tabular-nums ${hot ? 'text-amber-300' : 'text-ink'}`}
        >
          {formatNumber(value)}
        </span>
        <span className="mt-1.5 block text-xs text-faint">{hint}</span>
      </span>
      <Icon
        name="chevron"
        size={16}
        className="text-faint transition-transform group-hover:translate-x-1"
      />
    </Link>
  );
}

export default function Overview() {
  const { user } = useSession();
  const [days, setDays] = useState<number>(30);
  // Fetch twice the window so each card can compare with the previous equal period.
  const fetchDays = days === ALL_TIME ? ALL_TIME : Math.max(2, days * 2);
  const query = useQuery({
    queryKey: ['overview', fetchDays, days],
    queryFn: ({ signal }) =>
      api.get<AdminOverviewView>(
        '/admin/overview',
        days === ALL_TIME ? { days: fetchDays } : { days: fetchDays, window: days },
        signal,
      ),
    refetchInterval: 60_000,
  });
  const data = query.data;
  const view = useMemo(() => trimSeries(data, days), [data, days]);
  const growth = useChart(view, GROWTH);
  const content = useChart(view, CONTENT);
  const safety = useChart(view, SAFETY);

  return (
    <>
      <PageHeader
        title={`${greeting()}, ${user?.displayName ?? user?.username ?? ''}`}
        description={
          data
            ? `Обновлено ${formatRelative(data.generatedAt)}. Обновляется каждую минуту.`
            : 'Состояние сети за выбранный период.'
        }
        actions={
          <>
            <Segmented label="Период" value={days} options={RANGES} onChange={setDays} />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void query.refetch()}
              busy={query.isFetching}
              aria-label="Обновить"
            >
              {!query.isFetching && <Icon name="refresh" size={14} />}
            </Button>
          </>
        }
      />
      {query.isError && <ErrorState error={query.error} onRetry={() => void query.refetch()} />}
      {query.isPending && (
        <div className="grid gap-3 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24" />
          ))}
          <Skeleton className="h-72 md:col-span-3" />
        </div>
      )}
      {data && (
        <div className="flex flex-col gap-5">
          <div className="stagger grid gap-3 md:grid-cols-3">
            <QueueCard
              label="Жалобы в очереди"
              value={data.queue.pendingReports}
              to="/reports"
              icon="reports"
              urgent
              hint="Ожидают решения"
            />
            <QueueCard
              label="Активные ограничения"
              value={data.queue.activeRestrictions}
              to="/restrictions"
              icon="restrictions"
              hint="Запреты на действия"
            />
            <QueueCard
              label="Активные баны"
              value={data.queue.activeBans}
              to="/users?status=banned"
              icon="security"
              hint="Временные и бессрочные"
            />
          </div>

          <div>
            <h2 className="mb-3 flex items-baseline gap-2 text-[17px] font-semibold tracking-tight text-ink">
              {PERIOD_TITLE[days]}
              <span className="text-xs font-normal text-faint">
                {days === ALL_TIME
                  ? 'всё с начала учёта'
                  : `итог за период до текущей минуты, изменение ${COMPARE_TO[days]}`}
              </span>
            </h2>
            <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
              {METRICS.map((metric) => {
                const card = periodCard(data, metric.key, days);
                const change =
                  card.previous === undefined || card.previous === 0
                    ? 0
                    : (card.value - card.previous) / card.previous;
                const better = metric.invert ? change < -0.005 : change > 0.005;
                const worse = metric.invert ? change > 0.005 : change < -0.005;
                const neutral = metric.key === 'moderation.actions';
                return (
                  <StatCard
                    key={metric.key}
                    label={metric.key === 'users.active' ? 'Активные пользователи' : metric.label}
                    icon={metric.icon}
                    value={card.value}
                    previous={card.previous}
                    invert={metric.invert}
                    trend={card.trend}
                    color={
                      neutral || (!better && !worse) ? TONE.flat : better ? TONE.good : TONE.bad
                    }
                  />
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 [&>*]:min-w-0 lg:grid-cols-2">
            <Panel title="Пользователи" subtitle="Активные и новые по дням">
              <LineChart label="Активные и новые пользователи по дням" {...growth} />
            </Panel>
            <Panel title="Контент" subtitle="Посты, комментарии и рилсы по дням">
              <LineChart label="Посты, комментарии и рилсы по дням" {...content} />
            </Panel>
            <Panel title="Безопасность" subtitle="Жалобы против действий модерации">
              <LineChart label="Жалобы и действия модерации по дням" {...safety} />
            </Panel>
            <Panel title="Сервисы" subtitle="Состояние четырёх ролей бэкенда">
              <ul className="flex flex-col gap-2">
                {data.services.map((service) => {
                  const style = SERVICE_STYLE[service.status];
                  return (
                    <li
                      key={service.service}
                      className="flex items-center justify-between rounded-xl border border-white/[0.05] bg-white/[0.02] px-3.5 py-2.5"
                    >
                      <span className="flex items-center gap-2.5">
                        <span className={`h-2 w-2 rounded-full ${style.dot}`} />
                        <span className="font-medium">
                          {SERVICE_NAME[service.service] ?? service.service}
                        </span>
                        <span className="font-mono text-[11px] text-faint">{service.service}</span>
                      </span>
                      <span className={`text-xs tabular-nums ${style.cls}`}>
                        {style.text}
                        {service.latencyMs !== null && ` · ${service.latencyMs} мс`}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-2 flex items-center justify-between text-xs text-muted">
                  Выключенные функции
                  <Link to="/features" className="text-violet-300 hover:text-violet-200">
                    Все рубильники
                  </Link>
                </p>
                {data.disabledFeatures.length === 0 ? (
                  <p className="flex items-center gap-1.5 text-xs text-emerald-300">
                    <Icon name="check" size={13} /> Всё включено
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {data.disabledFeatures.map((key) => (
                      <Link key={key} to="/features">
                        <Badge tone="warn">{featureTitle(key)}</Badge>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}

type Overview = NonNullable<ReturnType<typeof useQuery<AdminOverviewView>>['data']>;

/** Keeps only the selected window of each daily series (we fetch twice as much for comparison). */
function trimSeries(
  data: AdminOverviewView | undefined,
  days: number,
): AdminOverviewView | undefined {
  if (!data || days === ALL_TIME) return data;
  const series = Object.fromEntries(
    Object.entries(data.series).map(([key, points]) => [key, points.slice(-Math.max(days, 2))]),
  );
  return { ...data, series };
}

/** Value for a card: today's live count, the period sum, or the average for daily-active users. */
function periodCard(data: Overview, key: string, days: number) {
  const points = data.series[key] ?? [];
  const exact = data.window?.days === days ? data.window.metrics[key] : undefined;
  if (exact) {
    // Exact rolling totals from the server; the sparkline still shows the daily shape.
    const daily = points.map((p) => p.value);
    if (daily.length) daily[daily.length - 1] = data.today[key] ?? daily.at(-1) ?? 0;
    return {
      value: exact.value,
      previous: exact.previous ?? undefined,
      trend: days === 1 ? daily.slice(-30) : daily.slice(-days),
    };
  }
  const today = data.today[key] ?? 0;
  const values = points.map((p) => p.value);
  if (values.length) values[values.length - 1] = today;
  const average = key === 'users.active';
  const agg = (list: number[]) => {
    const sum = list.reduce((a, b) => a + b, 0);
    return average ? Math.round(sum / Math.max(1, list.length)) : sum;
  };
  if (days === 1) {
    return {
      value: today,
      previous: values.length > 1 ? values.at(-2) : undefined,
      trend: values.slice(-30),
    };
  }
  if (days === ALL_TIME) return { value: agg(values), previous: undefined, trend: values };
  const current = values.slice(-days);
  const before = values.slice(-days * 2, -days);
  return {
    value: agg(current),
    previous: before.length === days ? agg(before) : undefined,
    trend: current,
  };
}
