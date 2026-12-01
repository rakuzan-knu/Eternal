import { MessageBodyService } from '../../common/cassandra/message-body.service';
import { FamilySafeguardService } from '../../family/family-safeguard.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  OnModuleDestroy,
  Optional,
  forwardRef,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client } from '@aws-sdk/client-s3';
import {
  optimizeGroupAvatar,
  uploadToStorageWithFallback,
} from '../../common/media/image-processor';
import { isR2Endpoint } from '../../common/storage/storage-url.util';
import { safeJsonParse } from '../../common/utils/json.util';
import { UsersService } from '../../users/users.service';
import { VisibilityResolver } from '../../users/privacy/visibility.resolver';
import { ConversationsPrismaRepository } from './conversations-prisma.repository';
import { RedisService } from '../../redis/redis.service';
import { MessengerGateway } from '../gateway/messenger.gateway';
import { CONVERSATIONS_REPOSITORY } from '../interfaces/conversations-repository.interface';
import type { IConversationsRepository } from '../interfaces/conversations-repository.interface';
import { MESSAGES_REPOSITORY } from '../interfaces/messages-repository.interface';
import type { IMessagesRepository } from '../interfaces/messages-repository.interface';
import type {
  CreateDirectConversationDto,
  CreateGroupConversationDto,
  SetNicknameDto,
  SetThemeDto,
  MuteConversationDto,
  UpdateGroupConversationDto,
  AddMembersDto,
  TransferOwnershipDto,
  ConversationView,
  MessageView,
  ThemeProposalData,
  UserSnapshot,
  ReportDto,
  ConversationPageQuery,
  ConversationPage,
} from '@common/contracts';
import {
  Permission,
  DEFAULT_ADMIN_PERMISSIONS,
  DEFAULT_MEMBER_PERMISSIONS,
  DEFAULT_OWNER_PERMISSIONS,
  adminPermissionsToMask,
  maskToAdminPermissions,
  getEffectivePermissions,
} from '@common/contracts';
import { MessengerMapper } from '../messenger.mapper';
import type { ReportCategory } from '@prisma/client';
import { Prisma, PrivacyDimension } from '@prisma/client';
import { WS_EVENTS } from '../events/ws-events';
import { messageBodyOmit, messageInclude } from '../interfaces/types';

import { DataLoaderService } from '../../common/dataloader';
import { QueueService } from '../../queue/queue.service';
import { decodeConversationCursor, encodeConversationCursor } from './conversation-cursor';
import { UnreadProjectionService } from '../unread/unread-projection.service';
import { withUnreadWriteLock } from '../unread/unread-write-lock';

@Injectable()
export class ConversationsService implements OnModuleDestroy {
  @Inject(FamilySafeguardService)
  private readonly family!: FamilySafeguardService;
  @Inject(VisibilityResolver)
  private readonly visibility!: VisibilityResolver;

  private readonly s3: S3Client;

  onModuleDestroy(): void {
    this.s3.destroy();
  }

  constructor(
    @Inject(CONVERSATIONS_REPOSITORY)
    private readonly convsRepo: IConversationsRepository,
    @Inject(MESSAGES_REPOSITORY)
    private readonly messagesRepo: IMessagesRepository,
    @Inject(forwardRef(() => UsersService))
    private readonly usersService: UsersService,
    private readonly mapper: MessengerMapper,
    private readonly conversationsPrismaRepo: ConversationsPrismaRepository,
    private readonly configService: ConfigService,
    private readonly redis: RedisService,
    @Optional()
    @Inject(forwardRef(() => MessengerGateway))
    private readonly gateway?: MessengerGateway,
    @Optional()
    private readonly dataLoaderService?: DataLoaderService,
    @Optional()
    private readonly queueService?: QueueService,
    @Optional()
    private readonly unreadProjection?: UnreadProjectionService,
    @Optional() private readonly messageBodies?: MessageBodyService,
  ) {
    const accountId = this.configService.get<string>('R2_ACCOUNT_ID');
    const endpoint =
      (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined) ??
      this.configService.get<string>('R2_ENDPOINT') ??
      this.configService.get<string>('MINIO_ENDPOINT') ??
      this.configService.get<string>('S3_ENDPOINT') ??
      'http://localhost:9000';

    const isR2 = Boolean(accountId) || isR2Endpoint(endpoint);

    this.s3 = new S3Client({
      endpoint,
      region: isR2 ? 'auto' : 'us-east-1',
      credentials: {
        accessKeyId:
          this.configService.get<string>('R2_ACCESS_KEY_ID') ??
          this.configService.get<string>('MINIO_ACCESS_KEY') ??
          this.configService.get<string>('S3_ACCESS_KEY') ??
          'rootuser',
        secretAccessKey:
          this.configService.get<string>('R2_SECRET_ACCESS_KEY') ??
          this.configService.get<string>('MINIO_SECRET_KEY') ??
          this.configService.get<string>('S3_SECRET_KEY') ??
          'rootpassword',
      },
      forcePathStyle: !isR2,
    });
  }

  /** One scalar query for the global badge; no conversation/message DTO hydration. */
  async getUnreadCount(userId: string): Promise<{ count: number }> {
    if (this.unreadProjection) return this.unreadProjection.getUnreadCount(userId);
    const rows = await this.conversationsPrismaRepo.$queryRaw<Array<{ count: bigint }>>(Prisma.sql`
      SELECT COUNT(*) AS count
      FROM "ConversationParticipant" p
      JOIN "Message" m ON m."conversationId" = p."conversationId"
      WHERE p."userId" = ${userId}
        AND p."leftAt" IS NULL AND p."archivedAt" IS NULL
        AND m."senderId" <> ${userId}
        AND m."deletedAt" IS NULL AND m."deletedForAll" = false
        AND m."createdAt" >= p."joinedAt" AND m."createdAt" > p."lastReadAt"
        AND NOT EXISTS (
          SELECT 1 FROM "MessageDeletion" d
          WHERE d."messageId" = m.id AND d."userId" = ${userId}
        )
        AND NOT EXISTS (
          SELECT 1 FROM "UserBlock" b
          WHERE (b."blockerId" = ${userId} AND b."blockedId" = m."senderId")
             OR (b."blockedId" = ${userId} AND b."blockerId" = m."senderId")
        )
    `);
    return { count: Number(rows[0]?.count ?? 0) };
  }

