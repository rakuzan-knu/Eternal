import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Readable } from 'node:stream';
import { RESTRICTION_PERMISSION } from '@social-network/shared-permissions';
import {
  adminNoteSchema,
  adminUsersQuerySchema,
  auditExportQuerySchema,
  auditQuerySchema,
  grantRoleSchema,
  revokeSessionsSchema,
  setRolePermissionsSchema,
  type RevokeSessionsDto,
  type SetRolePermissionsDto,
  moderateContentSchema,
  moderationContentTypeSchema,
  restrictionsQuerySchema,
  restrictUserSchema,
  revokeRestrictionSchema,
  revokeRoleSchema,
  statsQuerySchema,
  type AdminNoteDto,
  type AdminUsersQueryDto,
  type AuditExportQueryDto,
  type AuditQueryDto,
  type GrantRoleDto,
  type ModerateContentDto,
  type ModerationContentType,
  type RestrictionsQueryDto,
  type RestrictUserDto,
  type RevokeRestrictionDto,
  type RevokeRoleDto,
  type StatsQueryDto,
} from '@common/contracts';
import { z } from 'zod';
import { AuthGuard } from '../auth/guards/jwt-auth.guard';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { Actor, type AccessActor } from '../access/actor';
import { AuditService } from '../access/audit.service';
import { PermissionsGuard } from '../access/permissions.guard';
import { RequirePermission } from '../access/require-permission.decorator';
import { RestrictionsService } from '../access/restrictions.service';
import { RolesService } from '../access/roles.service';
import { RequireStepUp, StepUpGuard } from '../access/step-up.guard';
import { AdminContentService } from './admin-content.service';
import type { ContentOperation } from './admin-content.repository';
import { AdminStatsService } from './admin-stats.service';
import { AdminBusinessService } from './admin-business.service';
import { AdminSecurityService } from './admin-security.service';
import { AdminUsersService } from './admin-users.service';

const contentOperationSchema = z.enum(['hide', 'unhide', 'delete', 'restore']);
const contentIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);
const roleListQuerySchema = z.object({ userId: z.string().uuid().optional() });

