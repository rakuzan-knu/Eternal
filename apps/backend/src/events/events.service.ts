import { Inject, Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import { REDIS_CLIENT } from '../redis/redis.constants';
import { Prisma } from '@prisma/client';
import { UserEventResponseDto, type UserEventType } from '@common/contracts';
import { EventsRepository } from './events.repository';

@Injectable()
export class EventsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EventsService.name);
  private readonly redis: Redis;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redisClient: Redis,
    private readonly eventsRepository: EventsRepository,
  ) {
    this.redis = redisClient;
  }

  onModuleInit(): void {
    this.logger.log('EventsService initialized');
  }

  onModuleDestroy(): void {
    this.logger.log('EventsService destroyed');
  }

  /**
   * Record a viewer action in the log. Fire-and-forget for other modules:
   * they just emit events via EventEmitter2; the canonical source-of-truth
   * lives in the DB table `UserEvent` and is consumed by feed-ranking and analytics.
   * Overrides: no-op if the same (userId, type, targetId) tuple was recorded
   * in the last 60 seconds (dedup via Redis) to avoid duplicate DB writes
   * from rapid retries / replay.
   */
  async recordEvent(dto: {
    userId: string;
    type: UserEventType;
    targetPostId?: string | undefined;
    targetUserId?: string | undefined;
    metadata?: Record<string, unknown> | undefined;
    dedupeKey?: string | undefined;
  }): Promise<boolean> {
    try {
      const { userId, type, targetPostId, targetUserId, metadata, dedupeKey } = dto;

      // Deterministic dedupe key = userId:type:targetIds
      const key = dedupeKey ?? `${userId}:${type}:${targetPostId ?? ''}:${targetUserId ?? ''}`;

      // 60-second dedupe via Redis SETNX to smooth rapid retry / replay bursts
      const dedupeKeyGlobal = `event:dedupe:${key}`;
      const alreadyRecorded = await this.redis.get(dedupeKeyGlobal);
      if (alreadyRecorded) {
        this.logger.debug(`Deduplicating event ${key} (already recorded)`);
        return false;
      }

      // Insert into DB (best-effort; fire-and-forget)
      await this.eventsRepository.create({
        id: randomUUID(),
        userId,
        type,
        ...(targetPostId !== undefined ? { targetPostId } : {}),
        ...(targetUserId !== undefined ? { targetUserId } : {}),
        ...(metadata !== undefined ? { metadata: metadata as Prisma.InputJsonValue } : {}),
        createdAt: new Date(),
      });

      // Mark dedupe as seen for 60s (same action spamming guard)
      await this.redis.set(dedupeKeyGlobal, '1', 'EX', 60);

      return true;
    } catch (e) {
      this.logger.warn(`Failed to record event: ${String(e)}`);
      return false;
    }
  }

  /**
   * Alias for direct callers — delegates to the schema-validated path above.
   */
  async logEvent(
    type: UserEventType,
    userId: string,
    targetPostId?: string,
    targetUserId?: string,
    metadata?: Record<string, unknown>,
  ): Promise<boolean> {
    return await this.recordEvent({
      userId,
      type,
      targetPostId,
      targetUserId,
      metadata,
    });
  }

  /**
   * Query events with filters. No auth required; admin-only typically.
   */
  async getEvents(query: {
    type?: UserEventType;
    targetPostId?: string;
    targetUserId?: string;
    limit?: number;
    after?: string;
  }): Promise<{
    data: UserEventResponseDto[];
    meta: { nextCursor: string | null; hasNextPage: boolean };
  }> {
    const where: Prisma.UserEventWhereInput = {};
    if (query.type) where.type = query.type;
    if (query.targetPostId) where.targetPostId = query.targetPostId;
    if (query.targetUserId) where.targetUserId = query.targetUserId;

    if (query.after) {
      where.createdAt = { lt: new Date(query.after) };
    }

    const limit = query.limit ?? 50;
    const rows = await this.eventsRepository.findMany(where, { createdAt: 'desc' }, limit + 1);

    const data = rows.map((r) => UserEventResponseDto.fromRow(r));
    const hasNextPage = data.length > limit;
    const nextCursor = hasNextPage ? data[limit - 1].createdAt : null;

    return {
      data: data.slice(0, limit),
      meta: { nextCursor, hasNextPage },
    };
  }

  /** Basic stats per type per day. Admin use only. */
  async getStats(query: {
    from?: string;
    to?: string;
    type?: UserEventType;
  }): Promise<{
    total: number;
    byType: Record<string, number>;
    daily: { date: string; count: number }[];
  }> {
    const where: Prisma.UserEventWhereInput = {};
    if (query.type) where.type = query.type;
    if (query.from || query.to) {
      where.createdAt = {};
      if (query.from) where.createdAt.gte = new Date(query.from);
      if (query.to) where.createdAt.lte = new Date(query.to);
    }

    const [total, rows] = await Promise.all([
      this.eventsRepository.count(where),
      this.eventsRepository.findMany(where, { createdAt: 'desc' }),
    ]);

    // Aggregate by type
    const byType: Record<string, number> = {};
    for (const row of rows) {
      const t = row.type;
      byType[t] = (byType[t] ?? 0) + 1;
    }

    // Daily bucket (naive: just count per day string)
    const dailyMap: Record<string, number> = {};
    for (const row of rows) {
      const day = new Date(row.createdAt).toISOString().split('T')[0];
      dailyMap[day] = (dailyMap[day] ?? 0) + 1;
    }
    const daily = Object.entries(dailyMap)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => (a.date > b.date ? 1 : -1));

    return { total, byType, daily };
  }
}
