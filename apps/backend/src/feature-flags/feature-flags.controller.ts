import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import {
  type CreateFeatureFlagDto,
  type KillSwitchUpdateDto,
  type UpdateFeatureFlagDto,
  createFeatureFlagSchema,
  featureKeySchema,
  killSwitchUpdateSchema,
  updateFeatureFlagSchema,
} from '@common/contracts';
import type { FeatureKey } from '@social-network/shared-features';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/jwt-auth.guard';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import type { RequestUser } from '../auth/interfaces/jwt-payload.interface';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { ETagInterceptor } from '../common/cache/etag.interceptor';
import { PermissionsGuard } from '../access/permissions.guard';
import { PermissionsService } from '../access/permissions.service';
import { RequirePermission } from '../access/require-permission.decorator';
import { Actor, type AccessActor } from '../access/actor';
import { StepUpGuard, RequireStepUp } from '../access/step-up.guard';
import { FeatureFlagsService } from './feature-flags.service';
import { FeatureSwitchesService } from './feature-switches.service';

@ApiTags('FeatureFlags')
@Controller('flags')
export class FeatureFlagsController {
  constructor(
    private readonly featureFlagsService: FeatureFlagsService,
    private readonly switches: FeatureSwitchesService,
    private readonly permissions: PermissionsService,
  ) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @UseInterceptors(new ETagInterceptor({ weak: true, cacheControl: 'private, no-cache' }))
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Evaluate all active feature flags and kill switches for the viewer' })
  @ApiResponse({ status: 200, description: 'Map of feature flags evaluated for viewer.' })
  async evaluateAll(@CurrentUser() user?: RequestUser) {
    const roles = user ? (await this.permissions.getEffective(user.id)).roles : [];
    const flags = await this.featureFlagsService.evaluateAllFlags(user?.id, roles);
    return { flags, features: this.switches.publicView() };
  }

  @Get('features')
  @UseInterceptors(new ETagInterceptor({ weak: true, cacheControl: 'public, max-age=15' }))
  @ApiOperation({ summary: 'Kill switch snapshot for clients' })
  features() {
    return this.switches.publicView();
  }

  @Get(':key')
  @UseGuards(OptionalJwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Evaluate a specific feature flag by key' })
  @ApiResponse({ status: 200, description: 'Evaluation state of the specific flag.' })
  async evaluateSingle(@Param('key') key: string, @CurrentUser() user?: RequestUser) {
    const roles = user ? (await this.permissions.getEffective(user.id)).roles : [];
    return this.featureFlagsService.evaluateFlag(key, user?.id, roles);
  }

  @Get('admin/list')
  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermission('flags.read')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all feature flag definitions (Admin)' })
  async listAdmin() {
    return this.featureFlagsService.getAllFlagsAdmin();
  }

  @Post('admin')
  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermission('flags.write')
  @Throttle({ sensitive: { limit: 20, ttl: 60_000 } })
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new feature flag (Admin)' })
  async createFlag(
    @Body(new ZodValidationPipe(createFeatureFlagSchema)) dto: CreateFeatureFlagDto,
    @Actor() actor: AccessActor,
  ) {
    return this.featureFlagsService.createFlag(dto, actor);
  }

  @Patch('admin/:key')
  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermission('flags.write')
  @Throttle({ sensitive: { limit: 20, ttl: 60_000 } })
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update an existing feature flag configuration (Admin)' })
  async updateFlag(
    @Param('key') key: string,
    @Body(new ZodValidationPipe(updateFeatureFlagSchema)) dto: UpdateFeatureFlagDto,
    @Actor() actor: AccessActor,
  ) {
    return this.featureFlagsService.updateFlag(key, dto, actor);
  }

  @Delete('admin/:key')
  @UseGuards(AuthGuard, PermissionsGuard)
  @RequirePermission('flags.write')
  @Throttle({ sensitive: { limit: 20, ttl: 60_000 } })
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a feature flag (Admin)' })
  async deleteFlag(@Param('key') key: string, @Actor() actor: AccessActor) {
    await this.featureFlagsService.deleteFlag(key, actor);
  }
}

@ApiTags('admin')
@Controller('admin/features')
@UseGuards(AuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class AdminFeaturesController {
  constructor(private readonly switches: FeatureSwitchesService) {}

  @Get()
  @RequirePermission('flags.read')
  @ApiOperation({ summary: 'List every kill switch from the feature registry' })
  list() {
    return this.switches.list();
  }

  @Patch(':key')
  @RequirePermission('flags.write')
  @UseGuards(StepUpGuard)
  @RequireStepUp()
  @Throttle({ sensitive: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Turn a feature on or off for everyone' })
  update(
    @Param('key', new ZodValidationPipe(featureKeySchema)) key: FeatureKey,
    @Body(new ZodValidationPipe(killSwitchUpdateSchema)) dto: KillSwitchUpdateDto,
    @Actor() actor: AccessActor,
  ) {
    return this.switches.setSwitch(actor, key, dto);
  }
}