const CONTENT_PERMISSIONS = [
  'post.hide.any',
  'post.delete.any',
  'post.restore.any',
  'comment.hide.any',
  'comment.delete.any',
  'comment.restore.any',
  'reel.hide.any',
  'reel.delete.any',
  'reel.restore.any',
] as const;

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(AuthGuard, PermissionsGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly content: AdminContentService,
    private readonly restrictions: RestrictionsService,
    private readonly roles: RolesService,
    private readonly audit: AuditService,
    private readonly stats: AdminStatsService,
    private readonly business: AdminBusinessService,
    private readonly security: AdminSecurityService,
  ) {}

  @Get('overview')
  @RequirePermission('dashboard.read')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Moderation queue, feature state and daily metrics' })
  overview(@Query(new ZodValidationPipe(statsQuerySchema)) query: StatsQueryDto) {
    return this.stats.overview(query.days, query.window);
  }

  @Get('business')
  @RequirePermission('business.read')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Totals, audience and revenue for owners and investors' })
  businessOverview(@Query(new ZodValidationPipe(statsQuerySchema)) query: StatsQueryDto) {
    return this.business.overview(query.days);
  }

  @Get('stats')
  @RequirePermission('dashboard.read')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Daily metric series' })
  series(@Query(new ZodValidationPipe(statsQuerySchema)) query: StatsQueryDto) {
    return this.stats.series(query.days);
  }

  @Get('users')
  @RequirePermission('user.read')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Search users' })
  listUsers(
    @Query(new ZodValidationPipe(adminUsersQuerySchema)) query: AdminUsersQueryDto,
    @Actor() actor: AccessActor,
  ) {
    return this.users.list(actor, query);
  }

  @Get('users/:id')
  @RequirePermission('user.read')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'User 360 view' })
  userDetail(@Param('id', new ParseUUIDPipe()) id: string, @Actor() actor: AccessActor) {
    return this.users.detail(actor, id);
  }

  @Post('users/:id/notes')
  @RequirePermission('user.note.write')
  @Throttle({ sensitive: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Add an internal staff note' })
  addNote(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(adminNoteSchema)) body: AdminNoteDto,
    @Actor() actor: AccessActor,
  ) {
    return this.users.addNote(actor, id, body);
  }

  @Post('users/:id/restrictions')
  @RequirePermission(Object.values(RESTRICTION_PERMISSION), { mode: 'any' })
  @Throttle({ sensitive: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Restrict a user from an activity for a duration' })
  restrict(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(restrictUserSchema)) body: RestrictUserDto,
    @Actor() actor: AccessActor,
  ) {
    return this.restrictions.restrict(actor, id, body);
  }

  @Get('restrictions')
  @RequirePermission('user.read')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List restrictions' })
  listRestrictions(
    @Query(new ZodValidationPipe(restrictionsQuerySchema)) query: RestrictionsQueryDto,
  ) {
    return this.restrictions.list(query);
  }

  @Post('restrictions/:id/revoke')
  @RequirePermission('user.restrict.revoke')
  @HttpCode(HttpStatus.OK)
  @Throttle({ sensitive: { limit: 30, ttl: 60_000 } })
  @ApiOperation({ summary: 'Lift a restriction early' })
  revokeRestriction(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(revokeRestrictionSchema)) body: RevokeRestrictionDto,
    @Actor() actor: AccessActor,
  ) {
    return this.restrictions.revoke(actor, id, body.reason);
  }

  @Post('content/:type/:id/:operation')
  @RequirePermission([...CONTENT_PERMISSIONS], { mode: 'any' })
  @HttpCode(HttpStatus.OK)
  @Throttle({ sensitive: { limit: 60, ttl: 60_000 } })
  @ApiOperation({ summary: 'Hide, unhide, delete or restore a post, comment or reel' })
  moderateContent(
    @Param('type', new ZodValidationPipe(moderationContentTypeSchema)) type: ModerationContentType,
    @Param('id', new ZodValidationPipe(contentIdSchema)) id: string,
    @Param('operation', new ZodValidationPipe(contentOperationSchema)) operation: ContentOperation,
    @Body(new ZodValidationPipe(moderateContentSchema)) body: ModerateContentDto,
    @Actor() actor: AccessActor,
  ) {
    return this.content.moderate(actor, type, id, operation, body.reason);
  }

  @Get('roles')
  @RequirePermission('roles.read')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List staff roles' })
  listRoles(
    @Query(new ZodValidationPipe(roleListQuerySchema)) query: { userId?: string | undefined },
  ) {
    return this.roles.list(query.userId);
  }

  @Post('roles')
  @RequirePermission('roles.grant')
  @UseGuards(StepUpGuard)
  @RequireStepUp()
  @Throttle({ sensitive: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Grant a staff role' })
  grantRole(
    @Body(new ZodValidationPipe(grantRoleSchema)) body: GrantRoleDto,
    @Actor() actor: AccessActor,
  ) {
    return this.roles.grant(actor, body);
  }

  @Post('roles/:id/permissions')
  @RequirePermission('roles.grant')
  @UseGuards(StepUpGuard)
  @RequireStepUp()
  @Throttle({ sensitive: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Switch individual permissions off for a staff role' })
  setRolePermissions(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(setRolePermissionsSchema)) body: SetRolePermissionsDto,
    @Actor() actor: AccessActor,
  ) {
    return this.roles.setPermissions(actor, id, body);
  }

  @Post('roles/:id/revoke')
  @RequirePermission('roles.grant')
  @UseGuards(StepUpGuard)
  @RequireStepUp()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ sensitive: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Revoke a staff role' })
  async revokeRole(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(revokeRoleSchema)) body: RevokeRoleDto,
    @Actor() actor: AccessActor,
  ): Promise<void> {
    await this.roles.revoke(actor, id, body.reason);
  }

  @Get('security')
  @RequirePermission('security.read')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Security posture, privileged activity and session anomalies' })
  securityOverview() {
    return this.security.overview();
  }

  @Get('security/staff-sessions')
  @RequirePermission('security.sessions.read')
  @UseGuards(StepUpGuard)
  @RequireStepUp()
  @Header('Cache-Control', 'private, no-store')
  @Throttle({ sensitive: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Exact IP and city of staff sessions (audited)' })
  staffSessions(@Actor() actor: AccessActor) {
    return this.security.staffSessions(actor);
  }

  @Post('security/users/:id/revoke-sessions')
  @RequirePermission('security.sessions.revoke')
  @UseGuards(StepUpGuard)
  @RequireStepUp()
  @Throttle({ sensitive: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Sign a user out of every device' })
  revokeSessions(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body(new ZodValidationPipe(revokeSessionsSchema)) body: RevokeSessionsDto,
    @Actor() actor: AccessActor,
  ) {
    return this.security.revokeSessions(actor, id, body.reason);
  }

  @Get('audit')
  @RequirePermission('audit.read')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Search the audit log' })
  listAudit(@Query(new ZodValidationPipe(auditQuerySchema)) query: AuditQueryDto) {
    return this.audit.list(query);
  }

  @Get('audit/export')
  @RequirePermission('audit.export')
  @UseGuards(StepUpGuard)
  @RequireStepUp()
  @Throttle({ sensitive: { limit: 3, ttl: 60_000 } })
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Export the audit log as CSV' })
  async exportAudit(
    @Query(new ZodValidationPipe(auditExportQuerySchema)) query: AuditExportQueryDto,
    @Actor() actor: AccessActor,
  ): Promise<StreamableFile> {
    await this.audit.record(actor, {
      action: 'audit.export',
      targetType: 'audit',
      after: { ...query },
    });
    return new StreamableFile(Readable.from(this.audit.exportCsv(query)), {
      type: 'text/csv; charset=utf-8',
      disposition: `attachment; filename="audit-${new Date().toISOString().slice(0, 10)}.csv"`,
    });
  }
}
