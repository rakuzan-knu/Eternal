import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

@Injectable()
export class SeoBotMiddlewareRepository {
  constructor(private readonly prisma: PrismaService) {}

  findUserProfileByUsername(username: string) {
    return this.prisma.user.findFirst({
      where: {
        username: {
          equals: username,
          mode: 'insensitive',
        },
      },
      select: {
        id: true,
        username: true,
        displayName: true,
        bio: true,
        avatar: true,
        banner: true,
        isVerified: true,
        _count: {
          select: {
            posts: true,
            followers: true,
            following: true,
          },
        },
      },
    });
  }

  findPostById(postId: string) {
    return this.prisma.post.findFirst({
      where: {
        id: postId,
        deletedAt: null,
        hiddenAt: null,
      },
      include: {
        author: {
          select: {
            username: true,
            displayName: true,
            avatar: true,
            isVerified: true,
          },
        },
        media: {
          take: 1,
          select: {
            url: true,
          },
        },
      },
    });
  }
}
