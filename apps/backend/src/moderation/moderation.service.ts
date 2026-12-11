import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Cron } from '@nestjs/schedule';
import { runsBackground } from '../config/service-role';
import { CORE_SSE_USER_EVENT } from '../events/core-event-stream.types';
import type {
  AdminReportsQueryDto,
  AdminReportView,
  BanUserDto,
  ModerationActionDto,
  TempBanDto,
  ModerationActionsQueryDto,
  ModerationActionView,
} from '@common/contracts';
import { AuthService } from '../auth/auth.service';
import { TokenRevocationService } from '../auth/token-revocation.service';
import { UsersService } from '../users/users.service';
import { PostsService } from '../posts/posts.service';
import {
  can,
  canActOn,
  canBanFor,
  restrictionExpiresAt,
  type RestrictionDuration,
} from '@social-network/shared-permissions';
import type { AccessActor } from '../access/actor';
import { auditEntryFor } from '../access/audit.service';
import { PermissionsService } from '../access/permissions.service';
import {
  MODERATION_REPOSITORY,
  type IModerationRepository,
} from './interfaces/moderation-repository.interface';

@Injectable()
export class ModerationService {
  private readonly logger = new Logger(ModerationService.name);

  constructor(
    @Inject(MODERATION_REPOSITORY)
    private readonly moderationRepository: IModerationRepository,
    private readonly authService: AuthService,
    private readonly tokenRevocationService: TokenRevocationService,
    private readonly usersService: UsersService,
    private readonly postsService: PostsService,
    private readonly config: ConfigService,
    private readonly permissions: PermissionsService,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  listReports(query: AdminReportsQueryDto): Promise<{
    items: AdminReportView[];
    nextCursor: string | null;
  }> {
    return this.moderationRepository.listReports({
      status: query.status,
      category: query.category,
      cursor: query.cursor,
      limit: query.limit,
    });
  }

  async applyReportAction(
    reportId: string,
    body: ModerationActionDto,
    actor: AccessActor,
  ): Promise<AdminReportView> {
    const report = await this.moderationRepository.findReportById(reportId);
    if (!report) throw new NotFoundException('Report not found');
    if (report.status !== 'PENDING' && report.status !== 'REVIEWED') {
      throw new ConflictException('Report has already been resolved');
    }
    if (body.action === 'DELETE_CONTENT' && !report.postId) {
      throw new BadRequestException('This report has no post content that can be deleted');
    }
    const deletesContent =
      body.action === 'DELETE_CONTENT' || (body.action === 'BAN_USER' && body.deleteContent);
    if (deletesContent && !can(actor.permissions, 'post.delete.any')) {
      throw new ForbiddenException('Insufficient permissions to delete content');
    }
    if (body.action === 'BAN_USER') {
      if (report.reportedId === actor.id) throw new BadRequestException('You cannot ban yourself');
      await this.assertCanBan(actor, report.reportedId, 'permanent');
    }

    const result = await this.moderationRepository.applyReportAction({
      reportId,
      moderatorId: actor.id,
      action: body.action,
      reason: body.action === 'BAN_USER' ? body.reason : undefined,
      note: body.action === 'BAN_USER' ? undefined : body.note,
      deleteContent: body.action === 'BAN_USER' ? body.deleteContent : false,
      audit: auditEntryFor(actor, {
        action: 'report.resolve',
        targetType: 'report',
        reason: body.action === 'BAN_USER' ? body.reason : (body.note ?? null),
      }),
    });
    if (!result) throw new NotFoundException('Report not found');

    if (result.banned) {
      await this.revokeUserAccess(result.reportedUserId);
      await this.usersService.invalidateUserCache(result.reportedUserId);
    }
    if (result.deletedPostId) await this.postsService.invalidatePostCache(result.deletedPostId);

    this.logger.log(`Moderation action ${body.action} on report ${reportId} by ${actor.id}`);
    return result.report;
  }

  async banUser(
    userId: string,
    dto: BanUserDto,
    actor: AccessActor,
  ): Promise<ModerationActionView> {
    return this.applyBan(userId, dto.reason, 'permanent', actor);
  }

  async tempBanUser(
    userId: string,
    dto: TempBanDto,
    actor: AccessActor,
  ): Promise<ModerationActionView> {
    return this.applyBan(userId, dto.reason, dto.duration, actor);
  }

  async unbanUser(userId: string, actor: AccessActor): Promise<ModerationActionView> {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    if (!user.isBanned) throw new ConflictException('User is not banned');
    if (userId === actor.id) throw new BadRequestException('You cannot lift your own ban');

    const action = await this.moderationRepository.unbanUser({
      moderatorId: actor.id,
      userId,
      audit: auditEntryFor(actor, { action: 'user.unban', targetType: 'user' }),
    });
    if (!action) throw new ConflictException('User is not banned');

    await this.usersService.invalidateUserCache(userId);
    this.eventEmitter?.emit(CORE_SSE_USER_EVENT, {
      userId,
      event: 'moderation.updated',
      data: { action: 'unbanned', userId },
    });
    this.logger.log(`Unbanned user ${userId} by ${actor.id}`);
    return action;
  }

  @Cron('0 */5 * * * *')
  async clearExpiredBans(): Promise<number> {
    if (!runsBackground('core')) return 0;
    const ids = await this.moderationRepository.clearExpiredBans(new Date());
    for (const userId of ids) {
      await this.usersService.invalidateUserCache(userId);
      this.eventEmitter?.emit(CORE_SSE_USER_EVENT, {
        userId,
        event: 'moderation.updated',
        data: { action: 'unbanned', userId },
      });
    }
    return ids.length;
  }

  private async applyBan(
    userId: string,
    reason: string,
    duration: RestrictionDuration,
    actor: AccessActor,
  ): Promise<ModerationActionView> {
    if (userId === actor.id) throw new BadRequestException('You cannot ban yourself');
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    if (user.isBanned && (!user.bannedUntil || user.bannedUntil.getTime() > Date.now())) {
      throw new ConflictException('User is already banned');
    }
    await this.assertCanBan(actor, userId, duration);

    const until = restrictionExpiresAt(duration, new Date());
    const action = await this.moderationRepository.banUser({
      moderatorId: actor.id,
      userId,
      reason,
      until,
      audit: auditEntryFor(actor, {
        action: until ? 'user.ban.temp' : 'user.ban.permanent',
        targetType: 'user',
        reason,
      }),
    });
    if (!action) throw new NotFoundException('User not found');

    await this.revokeUserAccess(userId);
    await this.usersService.invalidateUserCache(userId);
    this.logger.log(`Banned user ${userId} by ${actor.id} for ${duration}`);
    return action;
  }

  private async assertCanBan(
    actor: AccessActor,
    userId: string,
    duration: RestrictionDuration,
  ): Promise<void> {
    const permission = duration === 'permanent' ? 'user.ban.permanent' : 'user.ban.temp';
    if (!can(actor.permissions, permission) || !canBanFor(actor.permissions.role, duration)) {
      throw new ForbiddenException('This ban exceeds your role limit');
    }
    if (this.isPlatformAdministrator(userId)) {
      throw new BadRequestException('Platform administrators cannot be banned');
    }
    const targetRole = await this.permissions.roleOf(userId);
    if (!canActOn(actor.permissions.role, targetRole)) {
      throw new ForbiddenException('You cannot act on a user with an equal or higher role');
    }
  }

  listActions(query: ModerationActionsQueryDto): Promise<{
    items: ModerationActionView[];
    nextCursor: string | null;
  }> {
    return this.moderationRepository.listActions({
      targetUserId: query.targetUserId,
      actionType: query.actionType,
      cursor: query.cursor,
      limit: query.limit,
    });
  }

  private async revokeUserAccess(userId: string): Promise<void> {
    await this.authService.revokeOtherSessions(userId, '');
    await this.tokenRevocationService.revokeAllUserTokens(userId);
    this.eventEmitter?.emit(CORE_SSE_USER_EVENT, {
      userId,
      event: 'session.revoked',
      data: { reason: 'moderation_ban', userId },
    });
    this.eventEmitter?.emit(CORE_SSE_USER_EVENT, {
      userId,
      event: 'moderation.updated',
      data: { action: 'banned', userId },
    });
  }

  private isPlatformAdministrator(userId: string): boolean {
    const administrators = this.config
      .get<string>('PLATFORM_ADMIN_USER_IDS', '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);
    return administrators.includes(userId);
  }
}
