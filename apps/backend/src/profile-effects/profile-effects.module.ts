import { Module } from '@nestjs/common';
import { roleControllers } from '../config/service-role';
import { PrismaModule } from '../common/prisma/prisma.module';
import { RedisModule } from '../redis/redis.module';
import { ProfileEffectsRepository } from './profile-effects.repository';
import { ProfileEffectsService } from './profile-effects.service';
import { ProfileEffectsController } from './profile-effects.controller';
@Module({
  imports: [PrismaModule, RedisModule],
  providers: [ProfileEffectsRepository, ProfileEffectsService],
  controllers: roleControllers('core', [ProfileEffectsController]),
})
export class ProfileEffectsModule {}
