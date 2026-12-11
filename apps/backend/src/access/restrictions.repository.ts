import { Injectable } from '@nestjs/common';
import type { Prisma, RestrictionType, UserRestriction } from '@prisma/client';
import { PrismaService } from '@common/prisma';
import { AuditRepository, type AuditEntry } from './audit.repository';

export type RestrictionWithUser = UserRestriction & {
  user: { id: string; username: string; displayName: string | null; avatar: string | null };
};

const userSelect = {
  select: { id: true, username: true, displayName: true, avatar: true },
} as const;

function activeWhere(now: Date): Prisma.UserRestrictionWhereInput {
  return { revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] };
}

@Injectable()
export class RestrictionsRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditRepository,
  ) {}

  findActive(userId: string, now: Date): Promise<UserRestriction[]> {
    return this.prisma.userRestriction.findMany({
      where: { userId, ...activeWhere(now) },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  findById(id: string): Promise<UserRestriction | null> {
    return this.prisma.userRestriction.findUnique({ where: { id } });
  }

  async list(
    filter: { userId?: string | undefined; type?: RestrictionType | undefined; active: boolean },
    page: { cursor?: { createdAt: Date; id: string } | undefined; limit: number },
    now: Date,
  ): Promise<RestrictionWithUser[]> {
    const conditions: Prisma.UserRestrictionWhereInput[] = [];
    if (filter.userId) conditions.push({ userId: filter.userId });
    if (filter.type) conditions.push({ type: filter.type });
    if (filter.active) conditions.push(activeWhere(now));
    if (page.cursor) {
      conditions.push({
        OR: [
          { createdAt: { lt: page.cursor.createdAt } },
          { createdAt: page.cursor.createdAt, id: { lt: page.cursor.id } },
        ],
      });
    }
    return this.prisma.userRestriction.findMany({
      where: conditions.length > 0 ? { AND: conditions } : {},
      include: { user: userSelect },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page.limit + 1,
    });
  }

  countActive(now: Date): Promise<number> {
    return this.prisma.userRestriction.count({ where: activeWhere(now) });
  }

  countActiveFor(userIds: string[], now: Date): Promise<Map<string, number>> {
    if (userIds.length === 0) return Promise.resolve(new Map());
    return this.prisma.userRestriction
      .groupBy({
        by: ['userId'],
        where: { userId: { in: userIds }, ...activeWhere(now) },
        _count: { _all: true },
      })
      .then((rows) => new Map(rows.map((row) => [row.userId, row._count._all])));
  }

  async create(
    input: {
      userId: string;
      type: RestrictionType;
      reason: string;
      createdById: string;
      expiresAt: Date | null;
    },
    audit: AuditEntry,
  ): Promise<UserRestriction> {
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const superseded = await tx.userRestriction.findMany({
        where: { userId: input.userId, type: input.type, ...activeWhere(now) },
      });
      if (superseded.length > 0) {
        await tx.userRestriction.updateMany({
          where: { id: { in: superseded.map((row) => row.id) } },
          data: { revokedAt: now, revokedById: input.createdById, revokeReason: 'superseded' },
        });
      }
      const created = await tx.userRestriction.create({ data: input });
      await this.audit.insert(tx, {
        ...audit,
        targetId: input.userId,
        before:
          superseded.length > 0
            ? superseded.map((row) => ({
                id: row.id,
                expiresAt: row.expiresAt?.toISOString() ?? null,
              }))
            : null,
        after: {
          id: created.id,
          type: created.type,
          expiresAt: created.expiresAt?.toISOString() ?? null,
        },
      });
      return created;
    });
  }

  async revoke(
    id: string,
    input: { revokedById: string; reason: string },
    audit: AuditEntry,
  ): Promise<UserRestriction | null> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.userRestriction.findUnique({ where: { id } });
      if (!existing || existing.revokedAt) return null;
      const updated = await tx.userRestriction.update({
        where: { id },
        data: { revokedAt: new Date(), revokedById: input.revokedById, revokeReason: input.reason },
      });
      await this.audit.insert(tx, {
        ...audit,
        targetId: existing.userId,
        before: { id: existing.id, type: existing.type, revokedAt: null },
        after: {
          id: updated.id,
          type: updated.type,
          revokedAt: updated.revokedAt?.toISOString() ?? null,
        },
      });
      return updated;
    });
  }
}
