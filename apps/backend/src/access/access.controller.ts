import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  allowedBanDurations,
  allowedRestrictionDurations,
} from '@social-network/shared-permissions';
import type { MePermissionsView } from '@common/contracts';
import { AuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/jwt-payload.interface';
import { PermissionsService } from './permissions.service';
import { RestrictionsService } from './restrictions.service';

@ApiTags('Access')
@Controller('me')
@UseGuards(AuthGuard)
@ApiBearerAuth()
export class AccessController {
  constructor(
    private readonly permissions: PermissionsService,
    private readonly restrictions: RestrictionsService,
  ) {}

  @Get('permissions')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Effective staff permissions and active restrictions of the viewer' })
  async mine(@CurrentUser() user: RequestUser): Promise<MePermissionsView> {
    const [effective, restrictions] = await Promise.all([
      this.permissions.getEffective(user.id),
      this.restrictions.active(user.id),
    ]);
    return {
      role: effective.role,
      roles: effective.roles,
      permissions: effective.permissions,
      scoped: effective.scoped,
      restrictions,
      limits: {
        restrictionDurations: allowedRestrictionDurations(effective.role),
        banDurations: allowedBanDurations(effective.role),
      },
    };
  }
}
