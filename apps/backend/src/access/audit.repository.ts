import { Injectable } from '@nestjs/common';
import { Prisma, type AuditLog } from '@prisma/client';
import { PrismaService } from '@common/prisma';

export interface AuditEntry {
  actorId: string | null;
  actorRole: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  reason?: string | null;
  before?: Prisma.InputJsonValue | null;
  after?: Prisma.InputJsonValue | null;
  requestId?: string | null;
  ipHash?: string | null;
  userAgent?: string | null;
}

export interface AuditFilter {
  actorId?: string | undefined;
  targetType?: string | undefined;
  targetId?: string | undefined;
  action?: string | undefined;
  from?: Date | undefined;
  to?: Date | undefined;
}

export type AuditLogWithActor = AuditLog & {
  actor: { id: string; username: string; displayName: string | null } | null;
};

const json = (value: Prisma.InputJsonValue | null | undefined) =>
  value === null || value === undefined ? Prisma.JsonNull : value;

@Injectable()
export class AuditRepository {
  constructor(private readonly prisma: PrismaService) {}

  insert(tx: Prisma.TransactionClient, entry: AuditEntry): Promise<AuditLog> {
    return tx.auditLog.create({ data: this.toData(entry) });
  }

  create(entry: AuditEntry): Promise<AuditLog> {
    return this.prisma.auditLog.create({ data: this.toData(entry) });
  }

  async list(
    filter: AuditFilter,
    page: { cursor?: { createdAt: Date; id: string } | undefined; limit: number },
  ): Promise<AuditLogWithActor[]> {
    const where = this.where(filter);
    const rows = await this.prisma.auditLog.findMany({
      where: page.cursor
        ? {
            AND: [
              where,
              {
                OR: [
                  { createdAt: { lt: page.cursor.createdAt } },
                  { createdAt: page.cursor.createdAt, id: { lt: page.cursor.id } },
                ],
              },
            ],
          }
        : where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: page.limit + 1,
    });
    return this.attachActors(rows);
  }

  async *stream(filter: AuditFilter, batchSize = 500): AsyncGenerator<AuditLogWithActor[]> {
    let cursor: { createdAt: Date; id: string } | undefined;
    for (let fetched = 0; fetched < 50_000;) {
      const rows = await this.list(filter, { cursor, limit: batchSize });
      const page = rows.slice(0, batchSize);
      if (page.length === 0) return;
      yield page;
      fetched += page.length;
      if (rows.length <= batchSize) return;
      const last = page[page.length - 1];
      cursor = { createdAt: last.createdAt, id: last.id };
    }
  }

  countSince(filter: { actorId: string; actions: string[]; since: Date }): Promise<number> {
    return this.prisma.auditLog.count({
      where: {
        actorId: filter.actorId,
        action: { in: filter.actions },
        createdAt: { gte: filter.since },
      },
    });
  }

  purgeOlderThan(cutoff: Date): Promise<number> {
    return this.prisma
      .$queryRaw<Array<{ removed: number }>>(
        Prisma.sql`SELECT "audit_logs_purge"(${cutoff}::timestamp(3)) AS removed`,
      )
      .then((rows) => Number(rows[0]?.removed ?? 0));
  }

  private where(filter: AuditFilter): Prisma.AuditLogWhereInput {
    return {
      ...(filter.actorId ? { actorId: filter.actorId } : {}),
      ...(filter.targetType ? { targetType: filter.targetType } : {}),
      ...(filter.targetId ? { targetId: filter.targetId } : {}),
      ...(filter.action ? { action: { startsWith: filter.action } } : {}),
      ...(filter.from || filter.to
        ? {
            createdAt: {
              ...(filter.from ? { gte: filter.from } : {}),
              ...(filter.to ? { lte: filter.to } : {}),
            },
          }
        : {}),
    };
  }

  private async attachActors(rows: AuditLog[]): Promise<AuditLogWithActor[]> {
    const ids = [...new Set(rows.map((row) => row.actorId).filter((id): id is string => !!id))];
    const actors =
      ids.length === 0
        ? []
        : await this.prisma.user.findMany({
            where: { id: { in: ids } },
            select: { id: true, username: true, displayName: true },
          });
    const byId = new Map(actors.map((actor) => [actor.id, actor]));
    return rows.map((row) => ({
      ...row,
      actor: row.actorId ? (byId.get(row.actorId) ?? null) : null,
    }));
  }

  private toData(entry: AuditEntry): Prisma.AuditLogCreateInput {
    return {
      actorId: entry.actorId,
      actorRole: entry.actorRole,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId ?? null,
      reason: entry.reason ?? null,
      before: json(entry.before),
      after: json(entry.after),
      requestId: entry.requestId ?? null,
      ipHash: entry.ipHash ?? null,
      userAgent: entry.userAgent?.slice(0, 512) ?? null,
    };
  }
}
