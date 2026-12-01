import { Injectable } from '@nestjs/common';
import type { Prisma, UserEvent } from '@prisma/client';
import type { IEventsRepository } from './interfaces/events-repository.interface';
import { PrismaService } from '@common/prisma';

@Injectable()
export class EventsRepository implements IEventsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(data: Prisma.UserEventCreateInput): Promise<UserEvent> {
    return await this.prisma.userEvent.create({ data });
  }

  async findMany(
    where: Prisma.UserEventWhereInput,
    orderBy?: Prisma.UserEventOrderByWithRelationInput,
    take?: number,
  ): Promise<UserEvent[]> {
    return await this.prisma.userEvent.findMany({
      where,
      ...(orderBy !== undefined ? { orderBy } : {}),
      ...(take !== undefined ? { take } : {}),
    });
  }

  async count(where: Prisma.UserEventWhereInput): Promise<number> {
    return await this.prisma.userEvent.count({ where });
  }
}
