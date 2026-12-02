import { describe, expect, it, vi } from 'vitest';
import { Code, ConnectError, createRouterTransport } from '@connectrpc/connect';
import { AccessDenyReason } from '@social-network/shared-proto';
import { UserAccessLocalService } from './user-access.local.service';
import type { UserAccessRepository } from './user-access.repository';
import { createUserAccessConnectRoutes } from './user-access.connect.routes';
import { UserAccessRpcClient } from './user-access.client';

function createMockRepository(overrides?: Partial<UserAccessRepository>): UserAccessRepository {
  return {
    findUsersBanStatus: vi.fn().mockResolvedValue([
      { id: 'u1', isBanned: false, bannedReason: null, bannedAt: null },
      { id: 'u2', isBanned: false, bannedReason: null, bannedAt: null },
    ]),
    findBlockPairs: vi.fn().mockResolvedValue([]),
    ...overrides,
  } as unknown as UserAccessRepository;
}

describe('Internal RPC — UserAccessService contract & ConnectRPC adapter', () => {
  describe('feature flag routing (INTERNAL_RPC_ENABLED)', () => {
    it('defaults to direct local call when INTERNAL_RPC_ENABLED is unset or false', () => {
      const localService = new UserAccessLocalService(createMockRepository());
      const client = new UserAccessRpcClient(localService);

      expect(
        client.shouldUseRemoteRpc({ SERVICE_ROLE: 'messenger', CORE_API_URL: 'http://core:3000' }),
      ).toBe(false);
      expect(
        client.shouldUseRemoteRpc({
          INTERNAL_RPC_ENABLED: 'false',
          SERVICE_ROLE: 'messenger',
          CORE_API_URL: 'http://core:3000',
        }),
      ).toBe(false);
    });

    it('keeps direct local call on core and all roles even when INTERNAL_RPC_ENABLED=true', () => {
      const localService = new UserAccessLocalService(createMockRepository());
      const client = new UserAccessRpcClient(localService);

      expect(
        client.shouldUseRemoteRpc({
          INTERNAL_RPC_ENABLED: 'true',
          SERVICE_ROLE: 'core',
          CORE_API_URL: 'http://core:3000',
        }),
      ).toBe(false);
      expect(
        client.shouldUseRemoteRpc({
          INTERNAL_RPC_ENABLED: 'true',
          SERVICE_ROLE: 'all',
          CORE_API_URL: 'http://core:3000',
        }),
      ).toBe(false);
    });

    it('enables remote ConnectRPC on non-core roles when INTERNAL_RPC_ENABLED=true and core URL is set', () => {
      const localService = new UserAccessLocalService(createMockRepository());
      const client = new UserAccessRpcClient(localService);

      expect(
        client.shouldUseRemoteRpc({
          INTERNAL_RPC_ENABLED: 'true',
          SERVICE_ROLE: 'messenger',
          CORE_API_URL: 'http://core:3000',
        }),
      ).toBe(true);
    });
  });

  describe('direct local execution (0 network hops)', () => {
    it('allows interaction when neither user is banned or blocked', async () => {
      const repo = createMockRepository();
      const localService = new UserAccessLocalService(repo);
      const client = new UserAccessRpcClient(localService);

      const res = await client.checkUserAccess(
        { actorUserId: 'u1', targetUserId: 'u2' },
        { env: { INTERNAL_RPC_ENABLED: 'false', SERVICE_ROLE: 'messenger' } },
      );

      expect(res).toEqual({
        allowed: true,
        actorBanned: false,
        targetBanned: false,
        actorBlockedTarget: false,
        targetBlockedActor: false,
        denyReason: AccessDenyReason.UNSPECIFIED,
      });
    });

    it('denies interaction when target blocked actor', async () => {
      const repo = createMockRepository({
        findBlockPairs: vi.fn().mockResolvedValue([{ blockerId: 'u2', blockedId: 'u1' }]),
      });
      const localService = new UserAccessLocalService(repo);
      const client = new UserAccessRpcClient(localService);

      const res = await client.checkUserAccess(
        { actorUserId: 'u1', targetUserId: 'u2' },
        { env: { INTERNAL_RPC_ENABLED: 'false', SERVICE_ROLE: 'messenger' } },
      );

      expect(res.allowed).toBe(false);
      expect(res.targetBlockedActor).toBe(true);
      expect(res.actorBlockedTarget).toBe(false);
      expect(res.denyReason).toBe(AccessDenyReason.TARGET_BLOCKED_ACTOR);
    });
  });

  describe('ConnectRPC Protobuf transport contract', () => {
    it('round-trips CheckUserAccess, CheckUserBan, and CheckBlockStatus over ConnectRPC', async () => {
      const bannedAt = new Date('2026-01-15T12:00:00.000Z');
      const repo = createMockRepository({
        findUsersBanStatus: vi.fn().mockImplementation(async (ids: string[]) => {
          const all = [
            { id: 'u1', isBanned: false, bannedReason: null, bannedAt: null },
            { id: 'u2', isBanned: true, bannedReason: 'spam', bannedAt },
          ];
          return all.filter((u) => ids.includes(u.id));
        }),
        findBlockPairs: vi.fn().mockResolvedValue([{ blockerId: 'u1', blockedId: 'u2' }]),
      });

      const secret = 'internal-rpc-test-secret-1234';
      const localService = new UserAccessLocalService(repo);
      const transport = createRouterTransport(
        createUserAccessConnectRoutes(localService, { INTERNAL_RPC_SHARED_SECRET: secret }),
      );
      const client = new UserAccessRpcClient(localService);
      const env = {
        INTERNAL_RPC_ENABLED: 'true',
        SERVICE_ROLE: 'messenger',
        INTERNAL_RPC_SHARED_SECRET: secret,
      };

      const access = await client.checkUserAccess(
        { actorUserId: 'u1', targetUserId: 'u2' },
        { env, transport },
      );
      expect(access).toEqual({
        allowed: false,
        actorBanned: false,
        targetBanned: true,
        actorBlockedTarget: true,
        targetBlockedActor: false,
        denyReason: AccessDenyReason.TARGET_BANNED,
      });

      const ban = await client.checkUserBan({ userId: 'u2' }, { env, transport });
      expect(ban).toEqual({
        exists: true,
        isBanned: true,
        bannedReason: 'spam',
        bannedAtUnixMs: BigInt(bannedAt.getTime()),
      });

      const block = await client.checkBlockStatus(
        { actorUserId: 'u1', targetUserId: 'u2' },
        { env, transport },
      );
      expect(block).toEqual({
        actorBlockedTarget: true,
        targetBlockedActor: false,
        isBlockedEitherWay: true,
      });
    });

    it('rejects unauthenticated ConnectRPC calls when INTERNAL_RPC_SHARED_SECRET is set', async () => {
      const localService = new UserAccessLocalService(createMockRepository());
      const transport = createRouterTransport(
        createUserAccessConnectRoutes(localService, {
          INTERNAL_RPC_SHARED_SECRET: 'expected-secret-123456',
        }),
      );
      const client = new UserAccessRpcClient(localService);

      await expect(
        client.checkUserBan(
          { userId: 'u1' },
          {
            env: {
              INTERNAL_RPC_ENABLED: 'true',
              SERVICE_ROLE: 'messenger',
              INTERNAL_RPC_SHARED_SECRET: 'wrong-secret-000000000',
            },
            transport,
          },
        ),
      ).rejects.toSatisfy(
        (err: unknown) => err instanceof ConnectError && err.code === Code.Unauthenticated,
      );
    });
  });
});
