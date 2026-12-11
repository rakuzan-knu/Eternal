import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '@common/prisma';
import { RedisModule } from '../redis';
import { roleControllers } from '../config/service-role';
import { AccessController } from './access.controller';
import { AuditRepository } from './audit.repository';
import { AuditService } from './audit.service';
import { PermissionsGuard } from './permissions.guard';
import { PermissionsService } from './permissions.service';
import { RestrictionsRepository } from './restrictions.repository';
import { RestrictionsService } from './restrictions.service';
import { RolesRepository } from './roles.repository';
import { RolesService } from './roles.service';
import { StepUpController } from './step-up.controller';
import { StepUpGuard } from './step-up.guard';
import { StepUpRepository } from './step-up.repository';
import { StepUpService } from './step-up.service';
import { RetentionRepository } from './retention.repository';
import { RetentionService } from './retention.service';

@Global()
@Module({
  imports: [PrismaModule, RedisModule],
  controllers: roleControllers('core', [AccessController, StepUpController]),
  providers: [
    AuditRepository,
    AuditService,
    RolesRepository,
    RolesService,
    PermissionsService,
    PermissionsGuard,
    RestrictionsRepository,
    RestrictionsService,
    StepUpRepository,
    StepUpService,
    StepUpGuard,
    RetentionRepository,
    RetentionService,
  ],
  exports: [
    AuditRepository,
    AuditService,
    RolesService,
    PermissionsService,
    PermissionsGuard,
    RestrictionsService,
    StepUpService,
    StepUpGuard,
  ],
})
export class AccessModule {}
