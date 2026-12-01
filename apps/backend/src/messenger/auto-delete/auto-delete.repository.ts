import { Injectable } from '@nestjs/common';
import { AutoDeletePeriod } from '@prisma/client';
import { PrismaService } from '@common/prisma';
import { withUnreadWriteLock } from '../unread/unread-write-lock';

@Injectable()
export class AutoDeleteRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUsersWithAutoDelete(skip: number, take: number) {
    return this.prisma.user.findMany({
      where: { autoDeletePeriod: { not: AutoDeletePeriod.OFF } },
      select: { id: true, autoDeletePeriod: true },
      skip,
      take,
      orderBy: { id: 'asc' },
    });
  }

  findExpiredMessages(userId: string, cutoff: Date, take: number) {
    return this.prisma.message.findMany({
      where: { senderId: userId, createdAt: { lt: cutoff } },
      select: {
        id: true,
        conversationId: true,
        attachments: { select: { url: true } },
      },
      take,
      orderBy: { createdAt: 'asc' },
    });
  }

  deleteMessagesWithLock(conversationIds: string[], ids: string[]) {
    return withUnreadWriteLock(this.prisma, { conversationIds }, (tx) =>
      tx.message.deleteMany({ where: { id: { in: ids } } }),
    );
  }
}
