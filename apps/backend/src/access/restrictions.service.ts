import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { UserRestriction } from '@prisma/client';
import {
  RESTRICTION_PERMISSION,
  can,
  canActOn,
  canRestrictFor,
  restrictionExpiresAt,
  type RestrictionType,
} from '@social-network/shared-permissions';
import type {
  ActiveRestrictionView,
  RestrictUserDto,
  RestrictionView,
  RestrictionsQueryDto,
} from '@common/contracts';
import { NotificationType } from '@common/contracts';
import { RedisService } from '../redis/redis.service';
import { CORE_SSE_USER_EVENT } from '../events/core-event-stream.types';
import {
  CreateNotificationEvent,
  NOTIFICATION_EVENTS,
} from '../notifications/events/notification.events';
import type { AccessActor } from './actor';
import { auditEntryFor, decodeAuditCursor, encodeAuditCursor } from './audit.service';
import { PermissionsService } from './permissions.service';
import { RestrictionsRepository, type RestrictionWithUser } from './restrictions.repository';

const CACHE_TTL_SECONDS = 300;

const RESTRICTION_LABEL: Record<RestrictionType, string> = {
  POST: 'publish posts',
  COMMENT: 'comment',
  MESSAGE: 'send messages',
  REEL: 'upload reels',
  STORY: 'post stories',
  COMMUNITY_CREATE: 'create communities',
};

interface CachedRestriction {
  id: string;
  type: RestrictionType;
  reason: string;
  createdAt: string;
  expiresAt: string | null;
}

export class UserRestrictedException extends ForbiddenException {
  constructor(restriction: CachedRestriction) {
    super({
      errorCode: 'USER_RESTRICTED',
      message: `You cannot ${RESTRICTION_LABEL[restriction.type]} right now`,
      restriction: {
        type: restriction.type,
        reason: restriction.reason,
        expiresAt: restriction.expiresAt,
      },
    });
  }
}

function toCached(row: UserRestriction): CachedRestriction {
  return {
    id: row.id,
    type: row.type,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
  };
}

function isLive(row: CachedRestriction, now: number): boolean {
  return row.expiresAt === null || Date.parse(row.expiresAt) > now;
}

@Injectable()
export class RestrictionsService {
  private readonly logger = new Logger(RestrictionsService.name);

