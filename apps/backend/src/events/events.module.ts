import { Module } from '@nestjs/common';
import { EventsService } from './events.service';
import { EventsRepository } from './events.repository';
import { CoreEventStreamService } from './core-event-stream.service';
import { IEventsRepository } from './interfaces/events-repository.interface';
import { PrismaModule } from '@common/prisma';
import { RedisModule } from '../redis/redis.module';
import { EventsController } from './events.controller';
import { roleControllers } from '../config/service-role';

@Module({
  imports: [PrismaModule, RedisModule],
  providers: [
    EventsService,
    EventsRepository,
    CoreEventStreamService,
    {
      provide: 'IEventsRepository',
      useExisting: EventsRepository,
    },
  ],
  controllers: roleControllers('core', [EventsController]),
  exports: [EventsService, EventsRepository, CoreEventStreamService, 'IEventsRepository'],
})
export class EventsModule {}
