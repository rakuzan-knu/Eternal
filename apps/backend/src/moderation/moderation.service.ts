import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CORE_SSE_USER_EVENT } from '../events/core-event-stream.types';
import type {
  AdminReportsQueryDto,
  AdminReportView,
  BanUserDto,
  ModerationActionDto,
  ModerationActionsQueryDto,
  ModerationActionView,
} from '@common/contracts';
import { AuthService } from '../auth/auth.service';
import { TokenRevocationService } from '../auth/token-revocation.service';
import { UsersService } from '../users/users.service';
import { PostsService } from '../posts/posts.service';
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
    moderatorId: string,
  ): Promise<AdminReportView> {
    const report = await this.moderationRepository.findReportById(reportId);
    if (!report) throw new NotFoundException('Report not found');
    if (report.status !== 'PENDING' && report.status !== 'REVIEWED') {
      throw new ConflictException('Report has already been resolved');
    }
    if (body.action === 'DELETE_CONTENT' && !report.postId) {
      throw new BadRequestException('This report has no post content that can be deleted');
    }
    if (body.action === 'BAN_USER' && report.reportedId === moderatorId) {
      throw new BadRequestException('You cannot ban yourself');
    }

    const result = await this.moderationRepository.applyReportAction({
      reportId,
      moderatorId,
      action: body.action,
      reason: body.action === 'BAN_USER' ? body.reason : undefined,
      note: body.action === 'BAN_USER' ? undefined : body.note,
      deleteContent: body.action === 'BAN_USER' ? body.deleteContent : false,
    });
    if (!result) throw new NotFoundException('Report not found');

    if (result.banned) await this.revokeUserAccess(result.reportedUserId);
    if (result.deletedPostId) await this.postsService.invalidatePostCache(result.deletedPostId);

    this.logger.log(
      `Moderation action ${body.action} on report ${reportId} by moderator ${moderatorId}`,
    );
    return result.report;
  }

  async banUser(
    userId: string,
    dto: BanUserDto,
    moderatorId: string,
  ): Promise<ModerationActionView> {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    if (user.isBanned) throw new ConflictException('User is already banned');
    if (userId === moderatorId) throw new BadRequestException('You cannot ban yourself');
    if (this.isPlatformAdministrator(userId)) {
      throw new BadRequestException('Platform administrators cannot be banned');
    }

    const action = await this.moderationRepository.banUser({
      moderatorId,
      userId,
      reason: dto.reason,
    });
    if (!action) throw new NotFoundException('User not found');

    await this.revokeUserAccess(userId);
    await this.usersService.invalidateUserCache(userId);
    this.logger.log(`Banned user ${userId} by moderator ${moderatorId}: ${dto.reason}`);
    return action;
  }

  async unbanUser(userId: string, moderatorId: string): Promise<ModerationActionView> {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    if (!user.isBanned) throw new ConflictException('User is not banned');

    const action = await this.moderationRepository.unbanUser({ moderatorId, userId });
    if (!action) throw new ConflictException('User is not banned');

    await this.usersService.invalidateUserCache(userId);
    this.eventEmitter?.emit(CORE_SSE_USER_EVENT, {
      userId,
      event: 'moderation.updated',
      data: { action: 'unbanned', userId },
    });
    this.logger.log(`Unbanned user ${userId} by moderator ${moderatorId}`);
    return action;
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
