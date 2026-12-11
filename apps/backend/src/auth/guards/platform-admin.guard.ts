import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { ROLE_RANK } from '@social-network/shared-permissions';
import { PermissionsService } from '../../access/permissions.service';

/** Platform administration requires the owner role from deployment configuration or a stored admin role. */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(private readonly permissions: PermissionsService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = context.switchToHttp().getRequest<{ user?: { id?: string } }>().user;
    if (!user?.id) throw new ForbiddenException('Platform administrator access required');
    const role = await this.permissions.roleOf(user.id);
    if (ROLE_RANK[role] < ROLE_RANK.admin) {
      throw new ForbiddenException('Platform administrator access required');
    }
    return true;
  }
}
