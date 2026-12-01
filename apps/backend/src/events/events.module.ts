import { Module } from '@nestjs/common';
import { EventsService } from './events.service';
import { EventsRepository } from './events.repository';
import { IEventsRepository } from './interfaces/events-repository.interface';
import { PrismaModule } from '@common/prisma';
import { RedisModule } from '../redis/redis.module';
import { EventsController } from './events.controller';
import { roleControllers } from '../config/service-role';

@Module({
  imports: [PrismaModule, RedisModule],
  providers: [
    EventsService,
    {
      provide: 'IEventsRepository',
      useClass: EventsRepository,
    },
  ],
  controllers: roleControllers('core', [EventsController]),
  exports: [EventsService, { provide: 'IEventsRepository', useClass: EventsRepository }],
})
export class EventsModule {}
