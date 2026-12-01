import { Module } from '@nestjs/common';
import { roleControllers } from '../config/service-role';
import { PrismaModule } from '../common/prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { NameplatesRepository } from './nameplates.repository';
import { NameplatesService } from './nameplates.service';
import { NameplatesController } from './nameplates.controller';
@Module({
  imports: [PrismaModule, RedisModule],
  providers: [NameplatesRepository, NameplatesService],
  controllers: roleControllers('core', [NameplatesController]),
})
export class NameplatesModule {}
