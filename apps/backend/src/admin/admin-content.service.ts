import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { can, canActOn, type Permission } from '@social-network/shared-permissions';
import type { ModeratedContentView, ModerationContentType } from '@common/contracts';
import type { AccessActor } from '../access/actor';
import { AuditService, auditEntryFor } from '../access/audit.service';
import { PermissionsService } from '../access/permissions.service';
import { RestrictionsService } from '../access/restrictions.service';
import { RedisService } from '../redis/redis.service';
import { PostsService } from '../posts/posts.service';
import {
  AdminContentRepository,
  type ContentOperation,
  type ModeratedContentRow,
} from './admin-content.repository';

const REELS_FEED_CACHE_PATTERN = 'reels:feed:*';

export const CONTENT_MODERATED_EVENT = 'admin.content.moderated';
export interface ContentModeratedEvent {
  type: ModerationContentType;
  id: string;
  authorId: string;
  operation: ContentOperation;
}

const PERMISSION: Record<ModerationContentType, Record<ContentOperation, Permission>> = {
  post: {
    hide: 'post.hide.any',
    unhide: 'post.hide.any',
    delete: 'post.delete.any',
    restore: 'post.restore.any',
  },
  comment: {
    hide: 'comment.hide.any',
    unhide: 'comment.hide.any',
    delete: 'comment.delete.any',
    restore: 'comment.restore.any',
  },
  reel: {
    hide: 'reel.hide.any',
    unhide: 'reel.hide.any',
    delete: 'reel.delete.any',
    restore: 'reel.restore.any',
  },
};

const DAILY_DELETE_CAP: Partial<Record<string, number>> = {
  junior_moderator: 50,
  moderator: 300,
};
const DELETE_ACTIONS = ['post.delete', 'comment.delete', 'reel.delete'];
const DAY_MS = 24 * 60 * 60 * 1000;

const LABEL: Record<ModerationContentType, string> = {
  post: 'post',
  comment: 'comment',
  reel: 'reel',
};

export function contentPermission(
  type: ModerationContentType,
  operation: ContentOperation,
): Permission {
  return PERMISSION[type][operation];
}

@Injectable()
export class AdminContentService {
  constructor(
    private readonly repository: AdminContentRepository,
    private readonly permissions: PermissionsService,
    private readonly restrictions: RestrictionsService,
    private readonly audit: AuditService,
    private readonly redis: RedisService,
    @Optional() private readonly posts?: PostsService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  async moderate(
    actor: AccessActor,
    type: ModerationContentType,
    id: string,
    operation: ContentOperation,
    reason: string,
  ): Promise<ModeratedContentView> {
    if (!can(actor.permissions, contentPermission(type, operation))) {
      throw new ForbiddenException('Insufficient permissions for this action');
    }
    if (operation === 'delete') await this.assertDeleteBudget(actor);
    const existing = await this.repository.find(type, id);
    if (!existing) throw new NotFoundException('Content not found');
    if (existing.authorId !== actor.id) {
      const authorRole = await this.permissions.roleOf(existing.authorId);
      if (!canActOn(actor.permissions.role, authorRole)) {
        throw new ForbiddenException(
          'You cannot moderate content of a user with an equal or higher role',
        );
      }
    }
    const updated = await this.repository.apply(
      type,
      id,
      operation,
      actor.id,
      reason,
      auditEntryFor(actor, { action: `${type}.${operation}`, targetType: type, reason }),
    );
    if (!updated) throw new ConflictException(`The ${LABEL[type]} is already in that state`);

    const event: ContentModeratedEvent = { type, id, authorId: existing.authorId, operation };
    this.events?.emit(CONTENT_MODERATED_EVENT, event);
    await this.invalidate(type, id);
    if ((operation === 'hide' || operation === 'delete') && existing.authorId !== actor.id) {
      this.restrictions.notify(
        existing.authorId,
        `A moderator ${operation === 'hide' ? 'hid' : 'removed'} your ${LABEL[type]}. Reason: ${reason}`,
      );
    }
    return toModeratedView(type, updated);
  }

  private async assertDeleteBudget(actor: AccessActor): Promise<void> {
    const cap = DAILY_DELETE_CAP[actor.permissions.role];
    if (cap === undefined) return;
    const used = await this.audit.countActionsSince(
      actor.id,
      DELETE_ACTIONS,
      new Date(Date.now() - DAY_MS),
    );
    if (used >= cap) {
      throw new HttpException(
        { statusCode: HttpStatus.TOO_MANY_REQUESTS, code: 'MODERATION_DAILY_LIMIT', limit: cap },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async invalidate(type: ModerationContentType, id: string): Promise<void> {
    if (type === 'post') await this.posts?.invalidatePostCache(id);
    if (type === 'reel')
      await this.redis.delByPattern(REELS_FEED_CACHE_PATTERN).catch(() => undefined);
  }
}

export function toModeratedView(
  type: ModerationContentType,
  row: ModeratedContentRow,
): ModeratedContentView {
  return {
    id: row.id,
    type,
    state: row.deletedAt ? 'deleted' : row.hiddenAt ? 'hidden' : 'visible',
    hiddenAt: row.hiddenAt?.toISOString() ?? null,
    deletedAt: row.deletedAt?.toISOString() ?? null,
  };
}
