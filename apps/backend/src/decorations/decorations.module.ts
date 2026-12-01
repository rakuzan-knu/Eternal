import { Module } from '@nestjs/common';
import { roleControllers } from '../config/service-role';
import { PrismaModule } from '../common/prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { DecorationsController } from './decorations.controller';
import { DecorationsRepository } from './decorations.repository';
import { DecorationsService } from './decorations.service';

@Module({
  imports: [PrismaModule, RedisModule],
  controllers: roleControllers('core', [DecorationsController]),
  providers: [DecorationsRepository, DecorationsService],
})
export class DecorationsModule {}
