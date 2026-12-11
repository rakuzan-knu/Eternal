import { SetMetadata } from '@nestjs/common';
import type { Permission, RoleScopeType } from '@social-network/shared-permissions';

export const REQUIRE_PERMISSION_KEY = 'eternal:require-permission';

export interface PermissionRequirement {
  permissions: readonly Permission[];
  mode: 'all' | 'any';
  scope?: { type: RoleScopeType; param: string };
}

export const RequirePermission = (
  permission: Permission | readonly Permission[],
  options: { mode?: 'all' | 'any'; scope?: { type: RoleScopeType; param: string } } = {},
) =>
  SetMetadata<string, PermissionRequirement>(REQUIRE_PERMISSION_KEY, {
    permissions: typeof permission === 'string' ? [permission] : permission,
    mode: options.mode ?? 'all',
    ...(options.scope ? { scope: options.scope } : {}),
  });
