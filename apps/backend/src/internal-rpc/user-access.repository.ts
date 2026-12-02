import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

export interface UserBanRecord {
  id: string;
  isBanned: boolean;
  bannedReason: string | null;
  bannedAt: Date | null;
}

export interface UserBlockPair {
  blockerId: string;
  blockedId: string;
}

@Injectable()
export class UserAccessRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findUsersBanStatus(userIds: string[]): Promise<UserBanRecord[]> {
    if (userIds.length === 0) return [];
    return this.prisma.user.findMany({
      where: { id: { in: userIds } },
      select: {
        id: true,
        isBanned: true,
        bannedReason: true,
        bannedAt: true,
      },
    });
  }

  async findBlockPairs(actorUserId: string, targetUserId: string): Promise<UserBlockPair[]> {
    return this.prisma.userBlock.findMany({
      where: {
        OR: [
          { blockerId: actorUserId, blockedId: targetUserId },
          { blockerId: targetUserId, blockedId: actorUserId },
        ],
      },
      select: {
        blockerId: true,
        blockedId: true,
      },
    });
  }
}
