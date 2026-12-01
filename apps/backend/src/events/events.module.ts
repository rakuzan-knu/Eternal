import { Module } from '@nestjs/common';
import { EventsService } from './events.service';
import { EventsRepository } from './events.repository';
import { IEventsRepository } from './interfaces/events-repository.interface';
import { PrismaModule } from '@common/prisma';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { EventsController } from './events.controller';

@Module({
  imports: [PrismaModule, EventEmitterModule.forRoot({ maxListeners: 20 })],
  providers: [
    EventsService,
    {
      provide: 'IEventsRepository',
      useClass: EventsRepository,
    },
  ],
  controllers: [EventsController],
  exports: [EventsService, { provide: 'IEventsRepository', useClass: EventsRepository }],
})
export class EventsModule {}
