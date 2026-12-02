import { Controller, Get, HttpCode, HttpStatus, Param, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  getProfileBffQuerySchema,
  type BffBootstrapResponseDto,
  type BffProfileResponseDto,
  type GetProfileBffQueryDto,
} from '@common/contracts';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import type { RequestUser } from '../auth/interfaces/jwt-payload.interface';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { BypassCurfew } from '../family/decorators/bypass-curfew.decorator';
import { CoreBffService } from './core-bff.service';

@ApiTags('BFF')
@Controller('bff')
export class CoreBffController {
  constructor(private readonly coreBffService: CoreBffService) {}

  @BypassCurfew()
  @Get('bootstrap')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Core-only BFF bootstrap payload: current user, feature flags, unread notifications, family status, active cosmetics',
  })
  @ApiResponse({ status: 200, description: 'Bootstrap payload retrieved successfully.' })
  async getBootstrap(@CurrentUser() user?: RequestUser): Promise<BffBootstrapResponseDto> {
    return this.coreBffService.getBootstrap(user?.id);
  }

  @Get('profile/:username')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Core-only BFF profile payload: profile, showcase, cosmetics, follow status, first posts page, active stories',
  })
  @ApiResponse({ status: 200, description: 'Profile BFF payload retrieved successfully.' })
  @ApiResponse({ status: 404, description: 'User not found or blocked.' })
  async getProfile(
    @Param('username') username: string,
    @Query(new ZodValidationPipe(getProfileBffQuerySchema)) query: GetProfileBffQueryDto,
    @CurrentUser() viewer?: RequestUser,
  ): Promise<BffProfileResponseDto> {
    return this.coreBffService.getProfile(username, viewer?.id, query.postsLimit);
  }
}
