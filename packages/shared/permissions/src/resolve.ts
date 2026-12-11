import {
  PLATFORM_ROLE_PERMISSIONS,
  SCOPED_ROLE_PERMISSIONS,
  type Permission,
} from './permissions.js';
import {
  ROLE_RANK,
  highestPlatformRole,
  isPlatformRole,
  isRoleScopeType,
  isScopedRole,
  type GrantablePlatformRole,
  type PlatformRole,
  type RoleOrUser,
  type RoleScopeType,
  type ScopedRole,
} from './roles.js';

export interface RoleGrant {
  role: string;
  scopeType: string | null;
  scopeId: string | null;
  expiresAt: Date | string | null;
  /** Permissions switched off for this grant only. */
  denied?: readonly string[] | null;
}

export interface PermissionScope {
  type: RoleScopeType;
  id: string;
}

export interface ScopedPermissionSet {
  scopeType: RoleScopeType;
  scopeId: string;
  role: ScopedRole;
  permissions: Permission[];
}

export interface EffectivePermissions {
  role: RoleOrUser;
  roles: PlatformRole[];
  permissions: Permission[];
  scoped: ScopedPermissionSet[];
}

export const EMPTY_PERMISSIONS: EffectivePermissions = Object.freeze({
  role: 'user',
  roles: [],
  permissions: [],
  scoped: [],
}) as EffectivePermissions;

function isActive(grant: RoleGrant, now: Date): boolean {
  if (grant.expiresAt === null) return true;
  const expiresAt = grant.expiresAt instanceof Date ? grant.expiresAt : new Date(grant.expiresAt);
  return expiresAt.getTime() > now.getTime();
}

export function resolvePermissions(
  grants: readonly RoleGrant[],
  options: { isOwner?: boolean; now?: Date } = {},
): EffectivePermissions {
  const now = options.now ?? new Date();
  const roles = new Set<PlatformRole>();
  const granted = new Set<Permission>();
  const scoped = new Map<string, ScopedPermissionSet>();
  if (options.isOwner) roles.add('owner');

  for (const grant of grants) {
    if (!isActive(grant, now)) continue;
    if (grant.scopeType === null || grant.scopeId === null) {
      if (isPlatformRole(grant.role) && grant.role !== 'owner') {
        roles.add(grant.role);
        const denied = new Set(grant.denied ?? []);
        for (const permission of PLATFORM_ROLE_PERMISSIONS[grant.role]) {
          if (!denied.has(permission)) granted.add(permission);
        }
      }
      continue;
    }
    if (!isScopedRole(grant.role) || !isRoleScopeType(grant.scopeType)) continue;
    const key = `${grant.scopeType}:${grant.scopeId}`;
    scoped.set(key, {
      scopeType: grant.scopeType,
      scopeId: grant.scopeId,
      role: grant.role,
      permissions: [...SCOPED_ROLE_PERMISSIONS[grant.role]],
    });
  }

  const permissions = new Set<Permission>(granted);
  if (roles.has('owner')) {
    for (const permission of PLATFORM_ROLE_PERMISSIONS.owner) permissions.add(permission);
  }
  const ordered = [...roles].sort((a, b) => ROLE_RANK[b] - ROLE_RANK[a]);
  return {
    role: highestPlatformRole(ordered),
    roles: ordered,
    permissions: [...permissions].sort(),
    scoped: [...scoped.values()],
  };
}

export function can(
  effective: EffectivePermissions,
  permission: Permission,
  scope?: PermissionScope | null,
): boolean {
  if (effective.permissions.includes(permission)) return true;
  if (!scope) return false;
  return effective.scoped.some(
    (set) =>
      set.scopeType === scope.type &&
      set.scopeId === scope.id &&
      set.permissions.includes(permission),
  );
}

export function canAny(
  effective: EffectivePermissions,
  permissions: readonly Permission[],
): boolean {
  return (
    permissions.some((permission) => effective.permissions.includes(permission)) ||
    effective.scoped.some((set) => set.permissions.some((p) => permissions.includes(p)))
  );
}

export function canActOn(actor: RoleOrUser, target: RoleOrUser): boolean {
  return ROLE_RANK[actor] > ROLE_RANK[target];
}

export function canGrantRole(actor: RoleOrUser, role: GrantablePlatformRole | ScopedRole): boolean {
  if (isScopedRole(role)) return ROLE_RANK[actor] >= ROLE_RANK.admin;
  return ROLE_RANK[actor] > ROLE_RANK[role] && ROLE_RANK[actor] >= ROLE_RANK.admin;
}

export function canRevokeRole(
  actor: RoleOrUser,
  role: GrantablePlatformRole | ScopedRole,
  targetRole: RoleOrUser,
): boolean {
  return canGrantRole(actor, role) && canActOn(actor, targetRole);
}
