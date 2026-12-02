import { Module } from '@nestjs/common';
import { PrismaModule } from '@common/prisma';
import { UserAccessRepository } from './user-access.repository';
import { UserAccessLocalService } from './user-access.local.service';
import { UserAccessRpcClient } from './user-access.client';

@Module({
  imports: [PrismaModule],
  providers: [UserAccessRepository, UserAccessLocalService, UserAccessRpcClient],
  exports: [UserAccessLocalService, UserAccessRpcClient],
})
export class InternalRpcModule {}
