import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { roleControllers } from '../config/service-role';
import { AuthGuard } from '../auth/guards/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/guards/platform-admin.guard';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/jwt-payload.interface';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  adminReportsQuerySchema,
  banUserSchema,
  moderationActionSchema,
  moderationActionsQuerySchema,
  type AdminReportsQueryDto,
  type BanUserDto,
  type ModerationActionDto,
  type ModerationActionsQueryDto,
} from '@common/contracts';
import { ModerationService } from './moderation.service';

@ApiTags('admin')
@UseGuards(AuthGuard, PlatformAdminGuard)
@Controller('admin')
@ApiBearerAuth()
export class ModerationController {
  constructor(private readonly moderationService: ModerationService) {}

  @Get('reports')
  @ApiOperation({ summary: 'List reported content for platform moderation' })
  @ApiResponse({ status: 200, description: 'Reports retrieved successfully.' })
  @ApiResponse({ status: 403, description: 'Platform administrator access required.' })
  listReports(@Query(new ZodValidationPipe(adminReportsQuerySchema)) query: AdminReportsQueryDto) {
    return this.moderationService.listReports(query);
  }

  @Post('reports/:id/action')
  @HttpCode(HttpStatus.OK)
  @Throttle({ sensitive: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Resolve a report by dismissing, banning or deleting content' })
  @ApiResponse({ status: 200, description: 'Report action applied successfully.' })
  @ApiResponse({ status: 404, description: 'Report not found.' })
  applyReportAction(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(moderationActionSchema)) body: ModerationActionDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.moderationService.applyReportAction(id, body, user.id);
  }

  @Post('users/:id/ban')
  @HttpCode(HttpStatus.OK)
  @Throttle({ sensitive: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Ban a user and revoke all of their sessions and tokens' })
  @ApiResponse({ status: 200, description: 'User banned successfully.' })
  @ApiResponse({ status: 404, description: 'User not found.' })
  banUser(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(banUserSchema)) body: BanUserDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.moderationService.banUser(id, body, user.id);
  }

  @Post('users/:id/unban')
  @HttpCode(HttpStatus.OK)
  @Throttle({ sensitive: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Unban a previously banned user' })
  @ApiResponse({ status: 200, description: 'User unbanned successfully.' })
  @ApiResponse({ status: 404, description: 'User not found.' })
  unbanUser(@Param('id') id: string, @CurrentUser() user: RequestUser) {
    return this.moderationService.unbanUser(id, user.id);
  }

  @Get('moderation/actions')
  @ApiOperation({ summary: 'List the platform moderation audit log' })
  @ApiResponse({ status: 200, description: 'Moderation actions retrieved successfully.' })
  listActions(
    @Query(new ZodValidationPipe(moderationActionsQuerySchema)) query: ModerationActionsQueryDto,
  ) {
    return this.moderationService.listActions(query);
  }
}
