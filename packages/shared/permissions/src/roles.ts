export const PLATFORM_ROLES = [
  'owner',
  'admin',
  'security',
  'moderator',
  'junior_moderator',
  'investor',
] as const;
export type PlatformRole = (typeof PLATFORM_ROLES)[number];

export const GRANTABLE_PLATFORM_ROLES = [
  'admin',
  'security',
  'moderator',
  'junior_moderator',
  'investor',
] as const;
export type GrantablePlatformRole = (typeof GRANTABLE_PLATFORM_ROLES)[number];

export const SCOPED_ROLES = ['community_moderator'] as const;
export type ScopedRole = (typeof SCOPED_ROLES)[number];

export const ROLE_SCOPE_TYPES = ['community'] as const;
export type RoleScopeType = (typeof ROLE_SCOPE_TYPES)[number];

export type AnyRole = PlatformRole | ScopedRole;
export type RoleOrUser = PlatformRole | 'user';

export const ROLE_RANK: Readonly<Record<RoleOrUser, number>> = {
  user: 0,
  investor: 5,
  junior_moderator: 10,
  moderator: 20,
  security: 25,
  admin: 30,
  owner: 40,
};

export function isPlatformRole(value: string): value is PlatformRole {
  return (PLATFORM_ROLES as readonly string[]).includes(value);
}

export function isGrantablePlatformRole(value: string): value is GrantablePlatformRole {
  return (GRANTABLE_PLATFORM_ROLES as readonly string[]).includes(value);
}

export function isScopedRole(value: string): value is ScopedRole {
  return (SCOPED_ROLES as readonly string[]).includes(value);
}

export function isRoleScopeType(value: string): value is RoleScopeType {
  return (ROLE_SCOPE_TYPES as readonly string[]).includes(value);
}

export function roleRank(role: RoleOrUser): number {
  return ROLE_RANK[role];
}

export function highestPlatformRole(roles: Iterable<PlatformRole>): RoleOrUser {
  let best: RoleOrUser = 'user';
  for (const role of roles) {
    if (ROLE_RANK[role] > ROLE_RANK[best]) best = role;
  }
  return best;
}
