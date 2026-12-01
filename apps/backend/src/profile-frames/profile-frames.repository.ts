import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';

@Injectable()
export class ProfileFramesRepository {
  constructor(private readonly prisma: PrismaService) {}

  findAllCatalog() {
    return this.prisma.profileFrame.findMany({
      orderBy: [{ priceCents: 'asc' }, { slug: 'asc' }],
    });
  }

  getInventory(userId: string) {
    return this.prisma.$transaction([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { activeProfileFrameId: true },
      }),
      this.prisma.userProfileFrame.findMany({
        where: { userId },
        include: { profileFrame: true },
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
