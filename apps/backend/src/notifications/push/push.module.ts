import { Module } from '@nestjs/common';
import { PrismaModule } from '@common/prisma';
import { RedisModule } from '../../redis/redis.module';
import { ExpoPushClient } from './expo-push.client';
import { PushDevicesRepository } from './push-devices.repository';
import { PushDevicesService } from './push-devices.service';
import { PushDispatchRepository } from './push-dispatch.repository';
import { PushDispatchService } from './push-dispatch.service';

@Module({
  imports: [PrismaModule, RedisModule],
  providers: [
    ExpoPushClient,
    PushDevicesRepository,
    PushDevicesService,
    PushDispatchRepository,
    PushDispatchService,
  ],
  exports: [PushDevicesService, PushDispatchService],
})
export class PushModule {}
