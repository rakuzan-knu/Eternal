import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

@Injectable()
export class SitemapRepository {
  constructor(private readonly prisma: PrismaService) {}

  findPublicUsers() {
    return this.prisma.user.findMany({
      where: { isPrivate: false },
      select: {
        username: true,
        updatedAt: true,
      },
      take: 50000,
      orderBy: {
        updatedAt: 'desc',
      },
    });
  }

  findPublicPosts() {
    return this.prisma.post.findMany({
      where: { author: { isPrivate: false, isBanned: false }, deletedAt: null, hiddenAt: null },
      select: {
        id: true,
        updatedAt: true,
      },
      take: 50000,
      orderBy: {
        updatedAt: 'desc',
      },
    });
  }
}
