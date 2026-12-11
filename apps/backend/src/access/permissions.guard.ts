import {
  ForbiddenException,
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  can,
  type EffectivePermissions,
  type PermissionScope,
} from '@social-network/shared-permissions';
import { PermissionsService } from './permissions.service';
import { REQUIRE_PERMISSION_KEY, type PermissionRequirement } from './require-permission.decorator';

export interface PermissionAwareRequest {
  user?: { id?: string };
  params?: Record<string, string | undefined>;
  accessPermissions?: EffectivePermissions;
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly permissions: PermissionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requirement = this.reflector.getAllAndOverride<PermissionRequirement | undefined>(
      REQUIRE_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requirement) {
      throw new ForbiddenException('Permission requirement is not declared');
    }
    const request = context.switchToHttp().getRequest<PermissionAwareRequest>();
    const userId = request.user?.id;
    if (!userId) throw new ForbiddenException('Staff access required');

    const effective = await this.permissions.getEffective(userId);
    request.accessPermissions = effective;

    let scope: PermissionScope | null = null;
    if (requirement.scope) {
      const id = request.params?.[requirement.scope.param];
      if (!id) throw new ForbiddenException('Missing permission scope');
      scope = { type: requirement.scope.type, id };
    }

    const check = (permission: PermissionRequirement['permissions'][number]) =>
      can(effective, permission, scope);
    const allowed =
      requirement.mode === 'any'
        ? requirement.permissions.some(check)
        : requirement.permissions.every(check);
    if (!allowed) throw new ForbiddenException('Insufficient permissions');
    return true;
  }
}