  constructor(
    private readonly repository: RestrictionsRepository,
    private readonly permissions: PermissionsService,
    private readonly redis: RedisService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  private cacheKey(userId: string): string {
    return `restr:${userId}`;
  }

  async active(userId: string): Promise<ActiveRestrictionView[]> {
    const now = Date.now();
    const key = this.cacheKey(userId);
    const cached = await this.redis.get(key).catch(() => null);
    if (cached) {
      try {
        const parsed = JSON.parse(cached) as CachedRestriction[];
        if (Array.isArray(parsed)) return parsed.filter((row) => isLive(row, now));
      } catch {
        await this.redis.del(key);
      }
    }
    const rows = (await this.repository.findActive(userId, new Date(now))).map(toCached);
    const nearest = rows
      .map((row) => (row.expiresAt ? Date.parse(row.expiresAt) : Number.POSITIVE_INFINITY))
      .reduce((min, value) => Math.min(min, value), Number.POSITIVE_INFINITY);
    const ttl = Math.max(
      1,
      Math.min(
        CACHE_TTL_SECONDS,
        Number.isFinite(nearest) ? Math.ceil((nearest - now) / 1000) : CACHE_TTL_SECONDS,
      ),
    );
    await this.redis.set(key, JSON.stringify(rows), ttl).catch(() => undefined);
    return rows;
  }

  async assertCan(userId: string, type: RestrictionType): Promise<void> {
    const restriction = (await this.active(userId)).find((row) => row.type === type);
    if (restriction) throw new UserRestrictedException(restriction);
  }

  async restrict(
    actor: AccessActor,
    userId: string,
    dto: RestrictUserDto,
  ): Promise<RestrictionView> {
    if (actor.id === userId) throw new BadRequestException('You cannot restrict yourself');
    if (!can(actor.permissions, RESTRICTION_PERMISSION[dto.type])) {
      throw new ForbiddenException('Insufficient permissions for this restriction');
    }
    if (!canRestrictFor(actor.permissions.role, dto.duration)) {
      throw new ForbiddenException('This duration exceeds your role limit');
    }
    const targetRole = await this.permissions.roleOf(userId);
    if (!canActOn(actor.permissions.role, targetRole)) {
      throw new ForbiddenException('You cannot act on a user with an equal or higher role');
    }
    if (!(await this.permissions.userExists(userId))) throw new NotFoundException('User not found');

    const expiresAt = restrictionExpiresAt(dto.duration, new Date());
    const created = await this.repository.create(
      {
        userId,
        type: dto.type,
        reason: dto.reason,
        createdById: actor.id,
        expiresAt,
      },
      auditEntryFor(actor, {
        action: 'user.restrict',
        targetType: 'user',
        reason: dto.reason,
      }),
    );
    await this.afterChange(userId, 'restricted', {
      type: dto.type,
      expiresAt: expiresAt?.toISOString() ?? null,
    });
    this.notify(
      userId,
      expiresAt
        ? `A moderator limited your ability to ${RESTRICTION_LABEL[dto.type]} until ${expiresAt.toISOString()}. Reason: ${dto.reason}`
        : `A moderator permanently limited your ability to ${RESTRICTION_LABEL[dto.type]}. Reason: ${dto.reason}`,
    );
    return this.toView({ ...created, user: await this.permissions.userBasic(userId) });
  }

  async revoke(actor: AccessActor, id: string, reason: string): Promise<RestrictionView> {
    const existing = await this.repository.findById(id);
    if (!existing || existing.revokedAt) throw new NotFoundException('Restriction not found');
    if (existing.userId === actor.id) {
      throw new ForbiddenException('You cannot lift your own restriction');
    }
    const targetRole = await this.permissions.roleOf(existing.userId);
    if (!canActOn(actor.permissions.role, targetRole)) {
      throw new ForbiddenException('You cannot act on a user with an equal or higher role');
    }
    const updated = await this.repository.revoke(
      id,
      { revokedById: actor.id, reason },
      auditEntryFor(actor, { action: 'user.restrict.revoke', targetType: 'user', reason }),
    );
    if (!updated) throw new NotFoundException('Restriction not found');
    await this.afterChange(existing.userId, 'restriction_lifted', { type: existing.type });
    this.notify(
      existing.userId,
      `A moderator lifted your restriction. You can ${RESTRICTION_LABEL[existing.type]} again.`,
    );
    return this.toView({ ...updated, user: await this.permissions.userBasic(existing.userId) });
  }

  async list(
    query: RestrictionsQueryDto,
  ): Promise<{ items: RestrictionView[]; nextCursor: string | null }> {
    const rows = await this.repository.list(
      {
        userId: query.userId,
        type: query.type,
        active: query.active,
      },
      { cursor: decodeAuditCursor(query.cursor), limit: query.limit },
      new Date(),
    );
    const page = rows.slice(0, query.limit);
    const last = page[page.length - 1];
    return {
      items: page.map((row) => this.toView(row)),
      nextCursor: rows.length > query.limit && last ? encodeAuditCursor(last) : null,
    };
  }

  countActive(): Promise<number> {
    return this.repository.countActive(new Date());
  }

  countActiveFor(userIds: string[]): Promise<Map<string, number>> {
    return this.repository.countActiveFor(userIds, new Date());
  }

  async invalidate(userId: string): Promise<void> {
    await this.redis.del(this.cacheKey(userId)).catch(() => undefined);
  }

  toView(row: RestrictionWithUser): RestrictionView {
    return {
      id: row.id,
      userId: row.userId,
      user: row.user,
      type: row.type,
      reason: row.reason,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt?.toISOString() ?? null,
      createdById: row.createdById,
      revokedAt: row.revokedAt?.toISOString() ?? null,
      revokedById: row.revokedById,
      revokeReason: row.revokeReason,
    };
  }

  private async afterChange(
    userId: string,
    action: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    await this.invalidate(userId);
    this.events?.emit(CORE_SSE_USER_EVENT, {
      userId,
      event: 'moderation.updated',
      data: { action, userId, ...data },
    });
  }

  notify(userId: string, text: string): void {
    try {
      this.events?.emit(
        NOTIFICATION_EVENTS.CREATE,
        new CreateNotificationEvent(userId, NotificationType.SYSTEM, { text: text.slice(0, 1000) }),
      );
    } catch (error) {
      this.logger.warn(`Moderation notification failed for ${userId}: ${String(error)}`);
    }
  }
}