  async getConversations(userId: string): Promise<ConversationView[]> {
    const [convs, blockCtx] = await Promise.all([
      this.convsRepo.findAllForUser(userId),
      this.getBlockRelationships(userId),
    ]);
    const hiddenUserIds = [...blockCtx.blockedByMe, ...blockCtx.blockingMe];
    const unreadLoader = this.dataLoaderService
      ? this.dataLoaderService.createUnreadCountLoader()
      : null;

    const unreadCounts = await Promise.all(
      convs.map(async (conv) => {
        const participant = conv.participants.find((p) => p.userId === userId);
        if (!participant || !participant.joinedAt) return 0;
        try {
          if (unreadLoader) {
            return await unreadLoader.load({
              conversationId: conv.id,
              userId,
              joinedAt: participant.joinedAt,
              lastReadAt: participant.lastReadAt,
              hiddenUserIds,
            });
          }
          return await this.convsRepo.countUnread(conv.id, userId, hiddenUserIds);
        } catch {
          return 0;
        }
      }),
    );

    return convs.map((conv, index) =>
      this.mapper.mapConversation(conv, userId, unreadCounts[index], blockCtx),
    );
  }

  async getConversationPage(
    userId: string,
    query: ConversationPageQuery,
  ): Promise<ConversationPage> {
    if (query.folderId) {
      const folder = await this.conversationsPrismaRepo.chatFolder.findFirst({
        where: { id: query.folderId, userId },
      });
      if (!folder) throw new NotFoundException('Folder not found');
      const filter = ['ALL', 'PERSONAL', 'GROUPS', 'UNREAD'].includes(folder.filterType)
        ? (folder.filterType as ConversationPageQuery['filter'])
        : folder.includeIds.length
          ? 'CUSTOM'
          : folder.excludeIds.length || folder.filterType !== 'CUSTOM'
            ? 'ALL'
            : 'EMPTY';
      query = { ...query, filter, includeIds: folder.includeIds, excludeIds: folder.excludeIds };
    }
    const { cursor, ...filters } = query;
    const scope = JSON.stringify([userId, filters]);
    const secret =
      this.configService.get<string>('JWT_SECRET') ?? 'development-conversation-cursor';
    const boundary = cursor ? decodeConversationCursor(cursor, scope, secret) : null;
    const cutoff = boundary ? boundary.cutoff : await this.convsRepo.getPageSnapshot(userId);
    const useUnreadProjection =
      query.filter === 'UNREAD' && Boolean(await this.unreadProjection?.canFilterUsingProjection());
    const page = await this.convsRepo.findPageForUser(userId, {
      ...query,
      cutoff,
      useUnreadProjection,
      ...(boundary ? { before: { id: boundary.id, createdAt: new Date(boundary.before) } } : {}),
    });
    const unreadCounts = await (
      this.unreadProjection ??
      new UnreadProjectionService(this.conversationsPrismaRepo as unknown as any)
    ).getConversationCounts(
      userId,
      page.rows.map(({ conversation }) => conversation.id),
    );
    const peerIds = [
      ...new Set(
        page.rows
          .flatMap(({ conversation }) => [
            ...conversation.participants.map((p) => p.userId),
            ...conversation.messages.map((m) => m.senderId),
            ...conversation.pinnedMessages.map((p) => p.message.senderId),
          ])
          .filter((id) => id !== userId),
      ),
    ];
    const blockRows = peerIds.length
      ? await this.conversationsPrismaRepo.userBlock.findMany({
          where: {
            OR: [
              { blockerId: userId, blockedId: { in: peerIds } },
              { blockedId: userId, blockerId: { in: peerIds } },
            ],
          },
          select: { blockerId: true, blockedId: true },
        })
      : [];
    const blockCtx = {
      blockedByMe: new Set(
        blockRows.filter((row) => row.blockerId === userId).map((row) => row.blockedId),
      ),
      blockingMe: new Set(
        blockRows.filter((row) => row.blockedId === userId).map((row) => row.blockerId),
      ),
    };
    return {
      data: page.rows.map(({ conversation, participantCount }) => ({
        ...this.mapper.mapConversation(
          conversation,
          userId,
          unreadCounts.get(conversation.id) ?? 0,
          blockCtx,
        ),
        participantCount,
        hasMoreParticipants: participantCount > conversation.participants.length,
      })),
      hasMore: page.hasMore,
      order: 'activityAt',
      nextCursor:
        page.hasMore && page.boundary
          ? encodeConversationCursor(
              {
                id: page.boundary.id,
                before: page.boundary.createdAt.toISOString(),
                cutoff,
              },
              scope,
              secret,
            )
          : null,
    };
  }

