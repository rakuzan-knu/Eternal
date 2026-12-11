import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@common/prisma';
import type {
  BusinessMetricKey,
  BusinessOverviewView,
  BusinessTotal,
  DailyStatPoint,
  RevenueCategory,
} from '@common/contracts';

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfUtcDay(time: number): Date {
  const date = new Date(time);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function isoDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

interface Range {
  gte: Date;
  lt: Date;
}

/**
 * Every purchase across the cosmetics catalogue, priced at the item's current
 * list price. Purchases are immutable rows, so this is the gross revenue view
 * until a payments ledger exists.
 */
const PURCHASES = Prisma.sql`
  SELECT 'decorations'::text AS category, p.user_id, p.purchased_at, i.price_cents, i.name, i.rarity::text AS rarity
    FROM user_decorations p JOIN avatar_decorations i ON i.id = p.decoration_id
  UNION ALL
  SELECT 'nameplates', p.user_id, p.purchased_at, i.price_cents, i.name, i.rarity::text
    FROM user_nameplates p JOIN nameplates i ON i.id = p.nameplate_id
  UNION ALL
  SELECT 'effects', p.user_id, p.purchased_at, i.price_cents, i.name, i.rarity::text
    FROM user_profile_effects p JOIN profile_effects i ON i.id = p.profile_effect_id
  UNION ALL
  SELECT 'frames', p.user_id, p.purchased_at, i.price_cents, i.name, i.rarity::text
    FROM user_profile_frames p JOIN profile_frames i ON i.id = p.profile_frame_id
`;

@Injectable()
export class AdminBusinessService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(days: number): Promise<BusinessOverviewView> {
    const now = Date.now();
    const end = new Date(startOfUtcDay(now).getTime() + DAY_MS);
    const start = new Date(end.getTime() - days * DAY_MS);
    const previousStart = new Date(start.getTime() - days * DAY_MS);
    const period: Range = { gte: start, lt: end };
    const previous: Range = { gte: previousStart, lt: start };

    const [totals, audience, revenue] = await Promise.all([
      this.totals(period, previous),
      this.audience(now, start, end),
      this.revenue(start, end, previousStart),
    ]);
    return {
      generatedAt: new Date(now).toISOString(),
      days,
      totals,
      audience,
      revenue,
      subscriptions: null,
    };
  }

  private async totals(period: Range, previous: Range): Promise<BusinessTotal[]> {
    const p = this.prisma;
    const counters: Record<BusinessMetricKey, (where?: Range) => Promise<number>> = {
      users: (r) => p.user.count({ where: r ? { createdAt: r } : {} }),
      posts: (r) => p.post.count({ where: { deletedAt: null, ...(r ? { createdAt: r } : {}) } }),
      comments: (r) =>
        p.comment.count({ where: { deletedAt: null, ...(r ? { createdAt: r } : {}) } }),
      reels: (r) => p.reel.count({ where: { deletedAt: null, ...(r ? { createdAt: r } : {}) } }),
      stories: (r) => p.story.count({ where: r ? { createdAt: r } : {} }),
      messages: (r) =>
        p.message.count({ where: { deletedAt: null, ...(r ? { createdAt: r } : {}) } }),
      conversations: (r) => p.conversation.count({ where: r ? { createdAt: r } : {} }),
      communities: (r) => p.community.count({ where: r ? { createdAt: r } : {} }),
    };
    return Promise.all(
      (Object.keys(counters) as BusinessMetricKey[]).map(async (key) => {
        const count = counters[key];
        const [total, inPeriod, inPrevious] = await Promise.all([
          count(),
          count(period),
          count(previous),
        ]);
        return { key, total, period: inPeriod, previous: inPrevious };
      }),
    );
  }

  private async audience(
    now: number,
    start: Date,
    end: Date,
  ): Promise<BusinessOverviewView['audience']> {
    const since = (ms: number) => ({ lastSeenAt: { gte: new Date(now - ms) } });
    const [dau, wau, mau, before, rows] = await Promise.all([
      this.prisma.user.count({ where: since(DAY_MS) }),
      this.prisma.user.count({ where: since(7 * DAY_MS) }),
      this.prisma.user.count({ where: since(30 * DAY_MS) }),
      this.prisma.user.count({ where: { createdAt: { lt: start } } }),
      this.prisma.$queryRaw<Array<{ day: Date; n: bigint }>>(Prisma.sql`
        SELECT date_trunc('day', "createdAt" AT TIME ZONE 'UTC') AS day, count(*) AS n
          FROM "User"
         WHERE "createdAt" >= ${start} AND "createdAt" < ${end}
         GROUP BY 1`),
    ]);
    const byDay = new Map(rows.map((row) => [isoDay(row.day), Number(row.n)]));
    const signups: DailyStatPoint[] = [];
    const cumulative: DailyStatPoint[] = [];
    let running = before;
    for (let t = start.getTime(); t < end.getTime(); t += DAY_MS) {
      const date = isoDay(new Date(t));
      const value = byDay.get(date) ?? 0;
      running += value;
      signups.push({ date, value });
      cumulative.push({ date, value: running });
    }
    return { dau, wau, mau, signups, cumulative };
  }

  private async revenue(
    start: Date,
    end: Date,
    previousStart: Date,
  ): Promise<BusinessOverviewView['revenue']> {
    const [summary, categories, daily, top] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{
          lifetime: bigint | null;
          period: bigint | null;
          previous: bigint | null;
          purchases: bigint;
          paying: bigint;
          lifetime_paying: bigint;
        }>
      >(Prisma.sql`
        WITH purchases AS (${PURCHASES})
        SELECT sum(price_cents) AS lifetime,
               sum(price_cents) FILTER (WHERE purchased_at >= ${start} AND purchased_at < ${end}) AS period,
               sum(price_cents) FILTER (WHERE purchased_at >= ${previousStart} AND purchased_at < ${start}) AS previous,
               count(*) FILTER (WHERE purchased_at >= ${start} AND purchased_at < ${end}) AS purchases,
               count(DISTINCT user_id) FILTER (WHERE purchased_at >= ${start} AND purchased_at < ${end}) AS paying,
               count(DISTINCT user_id) AS lifetime_paying
          FROM purchases`),
      this.prisma.$queryRaw<Array<{ category: RevenueCategory; cents: bigint; n: bigint }>>(
        Prisma.sql`
        WITH purchases AS (${PURCHASES})
        SELECT category, sum(price_cents) AS cents, count(*) AS n
          FROM purchases
         WHERE purchased_at >= ${start} AND purchased_at < ${end}
         GROUP BY category`,
      ),
      this.prisma.$queryRaw<Array<{ day: Date; cents: bigint; n: bigint }>>(Prisma.sql`
        WITH purchases AS (${PURCHASES})
        SELECT date_trunc('day', purchased_at AT TIME ZONE 'UTC') AS day, sum(price_cents) AS cents, count(*) AS n
          FROM purchases
         WHERE purchased_at >= ${start} AND purchased_at < ${end}
         GROUP BY 1`),
      this.prisma.$queryRaw<
        Array<{ category: RevenueCategory; name: string; rarity: string; n: bigint; cents: bigint }>
      >(Prisma.sql`
        WITH purchases AS (${PURCHASES})
        SELECT category, name, rarity, count(*) AS n, sum(price_cents) AS cents
          FROM purchases
         WHERE purchased_at >= ${start} AND purchased_at < ${end}
         GROUP BY category, name, rarity
         ORDER BY cents DESC, n DESC
         LIMIT 8`),
    ]);
    const row = summary[0];
    const byCategory = new Map(categories.map((c) => [c.category, c]));
    const byDay = new Map(daily.map((d) => [isoDay(d.day), d]));
    const days: BusinessOverviewView['revenue']['daily'] = [];
    for (let t = start.getTime(); t < end.getTime(); t += DAY_MS) {
      const date = isoDay(new Date(t));
      const hit = byDay.get(date);
      days.push({ date, cents: Number(hit?.cents ?? 0), purchases: Number(hit?.n ?? 0) });
    }
    return {
      currency: 'USD',
      lifetimeCents: Number(row?.lifetime ?? 0),
      periodCents: Number(row?.period ?? 0),
      previousCents: Number(row?.previous ?? 0),
      purchases: Number(row?.purchases ?? 0),
      payingUsers: Number(row?.paying ?? 0),
      lifetimePayingUsers: Number(row?.lifetime_paying ?? 0),
      byCategory: (['decorations', 'nameplates', 'effects', 'frames'] as const).map((category) => ({
        category,
        cents: Number(byCategory.get(category)?.cents ?? 0),
        purchases: Number(byCategory.get(category)?.n ?? 0),
      })),
      daily: days,
      topItems: top.map((item) => ({
        category: item.category,
        name: item.name,
        rarity: item.rarity,
        purchases: Number(item.n),
        cents: Number(item.cents),
      })),
    };
  }
}
