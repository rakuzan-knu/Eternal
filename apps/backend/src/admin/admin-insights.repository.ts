import { Injectable } from '@nestjs/common';
import type { Announcement, DailyStat, Prisma } from '@prisma/client';
import { PrismaService } from '@common/prisma';
import { AuditRepository, type AuditEntry } from '../access/audit.repository';

export const STAT_METRICS = [
  'users.new',
  'users.active',
  'posts.new',
  'comments.new',
  'reels.new',
  'reports.new',
  'restrictions.new',
  'moderation.actions',
] as const;
export type StatMetric = (typeof STAT_METRICS)[number];

export interface AnnouncementInput {
  kind: 'BANNER' | 'MAINTENANCE';
  tone: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  body: string;
  isActive: boolean;
  startsAt: Date | null;
  endsAt: Date | null;
}

@Injectable()
export class AdminInsightsRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditRepository,
  ) {}

  async countForDay(metric: StatMetric, from: Date, to: Date): Promise<number> {
    const range = { gte: from, lt: to };
    switch (metric) {
      case 'users.new':
        return this.prisma.user.count({ where: { createdAt: range } });
      case 'users.active':
        return this.prisma.user.count({ where: { lastSeenAt: range } });
      case 'posts.new':
        return this.prisma.post.count({ where: { createdAt: range } });
      case 'comments.new':
        return this.prisma.comment.count({ where: { createdAt: range } });
      case 'reels.new':
        return this.prisma.reel.count({ where: { createdAt: range } });
      case 'reports.new':
        return this.prisma.report.count({ where: { createdAt: range } });
      case 'restrictions.new':
        return this.prisma.userRestriction.count({ where: { createdAt: range } });
      case 'moderation.actions':
        return this.prisma.auditLog.count({ where: { createdAt: range, actorId: { not: null } } });
    }
  }

  async upsertStat(date: Date, metric: StatMetric, value: number): Promise<void> {
    await this.prisma.dailyStat.upsert({
      where: { date_metric: { date, metric } },
      create: { date, metric, value: BigInt(value) },
      update: { value: BigInt(value) },
    });
  }

  listStats(from: Date): Promise<DailyStat[]> {
    return this.prisma.dailyStat.findMany({
      where: { date: { gte: from } },
      orderBy: [{ metric: 'asc' }, { date: 'asc' }],
    });
  }

  async queueCounts(now: Date): Promise<{ pendingReports: number; activeBans: number }> {
    const [pendingReports, activeBans] = await Promise.all([
      this.prisma.report.count({ where: { status: { in: ['PENDING', 'REVIEWED'] } } }),
      this.prisma.user.count({
        where: { isBanned: true, OR: [{ bannedUntil: null }, { bannedUntil: { gt: now } }] },
      }),
    ]);
    return { pendingReports, activeBans };
  }

  listAnnouncements(): Promise<Announcement[]> {
    return this.prisma.announcement.findMany({ orderBy: { createdAt: 'desc' }, take: 100 });
  }

  findActiveAnnouncements(now: Date): Promise<Announcement[]> {
    return this.prisma.announcement.findMany({
      where: {
        isActive: true,
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 5,
    });
  }

  findAnnouncement(id: string): Promise<Announcement | null> {
    return this.prisma.announcement.findUnique({ where: { id } });
  }

  createAnnouncement(
    input: AnnouncementInput,
    actorId: string,
    audit: AuditEntry,
  ): Promise<Announcement> {
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.announcement.create({ data: { ...input, createdById: actorId } });
      await this.audit.insert(tx, { ...audit, targetId: row.id, after: toAuditJson(row) });
      return row;
    });
  }

  updateAnnouncement(
    id: string,
    input: AnnouncementInput,
    audit: AuditEntry,
  ): Promise<Announcement | null> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.announcement.findUnique({ where: { id } });
      if (!before) return null;
      const row = await tx.announcement.update({ where: { id }, data: input });
      await this.audit.insert(tx, {
        ...audit,
        targetId: id,
        before: toAuditJson(before),
        after: toAuditJson(row),
      });
      return row;
    });
  }

  deleteAnnouncement(id: string, audit: AuditEntry): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.announcement.findUnique({ where: { id } });
      if (!before) return false;
      await tx.announcement.delete({ where: { id } });
      await this.audit.insert(tx, { ...audit, targetId: id, before: toAuditJson(before) });
      return true;
    });
  }
}

function toAuditJson(row: Announcement): Prisma.InputJsonValue {
  return {
    kind: row.kind,
    tone: row.tone,
    title: row.title,
    isActive: row.isActive,
    startsAt: row.startsAt?.toISOString() ?? null,
    endsAt: row.endsAt?.toISOString() ?? null,
  };
}
