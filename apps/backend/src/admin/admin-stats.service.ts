import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { captureMessage } from '@sentry/nestjs';
import { FEATURES } from '@social-network/shared-features';
import type { AdminOverviewView, DailyStatPoint } from '@common/contracts';
import { runsBackground } from '../config/service-role';
import { RestrictionsService } from '../access/restrictions.service';
import { FeatureSwitchesService } from '../feature-flags/feature-switches.service';
import {
  AdminInsightsRepository,
  STAT_METRICS,
  type StatMetric,
} from './admin-insights.repository';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

function startOfUtcDay(time: number): Date {
  const date = new Date(time);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

@Injectable()
export class AdminStatsService {
  private readonly logger = new Logger(AdminStatsService.name);
  private running = false;

  constructor(
    private readonly repository: AdminInsightsRepository,
    private readonly restrictions: RestrictionsService,
    private readonly switches: FeatureSwitchesService,
    private readonly config: ConfigService,
  ) {}

  @Cron('0 5 * * * *')
  async rollup(): Promise<void> {
    if (!runsBackground('core') || this.running) return;
    this.running = true;
    try {
      const now = Date.now();
      const today = startOfUtcDay(now);
      const yesterday = new Date(today.getTime() - DAY_MS);
      for (const day of [yesterday, today]) {
        const end = new Date(day.getTime() + DAY_MS);
        for (const metric of STAT_METRICS) {
          await this.repository.upsertStat(
            day,
            metric,
            await this.repository.countForDay(metric, day, end),
          );
        }
      }
      await this.checkModerationSpike(now);
    } catch (error) {
      this.logger.error(
        `Stats rollup failed: ${error instanceof Error ? error.message : 'unknown'}`,
      );
    } finally {
      this.running = false;
    }
  }

  async series(days: number): Promise<Record<StatMetric, DailyStatPoint[]>> {
    const from = startOfUtcDay(Date.now() - (days - 1) * DAY_MS);
    const rows = await this.repository.listStats(from);
    const result = Object.fromEntries(
      STAT_METRICS.map((metric) => [metric, [] as DailyStatPoint[]]),
    ) as Record<StatMetric, DailyStatPoint[]>;
    for (const row of rows) {
      const bucket = result[row.metric as StatMetric];
      if (!bucket) continue;
      bucket.push({ date: row.date.toISOString().slice(0, 10), value: Number(row.value) });
    }
    return result;
  }

  async overview(days: number, windowDays?: number): Promise<AdminOverviewView> {
    const now = Date.now();
    const today = startOfUtcDay(now);
    const tomorrow = new Date(today.getTime() + DAY_MS);
    const [series, queue, activeRestrictions, todayCounts, window] = await Promise.all([
      this.series(days),
      this.repository.queueCounts(new Date(now)),
      this.restrictions.countActive(),
      Promise.all(
        STAT_METRICS.map(
          async (metric) =>
            [metric, await this.repository.countForDay(metric, today, tomorrow)] as const,
        ),
      ),
      windowDays ? this.rollingWindow(now, windowDays) : Promise.resolve(undefined),
    ]);
    const snapshot = this.switches.snapshot();
    const disabled = FEATURES.filter((feature) => !this.switches.isEnabled(feature.key)).map(
      (feature) => feature.key,
    );
    const services = ['core', 'messenger', 'reels', 'music'].map((service) => {
      const roots = FEATURES.filter(
        (feature) => feature.service === service && feature.parent === null,
      );
      const paused =
        roots.length > 0 && roots.every((feature) => snapshot.switches[feature.key] === false);
      return {
        service,
        status: paused
          ? ('paused' as const)
          : service === 'core'
            ? ('up' as const)
            : ('unknown' as const),
        latencyMs: null,
      };
    });
    return {
      generatedAt: new Date(now).toISOString(),
      today: Object.fromEntries(todayCounts),
      series,
      queue: { ...queue, activeRestrictions },
      services,
      disabledFeatures: disabled,
      ...(window ? { window } : {}),
    };
  }

  /**
   * Exact totals for the last N days counted up to this moment. Active users are
   * unique people seen in the window; there is no fair previous value for them because
   * only the latest visit is stored.
   */
  private async rollingWindow(
    now: number,
    windowDays: number,
  ): Promise<NonNullable<AdminOverviewView['window']>> {
    const span = windowDays * DAY_MS;
    const end = new Date(now);
    const start = new Date(now - span);
    const before = new Date(now - span * 2);
    const entries = await Promise.all(
      STAT_METRICS.map(async (metric) => {
        const [value, previous] = await Promise.all([
          this.repository.countForDay(metric, start, end),
          metric === 'users.active'
            ? Promise.resolve(null)
            : this.repository.countForDay(metric, before, start),
        ]);
        return [metric, { value, previous }] as const;
      }),
    );
    return { days: windowDays, metrics: Object.fromEntries(entries) };
  }

  private async checkModerationSpike(now: number): Promise<void> {
    const threshold = Number(this.config.get<string>('ADMIN_ALERT_ACTIONS_PER_HOUR', '200'));
    if (!Number.isFinite(threshold) || threshold <= 0) return;
    const count = await this.repository.countForDay(
      'moderation.actions',
      new Date(now - HOUR_MS),
      new Date(now),
    );
    if (count < threshold) return;
    this.logger.warn(`Moderation spike: ${count} staff actions in the last hour`);
    captureMessage('Moderation activity spike', {
      level: 'warning',
      extra: { count, threshold },
    });
  }
}
