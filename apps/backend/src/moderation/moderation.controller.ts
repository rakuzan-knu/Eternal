import {
  ForbiddenException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { roleControllers } from '../config/service-role';
import { AuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../access/permissions.guard';
import { RequirePermission } from '../access/require-permission.decorator';
import { Actor, type AccessActor } from '../access/actor';
import { StepUpGuard, RequireStepUp } from '../access/step-up.guard';
import { StepUpService } from '../access/step-up.service';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { RequestUser } from '../auth/interfaces/jwt-payload.interface';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import {
  adminReportsQuerySchema,
  banUserSchema,
  moderationActionSchema,
  moderationActionsQuerySchema,
  tempBanSchema,
  type AdminReportsQueryDto,
  type BanUserDto,
  type ModerationActionDto,
  type ModerationActionsQueryDto,
  type TempBanDto,
} from '@common/contracts';
import { ModerationService } from './moderation.service';

@ApiTags('admin')
@UseGuards(AuthGuard, PermissionsGuard)
@Controller('admin')
@ApiBearerAuth()
export class ModerationController {
  constructor(
    private readonly moderationService: ModerationService,
    private readonly stepUp: StepUpService,
  ) {}

  @Get('reports')
  @RequirePermission('report.read')
  @ApiOperation({ summary: 'List reported content for platform moderation' })
  @ApiResponse({ status: 200, description: 'Reports retrieved successfully.' })
  @ApiResponse({ status: 403, description: 'Moderation permission required.' })
  listReports(@Query(new ZodValidationPipe(adminReportsQuerySchema)) query: AdminReportsQueryDto) {
    return this.moderationService.listReports(query);
  }

  @Post('reports/:id/action')
  @RequirePermission('report.resolve')
  @HttpCode(HttpStatus.OK)
  @Throttle({ sensitive: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Resolve a report by dismissing, banning or deleting content' })
  @ApiResponse({ status: 200, description: 'Report action applied successfully.' })
  @ApiResponse({ status: 404, description: 'Report not found.' })
  async applyReportAction(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(moderationActionSchema)) body: ModerationActionDto,
    @Actor() actor: AccessActor,
    @CurrentUser() user: RequestUser,
  ) {
    // A ban from the report queue is permanent, so it needs the same step-up as /users/:id/ban.
    if (
      body.action === 'BAN_USER' &&
      !(await this.stepUp.verifiedUntil(user.id, user.sessionJti))
    ) {
      throw new ForbiddenException({
        errorCode: 'STEP_UP_REQUIRED',
        message: 'Confirm your identity to continue',
      });
    }
    return this.moderationService.applyReportAction(id, body, actor);
  }

  @Post('users/:id/ban')
  @RequirePermission('user.ban.permanent')
  @UseGuards(StepUpGuard)
  @RequireStepUp()
  @HttpCode(HttpStatus.OK)
  @Throttle({ sensitive: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Ban a user and revoke all of their sessions and tokens' })
  @ApiResponse({ status: 200, description: 'User banned successfully.' })
  @ApiResponse({ status: 404, description: 'User not found.' })
  banUser(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(banUserSchema)) body: BanUserDto,
    @Actor() actor: AccessActor,
  ) {
    return this.moderationService.banUser(id, body, actor);
  }

  @Post('users/:id/temp-ban')
  @RequirePermission('user.ban.temp')
  @HttpCode(HttpStatus.OK)
  @Throttle({ sensitive: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Ban a user for a limited time and revoke their sessions' })
  @ApiResponse({ status: 200, description: 'User banned successfully.' })
  @ApiResponse({
    status: 403,
    description: 'Duration exceeds the role limit or target outranks actor.',
  })
  tempBanUser(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(tempBanSchema)) body: TempBanDto,
    @Actor() actor: AccessActor,
  ) {
    return this.moderationService.tempBanUser(id, body, actor);
  }

  @Post('users/:id/unban')
  @RequirePermission('user.unban')
  @HttpCode(HttpStatus.OK)
  @Throttle({ sensitive: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Unban a previously banned user' })
  @ApiResponse({ status: 200, description: 'User unbanned successfully.' })
  @ApiResponse({ status: 404, description: 'User not found.' })
  unbanUser(@Param('id', new ParseUUIDPipe()) id: string, @Actor() actor: AccessActor) {
    return this.moderationService.unbanUser(id, actor);
  }

  @Get('moderation/actions')
  @RequirePermission('audit.read')
  @ApiOperation({ summary: 'List the platform moderation audit log' })
  @ApiResponse({ status: 200, description: 'Moderation actions retrieved successfully.' })
  listActions(
    @Query(new ZodValidationPipe(moderationActionsQuerySchema)) query: ModerationActionsQueryDto,
  ) {
    return this.moderationService.listActions(query);
  }
}