  async getConversation(conversationId: string, userId: string): Promise<ConversationView> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');
    const blockCtx = await this.getBlockRelationships(userId);
    const hiddenUserIds = [...blockCtx.blockedByMe, ...blockCtx.blockingMe];
    let unread = 0;
    try {
      unread = await this.convsRepo.countUnread(conv.id, userId, hiddenUserIds);
    } catch {
      unread = 0;
    }
    return this.mapper.mapConversation(conv, userId, unread, blockCtx);
  }

  async createDirect(userId: string, dto: CreateDirectConversationDto): Promise<ConversationView> {
    await this.family.assertCanUse(userId);
    await this.family.assertCanDirectMessage(userId, dto.participantId);
    if (userId === dto.participantId) {
      throw new BadRequestException('Cannot create a conversation with yourself');
    }

    const other = await this.usersService.findById(dto.participantId);
    if (!other) throw new NotFoundException('User not found');

    const block = await this.conversationsPrismaRepo.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userId, blockedId: dto.participantId },
          { blockerId: dto.participantId, blockedId: userId },
        ],
      },
    });
    if (block) throw new ForbiddenException('User is blocked');

    const context = await this.visibility.loadContext([dto.participantId], userId);
    if (!this.visibility.resolve(PrivacyDimension.MESSAGES, dto.participantId, context)) {
      throw new ForbiddenException('Messaging this user is not permitted');
    }

    const existing = await this.convsRepo.findDirectBetween(userId, dto.participantId);
    if (existing) {
      // Re-activate any participants who might have left the conversation
      await this.conversationsPrismaRepo.conversationParticipant.updateMany({
        where: {
          conversationId: existing.id,
          userId: { in: [userId, dto.participantId] },
        },
        data: { leftAt: null },
      });

      const conv = await this.convsRepo.findOneForUser(existing.id, userId);
      if (conv) {
        return this.mapper.mapConversation(conv, userId, 0);
      }
    }

    const conv = await this.convsRepo.createDirect(userId, dto.participantId);
    return this.mapper.mapConversation(conv, userId, 0);
  }

  async createGroup(userId: string, dto: CreateGroupConversationDto): Promise<ConversationView> {
    const uniqueMemberIds = Array.from(new Set(dto.memberIds)).filter((id) => id !== userId);

    if (uniqueMemberIds.length > 0) {
      const existingUsersCount = await this.conversationsPrismaRepo.user.count({
        where: { id: { in: uniqueMemberIds } },
      });
      if (existingUsersCount !== uniqueMemberIds.length) {
        throw new NotFoundException('One or more users not found');
      }

      const block = await this.conversationsPrismaRepo.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: { in: uniqueMemberIds }, blockedId: userId },
            { blockerId: userId, blockedId: { in: uniqueMemberIds } },
          ],
        },
      });
      if (block)
        throw new ForbiddenException('Cannot add members due to privacy settings / blocks');

      await this.assertGroupInvitationsAllowed(userId, uniqueMemberIds);
    }

    const groupName = dto.name?.trim() || 'New Group';

    const conv = await this.convsRepo.createGroup({
      name: groupName,
      description: dto.description?.trim() || undefined,
      createdById: userId,
      memberIds: uniqueMemberIds,
    });
    return this.mapper.mapConversation(conv, userId, 0);
  }

  async updateGroup(
    conversationId: string,
    userId: string,
    dto: UpdateGroupConversationDto,
  ): Promise<ConversationView> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');
    if (conv.type !== 'GROUP') throw new BadRequestException('Not a group conversation');

    await this.assertGroupAdmin(conversationId, userId);

    await this.assertStandaloneGroupMutation(conversationId);
    await this.convsRepo.updateGroup(conversationId, dto);

    const participantIds = await this.convsRepo.findParticipantIds(conversationId);

    if (dto.name && dto.name !== conv.name) {
      const user = await this.conversationsPrismaRepo.user.findUnique({ where: { id: userId } });
      const userName = user?.displayName || user?.username || 'User';
      const sysMsg = await withUnreadWriteLock(
        this.conversationsPrismaRepo as unknown as any,
        { conversationIds: [conversationId] },
        (tx) =>
          tx.message.create({
            data: {
              conversationId,
              senderId: userId,
              messageType: 'SYSTEM',
              body: `User ${userName} changed the group name to "${dto.name}"`,
            },
            omit: messageBodyOmit,
            include: messageInclude,
          }),
      );

      if (this.messageBodies) await this.messageBodies.hydrate(sysMsg);

      const mapped = this.mapper.mapMessage(sysMsg, userId, new Set());
      await this.broadcastToParticipants(conversationId, participantIds, WS_EVENTS.NEW_MESSAGE, {
        conversationId,
        message: mapped,
      });
    }

    await this.broadcastToParticipants(
      conversationId,
      participantIds,
      WS_EVENTS.CONVERSATION_UPDATED,
      {
        id: conversationId,
        ...(dto.name ? { name: dto.name } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
      },
    );

    return this.getConversation(conversationId, userId);
  }

  async addMembers(
    conversationId: string,
    userId: string,
    dto: AddMembersDto,
  ): Promise<ConversationView> {
    return this.redis.withLock(`lock:conversation:${conversationId}:members`, async () => {
      const conv = await this.convsRepo.findOneForUser(conversationId, userId);
      if (!conv) throw new NotFoundException('Conversation not found');
      if (conv.type !== 'GROUP') throw new BadRequestException('Not a group');

      await this.assertGroupAdmin(conversationId, userId);

      const inviter = conv.participants.find((p) => p.userId === userId);
      if (!inviter) throw new ForbiddenException('You are not a member of this conversation');
      const inviterFlags = getEffectivePermissions(
        inviter.role,
        (inviter as unknown as { permissions?: number }).permissions,
      );
      if (inviter.role !== 'OWNER' && (inviterFlags & Permission.CAN_INVITE_USERS) === 0) {
        throw new ForbiddenException('You do not have permission to invite users');
      }

      await this.assertStandaloneGroupMutation(conversationId);

      const activeMemberIds = new Set(
        conv.participants
          .filter((participant) => !participant.leftAt)
          .map((participant) => participant.userId),
      );
      const newMemberIds = [...new Set(dto.memberIds)].filter(
        (id) => id !== userId && !activeMemberIds.has(id),
      );
      // Re-adding an active participant would reset joinedAt and hide their earlier history.
      if (newMemberIds.length === 0) return this.getConversation(conversationId, userId);

      const existingUsersCount = await this.conversationsPrismaRepo.user.count({
        where: { id: { in: newMemberIds } },
      });
      if (existingUsersCount !== newMemberIds.length) {
        throw new NotFoundException('One or more users not found');
      }

      const block = await this.conversationsPrismaRepo.userBlock.findFirst({
        where: {
          OR: [
            { blockerId: { in: newMemberIds }, blockedId: userId },
            { blockerId: userId, blockedId: { in: newMemberIds } },
          ],
        },
      });
      if (block)
        throw new ForbiddenException('Cannot add members due to privacy settings / blocks');

      await this.assertGroupInvitationsAllowed(userId, newMemberIds);

      await this.convsRepo.addParticipants(conversationId, newMemberIds);
      return this.getConversation(conversationId, userId);
    });
  }

  async removeMember(conversationId: string, adminId: string, targetUserId: string): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, adminId);
    if (!conv) throw new NotFoundException('Conversation not found');
    if (conv.type !== 'GROUP') throw new BadRequestException('Not a group');

    const admin = conv.participants.find((p) => p.userId === adminId);
    if (!admin) {
      throw new ForbiddenException('Only admins can remove members');
    }
    const adminFlags = getEffectivePermissions(
      admin.role,
      (admin as unknown as { permissions?: number }).permissions,
    );

    if (admin.role !== 'OWNER' && (adminFlags & Permission.CAN_MANAGE_MEMBERS) === 0) {
      throw new ForbiddenException('Only admins can remove members');
    }

    await this.assertStandaloneGroupMutation(conversationId);

    const target = conv.participants.find((p) => p.userId === targetUserId);
    if (!target) throw new NotFoundException('User is not in this conversation');
    if (target.role === 'OWNER') {
      throw new ForbiddenException('Cannot remove the owner');
    }
    if (admin.role === 'ADMIN' && target.role === 'ADMIN') {
      throw new ForbiddenException('Admins cannot remove other admins');
    }

    await this.convsRepo.removeParticipant(conversationId, targetUserId);
  }

  async updateAdminPermissions(
    conversationId: string,
    ownerId: string,
    targetUserId: string,
    permissions: {
      permissions?: number | undefined;
      canEditGroup?: boolean | undefined;
      canDeleteMessages?: boolean | undefined;
      canManageMembers?: boolean | undefined;
      canPinMessages?: boolean | undefined;
      canInviteUsers?: boolean | undefined;
    },
  ): Promise<{ success: boolean; permissions: Record<string, boolean>; permissionsMask: number }> {
    const conv = await this.convsRepo.findOneForUser(conversationId, ownerId);
    if (!conv) throw new NotFoundException('Conversation not found');
    if (conv.type !== 'GROUP') {
      throw new BadRequestException('Admin permissions are only applicable to group conversations');
    }

    const owner = conv.participants.find((p) => p.userId === ownerId);
    if (!owner || owner.role !== 'OWNER') {
      throw new ForbiddenException('Only the group owner can customize admin permissions');
    }

    await this.assertStandaloneGroupMutation(conversationId);

    const target = conv.participants.find((p) => p.userId === targetUserId);
    if (!target) throw new NotFoundException('Target user not in group');
    if (target.role !== 'ADMIN') {
      throw new BadRequestException('Target user must have ADMIN role');
    }

    const currentMask =
      (target as unknown as { permissions?: number }).permissions ?? DEFAULT_ADMIN_PERMISSIONS;

    const finalMask =
      permissions.permissions !== undefined
        ? permissions.permissions
        : adminPermissionsToMask(permissions, currentMask);

    await this.convsRepo.updateParticipant(conversationId, targetUserId, {
      permissions: finalMask,
    });

    const flags = maskToAdminPermissions(finalMask);

    return {
      success: true,
      permissionsMask: finalMask,
      permissions: {
        ...flags,
        mask: finalMask as unknown as boolean,
      },
      ...flags,
    };
  }

  async leaveConversation(conversationId: string, userId: string): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');
    if (conv.type === 'DIRECT') {
      throw new BadRequestException('Cannot leave a direct conversation; delete it instead');
    }

    const p = conv.participants.find((p) => p.userId === userId);
    if (!p || p.leftAt) throw new NotFoundException('Not a member');

    await this.assertStandaloneGroupMutation(conversationId);

    if (p.role === 'OWNER') {
      const remaining = conv.participants.filter((item) => item.userId !== userId && !item.leftAt);
      if (remaining.length > 0) {
        const nextOwner = remaining.find((item) => item.role === 'ADMIN') || remaining[0];
        await this.convsRepo.updateParticipant(conversationId, nextOwner.userId, { role: 'OWNER' });
      }
    }

    await this.convsRepo.removeParticipant(conversationId, userId);

    const user = await this.conversationsPrismaRepo.user.findUnique({ where: { id: userId } });
    const userName = user?.displayName || user?.username || 'User';
    const sysMsg = await withUnreadWriteLock(
      this.conversationsPrismaRepo as unknown as any,
      { conversationIds: [conversationId] },
      (tx) =>
        tx.message.create({
          data: {
            conversationId,
            senderId: userId,
            messageType: 'SYSTEM',
            body: `${userName} left the group`,
          },
          omit: messageBodyOmit,
          include: messageInclude,
        }),
    );

    const participantIds = await this.convsRepo.findParticipantIds(conversationId);
    if (this.messageBodies) await this.messageBodies.hydrate(sysMsg);
    const mapped = this.mapper.mapMessage(sysMsg, userId, new Set());
    await this.broadcastToParticipants(
      conversationId,
      participantIds,
      WS_EVENTS.NEW_MESSAGE,
      {
        conversationId,
        message: mapped,
      },
      userId,
    );
    this.gateway?.emitConversationDeleted(conversationId, [userId]);
  }

  async transferOwnership(
    conversationId: string,
    userId: string,
    dto: TransferOwnershipDto,
  ): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');

    const owner = conv.participants.find((p) => p.userId === userId);
    if (!owner || owner.role !== 'OWNER') {
      throw new ForbiddenException('Only the owner can transfer ownership');
    }

    await this.assertStandaloneGroupMutation(conversationId);

    const newOwner = conv.participants.find((p) => p.userId === dto.newOwnerId);
    if (!newOwner) throw new NotFoundException('New owner not in conversation');

    await this.conversationsPrismaRepo.$transaction([
      this.conversationsPrismaRepo.conversationParticipant.update({
        where: { conversationId_userId: { conversationId, userId } },
        data: { role: 'MEMBER', permissions: DEFAULT_MEMBER_PERMISSIONS },
      }),
      this.conversationsPrismaRepo.conversationParticipant.update({
        where: { conversationId_userId: { conversationId, userId: dto.newOwnerId } },
        data: { role: 'OWNER', permissions: DEFAULT_OWNER_PERMISSIONS },
      }),
    ]);
  }

  async promoteMember(
    conversationId: string,
    adminId: string,
    targetUserId: string,
  ): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, adminId);
    if (!conv) throw new NotFoundException('Conversation not found');
    const admin = conv.participants.find((p) => p.userId === adminId);
    if (!admin || admin.role !== 'OWNER') {
      throw new ForbiddenException('Only the group owner can promote members to admin');
    }

    await this.assertStandaloneGroupMutation(conversationId);

    const target = conv.participants.find((p) => p.userId === targetUserId);
    if (!target) throw new NotFoundException('User not in group');

    await this.convsRepo.updateParticipant(conversationId, targetUserId, {
      role: 'ADMIN',
      permissions: DEFAULT_ADMIN_PERMISSIONS,
    });
  }

  async demoteMember(conversationId: string, adminId: string, targetUserId: string): Promise<void> {
    if (targetUserId === adminId) {
      throw new BadRequestException('Owner cannot demote themselves');
    }
    const conv = await this.convsRepo.findOneForUser(conversationId, adminId);
    if (!conv) throw new NotFoundException('Conversation not found');
    const admin = conv.participants.find((p) => p.userId === adminId);
    if (!admin || admin.role !== 'OWNER') {
      throw new ForbiddenException('Only owner can demote admins');
    }
    await this.assertStandaloneGroupMutation(conversationId);
    await this.convsRepo.updateParticipant(conversationId, targetUserId, {
      role: 'MEMBER',
      permissions: DEFAULT_MEMBER_PERMISSIONS,
    });
  }

  async setNickname(conversationId: string, userId: string, dto: SetNicknameDto): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');

    const target = conv.participants.find((p) => p.userId === dto.targetUserId);
    if (!target) throw new NotFoundException('Target user not in conversation');

    await this.convsRepo.updateParticipant(conversationId, dto.targetUserId, {
      nickname: dto.nickname ?? null,
    });
  }

  async setTheme(conversationId: string, userId: string, dto: SetThemeDto): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');

    const resolvedTheme =
      dto.theme === 'default' || !dto.theme || dto.theme.trim() === '' ? null : dto.theme;

    if (dto.applyToAll) {
      await this.convsRepo.setUserDefaultChatTheme(userId, resolvedTheme);
      await this.convsRepo.updateAllParticipantsForUser(userId, { theme: resolvedTheme });
    } else {
      await this.convsRepo.updateParticipant(conversationId, userId, { theme: resolvedTheme });
    }
  }

  async muteConversation(
    conversationId: string,
    userId: string,
    dto: MuteConversationDto,
  ): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');
    await this.convsRepo.updateParticipant(conversationId, userId, {
      muteLevel: dto.muteLevel,
      mutedUntil: dto.mutedUntil ? new Date(dto.mutedUntil) : null,
    });
  }

  async archiveConversation(conversationId: string, userId: string): Promise<ConversationView> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');
    await this.convsRepo.updateParticipant(conversationId, userId, {
      archivedAt: new Date(),
    });
    await this.convsRepo.touchUpdatedAt(conversationId);
    const updated = await this.getConversation(conversationId, userId);
    this.gateway?.emitToUser(userId, WS_EVENTS.CONVERSATION_UPDATED, updated);
    return updated;
  }

  async unarchiveConversation(conversationId: string, userId: string): Promise<ConversationView> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');
    await this.convsRepo.updateParticipant(conversationId, userId, {
      archivedAt: null,
    });
    await this.convsRepo.touchUpdatedAt(conversationId);
    const updated = await this.getConversation(conversationId, userId);
    this.gateway?.emitToUser(userId, WS_EVENTS.CONVERSATION_UPDATED, updated);
    return updated;
  }

  async blockUser(blockerId: string, blockedId: string): Promise<void> {
    if (blockerId === blockedId) throw new BadRequestException('Cannot block yourself');
    await this.conversationsPrismaRepo.userBlock.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId } },
      update: {},
      create: { blockerId, blockedId },
    });
  }

  async unblockUser(blockerId: string, blockedId: string): Promise<void> {
    await this.conversationsPrismaRepo.userBlock.deleteMany({
      where: { blockerId, blockedId },
    });
  }

  async getBlockedUsers(userId: string): Promise<UserSnapshot[]> {
    return this.convsRepo.findBlockedUsers(userId);
  }

  async getBlockRelationships(
    userId: string,
  ): Promise<{ blockedByMe: Set<string>; blockingMe: Set<string> }> {
    const rows = await this.conversationsPrismaRepo.userBlock.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });

    const blockedByMe = new Set<string>();
    const blockingMe = new Set<string>();
    for (const row of rows) {
      if (row.blockerId === userId) blockedByMe.add(row.blockedId);
      if (row.blockedId === userId) blockingMe.add(row.blockerId);
    }
    return { blockedByMe, blockingMe };
  }

  async getParticipantIds(conversationId: string): Promise<string[]> {
    return this.convsRepo.findParticipantIds(conversationId);
  }

  async reportUser(reporterId: string, reportedId: string, dto: ReportDto): Promise<void> {
    if (reporterId === reportedId) throw new BadRequestException('Cannot report yourself');
    await this.conversationsPrismaRepo.report.create({
      data: {
        reporterId,
        reportedId,
        messageId: dto.messageId ?? null,
        category: dto.category as ReportCategory,
        details: dto.details ?? null,
      },
    });
  }

  private async assertGroupAdmin(conversationId: string, userId: string): Promise<void> {
    const participants = await this.convsRepo.findParticipants(conversationId);
    const p = participants.find((p) => p.userId === userId);
    if (!p) {
      throw new ForbiddenException('Only admins can perform this action');
    }
    const pFlags = getEffectivePermissions(
      p.role,
      (p as unknown as { permissions?: number }).permissions,
    );
    if (
      p.role !== 'OWNER' &&
      (pFlags & Permission.IS_ADMIN) === 0 &&
      (pFlags & Permission.CAN_EDIT) === 0
    ) {
      throw new ForbiddenException('Only admins can perform this action');
    }
  }

  private async assertNotBlocked(userId: string, otherUserId: string): Promise<void> {
    const block = await this.conversationsPrismaRepo.userBlock.findFirst({
      where: {
        OR: [
          { blockerId: userId, blockedId: otherUserId },
          { blockerId: otherUserId, blockedId: userId },
        ],
      },
    });
    if (block) throw new ForbiddenException('User is blocked');
  }

  async assertMember(
    conversationId: string,
    userId: string,
    requireWritableChannel = false,
  ): Promise<void> {
    const p = await this.convsRepo.findParticipant(conversationId, userId);
    if (!p || p.leftAt) throw new ForbiddenException('Not a member of this conversation');
    if (requireWritableChannel) {
      const conversation = await this.convsRepo.findOneForUser(conversationId, userId);
      if (conversation?.communityChannel?.archivedAt)
        throw new ForbiddenException('This channel is archived. Restore it before posting.');
    }
  }

  private async assertStandaloneGroupMutation(conversationId: string): Promise<void> {
    if (await this.convsRepo.isCommunityChannel(conversationId)) {
      throw new ConflictException('Manage this channel through community settings');
    }
  }

  async touchUpdatedAt(conversationId: string): Promise<void> {
    await this.conversationsPrismaRepo.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() },
    });
  }

  async deleteConversation(conversationId: string, userId: string, forAll = false): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');

    const participant = conv.participants.find((p) => p.userId === userId);
    if (!participant || participant.leftAt) {
      throw new ForbiddenException('You are not an active participant in this conversation');
    }

    const participantIds = await this.convsRepo.findParticipantIds(conversationId);

    if (forAll) {
      if (conv.type === 'GROUP') {
        if (participant.role !== 'ADMIN' && participant.role !== 'OWNER') {
          throw new ForbiddenException('Only admins or owners can delete group for everyone');
        }
      }
      await this.assertStandaloneGroupMutation(conversationId);
      await withUnreadWriteLock(
        this.conversationsPrismaRepo as unknown as any,
        { conversationIds: [conversationId] },
        (tx) =>
          tx.conversation.delete({
            where: { id: conversationId },
          }),
      );
      this.gateway?.emitConversationDeleted(conversationId, participantIds);
    } else {
      await this.assertStandaloneGroupMutation(conversationId);
      if (conv.type === 'GROUP') {
        if (participant.role === 'OWNER') {
          const remaining = conv.participants.filter((p) => p.userId !== userId && !p.leftAt);
          if (remaining.length > 0) {
            const nextOwner = remaining.find((p) => p.role === 'ADMIN') || remaining[0];
            await this.convsRepo.updateParticipant(conversationId, nextOwner.userId, {
              role: 'OWNER',
            });
          }
        }
      }

      await this.convsRepo.updateParticipant(conversationId, userId, {
        leftAt: new Date(),
      });
      const messages = await this.conversationsPrismaRepo.message.findMany({
        where: { conversationId },
        select: { id: true },
      });
      if (messages.length > 0) {
        await withUnreadWriteLock(
          this.conversationsPrismaRepo as unknown as any,
          { conversationIds: [conversationId] },
          (tx) =>
            tx.messageDeletion.createMany({
              data: messages.map((m) => ({ messageId: m.id, userId })),
              skipDuplicates: true,
            }),
        );
      }

      this.gateway?.emitConversationDeleted(conversationId, [userId]);

      if (conv.type === 'GROUP') {
        const user = await this.conversationsPrismaRepo.user.findUnique({ where: { id: userId } });
        const userName = user?.displayName || user?.username || 'User';
        const sysMsg = await withUnreadWriteLock(
          this.conversationsPrismaRepo as unknown as any,
          { conversationIds: [conversationId] },
          (tx) =>
            tx.message.create({
              data: {
                conversationId,
                senderId: userId,
                messageType: 'SYSTEM',
                body: `${userName} left the group`,
              },
              omit: messageBodyOmit,
              include: messageInclude,
            }),
        );

        const remainingParticipantIds = participantIds.filter((id) => id !== userId);
        if (this.messageBodies) await this.messageBodies.hydrate(sysMsg);
        const mapped = this.mapper.mapMessage(sysMsg, userId, new Set());
        for (const remId of remainingParticipantIds) {
          this.gateway?.emitToUser(remId, WS_EVENTS.NEW_MESSAGE, {
            conversationId,
            message: mapped,
          });
        }
      }
    }
  }

  async clearHistory(conversationId: string, userId: string, forAll = false): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');

    const participant = conv.participants.find((p) => p.userId === userId);
    if (!participant || participant.leftAt) {
      throw new ForbiddenException('You are not an active participant in this conversation');
    }

    const participantIds = await this.convsRepo.findParticipantIds(conversationId);

    if (forAll) {
      if (conv.type === 'GROUP') {
        if (participant.role !== 'ADMIN' && participant.role !== 'OWNER') {
          throw new ForbiddenException('Only admins or owners can clear history for everyone');
        }
      }
      await this.assertStandaloneGroupMutation(conversationId);
      await withUnreadWriteLock(
        this.conversationsPrismaRepo as unknown as any,
        { conversationIds: [conversationId] },
        (tx) =>
          tx.message.updateMany({
            where: { conversationId },
            data: {
              body: null,
              messageType: 'DELETED',
              deletedAt: new Date(),
              deletedForAll: true,
            },
          }),
      );
      this.gateway?.emitMessagesCleared(conversationId, participantIds);
    } else {
      const messages = await this.conversationsPrismaRepo.message.findMany({
        where: { conversationId },
        select: { id: true },
      });
      if (messages.length > 0) {
        await withUnreadWriteLock(
          this.conversationsPrismaRepo as unknown as any,
          { conversationIds: [conversationId] },
          (tx) =>
            tx.messageDeletion.createMany({
              data: messages.map((m) => ({ messageId: m.id, userId })),
              skipDuplicates: true,
            }),
        );
      }
      this.gateway?.emitMessagesCleared(conversationId, [userId]);
    }
  }

  async pinConversation(conversationId: string, userId: string): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');
    await this.convsRepo.updateParticipant(conversationId, userId, {
      pinnedAt: new Date(),
    });
  }

  async unpinConversation(conversationId: string, userId: string): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');
    await this.convsRepo.updateParticipant(conversationId, userId, {
      pinnedAt: null,
    });
  }

  async markUnread(conversationId: string, userId: string): Promise<void> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');
    if (this.unreadProjection) {
      await this.unreadProjection.resetRead(conversationId, userId);
      return;
    }
    await this.convsRepo.updateParticipant(conversationId, userId, {
      lastReadAt: new Date(0),
    });
  }

  async uploadGroupAvatar(
    conversationId: string,
    userId: string,
    file: Express.Multer.File,
  ): Promise<{ avatarUrl: string }> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');
    if (conv.type !== 'GROUP') throw new BadRequestException('Not a group conversation');

    await this.assertGroupAdmin(conversationId, userId);

    await this.assertStandaloneGroupMutation(conversationId);

    if (!file || !Buffer.isBuffer(file.buffer)) {
      throw new BadRequestException('Invalid avatar file');
    }

    const { buffer: processedBuffer, contentType, ext } = await optimizeGroupAvatar(file.buffer);

    const bucket =
      this.configService.get<string>('R2_BUCKET') ??
      this.configService.get<string>('MINIO_BUCKET_AVATARS', 'avatars');
    const publicUrl =
      this.configService.get<string>('R2_PUBLIC_URL') ??
      this.configService.get<string>('MINIO_PUBLIC_URL') ??
      this.configService.get<string>('S3_PUBLIC_URL') ??
      'http://localhost:9000';

    const key = `group-avatars/${conversationId}.${ext}`;

    const avatarUrl = await uploadToStorageWithFallback(this.s3, {
      bucket,
      key,
      buffer: processedBuffer,
      contentType,
      publicUrl,
    });

    await this.conversationsPrismaRepo.conversation.update({
      where: { id: conversationId },
      data: { avatar: avatarUrl, updatedAt: new Date() },
    });

    const user = await this.conversationsPrismaRepo.user.findUnique({ where: { id: userId } });
    const userName = user?.displayName || user?.username || 'User';

    const sysMsg = await withUnreadWriteLock(
      this.conversationsPrismaRepo as unknown as any,
      { conversationIds: [conversationId] },
      (tx) =>
        tx.message.create({
          data: {
            conversationId,
            senderId: userId,
            messageType: 'SYSTEM',
            body: `User ${userName} updated the group icon`,
          },
          omit: messageBodyOmit,
          include: messageInclude,
        }),
    );

    const participantIds = await this.convsRepo.findParticipantIds(conversationId);
    if (this.messageBodies) await this.messageBodies.hydrate(sysMsg);
    const mapped = this.mapper.mapMessage(sysMsg, userId, new Set());
    await this.broadcastToParticipants(conversationId, participantIds, WS_EVENTS.NEW_MESSAGE, {
      conversationId,
      message: mapped,
    });
    await this.broadcastToParticipants(
      conversationId,
      participantIds,
      WS_EVENTS.CONVERSATION_UPDATED,
      {
        id: conversationId,
        avatar: avatarUrl,
      },
    );

    return { avatarUrl };
  }

  async proposeTheme(conversationId: string, userId: string, theme: string): Promise<MessageView> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');
    if (conv.type !== 'DIRECT') {
      throw new BadRequestException('Shared themes can only be proposed in direct conversations');
    }

    const recipient = conv.participants.find((p) => p.userId !== userId);
    if (!recipient) {
      throw new BadRequestException('Direct conversation must have a recipient');
    }

    const [recipientPrivacy, isFollower] = await Promise.all([
      this.conversationsPrismaRepo.userPrivacy.findUnique({ where: { userId: recipient.userId } }),
      this.conversationsPrismaRepo.follow.findFirst({
        where: { followerId: userId, followingId: recipient.userId },
      }),
    ]);

    const setting = recipientPrivacy?.themeProposals ?? 'EVERYBODY';
    if (setting === 'NOBODY') {
      throw new ForbiddenException('This user does not accept theme proposals');
    }
    if (setting === 'CONTACTS' && !isFollower) {
      throw new ForbiddenException('This user only accepts theme proposals from followers/friends');
    }

    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const existingPending = await this.conversationsPrismaRepo.message.findFirst({
      where: {
        conversationId,
        messageType: 'THEME_PROPOSAL',
        createdAt: { gte: twentyFourHoursAgo },
        bodySearch: { contains: '"status":"PENDING"' },
      },
      select: { id: true },
    });
    if (existingPending) {
      throw new BadRequestException(
        'There is already an active theme proposal in this conversation. Please wait for response.',
      );
    }

    const user = await this.conversationsPrismaRepo.user.findUnique({ where: { id: userId } });
    const proposalData: ThemeProposalData = {
      proposedTheme: theme,
      status: 'PENDING',
      proposedByUserId: userId,
      proposedByUsername: user?.displayName || user?.username || 'User',
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    };

    const message = await withUnreadWriteLock(
      this.conversationsPrismaRepo as unknown as any,
      { conversationIds: [conversationId] },
      (tx) =>
        tx.message.create({
          data: {
            conversationId,
            senderId: userId,
            messageType: 'THEME_PROPOSAL',
            body: JSON.stringify(proposalData),
          },
          omit: messageBodyOmit,
          include: messageInclude,
        }),
    );

    if (this.messageBodies) await this.messageBodies.hydrate(message);
    await this.convsRepo.touchUpdatedAt(conversationId);

    const participantIds = await this.convsRepo.findParticipantIds(conversationId);
    for (const pid of participantIds) {
      const mapped = this.mapper.mapMessage(message, pid, new Set());
      this.gateway?.emitToUser(pid, WS_EVENTS.NEW_MESSAGE, {
        conversationId,
        message: mapped,
      });
      this.gateway?.emitToUser(pid, WS_EVENTS.THEME_PROPOSAL_CREATED, {
        conversationId,
        message: mapped,
      });
    }

    return this.mapper.mapMessage(message, userId, new Set());
  }

  async respondThemeProposal(
    conversationId: string,
    messageId: string,
    userId: string,
    action: 'ACCEPT' | 'DECLINE' | 'CANCEL',
  ): Promise<MessageView> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');

    const msg = await this.conversationsPrismaRepo.message.findUnique({
      where: { id: messageId },
      omit: messageBodyOmit,
      include: messageInclude,
    });
    if (!msg || msg.conversationId !== conversationId) {
      throw new NotFoundException('Theme proposal message not found');
    }
    if (this.messageBodies) await this.messageBodies.hydrate(msg);
    if (msg.messageType !== 'THEME_PROPOSAL' || !msg.body) {
      throw new BadRequestException('Message is not a theme proposal');
    }

    const proposalData = safeJsonParse<ThemeProposalData>(msg.body, { strict: false });
    if (!proposalData) {
      throw new BadRequestException('Corrupted theme proposal payload');
    }

    if (proposalData.status !== 'PENDING') {
      throw new BadRequestException(
        `Theme proposal is already ${proposalData.status.toLowerCase()}`,
      );
    }

    if (new Date(proposalData.expiresAt).getTime() < Date.now()) {
      throw new BadRequestException('Theme proposal has expired');
    }

    if (action === 'CANCEL') {
      if (proposalData.proposedByUserId !== userId) {
        throw new ForbiddenException('Only the proposal author can cancel it');
      }
      proposalData.status = 'CANCELLED';
    } else {
      if (proposalData.proposedByUserId === userId) {
        throw new BadRequestException('You cannot accept or decline your own theme proposal');
      }
      proposalData.status = action === 'ACCEPT' ? 'ACCEPTED' : 'DECLINED';
      proposalData.respondedByUserId = userId;
    }

    const updatedMsg = await this.conversationsPrismaRepo.message.update({
      where: { id: messageId },
      data: {
        body: JSON.stringify(proposalData),
        editedAt: new Date(),
      },
      omit: messageBodyOmit,
      include: messageInclude,
    });

    if (this.messageBodies) await this.messageBodies.hydrate(updatedMsg);

    if (action === 'ACCEPT') {
      await this.convsRepo.updateSharedTheme(conversationId, proposalData.proposedTheme);
      const participantIds = await this.convsRepo.findParticipantIds(conversationId);
      for (const pid of participantIds) {
        this.gateway?.emitToUser(pid, WS_EVENTS.CONVERSATION_SHARED_THEME_UPDATED, {
          conversationId,
          sharedTheme: proposalData.proposedTheme,
          sharedThemeUpdatedAt: new Date().toISOString(),
        });
      }
    }

    const participantIds = await this.convsRepo.findParticipantIds(conversationId);
    for (const pid of participantIds) {
      const mapped = this.mapper.mapMessage(updatedMsg, pid, new Set());
      this.gateway?.emitToUser(pid, WS_EVENTS.MESSAGE_EDITED, {
        conversationId,
        message: mapped,
      });
      this.gateway?.emitToUser(pid, WS_EVENTS.THEME_PROPOSAL_RESPONDED, {
        conversationId,
        message: mapped,
        action,
      });
    }

    return this.mapper.mapMessage(updatedMsg, userId, new Set());
  }

  async unlinkSharedTheme(conversationId: string, userId: string): Promise<{ success: boolean }> {
    const conv = await this.convsRepo.findOneForUser(conversationId, userId);
    if (!conv) throw new NotFoundException('Conversation not found');

    await this.convsRepo.updateSharedTheme(conversationId, null);

    const participantIds = await this.convsRepo.findParticipantIds(conversationId);
    for (const pid of participantIds) {
      this.gateway?.emitToUser(pid, WS_EVENTS.CONVERSATION_SHARED_THEME_UNLINKED, {
        conversationId,
      });
    }

    return { success: true };
  }

  private async assertGroupInvitationsAllowed(
    inviterId: string,
    memberIds: string[],
  ): Promise<void> {
    const context = await this.visibility.loadContext(memberIds, inviterId);
    if (
      memberIds.some(
        (memberId) => !this.visibility.resolve(PrivacyDimension.GROUP_INVITES, memberId, context),
      )
    ) {
      throw new ForbiddenException('One or more users do not allow this group invitation');
    }
  }

  private async broadcastToParticipants(
    conversationId: string,
    participantIds: string[],
    event: string,
    payload: unknown,
    excludedUserId?: string,
  ): Promise<void> {
    const DIRECT_FANOUT_THRESHOLD = 100;
    const targetIds = excludedUserId
      ? participantIds.filter((id) => id !== excludedUserId)
      : participantIds;

    if (targetIds.length > DIRECT_FANOUT_THRESHOLD && this.queueService) {
      await this.queueService.addGlobalEntityFanoutJob(
        conversationId,
        event,
        payload,
        excludedUserId,
      );
      return;
    }

    if (this.gateway) {
      for (const pid of targetIds) {
        this.gateway.emitToUser(pid, event, payload);
      }
    }
  }
}
