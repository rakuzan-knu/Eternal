import type { JwtService } from '@nestjs/jwt';
import type { Mock } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { Socket, Server } from 'socket.io';
import { MessageType } from '@prisma/client';
import { ForbiddenException } from '@nestjs/common';
import { MessengerGateway, type AuthenticatedSocket } from '../messenger.gateway';
import type { MessagesService } from '../../messages/messages.service';
import type { ConversationsService } from '../../conversations/conversations.service';
import type { RedisService } from '../../../redis/redis.service';
import type { UsersService } from '../../../users/users.service';
import type { VisibilityResolver } from '../../../users/privacy/visibility.resolver';
import { WS_EVENTS } from '../../events/ws-events';

describe('MessengerGateway', () => {
  let gateway: MessengerGateway;
  let mockJwtService: {
    decode: jest.Mock;
    verifyAsync: jest.Mock;
  };
  let mockConfigService: {
    get: jest.Mock;
  };
  let mockMessagesService: {
    assertCanSend: jest.Mock;
    send: jest.Mock;
    markRead: jest.Mock;
    edit: jest.Mock;
    delete: jest.Mock;
    forward: jest.Mock;
    addReaction: jest.Mock;
    removeReaction: jest.Mock;
    pinMessage: jest.Mock;
    unpinMessage: jest.Mock;
    messagesRepo: {
      findOne: jest.Mock;
    };
  };
  let mockConvsService: {
    getConversation: jest.Mock;
    assertMember: jest.Mock;
    touchUpdatedAt: jest.Mock;
    getParticipantIds: jest.Mock;
    getBlockRelationships: jest.Mock;
  };
  let mockRedisService: {
    get: jest.Mock;
    set: jest.Mock;
    del: jest.Mock;
    sadd: jest.Mock;
    srem: jest.Mock;
    scard: jest.Mock;
    incr: jest.Mock;
    zadd: jest.Mock;
    zremrangebyrank: jest.Mock;
    zrangebyscore: jest.Mock;
    expire: jest.Mock;
    exists: jest.Mock;
    acquireLock: jest.Mock;
    releaseLock: jest.Mock;
    getClient: jest.Mock;
  };
  let mockUsersService: {
    findById: jest.Mock;
    getFollowers: jest.Mock;
    touchLastSeen: jest.Mock;
  };
  let mockVisibility: {
    loadContext: jest.Mock;
    resolve: jest.Mock;
    resolvePresenceAudience: jest.Mock;
  };
  let mockServer: {
    to: jest.Mock;
    emit: jest.Mock;
    on: Mock<(event: string, listener: (payload: unknown) => void) => void>;
    off: jest.Mock;
    serverSideEmit: jest.Mock;
    local: { disconnectSockets: jest.Mock };
    sockets: Map<string, Socket>;
  };
  let mockSocket: {
    id: string;
    handshake: {
      headers: Record<string, string>;
      auth?: Record<string, string>;
    };
    emit: jest.Mock;
    disconnect: jest.Mock;
    userId: string;
    join: jest.Mock;
    leave: jest.Mock;
  };

  const sampleMsg = {
    id: 'msg-1',
    conversationId: 'conv-1',
    senderId: 'usr-1',
    body: 'Hello',
    createdAt: new Date().toISOString(),
  };

  beforeEach(() => {
    mockJwtService = {
      decode: jest.fn().mockReturnValue({ header: { alg: 'HS256' } }),
      verifyAsync: jest.fn().mockResolvedValue({ sub: 'usr-1', type: 'access' }),
    };

    mockConfigService = {
      get: jest.fn().mockReturnValue('jwt-secret'),
    };

    mockMessagesService = {
      assertCanSend: jest.fn().mockResolvedValue(undefined),
      send: jest.fn().mockResolvedValue(sampleMsg),
      markRead: jest.fn().mockResolvedValue(true),
      edit: jest.fn().mockResolvedValue({ ...sampleMsg, body: 'Edited' }),
      delete: jest.fn().mockResolvedValue({ messageId: 'msg-1', deletedForAll: true }),
      forward: jest.fn().mockResolvedValue([sampleMsg]),
      addReaction: jest.fn().mockResolvedValue(sampleMsg),
      removeReaction: jest.fn().mockResolvedValue(sampleMsg),
      pinMessage: jest.fn().mockResolvedValue(undefined),
      unpinMessage: jest.fn().mockResolvedValue(undefined),
      messagesRepo: {
        findOne: jest.fn().mockResolvedValue(sampleMsg),
      },
    };

    mockConvsService = {
      getConversation: jest.fn(),
      assertMember: jest.fn().mockResolvedValue(undefined),
      touchUpdatedAt: jest.fn().mockResolvedValue(undefined),
      getParticipantIds: jest.fn().mockResolvedValue(['usr-1', 'usr-2']),
      getBlockRelationships: jest.fn().mockResolvedValue({
        blockedByMe: new Set(),
        blockingMe: new Set(),
      }),
    };

    mockRedisService = {
      get: jest.fn().mockResolvedValue('0'),
      set: jest.fn().mockResolvedValue('OK'),
      del: jest.fn().mockResolvedValue(1),
      sadd: jest.fn().mockResolvedValue(1),
      srem: jest.fn().mockResolvedValue(1),
      scard: jest.fn().mockResolvedValue(0),
      incr: jest.fn().mockResolvedValue(1),
      zadd: jest.fn().mockResolvedValue(1),
      zremrangebyrank: jest.fn().mockResolvedValue(0),
      zrangebyscore: jest.fn().mockResolvedValue([]),
      expire: jest.fn().mockResolvedValue(1),
      exists: jest.fn().mockResolvedValue(0),
      acquireLock: jest.fn().mockResolvedValue('token-123'),
      releaseLock: jest.fn().mockResolvedValue(true),
      getClient: jest.fn().mockReturnValue({
        multi: jest.fn().mockReturnValue({
          zremrangebyscore: jest.fn().mockReturnThis(),
          zadd: jest.fn().mockReturnThis(),
          zcard: jest.fn().mockReturnThis(),
          pexpire: jest.fn().mockReturnThis(),
          exec: jest.fn().mockResolvedValue([null, null, [null, 1], null]),
        }),
      }),
    };

    mockUsersService = {
      findById: jest.fn().mockResolvedValue({ id: 'usr-1', isBanned: false }),
      getFollowers: jest.fn(),
      touchLastSeen: jest.fn().mockResolvedValue(undefined),
    };

    mockVisibility = {
      loadContext: jest.fn().mockResolvedValue({}),
      resolve: jest.fn().mockReturnValue(true),
      resolvePresenceAudience: jest.fn().mockResolvedValue(new Set(['usr-2'])),
    };

    const emitFn = jest.fn();
    mockServer = {
      to: jest.fn().mockReturnValue({ emit: emitFn }),
      emit: emitFn,
      on: vi.fn<(event: string, listener: (payload: unknown) => void) => void>(),
      off: jest.fn(),
      serverSideEmit: jest.fn(),
      local: { disconnectSockets: jest.fn() },
      sockets: new Map(),
    };

    mockSocket = {
      id: 'sock-1',
      handshake: {
        headers: { authorization: 'Bearer valid-jwt-token' },
      },
      emit: jest.fn(),
      disconnect: jest.fn(),
      userId: 'usr-1',
      join: jest.fn().mockResolvedValue(undefined),
      leave: jest.fn().mockResolvedValue(undefined),
    };

    gateway = new MessengerGateway(
      mockJwtService as unknown as JwtService,
      mockConfigService as unknown as ConfigService,
      mockMessagesService as unknown as MessagesService,
      mockConvsService as unknown as ConversationsService,
      mockRedisService as unknown as RedisService,
      mockUsersService as unknown as UsersService,
      mockVisibility as unknown as VisibilityResolver,
    );

    Object.assign(gateway, { server: mockServer as unknown as Server });
  });

  describe('private channel delivery', () => {
    it('intersects delayed recipients with current access', async () => {
      mockConvsService.getParticipantIds.mockResolvedValue(['active', 'new-member']);
      const emit = jest.spyOn(gateway, 'emitToUser').mockImplementation(() => {});
      await gateway.emitNewMessageToParticipants(
        'channel',
        ['active', 'revoked', 'active'],
        sampleMsg,
      );
      expect(emit).toHaveBeenCalledTimes(1);
      expect(emit).toHaveBeenCalledWith('active', WS_EVENTS.NEW_MESSAGE, {
        conversationId: 'channel',
        message: sampleMsg,
      });
    });

    it('filters revoked content from reconnect replay while preserving retraction and sequence', async () => {
      const frame = (seq: number, event: string, payload: unknown) =>
        JSON.stringify({ seq, event, payload, timestamp: 1 });
      mockRedisService.get.mockResolvedValue('3');
      mockRedisService.zrangebyscore.mockResolvedValue([
        frame(1, WS_EVENTS.NEW_MESSAGE, { conversationId: 'private', message: sampleMsg }),
        frame(1, WS_EVENTS.CONVERSATION_UPDATED, { id: 'private', lastMessage: sampleMsg }),
        frame(1, 'call:updated', { call: { conversationId: 'private' } }),
        frame(2, WS_EVENTS.CONVERSATION_DELETED, { conversationId: 'private' }),
        frame(3, 'community:changed', { communityId: 'community' }),
      ]);
      mockConvsService.assertMember.mockRejectedValue(new ForbiddenException());
      const callback = jest.fn();
      await gateway.handleGatewayResume(
        mockSocket as unknown as AuthenticatedSocket,
        { sessionId: 'test-session', lastSeq: 0 },
        callback,
      );
      expect(callback).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'ok',
          currentSeq: 3,
          events: [expect.objectContaining({ seq: 2 }), expect.objectContaining({ seq: 3 })],
        }),
      );
      expect(mockConvsService.assertMember).toHaveBeenCalledTimes(1);
    });
  });

  describe('community access retraction', () => {
    it('does not evict a person who rejoined before an old outbox event arrives', async () => {
      mockConvsService.assertMember.mockResolvedValue(undefined);
      const rooms = jest.fn();
      Object.assign(mockServer, { in: rooms });
      const emit = jest.spyOn(gateway, 'emitToUser').mockImplementation(() => {});
      await gateway.emitCommunityChanged(
        'community',
        ['member'],
        ['rejoined'],
        ['channel'],
        'event',
      );
      expect(rooms).not.toHaveBeenCalled();
      expect(emit).not.toHaveBeenCalledWith(
        'rejoined',
        WS_EVENTS.CONVERSATION_DELETED,
        expect.anything(),
      );
      expect(emit).toHaveBeenCalledWith('rejoined', 'community:changed', {
        communityId: 'community',
        eventId: 'event',
      });
    });

    it('evicts only the departed user and retries when authorization cannot be checked', async () => {
      const leave = jest.fn();
      const rooms = jest.fn().mockReturnValue({ socketsLeave: leave });
      Object.assign(mockServer, { in: rooms });
      const emit = jest.spyOn(gateway, 'emitToUser').mockImplementation(() => {});
      mockConvsService.assertMember.mockRejectedValueOnce(new ForbiddenException());
      await gateway.emitCommunityChanged(
        'community',
        ['member'],
        ['departed'],
        ['channel'],
        'event',
      );
      expect(rooms).toHaveBeenCalledWith('user:departed');
      expect(leave).toHaveBeenCalledWith('channel');
      expect(emit).toHaveBeenCalledWith('departed', WS_EVENTS.CONVERSATION_DELETED, {
        conversationId: 'channel',
      });
      mockConvsService.assertMember.mockRejectedValueOnce(new Error('database unavailable'));
      await expect(
        gateway.emitCommunityChanged('community', [], ['departed'], ['channel'], 'retry'),
      ).rejects.toThrow('database unavailable');
    });

    it('never sends edited message content through a stale conversation room', async () => {
      mockConvsService.getParticipantIds.mockResolvedValue(['active']);
      const emit = jest.spyOn(gateway, 'emitToUser').mockImplementation(() => {});
      await gateway.emitMessageEdited('channel', sampleMsg);
      expect(emit).toHaveBeenCalledWith('active', WS_EVENTS.MESSAGE_EDITED, {
        conversationId: 'channel',
        message: sampleMsg,
      });
      expect(emit).not.toHaveBeenCalledWith('departed', expect.anything(), expect.anything());
      expect(mockServer.to).not.toHaveBeenCalledWith('channel');
    });

    it.each(['emitReactionAdded', 'emitReactionRemoved'] as const)(
      '%s resolves current membership instead of trusting old room subscriptions',
      async (method) => {
        mockConvsService.getParticipantIds.mockResolvedValue(['active']);
        const emit = jest.spyOn(gateway, 'emitToUser').mockImplementation(() => {});
        await gateway[method]('channel', sampleMsg);
        expect(emit).toHaveBeenCalledTimes(1);
        expect(emit.mock.calls[0][0]).toBe('active');
        expect(mockServer.to).not.toHaveBeenCalledWith('channel');
      },
    );
  });

  describe('connection & heartbeat', () => {
    it('authenticates socket on connection and emits GATEWAY_READY and joins user room', async () => {
      await gateway.handleConnection(mockSocket as unknown as Socket);

      expect(mockJwtService.verifyAsync).toHaveBeenCalledWith('valid-jwt-token', {
        secret: 'jwt-secret',
        algorithms: ['HS256'],
      });
      expect(mockSocket.join).toHaveBeenCalledWith('user:usr-1');
      expect(mockRedisService.sadd).toHaveBeenCalledWith('user:sockets:usr-1', 'sock-1');
      expect(mockSocket.emit).toHaveBeenCalledWith(
        WS_EVENTS.GATEWAY_READY,
        expect.objectContaining({ sessionId: 'sock-1' }),
      );
    });

    it('registers and clears socket timers cleanly', () => {
      const timer = setTimeout(() => {}, 10000);
      gateway.registerSocketTimer('sock-1', timer);
      expect(() => gateway.clearSocketTimers('sock-1')).not.toThrow();
    });

    it('extracts token from handshake.auth when headers are absent', async () => {
      const authSocket = {
        ...mockSocket,
        handshake: {
          headers: {},
          auth: { token: 'auth-token' },
        },
      };

      await gateway.handleConnection(authSocket as unknown as Socket);
      expect(mockJwtService.verifyAsync).toHaveBeenCalledWith('auth-token', {
        secret: 'jwt-secret',
        algorithms: ['HS256'],
      });
    });

    it('handles heartbeat', async () => {
      await gateway.handleHeartbeat(mockSocket as unknown as Socket & { userId: string });
      expect(mockRedisService.set).toHaveBeenCalledWith('user:presence:usr-1', 'online', 45);
    });

    it('disconnects socket when token verification fails', async () => {
      mockJwtService.verifyAsync.mockRejectedValueOnce(new Error('Invalid token'));

      await gateway.handleConnection(mockSocket as unknown as Socket);
      expect(mockSocket.disconnect).toHaveBeenCalledWith(true);
    });

    it('tracks socket disconnect and cleans up state and timers', async () => {
      const timer = setTimeout(() => {}, 10000);
      gateway.registerSocketTimer('sock-1', timer);
      await gateway.handleConnection(mockSocket as unknown as Socket);
      await gateway.handleDisconnect(mockSocket as unknown as Socket);

      expect(mockRedisService.srem).toHaveBeenCalledWith('user:sockets:usr-1', 'sock-1');
      expect(mockUsersService.touchLastSeen).toHaveBeenCalledWith('usr-1');
    });

    it('finishes offline cleanup without an unhandled rejection when Redis is closed', async () => {
      mockRedisService.getClient.mockReturnValue({
        zrem: () => Promise.reject(new Error('Connection is closed.')),
      });
      const unhandled: unknown[] = [];
      const onUnhandled = (error: unknown) => unhandled.push(error);
      process.on('unhandledRejection', onUnhandled);
      try {
        await gateway.handleDisconnect(mockSocket as unknown as Socket);
        await new Promise<void>((resolve) => setImmediate(resolve));
        expect(unhandled).toEqual([]);
        expect(mockUsersService.touchLastSeen).toHaveBeenCalledWith('usr-1');
      } finally {
        process.off('unhandledRejection', onUnhandled);
      }
    });
  });

  describe('message events', () => {
    it('handleSendMessage sends and broadcasts message', async () => {
      const cb = jest.fn();
      await gateway.handleSendMessage(
        mockSocket as unknown as Socket & { userId: string },
        { conversationId: 'conv-1', text: 'Hello', messageType: MessageType.TEXT },
        cb,
      );
      expect(mockMessagesService.send).toHaveBeenCalled();
      expect(cb).toHaveBeenCalledWith(expect.objectContaining({ status: 'ok' }));
    });

    it('handleMarkRead, handleTypingStart, handleTypingStop', async () => {
      await gateway.handleMarkRead(mockSocket as unknown as Socket & { userId: string }, {
        conversationId: 'conv-1',
        messageId: 'msg-1',
      });
      expect(mockMessagesService.markRead).toHaveBeenCalled();

      await gateway.handleTypingStart(mockSocket as unknown as Socket & { userId: string }, {
        conversationId: 'conv-1',
      });
      await gateway.handleTypingStop(mockSocket as unknown as Socket & { userId: string }, {
        conversationId: 'conv-1',
      });
    });

    it('handleJoin and handleLeave', async () => {
      await gateway.handleJoin(mockSocket as unknown as Socket & { userId: string }, {
        conversationId: 'conv-1',
      });
      expect(mockSocket.join).toHaveBeenCalledWith('conv-1');

      await gateway.handleLeave(mockSocket as unknown as Socket & { userId: string }, {
        conversationId: 'conv-1',
      });
      expect(mockSocket.leave).toHaveBeenCalledWith('conv-1');
    });

    it('handleEditMessage & handleDeleteMessage', async () => {
      const cbEdit = jest.fn();
      await gateway.handleEditMessage(
        mockSocket as unknown as Socket & { userId: string },
        { messageId: 'msg-1', body: 'New' },
        cbEdit,
      );
      expect(mockMessagesService.edit).toHaveBeenCalled();
      expect(cbEdit).toHaveBeenCalledWith(expect.objectContaining({ status: 'ok' }));

      const cbDel = jest.fn();
      await gateway.handleDeleteMessage(
        mockSocket as unknown as Socket & { userId: string },
        { messageId: 'msg-1', forAll: true },
        cbDel,
      );
      expect(mockMessagesService.delete).toHaveBeenCalled();
      expect(cbDel).toHaveBeenCalledWith(expect.objectContaining({ status: 'ok' }));
    });

    it('handleForwardMessage, handleAddReaction, handleRemoveReaction', async () => {
      const cbFwd = jest.fn();
      await gateway.handleForwardMessage(
        mockSocket as unknown as Socket & { userId: string },
        { messageId: 'msg-1', conversationIds: ['conv-1'] },
        cbFwd,
      );
      expect(mockMessagesService.forward).toHaveBeenCalled();

      const cbReact = jest.fn();
      await gateway.handleAddReaction(
        mockSocket as unknown as Socket & { userId: string },
        { messageId: 'msg-1', emoji: '❤️' },
        cbReact,
      );
      expect(mockMessagesService.addReaction).toHaveBeenCalled();

      const cbRem = jest.fn();
      await gateway.handleRemoveReaction(
        mockSocket as unknown as Socket & { userId: string },
        { messageId: 'msg-1', emoji: '❤️' },
        cbRem,
      );
      expect(mockMessagesService.removeReaction).toHaveBeenCalled();
    });

    it('handles reactions and pin/unpin failure callbacks', async () => {
      mockMessagesService.addReaction.mockRejectedValueOnce(new Error('Add reaction error'));
      const cbAddFail = jest.fn();
      await gateway.handleAddReaction(
        mockSocket as unknown as Socket & { userId: string },
        { messageId: 'msg-1', emoji: '❤️' },
        cbAddFail,
      );
      expect(cbAddFail).toHaveBeenCalledWith(expect.objectContaining({ status: 'error' }));

      mockMessagesService.removeReaction.mockRejectedValueOnce(new Error('Remove reaction error'));
      const cbRemFail = jest.fn();
      await gateway.handleRemoveReaction(
        mockSocket as unknown as Socket & { userId: string },
        { messageId: 'msg-1', emoji: '❤️' },
        cbRemFail,
      );
      expect(cbRemFail).toHaveBeenCalledWith(expect.objectContaining({ status: 'error' }));

      mockMessagesService.pinMessage.mockRejectedValueOnce(new Error('Pin error'));
      const cbPinFail = jest.fn();
      await gateway.handlePinMessage(
        mockSocket as unknown as Socket & { userId: string },
        { conversationId: 'conv-1', messageId: 'msg-1' },
        cbPinFail,
      );
      expect(cbPinFail).toHaveBeenCalledWith(expect.objectContaining({ status: 'error' }));

      mockMessagesService.unpinMessage.mockRejectedValueOnce(new Error('Unpin error'));
      const cbUnpinFail = jest.fn();
      await gateway.handleUnpinMessage(
        mockSocket as unknown as Socket & { userId: string },
        { conversationId: 'conv-1', messageId: 'msg-1' },
        cbUnpinFail,
      );
      expect(cbUnpinFail).toHaveBeenCalledWith(expect.objectContaining({ status: 'error' }));
    });

    it('handlePinMessage & handleUnpinMessage', async () => {
      const cbPin = jest.fn();
      await gateway.handlePinMessage(
        mockSocket as unknown as Socket & { userId: string },
        { conversationId: 'conv-1', messageId: 'msg-1' },
        cbPin,
      );
      expect(mockMessagesService.pinMessage).toHaveBeenCalled();

      const cbUnpin = jest.fn();
      await gateway.handleUnpinMessage(
        mockSocket as unknown as Socket & { userId: string },
        { conversationId: 'conv-1', messageId: 'msg-1' },
        cbUnpin,
      );
      expect(mockMessagesService.unpinMessage).toHaveBeenCalled();
    });
  });

  describe('showcase & story events and broadcasts', () => {
    afterEach(() => vi.unstubAllEnvs());

    it('delegates core activity updates to the messenger owner without a local broadcast', async () => {
      vi.stubEnv('SERVICE_ROLE', 'core');
      const payload = { userId: 'usr-1', activityStatus: { emoji: 'working' } };
      await gateway.handleShowcasePresenceUpdated(payload);
      expect(mockServer.serverSideEmit).toHaveBeenCalledWith('eternal:showcase-presence', payload);
      expect(mockServer.to).not.toHaveBeenCalled();
      gateway.onModuleDestroy();
      expect(mockServer.local.disconnectSockets).not.toHaveBeenCalled();
    });

    it('resolves forwarded presence audience on messenger and excludes blocked observers', async () => {
      vi.stubEnv('SERVICE_ROLE', 'messenger');
      const allowed = { ...mockSocket, id: 'allowed', emit: jest.fn() };
      const blocked = { ...mockSocket, id: 'blocked', emit: jest.fn() };
      mockJwtService.verifyAsync.mockResolvedValueOnce({ sub: 'usr-2', type: 'access' });
      await gateway.handleConnection(allowed as unknown as Socket);
      mockJwtService.verifyAsync.mockResolvedValueOnce({ sub: 'usr-3', type: 'access' });
      await gateway.handleConnection(blocked as unknown as Socket);
      mockServer.sockets.set('allowed', allowed as unknown as Socket);
      mockServer.sockets.set('blocked', blocked as unknown as Socket);
      allowed.emit.mockClear();
      blocked.emit.mockClear();
      mockVisibility.resolvePresenceAudience.mockResolvedValue(new Set(['usr-2']));
      Object.assign(gateway, {
        prisma: {
          profileShowcase: {
            findUnique: jest.fn().mockResolvedValue({ privacyActivity: 'PUBLIC' }),
          },
          follow: { findMany: jest.fn().mockResolvedValue([]) },
        },
      });
      Object.assign(mockServer, {
        in: jest.fn().mockReturnValue({ fetchSockets: jest.fn().mockResolvedValue([]) }),
      });
      const emit = jest.spyOn(gateway, 'emitToUser');
      gateway.afterInit();
      const listener = mockServer.on.mock.calls.find(
        ([event]) => event === 'eternal:showcase-presence',
      )?.[1];
      expect(listener).toBeDefined();
      if (!listener) throw new Error('Messenger did not register the cluster presence listener');
      listener({ userId: 'usr-1', activityStatus: { emoji: 'working' } });
      await vi.waitFor(() =>
        expect(emit).toHaveBeenCalledWith('usr-2', 'user:activity:changed', expect.anything()),
      );
      expect(mockVisibility.resolvePresenceAudience).toHaveBeenCalledWith('usr-1', [
        'usr-2',
        'usr-3',
      ]);
      expect(emit).not.toHaveBeenCalledWith('usr-3', 'user:activity:changed', expect.anything());
    });

    it('showcase subscriptions and presence update event', async () => {
      gateway.handleSubscribeShowcase(mockSocket as unknown as Socket, { targetUserId: 'u-1' });
      expect(mockSocket.join).toHaveBeenCalledWith('showcase:u-1');

      gateway.handleUnsubscribeShowcase(mockSocket as unknown as Socket, { targetUserId: 'u-1' });
      expect(mockSocket.leave).toHaveBeenCalledWith('showcase:u-1');

      await gateway.handleShowcasePresenceUpdated({ userId: 'u-1', activityStatus: {} });
      expect(mockServer.to).toHaveBeenCalledWith('showcase:u-1');
    });

    it('story subscriptions and onEvent handlers', async () => {
      Object.assign(gateway, {
        prisma: {
          story: {
            findUnique: jest.fn().mockResolvedValue({
              authorId: 'usr-1',
              expiresAt: new Date(Date.now() + 60000),
              privacy: 'ALL_FOLLOWERS',
            }),
          },
          follow: { findMany: jest.fn().mockResolvedValue([]) },
          closeFriend: { findMany: jest.fn().mockResolvedValue([]) },
          userBlock: { findMany: jest.fn().mockResolvedValue([]) },
        },
      });
      const ownerEmit = jest.spyOn(gateway, 'emitToUser');
      await gateway.handleSubscribeStory(mockSocket as unknown as Socket, { storyId: 's-1' });
      expect(mockSocket.join).toHaveBeenCalledWith('story:s-1');

      gateway.handleUnsubscribeStory(mockSocket as unknown as Socket, { storyId: 's-1' });
      expect(mockSocket.leave).toHaveBeenCalledWith('story:s-1');

      await gateway.handleStoryCreated({ authorId: 'a-1', story: {} });
      expect(ownerEmit).toHaveBeenCalledWith('a-1', 'story:new', expect.any(Object));
      expect(mockServer.to).toHaveBeenCalledWith('user:a-1');

      gateway.handleStoryViewed({
        storyId: 's-1',
        authorId: 'a-1',
        viewerId: 'v-1',
        viewer: {},
        viewedAt: '2026-08-28',
      });
      expect(ownerEmit).toHaveBeenCalledWith(
        'a-1',
        expect.stringMatching(/^story:/),
        expect.any(Object),
      );

      gateway.handleStoryReacted({
        storyId: 's-1',
        authorId: 'a-1',
        userId: 'u-1',
        user: {},
        emoji: '🔥',
        createdAt: '2026-08-28',
      });
      expect(ownerEmit).toHaveBeenCalledWith(
        'a-1',
        expect.stringMatching(/^story:/),
        expect.any(Object),
      );

      gateway.handleStoryPollVoted({
        storyId: 's-1',
        authorId: 'a-1',
        userId: 'u-1',
        pollResult: {},
        optionIndex: 0,
      });
      expect(mockServer.to).toHaveBeenCalledWith('story:s-1');
    });

    it('emitConversationDeleted and emitMessagesCleared broadcast to server and participant user channels', () => {
      gateway.emitConversationDeleted('conv-1', ['usr-1', 'usr-2']);
      expect(mockServer.to).toHaveBeenCalledWith('conv-1');

      gateway.emitMessagesCleared('conv-1', ['usr-1', 'usr-2']);
      expect(mockServer.to).toHaveBeenCalledWith('conv-1');
    });

    it('handleMessageDelivered broadcasts messageDelivered receipt to conversation', async () => {
      const cb = jest.fn();
      await gateway.handleMessageDelivered(
        mockSocket as unknown as AuthenticatedSocket,
        { conversationId: 'c1111111-1111-1111-1111-111111111111', messageId: 'msg-100' },
        cb,
      );

      expect(mockConvsService.assertMember).toHaveBeenCalledWith(
        'c1111111-1111-1111-1111-111111111111',
        'usr-1',
      );
      expect(mockServer.to).toHaveBeenCalledWith('c1111111-1111-1111-1111-111111111111');
      expect(mockServer.emit).toHaveBeenCalledWith(
        WS_EVENTS.MESSAGE_DELIVERED,
        expect.objectContaining({
          messageId: 'msg-100',
          deliveredToUserId: 'usr-1',
        }),
      );
      expect(cb).toHaveBeenCalledWith({ status: 'ok' });
    });

    it('handleClientHibernate and handleClientWake manage Redis hibernation flags and sequence numbers', async () => {
      const cbHibernate = jest.fn();
      await gateway.handleClientHibernate(
        mockSocket as unknown as AuthenticatedSocket,
        {},
        cbHibernate,
      );
      expect(mockRedisService.set).toHaveBeenCalledWith('user:hibernated:usr-1:sock-1', '1', 300);
      expect(cbHibernate).toHaveBeenCalledWith({ status: 'ok' });

      mockRedisService.get.mockResolvedValueOnce('42');
      const cbWake = jest.fn();
      await gateway.handleClientWake(mockSocket as unknown as AuthenticatedSocket, cbWake);
      expect(mockRedisService.del).toHaveBeenCalledWith('user:hibernated:usr-1:sock-1');
      expect(mockRedisService.set).toHaveBeenCalledWith('user:presence:usr-1', 'online', 60);
      expect(cbWake).toHaveBeenCalledWith({ status: 'ok', currentSeq: 42 });
    });

    it('handleSendMessage returns the first validation issue through the event and acknowledgement', async () => {
      const callback = vi.fn<NonNullable<Parameters<MessengerGateway['handleSendMessage']>[2]>>();
      await gateway.handleSendMessage(
        mockSocket as unknown as AuthenticatedSocket,
        { conversationId: 42, text: 'hello', clientMessageId: 'invalid-message', clientSeq: 3 },
        callback,
      );

      expect(mockMessagesService.send).not.toHaveBeenCalled();
      expect(callback).toHaveBeenCalledTimes(1);
      const response = callback.mock.calls[0]?.[0];
      expect(response?.error).toEqual(expect.any(String));
      expect(response).toMatchObject({
        status: 'error',
        clientMessageId: 'invalid-message',
        clientSeq: 3,
      });
      expect(mockSocket.emit).toHaveBeenCalledWith('error', { message: response?.error });
    });

    it('handleSendMessage sends message, caches idempotency key, and broadcasts NEW_MESSAGE', async () => {
      mockRedisService.get.mockResolvedValueOnce(null);
      const cb = jest.fn();
      await gateway.handleSendMessage(
        mockSocket as unknown as AuthenticatedSocket,
        {
          conversationId: 'c1111111-1111-1111-1111-111111111111',
          text: 'Hello world',
          clientMessageId: 'client-msg-123',
          messageType: MessageType.TEXT,
        },
        cb,
      );

      expect(mockMessagesService.send).toHaveBeenCalledTimes(1);
      expect(mockRedisService.set).toHaveBeenCalledWith(
        'idemp:msg:c1111111-1111-1111-1111-111111111111:usr-1:client-msg-123',
        JSON.stringify(sampleMsg),
        120,
      );
      expect(cb).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'ok',
          message: sampleMsg,
          clientMessageId: 'client-msg-123',
        }),
      );
    });

    it('handleSendMessage returns cached message and skips duplicate creation when clientMessageId is repeated', async () => {
      mockRedisService.get.mockResolvedValueOnce(JSON.stringify(sampleMsg));
      const cb = jest.fn();
      await gateway.handleSendMessage(
        mockSocket as unknown as AuthenticatedSocket,
        {
          conversationId: 'c1111111-1111-1111-1111-111111111111',
          text: 'Hello world duplicate',
          clientMessageId: 'client-msg-123',
          messageType: MessageType.TEXT,
        },
        cb,
      );

      expect(mockMessagesService.send).not.toHaveBeenCalled();
      expect(cb).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'ok',
          message: sampleMsg,
          clientMessageId: 'client-msg-123',
        }),
      );
    });
  });
});
