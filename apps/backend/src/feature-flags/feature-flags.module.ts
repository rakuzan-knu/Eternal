import { roleControllers } from '../config/service-role';
import { PlatformAdminGuard } from '../auth/guards/platform-admin.guard';
import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '@common/prisma';
import { RedisModule } from '../redis';
import { AdminFeaturesController, FeatureFlagsController } from './feature-flags.controller';
import { FeatureFlagsRepository } from './feature-flags.repository';
import { FeatureFlagsService } from './feature-flags.service';
import { FeatureSwitchesService } from './feature-switches.service';
import { FeatureFlagGuard } from './guards/feature-flag.guard';
import { FEATURE_FLAGS_REPOSITORY } from './interfaces/feature-flags-repository.interface';

@Global()
@Module({
  imports: [PrismaModule, RedisModule],
  controllers: roleControllers('core', [FeatureFlagsController, AdminFeaturesController]),
  providers: [
    PlatformAdminGuard,
    FeatureFlagsRepository,
    {
      provide: FEATURE_FLAGS_REPOSITORY,
      useClass: FeatureFlagsRepository,
    },
    FeatureFlagsService,
    FeatureSwitchesService,
    FeatureFlagGuard,
  ],
  exports: [
    FeatureFlagsService,
    FeatureSwitchesService,
    FEATURE_FLAGS_REPOSITORY,
    FeatureFlagGuard,
  ],
})
export class FeatureFlagsModule {}
