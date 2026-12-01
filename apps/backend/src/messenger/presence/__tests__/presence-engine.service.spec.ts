import { PresenceEngineService } from '../presence-engine.service';
import type { RedisService } from '../../../redis/redis.service';
import { WS_EVENTS } from '../../events/ws-events';
import type { Server } from 'socket.io';

describe('PresenceEngineService', () => {
  let service: PresenceEngineService;
  let mockRedisClient: {
    pipeline: jest.Mock;
    zscore: jest.Mock;
  };
  let mockPipeline: {
    zadd: jest.Mock;
    expire: jest.Mock;
    zremrangebyscore: jest.Mock;
    zscore: jest.Mock;
    exec: jest.Mock;
  };
  let mockRedisService: {
    getClient: jest.Mock;
  };
  let mockServer: {
    emit: jest.Mock;
  };

  beforeEach(() => {
    mockPipeline = {
      zadd: jest.fn().mockReturnThis(),
      expire: jest.fn().mockReturnThis(),
      zremrangebyscore: jest.fn().mockReturnThis(),
      zscore: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([]),
    };

    mockRedisClient = {
      pipeline: jest.fn().mockReturnValue(mockPipeline),
      zscore: jest.fn(),
    };

    mockRedisService = {
      getClient: jest.fn().mockReturnValue(mockRedisClient),
    };

    mockServer = {
      emit: jest.fn(),
    };

    service = new PresenceEngineService(mockRedisService as unknown as RedisService);
    service.setServer(mockServer as unknown as Server);
  });

  afterEach(() => {
    service.onModuleDestroy();
  });

  it('should ingest heartbeats in-memory with zero Redis queries on packet path', () => {
    service.recordHeartbeat('user-1');
    service.recordHeartbeat('user-2');

    // No pipeline created yet
    expect(mockRedisClient.pipeline).not.toHaveBeenCalled();
  });

  it('should flush aggregated heartbeats into Redis ZSET with sliding expiration', async () => {
    service.recordHeartbeat('user-1');
    service.recordHeartbeat('user-2');

    await service.flushHeartbeats();

    expect(mockRedisClient.pipeline).toHaveBeenCalled();
    expect(mockPipeline.zadd).toHaveBeenCalled();
    expect(mockPipeline.expire).toHaveBeenCalledWith(
      PresenceEngineService.PRESENCE_ZSET_KEY,
      86400,
    );
    expect(mockPipeline.zremrangebyscore).toHaveBeenCalled();
    expect(mockPipeline.exec).toHaveBeenCalled();
  });

  it('should track multi-device local sockets and state transitions', () => {
    const isFirstSocket = service.recordUserOnline('user-1', 'sock-1');
    expect(isFirstSocket).toBe(true);

    const isSecondSocket = service.recordUserOnline('user-1', 'sock-2');
    expect(isSecondSocket).toBe(false);

    expect(service.isLocallyConnected('user-1')).toBe(true);
    expect(service.getLocalSockets('user-1')).toEqual(['sock-1', 'sock-2']);

    const isFirstDisconnect = service.recordUserOffline('user-1', 'sock-1');
    expect(isFirstDisconnect).toBe(false);

    const isLastDisconnect = service.recordUserOffline('user-1', 'sock-2');
    expect(isLastDisconnect).toBe(true);

    expect(service.isLocallyConnected('user-1')).toBe(false);
  });

  it.each(['disconnect', 'force'] as const)(
    'preserves the offline transition during Redis shutdown: %s',
    async (mode) => {
      service.recordUserOnline('user-1', 'sock-1');
      mockRedisService.getClient.mockReturnValue({
        ...mockRedisClient,
        zrem: () => Promise.reject(new Error('Connection is closed.')),
      });
      const unhandled: unknown[] = [];
      const onUnhandled = (error: unknown) => unhandled.push(error);
      process.on('unhandledRejection', onUnhandled);
      try {
        const changed =
          mode === 'disconnect'
            ? service.recordUserOffline('user-1', 'sock-1')
            : service.forceUserOffline('user-1');
        expect(changed).toBe(true);
        expect(service.isLocallyConnected('user-1')).toBe(false);
        await new Promise<void>((resolve) => setImmediate(resolve));
        expect(unhandled).toEqual([]);
      } finally {
        process.off('unhandledRejection', onUnhandled);
      }
    },
  );

  it('should batch broadcast presence transitions every 2.5-3 seconds', async () => {
    const mockRoomEmit = jest.fn();
    (mockServer as unknown as { sockets: { sockets: Map<string, unknown> } }).sockets = {
      sockets: new Map([['s1', { data: { userId: 'viewer-1' } }]]),
    };
    (mockServer as unknown as { to: jest.Mock }).to = jest
      .fn()
      .mockReturnValue({ emit: mockRoomEmit });
    service.setVisibilityFilter(async (subjects) => subjects);

    service.recordUserOnline('user-3', 'sock-3');
    await service.flushPresenceBatch(); // flush initial connection

    mockRoomEmit.mockClear();

    service.recordUserOnline('user-1', 'sock-1');
    service.recordUserOnline('user-2', 'sock-2');
    service.recordUserOffline('user-3', 'sock-3');

    await service.flushPresenceBatch();

    const anyOnline: unknown = expect.arrayContaining(['user-1', 'user-2']);
    const anyNumber: unknown = expect.any(Number);
    expect(mockRoomEmit).toHaveBeenCalledWith(
      WS_EVENTS.PRESENCE_BATCH,
      expect.objectContaining({
        online: anyOnline,
        offline: ['user-3'],
        timestamp: anyNumber,
      }),
    );
  });

  it('should resolve online users without executing SQL queries', async () => {
    service.recordUserOnline('user-1', 'sock-1'); // local socket

    mockPipeline.exec.mockResolvedValueOnce([
      [null, (Date.now() - 5000).toString()], // user-2 online in redis
      [null, (Date.now() - 100000).toString()], // user-3 expired/offline
    ]);

    const online = await service.getOnlineUserIds(['user-1', 'user-2', 'user-3']);
    expect(online).toContain('user-1');
    expect(online).toContain('user-2');
    expect(online).not.toContain('user-3');
  });

  it('should return single user online status accurately', async () => {
    mockRedisClient.zscore.mockResolvedValueOnce((Date.now() - 5000).toString());
    const isOnline = await service.isUserOnline('remote-user');
    expect(isOnline).toBe(true);

    mockRedisClient.zscore.mockResolvedValueOnce((Date.now() - 120000).toString());
    const isExpired = await service.isUserOnline('stale-user');
    expect(isExpired).toBe(false);
  });
});
