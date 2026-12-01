import type { UserEvent, Prisma } from '@prisma/client';

export interface IEventsRepository {
  create(data: Prisma.UserEventCreateInput): Promise<UserEvent>;
  findMany(
    where: Prisma.UserEventWhereInput,
    orderBy?: Prisma.UserEventOrderByWithRelationInput,
    take?: number,
  ): Promise<UserEvent[]>;
  count(where: Prisma.UserEventWhereInput): Promise<number>;
}
