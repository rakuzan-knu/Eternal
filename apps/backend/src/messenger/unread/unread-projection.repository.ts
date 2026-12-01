import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '@common/prisma';

@Injectable()
export class UnreadProjectionRepository {
  constructor(private readonly prisma: PrismaService) {}

  queryRaw<T = unknown>(query: Prisma.Sql): Promise<T> {
    return this.prisma.$queryRaw<T>(query);
  }

  executeRaw(query: Prisma.Sql): Promise<number> {
    return this.prisma.$executeRaw(query);
  }

  transaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
    options?: { timeout?: number; maxWait?: number },
  ): Promise<T> {
    return this.prisma.$transaction(fn, options);
  }
}
