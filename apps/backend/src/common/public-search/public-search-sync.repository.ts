import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma';

@Injectable()
export class PublicSearchSyncRepository {
  constructor(private readonly prisma: PrismaService) {}

  findNextEvent(eventType: string) {
    return this.prisma.outboxEvent.findFirst({
      where: {
        eventType,
        OR: [
          { status: 'PENDING' },
          { status: 'FAILED', updatedAt: { lt: new Date(Date.now() - 15 * 60_000) } },
        ],
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
  }

  transaction<T>(
    fn: (tx: Prisma.TransactionClient) => Promise<T>,
    options?: { timeout?: number },
  ): Promise<T> {
    return this.prisma.$transaction(fn, options);
  }

  markEventFailed(id: string, updatedAt: Date, lastError: string) {
    return this.prisma.outboxEvent.updateMany({
      where: { id, updatedAt },
      data: {
        status: 'FAILED',
        retryCount: { increment: 1 },
        lastError,
      },
    });
  }
}
