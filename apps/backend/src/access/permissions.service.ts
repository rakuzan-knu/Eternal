import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  EMPTY_PERMISSIONS,
  can,
  resolvePermissions,
  type EffectivePermissions,
  type Permission,
  type PermissionScope,
  type RoleGrant,
  type RoleOrUser,
} from '@social-network/shared-permissions';
import { RedisService } from '../redis/redis.service';
import { platformOwnerIds } from './platform-owners';
import { RolesRepository } from './roles.repository';

const CACHE_TTL_SECONDS = 300;

@Injectable()
export class PermissionsService {
  private readonly logger = new Logger(PermissionsService.name);

  constructor(
    private readonly roles: RolesRepository,
    private readonly redis: RedisService,
    private readonly config: ConfigService,
  ) {}

  cacheKey(userId: string): string {
    return `perm:${userId}`;
  }

  isOwner(userId: string): boolean {
    return platformOwnerIds(this.config).has(userId);
  }

  async getEffective(userId: string | null | undefined): Promise<EffectivePermissions> {
    if (!userId) return EMPTY_PERMISSIONS;
    const grants = await this.redis.getOrSet<RoleGrant[]>(
      this.cacheKey(userId),
      CACHE_TTL_SECONDS,
      async () =>
        (await this.roles.findGrants(userId)).map((grant) => ({
          role: grant.role,
          scopeType: grant.scopeType === 'platform' ? null : grant.scopeType,
          scopeId: grant.scopeType === 'platform' ? null : grant.scopeId,
          expiresAt: grant.expiresAt ? grant.expiresAt.toISOString() : null,
          denied: grant.deniedPermissions,
        })),
    );
    return resolvePermissions(Array.isArray(grants) ? grants : [], {
      isOwner: this.isOwner(userId),
    });
  }

  async roleOf(userId: string): Promise<RoleOrUser> {
    return (await this.getEffective(userId)).role;
  }

  async has(
    userId: string,
    permission: Permission,
    scope?: PermissionScope | null,
  ): Promise<boolean> {
    return can(await this.getEffective(userId), permission, scope ?? null);
  }

  userExists(userId: string): Promise<boolean> {
    return this.roles.userExists(userId);
  }

  async userBasic(
    userId: string,
  ): Promise<{ id: string; username: string; displayName: string | null; avatar: string | null }> {
    const [user] = await this.roles.findUserBasics([userId]);
    return user ?? { id: userId, username: 'deleted', displayName: null, avatar: null };
  }

  async invalidate(userId: string): Promise<void> {
    try {
      await this.redis.del(this.cacheKey(userId));
    } catch (error) {
      this.logger.warn(`Permission cache invalidation failed for ${userId}: ${String(error)}`);
    }
  }
}
