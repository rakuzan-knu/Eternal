import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { Readable } from 'node:stream';
import { ConversationsService } from '../conversations.service';
import { ConversationsPrismaRepository } from '../conversations-prisma.repository';
import type { IConversationsRepository } from '../../interfaces/conversations-repository.interface';
import type { IMessagesRepository } from '../../interfaces/messages-repository.interface';
import type { UsersService } from '../../../users/users.service';
import type { MessengerMapper } from '../../messenger.mapper';
import type { PrismaService } from '@common/prisma';
import type { ConfigService } from '@nestjs/config';
import type { MessengerGateway } from '../../gateway/messenger.gateway';
import type { RedisService } from '../../../redis/redis.service';
import { MuteLevel, ReportCategory, PrivacyDimension } from '@prisma/client';
import { Permission } from '@common/contracts';

describe('ConversationsService', () => {
  let service: ConversationsService;
  let mockConvsRepo: {
    findAllForUser: jest.Mock;
    findOneForUser: jest.Mock;
    findDirectBetween: jest.Mock;
    createDirect: jest.Mock;
    createGroup: jest.Mock;
    countUnread: jest.Mock;
    findParticipant: jest.Mock;
    findParticipants: jest.Mock;
    findParticipantIds: jest.Mock;
    findBlockedUsers: jest.Mock;
    addParticipants: jest.Mock;
    removeParticipant: jest.Mock;
    updateParticipant: jest.Mock;
    setUserDefaultChatTheme: jest.Mock;
    updateAllParticipantsForUser: jest.Mock;
    updateGroup: jest.Mock;
    updateSharedTheme: jest.Mock;
    touchUpdatedAt: jest.Mock;
    isCommunityChannel: jest.Mock;
  };
  let mockMessagesRepo: {
    create: jest.Mock;
  };
  let mockUsersService: {
    findById: jest.Mock;
  };
  let mockMapper: {
    mapConversation: jest.Mock;
    mapMessage: jest.Mock;
  };
  let mockPrisma: {
    user: {
      count: jest.Mock;
      findUnique: jest.Mock;
    };
    userBlock: {
      findMany: jest.Mock;
      findFirst: jest.Mock;
      upsert: jest.Mock;
      deleteMany: jest.Mock;
    };
    userPrivacy: {
      findUnique: jest.Mock;
    };
    follow: {
      findFirst: jest.Mock;
    };
    conversation: {
      update: jest.Mock;
      delete: jest.Mock;
    };
    conversationParticipant: {
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    message: {
      create: jest.Mock;
      findMany: jest.Mock;
      findFirst: jest.Mock;
      findUnique: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
    };
    messageDeletion: {
      createMany: jest.Mock;
    };
    report: {
      create: jest.Mock;
    };
    $transaction: jest.Mock;
    $queryRaw: jest.Mock;
  };
  let mockConfigService: {
    get: jest.Mock;
  };
  let mockGateway: {
    emitToUser: jest.Mock;
    emitConversationDeleted: jest.Mock;
    emitMessagesCleared: jest.Mock;
  };
  let privacy: { loadContext: jest.Mock; resolve: jest.Mock };

  const sampleDirectConv = {
    id: 'conv-1',
    type: 'DIRECT',
    name: null,
    participants: [
      { userId: 'usr-1', role: 'MEMBER', leftAt: null },
      { userId: 'usr-2', role: 'MEMBER', leftAt: null },
    ],
  };

  const sampleGroupConv = {
    id: 'conv-group',
    type: 'GROUP',
    name: 'Tech Group',
    participants: [
      { userId: 'usr-owner', role: 'OWNER', leftAt: null },
      { userId: 'usr-admin', role: 'ADMIN', leftAt: null },
      { userId: 'usr-member', role: 'MEMBER', leftAt: null },
    ],
  };

  beforeEach(() => {
    mockConvsRepo = {
      findAllForUser: jest.fn().mockResolvedValue([sampleDirectConv]),
      findOneForUser: jest.fn().mockResolvedValue(sampleDirectConv),
      findDirectBetween: jest.fn(),
      createDirect: jest.fn().mockResolvedValue(sampleDirectConv),
      createGroup: jest.fn().mockResolvedValue(sampleGroupConv),
      countUnread: jest.fn().mockResolvedValue(0),
      findParticipant: jest.fn().mockResolvedValue({ userId: 'usr-1', leftAt: null }),
      findParticipants: jest.fn().mockResolvedValue(sampleGroupConv.participants),
      findParticipantIds: jest.fn().mockResolvedValue(['usr-1', 'usr-2']),
      findBlockedUsers: jest.fn().mockResolvedValue([]),
      addParticipants: jest.fn().mockResolvedValue(undefined),
      removeParticipant: jest.fn().mockResolvedValue(undefined),
      updateParticipant: jest.fn().mockResolvedValue({}),
      setUserDefaultChatTheme: jest.fn().mockResolvedValue(undefined),
      updateAllParticipantsForUser: jest.fn().mockResolvedValue(undefined),
      updateGroup: jest.fn().mockResolvedValue({}),
      updateSharedTheme: jest.fn().mockResolvedValue({}),
      touchUpdatedAt: jest.fn().mockResolvedValue(undefined),
      isCommunityChannel: jest.fn().mockResolvedValue(false),
    };

    mockMessagesRepo = {
      create: jest.fn(),
    };

    mockUsersService = {
      findById: jest.fn().mockResolvedValue({ id: 'usr-2', username: 'user2' }),
    };

    mockMapper = {
      mapConversation: jest.fn().mockReturnValue({ id: 'conv-1' }),
      mapMessage: jest.fn().mockReturnValue({ id: 'msg-1', body: 'mapped message' }),
    };

    mockPrisma = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      user: {
        count: jest.fn().mockResolvedValue(1),
        findUnique: jest.fn().mockResolvedValue({ id: 'usr-1', displayName: 'User One' }),
      },
      userBlock: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue({}),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      userPrivacy: {
        findUnique: jest.fn().mockResolvedValue({ themeProposals: 'EVERYBODY' }),
      },
      follow: {
        findFirst: jest.fn().mockResolvedValue({ id: 'f-1' }),
      },
      conversation: {
        update: jest.fn().mockResolvedValue({}),
        delete: jest.fn().mockResolvedValue({}),
      },
      conversationParticipant: {
        update: jest.fn().mockResolvedValue({}),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      message: {
        create: jest.fn().mockResolvedValue({ id: 'm-1', conversationId: 'conv-1' }),
        findMany: jest.fn().mockResolvedValue([{ id: 'm-1' }]),
        findFirst: jest.fn().mockResolvedValue(null),
        findUnique: jest.fn().mockResolvedValue({
          id: 'msg-prop-1',
          conversationId: 'conv-1',
          messageType: 'THEME_PROPOSAL',
          body: JSON.stringify({
            proposedTheme: 'neon',
            status: 'PENDING',
            proposedByUserId: 'usr-1',
            expiresAt: new Date(Date.now() + 86400000).toISOString(),
          }),
        }),
        update: jest.fn().mockResolvedValue({ id: 'msg-prop-1' }),
        updateMany: jest.fn().mockResolvedValue({ count: 5 }),
      },
      messageDeletion: {
        createMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      report: {
        create: jest.fn().mockResolvedValue({}),
      },
      $transaction: jest
        .fn()
        .mockImplementation((p: unknown) =>
          typeof p === 'function'
            ? (p as (tx: unknown) => unknown)(mockPrisma)
            : Promise.all(p as Iterable<unknown>),
        ),
    };

    mockConfigService = {
      get: jest.fn((key: string, def?: string) => def ?? 'http://localhost:9000'),
    };

    mockGateway = {
      emitToUser: jest.fn(),
      emitConversationDeleted: jest.fn(),
      emitMessagesCleared: jest.fn(),
    };

    const mockRedis = {
      withLock: jest.fn(<T>(_key: string, action: () => Promise<T>) => action()),
    };

    service = new ConversationsService(
      mockConvsRepo as unknown as IConversationsRepository,
      mockMessagesRepo as unknown as IMessagesRepository,
      mockUsersService as unknown as UsersService,
      mockMapper as unknown as MessengerMapper,
      new ConversationsPrismaRepository(mockPrisma as unknown as PrismaService),
      mockConfigService as unknown as ConfigService,
      mockRedis as unknown as RedisService,
      mockGateway as unknown as MessengerGateway,
    );
    privacy = {
      loadContext: jest.fn().mockResolvedValue({}),
      resolve: jest.fn().mockReturnValue(true),
    };
    Object.assign(service, {
      visibility: privacy,
      family: {
        assertCanUse: jest.fn().mockResolvedValue(undefined),
        assertCanDirectMessage: jest.fn().mockResolvedValue(undefined),
      },
    });
  });

  it('denies family-restricted direct-conversation creation before any repository write', async () => {
    const deny = jest.fn().mockRejectedValue(new ForbiddenException('Family restriction'));
    Object.assign(service, { family: { assertCanUse: jest.fn(), assertCanDirectMessage: deny } });
    await expect(service.createDirect('usr-1', { participantId: 'usr-2' })).rejects.toThrow(
      ForbiddenException,
    );
    expect(mockConvsRepo.findDirectBetween).not.toHaveBeenCalled();
  });
  describe('getConversations & getConversation', () => {
    it('fetches conversations with unread counts and block context', async () => {
      const convs = await service.getConversations('usr-1');
      expect(convs).toHaveLength(1);
      expect(mockConvsRepo.findAllForUser).toHaveBeenCalledWith('usr-1');

      const one = await service.getConversation('conv-1', 'usr-1');
      expect(one.id).toBe('conv-1');
    });

    it('throws NotFoundException for nonexistent conversation', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(null);
      await expect(service.getConversation('missing', 'usr-1')).rejects.toThrow(NotFoundException);
    });
  });

  describe('createDirect & createGroup', () => {
    it('checks recipient messaging privacy before creating or reactivating a direct conversation', async () => {
      privacy.resolve.mockReturnValue(false);
      mockConvsRepo.findDirectBetween.mockResolvedValueOnce(sampleDirectConv);
      await expect(service.createDirect('usr-1', { participantId: 'usr-2' })).rejects.toThrow(
        ForbiddenException,
      );
      expect(privacy.loadContext).toHaveBeenCalledWith(['usr-2'], 'usr-1');
      expect(privacy.resolve).toHaveBeenCalledWith(
        PrivacyDimension.MESSAGES,
        'usr-2',
        expect.anything(),
      );
      expect(mockConvsRepo.findDirectBetween).not.toHaveBeenCalled();
      expect(mockConvsRepo.createDirect).not.toHaveBeenCalled();
      expect(mockPrisma.conversationParticipant.updateMany).not.toHaveBeenCalled();
    });

    it('checks every proposed group member before creating the group', async () => {
      mockPrisma.user.count.mockResolvedValueOnce(2);
      privacy.resolve.mockImplementation((_dimension, memberId) => memberId !== 'usr-member');
      await expect(
        service.createGroup('usr-owner', { name: 'Group', memberIds: ['usr-admin', 'usr-member'] }),
      ).rejects.toThrow(ForbiddenException);
      expect(privacy.loadContext).toHaveBeenCalledWith(['usr-admin', 'usr-member'], 'usr-owner');
      expect(privacy.resolve).toHaveBeenCalledWith(
        PrivacyDimension.GROUP_INVITES,
        'usr-member',
        expect.anything(),
      );
      expect(mockConvsRepo.createGroup).not.toHaveBeenCalled();
    });
    it('creates direct conversation or returns existing reactivated', async () => {
      // 1. Existing conversation
      mockConvsRepo.findDirectBetween.mockResolvedValueOnce(sampleDirectConv);
      const existing = await service.createDirect('usr-1', { participantId: 'usr-2' });
      expect(existing.id).toBe('conv-1');

      // 2. New conversation
      mockConvsRepo.findDirectBetween.mockResolvedValueOnce(null);
      const created = await service.createDirect('usr-1', { participantId: 'usr-2' });
      expect(created.id).toBe('conv-1');
    });

    it('creates group conversation with validation of member existence and blocks', async () => {
      mockPrisma.user.count.mockResolvedValueOnce(2);
      const group = await service.createGroup('usr-owner', {
        name: 'Tech Group',
        memberIds: ['usr-admin', 'usr-member'],
      });
      expect(group.id).toBe('conv-1');
      expect(mockConvsRepo.createGroup).toHaveBeenCalled();
    });

    it('throws ForbiddenException if a user blocked creator in createGroup', async () => {
      mockPrisma.userBlock.findFirst.mockResolvedValueOnce({ id: 'b-1' });
      await expect(
        service.createGroup('usr-1', { name: 'Group', memberIds: ['usr-2'] }),
      ).rejects.toThrow(ForbiddenException);
    });

    it.each([
      { blockerId: 'usr-1', blockedId: 'usr-2' },
      { blockerId: 'usr-2', blockedId: 'usr-1' },
    ])('checks group creation blocks in both directions (%j)', async (block) => {
      mockPrisma.userBlock.findFirst.mockResolvedValueOnce(block);
      await expect(
        service.createGroup('usr-1', { name: 'Group', memberIds: ['usr-2'] }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.userBlock.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [
            { blockerId: { in: ['usr-2'] }, blockedId: 'usr-1' },
            { blockerId: 'usr-1', blockedId: { in: ['usr-2'] } },
          ],
        },
      });
      expect(mockConvsRepo.createGroup).not.toHaveBeenCalled();
    });

    it('deduplicates group creation members and omits the creator', async () => {
      await service.createGroup('usr-1', { name: 'Group', memberIds: ['usr-1', 'usr-2', 'usr-2'] });
      expect(mockPrisma.user.count).toHaveBeenCalledWith({ where: { id: { in: ['usr-2'] } } });
      expect(mockConvsRepo.createGroup).toHaveBeenCalledWith(
        expect.objectContaining({ memberIds: ['usr-2'] }),
      );
    });
  });

  describe('updateGroup & member management', () => {
    it('rejects member additions when a proposed member disallows invitations', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      privacy.resolve.mockReturnValue(false);
      await expect(
        service.addMembers('conv-group', 'usr-owner', { memberIds: ['usr-new'] }),
      ).rejects.toThrow(ForbiddenException);
      expect(privacy.loadContext).toHaveBeenCalledWith(['usr-new'], 'usr-owner');
      expect(mockConvsRepo.addParticipants).not.toHaveBeenCalled();
      expect(mockPrisma.message.create).not.toHaveBeenCalled();
    });
    const avatarFile: Express.Multer.File = {
      fieldname: 'avatar',
      originalname: 'avatar.png',
      encoding: '7bit',
      mimetype: 'image/png',
      size: 6,
      stream: Readable.from([]),
      destination: '',
      filename: '',
      path: '',
      buffer: Buffer.from('avatar'),
    };

    it.each([
      ['metadata', () => service.updateGroup('conv-group', 'usr-owner', { name: 'Changed' })],
      ['avatar', () => service.uploadGroupAvatar('conv-group', 'usr-owner', avatarFile)],
      [
        'add member',
        () => service.addMembers('conv-group', 'usr-owner', { memberIds: ['usr-new'] }),
      ],
      ['remove member', () => service.removeMember('conv-group', 'usr-owner', 'usr-member')],
      [
        'permissions',
        () =>
          service.updateAdminPermissions('conv-group', 'usr-owner', 'usr-admin', {
            canEditGroup: true,
          }),
      ],
      ['leave', () => service.leaveConversation('conv-group', 'usr-owner')],
      [
        'transfer ownership',
        () => service.transferOwnership('conv-group', 'usr-owner', { newOwnerId: 'usr-admin' }),
      ],
      ['promote', () => service.promoteMember('conv-group', 'usr-owner', 'usr-member')],
      ['demote', () => service.demoteMember('conv-group', 'usr-owner', 'usr-admin')],
      ['delete for me', () => service.deleteConversation('conv-group', 'usr-owner', false)],
      ['delete for all', () => service.deleteConversation('conv-group', 'usr-owner', true)],
      ['clear for all', () => service.clearHistory('conv-group', 'usr-owner', true)],
    ])('prevents legacy %s from mutating a community channel', async (_operation, perform) => {
      mockConvsRepo.findOneForUser.mockResolvedValue(sampleGroupConv);
      mockConvsRepo.isCommunityChannel.mockResolvedValue(true);
      await expect(perform()).rejects.toThrow(ConflictException);
      expect(mockConvsRepo.isCommunityChannel).toHaveBeenCalledWith('conv-group');
      expect(mockConvsRepo.updateParticipant).not.toHaveBeenCalled();
      expect(mockConvsRepo.updateGroup).not.toHaveBeenCalled();
      expect(mockConvsRepo.addParticipants).not.toHaveBeenCalled();
      expect(mockConvsRepo.removeParticipant).not.toHaveBeenCalled();
      expect(mockPrisma.conversation.delete).not.toHaveBeenCalled();
      expect(mockPrisma.message.updateMany).not.toHaveBeenCalled();
      expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    });

    it('does not disclose channel membership before confirming the requester belongs to the conversation', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValue(null);
      await expect(
        service.addMembers('conv-group', 'outsider', { memberIds: ['usr-new'] }),
      ).rejects.toThrow(NotFoundException);
      await expect(service.deleteConversation('conv-group', 'outsider', true)).rejects.toThrow(
        NotFoundException,
      );
      expect(mockConvsRepo.isCommunityChannel).not.toHaveBeenCalled();
    });

    it('does not perform channel lookup before checking the caller role for privileged actions', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValue(sampleGroupConv);
      await expect(service.promoteMember('conv-group', 'usr-member', 'usr-admin')).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.deleteConversation('conv-group', 'usr-member', true)).rejects.toThrow(
        ForbiddenException,
      );
      await expect(service.clearHistory('conv-group', 'usr-member', true)).rejects.toThrow(
        ForbiddenException,
      );
      expect(mockConvsRepo.isCommunityChannel).not.toHaveBeenCalled();
    });

    it('retains personal clear history for community members without changing membership', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValue(sampleGroupConv);
      mockConvsRepo.isCommunityChannel.mockResolvedValue(true);
      await service.clearHistory('conv-group', 'usr-member', false);
      expect(mockConvsRepo.isCommunityChannel).not.toHaveBeenCalled();
      expect(mockPrisma.messageDeletion.createMany).toHaveBeenCalled();
      expect(mockConvsRepo.updateParticipant).not.toHaveBeenCalled();
      expect(mockConvsRepo.removeParticipant).not.toHaveBeenCalled();
    });

    it('updates group name and emits system message', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      await service.updateGroup('conv-group', 'usr-owner', { name: 'New Tech Group' });
      expect(mockConvsRepo.updateGroup).toHaveBeenCalled();
      expect(mockPrisma.message.create).toHaveBeenCalled();
    });

    it('adds members to group', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      await service.addMembers('conv-group', 'usr-owner', { memberIds: ['usr-new'] });
      expect(mockConvsRepo.addParticipants).toHaveBeenCalledWith('conv-group', ['usr-new']);
    });

    it('deduplicates incoming members and keeps existing member history intact', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      await service.addMembers('conv-group', 'usr-owner', {
        memberIds: ['usr-new', 'usr-new', 'usr-owner', 'usr-member'],
      });
      expect(mockPrisma.user.count).toHaveBeenCalledWith({ where: { id: { in: ['usr-new'] } } });
      expect(mockConvsRepo.addParticipants).toHaveBeenCalledWith('conv-group', ['usr-new']);
    });

    it('does not reset joinedAt when every requested member is already active', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      await service.addMembers('conv-group', 'usr-owner', {
        memberIds: ['usr-member', 'usr-owner'],
      });
      expect(mockPrisma.user.count).not.toHaveBeenCalled();
      expect(mockPrisma.userBlock.findFirst).not.toHaveBeenCalled();
      expect(mockConvsRepo.addParticipants).not.toHaveBeenCalled();
    });

    it('permits a previously departed member to rejoin after normal checks', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce({
        ...sampleGroupConv,
        participants: [
          ...sampleGroupConv.participants,
          { userId: 'usr-departed', role: 'MEMBER', leftAt: new Date('2026-01-01') },
        ],
      });
      await service.addMembers('conv-group', 'usr-owner', { memberIds: ['usr-departed'] });
      expect(mockConvsRepo.addParticipants).toHaveBeenCalledWith('conv-group', ['usr-departed']);
    });

    it('still authorizes an invitation before treating active members as a no-op', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce({
        ...sampleGroupConv,
        participants: [
          {
            userId: 'usr-member',
            role: 'MEMBER',
            leftAt: null,
            permissions: Permission.CAN_SEND_TEXT,
          },
        ],
      });
      await expect(
        service.addMembers('conv-group', 'usr-member', { memberIds: ['usr-member'] }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockConvsRepo.addParticipants).not.toHaveBeenCalled();
    });

    it.each([
      { blockerId: 'usr-owner', blockedId: 'usr-new' },
      { blockerId: 'usr-new', blockedId: 'usr-owner' },
    ])('rejects adding a blocked member in either direction (%j)', async (block) => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      mockPrisma.userBlock.findFirst.mockResolvedValueOnce(block);
      await expect(
        service.addMembers('conv-group', 'usr-owner', { memberIds: ['usr-new'] }),
      ).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.userBlock.findFirst).toHaveBeenCalledWith({
        where: {
          OR: [
            { blockerId: { in: ['usr-new'] }, blockedId: 'usr-owner' },
            { blockerId: 'usr-owner', blockedId: { in: ['usr-new'] } },
          ],
        },
      });
      expect(mockConvsRepo.addParticipants).not.toHaveBeenCalled();
    });

    it('removes member by admin / owner', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      await service.removeMember('conv-group', 'usr-owner', 'usr-member');
      expect(mockConvsRepo.removeParticipant).toHaveBeenCalledWith('conv-group', 'usr-member');

      // Admin removing owner -> Forbidden
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      await expect(service.removeMember('conv-group', 'usr-admin', 'usr-owner')).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('updates admin permissions', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      const res = await service.updateAdminPermissions('conv-group', 'usr-owner', 'usr-admin', {
        canEditGroup: true,
      });
      expect(res.success).toBe(true);
      expect(res.permissions.canEditGroup).toBe(true);
      expect(typeof res.permissionsMask).toBe('number');
      expect((res.permissionsMask & Permission.CAN_EDIT) !== 0).toBe(true);
    });

    it('promotes and demotes members', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      await service.promoteMember('conv-group', 'usr-owner', 'usr-member');
      expect(mockConvsRepo.updateParticipant).toHaveBeenCalledWith('conv-group', 'usr-member', {
        role: 'ADMIN',
        permissions: expect.any(Number),
      });

      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      await service.demoteMember('conv-group', 'usr-owner', 'usr-admin');
      expect(mockConvsRepo.updateParticipant).toHaveBeenCalledWith('conv-group', 'usr-admin', {
        role: 'MEMBER',
        permissions: expect.any(Number),
      });
    });

    it('transfers ownership', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      await service.transferOwnership('conv-group', 'usr-owner', { newOwnerId: 'usr-admin' });
      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });

    it('leaves conversation with automatic owner migration', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleGroupConv);
      await service.leaveConversation('conv-group', 'usr-owner');
      expect(mockConvsRepo.updateParticipant).toHaveBeenCalledWith('conv-group', 'usr-admin', {
        role: 'OWNER',
      });
      expect(mockConvsRepo.removeParticipant).toHaveBeenCalledWith('conv-group', 'usr-owner');
    });
  });

  describe('preferences, themes & actions', () => {
    it('sets nickname', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleDirectConv);
      await service.setNickname('conv-1', 'usr-1', { targetUserId: 'usr-2', nickname: 'Buddy' });
      expect(mockConvsRepo.updateParticipant).toHaveBeenCalledWith('conv-1', 'usr-2', {
        nickname: 'Buddy',
      });
    });

    it('sets theme per chat vs apply to all', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValue(sampleDirectConv);

      await service.setTheme('conv-1', 'usr-1', { theme: 'neon' });
      expect(mockConvsRepo.updateParticipant).toHaveBeenCalledWith('conv-1', 'usr-1', {
        theme: 'neon',
      });

      await service.setTheme('conv-1', 'usr-1', { theme: 'neon', applyToAll: true });
      expect(mockConvsRepo.setUserDefaultChatTheme).toHaveBeenCalledWith('usr-1', 'neon');
      expect(mockConvsRepo.updateAllParticipantsForUser).toHaveBeenCalledWith('usr-1', {
        theme: 'neon',
      });
    });

    it('mutes, archives, unarchives, pins, unpins, marks unread', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValue(sampleDirectConv);

      await service.muteConversation('conv-1', 'usr-1', {
        muteLevel: MuteLevel.MESSAGES_AND_CALLS,
        mutedUntil: new Date().toISOString(),
      });
      expect(mockConvsRepo.updateParticipant).toHaveBeenCalled();

      await service.archiveConversation('conv-1', 'usr-1');
      await service.unarchiveConversation('conv-1', 'usr-1');
      await service.pinConversation('conv-1', 'usr-1');
      await service.unpinConversation('conv-1', 'usr-1');
      await service.markUnread('conv-1', 'usr-1');
      expect(mockConvsRepo.updateParticipant).toHaveBeenCalledTimes(6);
    });

    it('blocks, unblocks, reports user and checks relationships', async () => {
      await service.blockUser('usr-1', 'usr-2');
      expect(mockPrisma.userBlock.upsert).toHaveBeenCalled();

      await service.unblockUser('usr-1', 'usr-2');
      expect(mockPrisma.userBlock.deleteMany).toHaveBeenCalled();

      await service.getBlockedUsers('usr-1');
      expect(mockConvsRepo.findBlockedUsers).toHaveBeenCalledWith('usr-1');

      const rels = await service.getBlockRelationships('usr-1');
      expect(rels.blockedByMe).toBeDefined();

      await service.reportUser('usr-1', 'usr-2', {
        category: ReportCategory.SPAM,
        details: 'spam',
      });
      expect(mockPrisma.report.create).toHaveBeenCalled();
    });

    it('deletes conversation forAll vs forMe', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleDirectConv);
      await service.deleteConversation('conv-1', 'usr-1', true);
      expect(mockPrisma.conversation.delete).toHaveBeenCalledWith({ where: { id: 'conv-1' } });
      expect(mockGateway.emitConversationDeleted).toHaveBeenCalled();

      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleDirectConv);
      await service.deleteConversation('conv-1', 'usr-1', false);
      expect(mockConvsRepo.updateParticipant).toHaveBeenCalledWith('conv-1', 'usr-1', {
        leftAt: expect.any(Date) as unknown,
      });
    });

    it('clears history forAll vs forMe', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleDirectConv);
      await service.clearHistory('conv-1', 'usr-1', true);
      expect(mockPrisma.message.updateMany).toHaveBeenCalled();

      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleDirectConv);
      await service.clearHistory('conv-1', 'usr-1', false);
      expect(mockPrisma.messageDeletion.createMany).toHaveBeenCalled();
    });
  });

  describe('theme proposals (propose, respond, unlink)', () => {
    it('proposes theme and validates recipient privacy', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleDirectConv);
      const res = await service.proposeTheme('conv-1', 'usr-1', 'cyberpunk');
      expect(res.id).toBe('msg-1');
      expect(mockPrisma.message.create).toHaveBeenCalled();
      expect(mockGateway.emitToUser).toHaveBeenCalled();
    });

    it('validates proposeTheme privacy settings and existing pending proposals', async () => {
      // Direct without recipient
      mockConvsRepo.findOneForUser.mockResolvedValueOnce({
        ...sampleDirectConv,
        participants: [{ userId: 'usr-1' }],
      });
      await expect(service.proposeTheme('conv-1', 'usr-1', 'cyberpunk')).rejects.toThrow(
        BadRequestException,
      );

      // Recipient privacy: NOBODY
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleDirectConv);
      mockPrisma.userPrivacy.findUnique.mockResolvedValueOnce({ themeProposals: 'NOBODY' });
      await expect(service.proposeTheme('conv-1', 'usr-1', 'cyberpunk')).rejects.toThrow(
        ForbiddenException,
      );

      // Recipient privacy: CONTACTS without follow relation
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleDirectConv);
      mockPrisma.userPrivacy.findUnique.mockResolvedValueOnce({ themeProposals: 'CONTACTS' });
      mockPrisma.follow.findFirst.mockResolvedValueOnce(null);
      await expect(service.proposeTheme('conv-1', 'usr-1', 'cyberpunk')).rejects.toThrow(
        ForbiddenException,
      );

      // Existing pending proposal in last 24h
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleDirectConv);
      mockPrisma.userPrivacy.findUnique.mockResolvedValueOnce({ themeProposals: 'EVERYBODY' });
      mockPrisma.message.findFirst.mockResolvedValueOnce({ id: 'pending-prop' });
      await expect(service.proposeTheme('conv-1', 'usr-1', 'cyberpunk')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('responds to theme proposal (accept, decline, cancel)', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValue(sampleDirectConv);

      // 1. Accept
      await service.respondThemeProposal('conv-1', 'msg-prop-1', 'usr-2', 'ACCEPT');
      expect(mockConvsRepo.updateSharedTheme).toHaveBeenCalledWith('conv-1', 'neon');

      // 2. Decline
      await service.respondThemeProposal('conv-1', 'msg-prop-1', 'usr-2', 'DECLINE');
      expect(mockPrisma.message.update).toHaveBeenCalled();

      // 3. Cancel (by proposer)
      await service.respondThemeProposal('conv-1', 'msg-prop-1', 'usr-1', 'CANCEL');
      expect(mockPrisma.message.update).toHaveBeenCalled();
    });

    it('validates respondThemeProposal edge cases', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValue(sampleDirectConv);

      // Missing or different convId
      mockPrisma.message.findUnique.mockResolvedValueOnce({
        id: 'msg-diff',
        conversationId: 'other-conv',
      });
      await expect(
        service.respondThemeProposal('conv-1', 'msg-diff', 'usr-2', 'ACCEPT'),
      ).rejects.toThrow(NotFoundException);

      // Not a theme proposal messageType
      mockPrisma.message.findUnique.mockResolvedValueOnce({
        id: 'msg-text',
        conversationId: 'conv-1',
        messageType: 'TEXT',
        body: 'Hello',
      });
      await expect(
        service.respondThemeProposal('conv-1', 'msg-text', 'usr-2', 'ACCEPT'),
      ).rejects.toThrow(BadRequestException);

      // Corrupted JSON body
      mockPrisma.message.findUnique.mockResolvedValueOnce({
        id: 'msg-corrupt',
        conversationId: 'conv-1',
        messageType: 'THEME_PROPOSAL',
        body: '{not-json',
      });
      await expect(
        service.respondThemeProposal('conv-1', 'msg-corrupt', 'usr-2', 'ACCEPT'),
      ).rejects.toThrow(BadRequestException);

      // Status not PENDING
      mockPrisma.message.findUnique.mockResolvedValueOnce({
        id: 'msg-done',
        conversationId: 'conv-1',
        messageType: 'THEME_PROPOSAL',
        body: JSON.stringify({
          status: 'ACCEPTED',
          expiresAt: new Date(Date.now() + 100000).toISOString(),
        }),
      });
      await expect(
        service.respondThemeProposal('conv-1', 'msg-done', 'usr-2', 'ACCEPT'),
      ).rejects.toThrow(BadRequestException);

      // Expired proposal
      mockPrisma.message.findUnique.mockResolvedValueOnce({
        id: 'msg-expired',
        conversationId: 'conv-1',
        messageType: 'THEME_PROPOSAL',
        body: JSON.stringify({
          status: 'PENDING',
          expiresAt: new Date(Date.now() - 100000).toISOString(),
        }),
      });
      await expect(
        service.respondThemeProposal('conv-1', 'msg-expired', 'usr-2', 'ACCEPT'),
      ).rejects.toThrow(BadRequestException);

      // Cancel by non-proposer
      mockPrisma.message.findUnique.mockResolvedValueOnce({
        id: 'msg-cancel-fail',
        conversationId: 'conv-1',
        messageType: 'THEME_PROPOSAL',
        body: JSON.stringify({
          status: 'PENDING',
          proposedByUserId: 'usr-1',
          expiresAt: new Date(Date.now() + 100000).toISOString(),
        }),
      });
      await expect(
        service.respondThemeProposal('conv-1', 'msg-cancel-fail', 'usr-2', 'CANCEL'),
      ).rejects.toThrow(ForbiddenException);

      // Accept by proposer self
      mockPrisma.message.findUnique.mockResolvedValueOnce({
        id: 'msg-self-accept',
        conversationId: 'conv-1',
        messageType: 'THEME_PROPOSAL',
        body: JSON.stringify({
          status: 'PENDING',
          proposedByUserId: 'usr-1',
          expiresAt: new Date(Date.now() + 100000).toISOString(),
        }),
      });
      await expect(
        service.respondThemeProposal('conv-1', 'msg-self-accept', 'usr-1', 'ACCEPT'),
      ).rejects.toThrow(BadRequestException);
    });

    it('unlinks shared theme', async () => {
      mockConvsRepo.findOneForUser.mockResolvedValueOnce(sampleDirectConv);
      const res = await service.unlinkSharedTheme('conv-1', 'usr-1');
      expect(res.success).toBe(true);
      expect(mockConvsRepo.updateSharedTheme).toHaveBeenCalledWith('conv-1', null);
    });
  });
  it('hydrates a theme proposal before parsing and enforcing author permissions', async () => {
    const message = {
      id: 'archived-proposal',
      conversationId: 'conv-1',
      messageType: 'THEME_PROPOSAL',
      body: null as string | null,
    };
    mockPrisma.message.findUnique.mockResolvedValueOnce(message);
    Object.assign(service, {
      messageBodies: {
        hydrate: async <T>(value: T): Promise<T> => {
          await Promise.resolve();
          message.body = JSON.stringify({
            status: 'PENDING',
            proposedByUserId: 'usr-1',
            expiresAt: new Date(Date.now() + 100000).toISOString(),
          });
          return value;
        },
      },
    });

    await expect(
      service.respondThemeProposal('conv-1', message.id, 'usr-2', 'CANCEL'),
    ).rejects.toThrow(ForbiddenException);
    expect(mockPrisma.message.update).not.toHaveBeenCalled();
    expect(mockPrisma.message.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        omit: { bodySearch: true, bodyDigest: true },
      }),
    );
  });
});
