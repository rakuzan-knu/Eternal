import { Module } from '@nestjs/common';
import { roleControllers } from '../config/service-role';
import { PrismaModule } from '../common/prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { ProfileFramesService } from './profile-frames.service';
import { ProfileFramesController } from './profile-frames.controller';
@Module({
  imports: [PrismaModule, RedisModule],
  providers: [ProfileFramesService],
  controllers: roleControllers('core', [ProfileFramesController]),
})
export class ProfileFramesModule {}
