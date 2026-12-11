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
import { Mascot } from '@/ui/Mascot';
import { PageHeader, Panel, Segmented } from '@/ui/Page';
import { ErrorState, Skeleton } from '@/ui/States';

const RANGES = [
  { value: 7, label: '7 дн.' },
  { value: 30, label: '30 дн.' },
  { value: 90, label: '90 дн.' },
] as const;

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
  up: { text: 'работает', cls: 'text-emerald-300', dot: 'bg-emerald-400 text-emerald-400 live-dot' },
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
      return { label: LABEL[metric] ?? metric, color: SERIES[index]!, values: dates.map((d) => byDate.get(d) ?? 0) };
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
  icon,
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
      className={`card card-interactive group flex items-center gap-4 p-4 ${hot ? 'border-amber-400/30' : ''}`}
    >
      <span
        className={`grid h-11 w-11 place-items-center rounded-2xl ${
          hot ? 'bg-amber-400/15 text-amber-300' : 'bg-white/[0.04] text-violet-200'
        }`}
      >
        <Icon name={icon} size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted">{label}</span>
        <span className={`block text-2xl font-semibold tabular-nums ${hot ? 'text-amber-200' : 'text-ink'}`}>
          {formatNumber(value)}
        </span>
        <span className="block text-[11px] text-faint">{hint}</span>
      </span>
      <Icon name="chevron" size={16} className="text-faint transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

export default function Overview() {
  const { user } = useSession();
  const [days, setDays] = useState<number>(30);
  const query = useQuery({
    queryKey: ['overview', days],
    queryFn: ({ signal }) => api.get<AdminOverviewView>('/admin/overview', { days }, signal),
    refetchInterval: 60_000,
  });
  const data = query.data;
  const growth = useChart(data, GROWTH);
  const content = useChart(data, CONTENT);
  const safety = useChart(data, SAFETY);
  const calm = data && data.queue.pendingReports === 0;

  return (
    <>
      <PageHeader
        eyebrow={greeting()}
        icon="overview"
        title={user?.displayName ?? user?.username ?? 'Обзор'}
        description={
          data ? (
            <span className="flex items-center gap-2">
              <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400 text-emerald-400" />
              Данные обновлены {formatRelative(data.generatedAt)}, автообновление каждую минуту
            </span>
          ) : (
            'Состояние сети за выбранный период.'
          )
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
          <div className="card relative flex items-center gap-5 overflow-hidden p-5">
            <div className="pointer-events-none absolute -top-20 -left-10 h-48 w-72 rounded-full bg-violet-600/20 blur-3xl" />
            <Mascot mood={calm ? 'happy' : 'watch'} size={84} />
            <div className="relative min-w-0 flex-1">
              <p className="font-medium text-ink">
                {calm ? 'Очередь пуста, всё спокойно.' : `В очереди ${formatNumber(data.queue.pendingReports)} жалоб.`}
              </p>
              <p className="mt-0.5 text-sm text-muted">
                {calm
                  ? 'Вечик на посту. Загляните в аналитику или проверьте рубильники.'
                  : 'Начните со старых: они дольше всего ждут решения.'}
              </p>
            </div>
            {!calm && (
              <Link to="/reports" className="relative">
                <Button variant="primary">Разобрать очередь</Button>
              </Link>
            )}
          </div>

          <div className="stagger grid gap-3 md:grid-cols-3">
            <QueueCard label="Жалобы в очереди" value={data.queue.pendingReports} to="/reports" icon="reports" urgent hint="Ожидают решения" />
            <QueueCard label="Активные ограничения" value={data.queue.activeRestrictions} to="/restrictions" icon="restrictions" hint="Запреты на действия" />
            <QueueCard label="Активные баны" value={data.queue.activeBans} to="/users?status=banned" icon="security" hint="Временные и бессрочные" />
          </div>

          <div>
            <h2 className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-muted">
              Сегодня
              <span className="text-xs font-normal text-faint">по UTC, рядом изменение ко вчера</span>
            </h2>
            <div className="stagger grid grid-cols-2 gap-3 lg:grid-cols-4">
              {METRICS.map((metric, index) => {
                const points = data.series[metric.key] ?? [];
                const yesterday = points.length > 1 ? points[points.length - 2]!.value : undefined;
                return (
                  <StatCard
                    key={metric.key}
                    label={metric.label}
                    icon={metric.icon}
                    value={data.today[metric.key] ?? 0}
                    previous={yesterday}
                    invert={metric.invert}
                    trend={points.map((p) => p.value)}
                    color={SERIES[index % SERIES.length]}
                  />
                );
              })}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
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
                        <span className="font-medium">{SERVICE_NAME[service.service] ?? service.service}</span>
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
