import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  canGrantRole,
  canRevokeRole,
  grantablePermissionsFor,
  isPlatformRole,
  isScopedRole,
  type GrantablePlatformRole,
} from '@social-network/shared-permissions';
import type { GrantRoleDto, SetRolePermissionsDto, UserRoleView } from '@common/contracts';
import type { AccessActor } from './actor';
import { auditEntryFor } from './audit.service';
import { PermissionsService } from './permissions.service';
import { platformOwnerIds } from './platform-owners';
import { RolesRepository, type UserRoleWithUser } from './roles.repository';

function toView(row: UserRoleWithUser): UserRoleView {
  return {
    id: row.id,
    userId: row.userId,
    user: row.user,
    role: row.role,
    scopeType: row.scopeType,
    scopeId: row.scopeType === 'platform' ? null : row.scopeId,
    grantedById: row.grantedById,
    grantedAt: row.grantedAt.toISOString(),
    expiresAt: row.expiresAt?.toISOString() ?? null,
    note: row.note,
    deniedPermissions: row.deniedPermissions,
    source: 'database',
  };
}

/** Keeps only permissions the role actually has, so a toggle can never add access. */
function sanitizeDenied(role: string, denied: readonly string[] | undefined): string[] {
  if (!denied?.length || !isPlatformRole(role)) return [];
  const allowed = new Set<string>(grantablePermissionsFor(role));
  return [...new Set(denied)].filter((permission) => allowed.has(permission)).sort();
}

@Injectable()
export class RolesService {
  constructor(
    private readonly roles: RolesRepository,
    private readonly permissions: PermissionsService,
    private readonly config: ConfigService,
  ) {}

  async list(userId?: string): Promise<UserRoleView[]> {
    const rows = (await this.roles.list(userId ? { userId } : {})).map(toView);
    const owners = [...platformOwnerIds(this.config)].filter((id) => !userId || id === userId);
    const basics = await this.roles.findUserBasics(owners);
    const ownerViews: UserRoleView[] = basics.map((user) => ({
      id: `env:${user.id}`,
      userId: user.id,
      user,
      role: 'owner',
      scopeType: 'platform',
      scopeId: null,
      grantedById: null,
      grantedAt: new Date(0).toISOString(),
      expiresAt: null,
      note: 'PLATFORM_ADMIN_USER_IDS',
      deniedPermissions: [],
      source: 'environment',
    }));
    return [...ownerViews, ...rows];
  }

  async grant(actor: AccessActor, dto: GrantRoleDto): Promise<UserRoleView> {
    const role = dto.role;
    if (dto.userId === actor.id) throw new ForbiddenException('You cannot change your own role');
    if (!canGrantRole(actor.permissions.role, role)) {
      throw new ForbiddenException('You cannot grant this role');
    }
    if (this.permissions.isOwner(dto.userId)) {
      throw new BadRequestException('Owners are managed through deployment configuration');
    }
    const targetRole = await this.permissions.roleOf(dto.userId);
    if (!canRevokeRole(actor.permissions.role, role, targetRole)) {
      throw new ForbiddenException('You cannot change the role of an equal or higher user');
    }
    if (!(await this.roles.userExists(dto.userId))) throw new NotFoundException('User not found');
    const scoped = isScopedRole(role);
    if (scoped && !(await this.roles.communityExists(dto.scopeId ?? ''))) {
      throw new NotFoundException('Community not found');
    }

    const { role: created } = await this.roles.grant(
      {
        userId: dto.userId,
        role,
        scopeType: scoped ? 'community' : 'platform',
        scopeId: scoped ? (dto.scopeId ?? '') : '',
        grantedById: actor.id,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        note: dto.note ?? null,
        deniedPermissions: scoped ? [] : sanitizeDenied(role, dto.deniedPermissions),
      },
      auditEntryFor(actor, {
        action: 'role.grant',
        targetType: 'user',
        reason: dto.note ?? null,
      }),
    );
    await this.permissions.invalidate(dto.userId);
    return toView(created);
  }

  async setPermissions(
    actor: AccessActor,
    id: string,
    dto: SetRolePermissionsDto,
  ): Promise<UserRoleView> {
    const existing = await this.roles.findById(id);
    if (!existing) throw new NotFoundException('Role not found');
    if (existing.userId === actor.id)
      throw new ForbiddenException('You cannot change your own role');
    if (existing.scopeType !== 'platform')
      throw new BadRequestException('Only platform roles have toggles');
    const targetRole = await this.permissions.roleOf(existing.userId);
    if (
      !canRevokeRole(actor.permissions.role, existing.role as GrantablePlatformRole, targetRole)
    ) {
      throw new ForbiddenException('You cannot change the role of an equal or higher user');
    }
    const updated = await this.roles.setDenied(
      id,
      sanitizeDenied(existing.role, dto.deniedPermissions),
      auditEntryFor(actor, { action: 'role.permissions', targetType: 'user', reason: dto.reason }),
    );
    if (!updated) throw new NotFoundException('Role not found');
    await this.permissions.invalidate(existing.userId);
    return toView(updated);
  }

  async revoke(actor: AccessActor, id: string, reason: string): Promise<void> {
    const existing = await this.roles.findById(id);
    if (!existing) throw new NotFoundException('Role not found');
    if (existing.userId === actor.id)
      throw new ForbiddenException('You cannot change your own role');
    const targetRole = await this.permissions.roleOf(existing.userId);
    if (!canRevokeRole(actor.permissions.role, existing.role, targetRole)) {
      throw new ForbiddenException('You cannot revoke this role');
    }
    const removed = await this.roles.revoke(
      id,
      auditEntryFor(actor, { action: 'role.revoke', targetType: 'user', reason }),
    );
    if (!removed) throw new NotFoundException('Role not found');
    await this.permissions.invalidate(existing.userId);
  }
}
