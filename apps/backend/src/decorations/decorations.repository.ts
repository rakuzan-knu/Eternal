import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';

@Injectable()
export class DecorationsRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAllCatalog() {
    return this.prisma.avatarDecoration.findMany({
      orderBy: [{ priceCents: 'asc' }, { slug: 'asc' }],
    });
  }

  getInventory(userId: string) {
    return this.prisma.$transaction([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { activeDecorationId: true },
      }),
      this.prisma.userDecoration.findMany({
        where: { userId },
        include: { decoration: true },
        orderBy: { purchasedAt: 'desc' },
      }),
    ]);
  }

  runTransaction<T>(
    fn: (
      tx: Parameters<PrismaService['$transaction']>[0] extends (tx: infer Tx) => any ? Tx : never,
    ) => Promise<T>,
  ) {
    return this.prisma.$transaction(fn);
  }
}
