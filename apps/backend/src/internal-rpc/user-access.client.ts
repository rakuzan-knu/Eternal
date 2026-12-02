import { Injectable, Logger } from '@nestjs/common';
import { createClient, type Client, type Transport } from '@connectrpc/connect';
import { createConnectTransport } from '@connectrpc/connect-node';
import { UserAccessService } from '@social-network/shared-proto';
import { ownsRole } from '../config/service-role';
import {
  getInternalRpcCoreUrl,
  getInternalRpcSharedSecret,
  getInternalRpcTimeoutMs,
  INTERNAL_RPC_PREFIX,
  INTERNAL_RPC_SECRET_HEADER,
  isInternalRpcEnabled,
} from './internal-rpc.config';
import {
  UserAccessLocalService,
  type CheckBlockStatusInput,
  type CheckBlockStatusResult,
  type CheckUserAccessInput,
  type CheckUserAccessResult,
  type CheckUserBanInput,
  type CheckUserBanResult,
} from './user-access.local.service';

@Injectable()
export class UserAccessRpcClient {
  private readonly logger = new Logger(UserAccessRpcClient.name);
  private remoteClient?: Client<typeof UserAccessService>;

  constructor(private readonly localService: UserAccessLocalService) {}

  shouldUseRemoteRpc(env: NodeJS.ProcessEnv = process.env): boolean {
    if (!isInternalRpcEnabled(env)) {
      return false;
    }
    if (ownsRole('core', env)) {
      return false;
    }
    return Boolean(getInternalRpcCoreUrl(env));
  }

  private getRemoteClient(
    env: NodeJS.ProcessEnv = process.env,
    customTransport?: Transport,
  ): Client<typeof UserAccessService> {
    if (customTransport) {
      return createClient(UserAccessService, customTransport);
    }
    if (!this.remoteClient) {
      const coreUrl = getInternalRpcCoreUrl(env);
      if (!coreUrl) {
        throw new Error(
          'INTERNAL_RPC_ENABLED=true requires INTERNAL_RPC_CORE_URL or CORE_API_URL on non-core roles',
        );
      }
      const transport = createConnectTransport({
        baseUrl: `${coreUrl}${INTERNAL_RPC_PREFIX}`,
        httpVersion: '1.1',
        defaultTimeoutMs: getInternalRpcTimeoutMs(env),
      });
      this.remoteClient = createClient(UserAccessService, transport);
      this.logger.log(`Initialized ConnectRPC UserAccessService client -> ${coreUrl}`);
    }
    return this.remoteClient;
  }

  private buildHeaders(env: NodeJS.ProcessEnv = process.env): Record<string, string> | undefined {
    const secret = getInternalRpcSharedSecret(env);
    return secret ? { [INTERNAL_RPC_SECRET_HEADER]: secret } : undefined;
  }

  async checkUserAccess(
    input: CheckUserAccessInput,
    options?: { env?: NodeJS.ProcessEnv; transport?: Transport },
  ): Promise<CheckUserAccessResult> {
    const env = options?.env ?? process.env;
    if (!options?.transport && !this.shouldUseRemoteRpc(env)) {
      return this.localService.checkUserAccess(input);
    }

    const client = this.getRemoteClient(env, options?.transport);
    const res = await client.checkUserAccess(input, {
      headers: this.buildHeaders(env),
      timeoutMs: getInternalRpcTimeoutMs(env),
    });

    return {
      allowed: res.allowed,
      actorBanned: res.actorBanned,
      targetBanned: res.targetBanned,
      actorBlockedTarget: res.actorBlockedTarget,
      targetBlockedActor: res.targetBlockedActor,
      denyReason: res.denyReason,
    };
  }

  async checkUserBan(
    input: CheckUserBanInput,
    options?: { env?: NodeJS.ProcessEnv; transport?: Transport },
  ): Promise<CheckUserBanResult> {
    const env = options?.env ?? process.env;
    if (!options?.transport && !this.shouldUseRemoteRpc(env)) {
      return this.localService.checkUserBan(input);
    }

    const client = this.getRemoteClient(env, options?.transport);
    const res = await client.checkUserBan(input, {
      headers: this.buildHeaders(env),
      timeoutMs: getInternalRpcTimeoutMs(env),
    });

    return {
      exists: res.exists,
      isBanned: res.isBanned,
      bannedReason: res.bannedReason,
      bannedAtUnixMs: res.bannedAtUnixMs,
    };
  }

  async checkBlockStatus(
    input: CheckBlockStatusInput,
    options?: { env?: NodeJS.ProcessEnv; transport?: Transport },
  ): Promise<CheckBlockStatusResult> {
    const env = options?.env ?? process.env;
    if (!options?.transport && !this.shouldUseRemoteRpc(env)) {
      return this.localService.checkBlockStatus(input);
    }

    const client = this.getRemoteClient(env, options?.transport);
    const res = await client.checkBlockStatus(input, {
      headers: this.buildHeaders(env),
      timeoutMs: getInternalRpcTimeoutMs(env),
    });

    return {
      actorBlockedTarget: res.actorBlockedTarget,
      targetBlockedActor: res.targetBlockedActor,
      isBlockedEitherWay: res.isBlockedEitherWay,
    };
  }
}
