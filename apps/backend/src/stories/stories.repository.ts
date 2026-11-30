import { canViewStory, storyAccess } from './story-access';
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';
import {
  StoryMediaType,
  StoryPrivacy,
  StoryView,
  StoryReaction,
  StoryPollVote,
  type Prisma,
} from '@prisma/client';

export type StoryWithDetails = Prisma.StoryGetPayload<{
  include: {
    author: {
      select: {
        id: true;
        username: true;
        displayName: true;
        displayNameStyle: true;
        avatar: true;
        activeDecoration: true;
        isVerified: true;
      };
    };
    views: {
      select: {
        viewerId: true;
        viewedAt: true;
      };
    };
    reactions: {
      select: {
        userId: true;
        emoji: true;
      };
    };
    pollVotes: {
      select: {
        userId: true;
        optionIndex: true;
      };
    };
  };
}>;

export interface CreateStoryDbData {
  authorId: string;
  mediaUrl: string;
  mediaType: StoryMediaType;
  caption?: string | null;
  overlays?: Prisma.InputJsonValue;
  backgroundColor?: string | null;
  filter?: string | null;
  mediaAssets?: string[];
  privacy: StoryPrivacy;
  expiresAt: Date;
}

@Injectable()
export class StoriesRepository {
  constructor(private readonly prisma: PrismaService) {}

  canView(
    story: { authorId: string; privacy: StoryPrivacy; expiresAt: Date | string },
    viewerId?: string,
  ): Promise<boolean> {
    return canViewStory(this.prisma, story, viewerId);
  }

  audienceAccess(
    stories: { authorId: string; privacy: StoryPrivacy; expiresAt: Date | string }[],
    viewerId?: string,
  ): Promise<boolean[]> {
    return storyAccess(this.prisma, stories, viewerId);
  }

  async createStory(data: CreateStoryDbData): Promise<StoryWithDetails> {
    return this.prisma.story.create({
      data: {
        authorId: data.authorId,
        mediaUrl: data.mediaUrl,
        mediaType: data.mediaType,
        caption: data.caption ?? null,
        backgroundColor: data.backgroundColor ?? null,
        filter: data.filter ?? null,
        ...(data.mediaAssets ? { mediaAssets: data.mediaAssets } : {}),
        privacy: data.privacy,
        expiresAt: data.expiresAt,
        ...(data.overlays !== undefined ? { overlays: data.overlays } : {}),
      },
      include: {
        author: {
          select: {
            id: true,
            username: true,
            displayName: true,
            displayNameStyle: true,
            avatar: true,
            activeDecoration: true,
            isVerified: true,
          },
        },
        views: {
          select: {
            viewerId: true,
            viewedAt: true,
          },
        },
        reactions: {
          select: {
            userId: true,
            emoji: true,
          },
        },
        pollVotes: {
          select: {
            userId: true,
            optionIndex: true,
          },
        },
      },
    });
  }

  async findActiveFeedStories(
    viewerId: string,
    followedUserIds: string[],
    closeFriendAuthorIds: string[],
  ) {
    const now = new Date();
    const allAuthorIds = Array.from(new Set([viewerId, ...followedUserIds]));

    return this.prisma.story.findMany({
      where: {
        authorId: { in: allAuthorIds },
        author: {
          blockedUsers: { none: { blockedId: viewerId } },
          blockedByUsers: { none: { blockerId: viewerId } },
        },
        expiresAt: { gt: now },
        OR: [
          // 1. All public/follower stories
          { privacy: StoryPrivacy.ALL_FOLLOWERS },
          // 2. Own stories
          { authorId: viewerId },
          // 3. Close friend stories where viewer is in close friends list
          {
            privacy: StoryPrivacy.CLOSE_FRIENDS,
            authorId: { in: closeFriendAuthorIds },
          },
        ],
      },
      include: {
        author: {
          select: {
            id: true,
            username: true,
            displayName: true,
            displayNameStyle: true,
            avatar: true,
            activeDecoration: true,
            isVerified: true,
          },
        },
        views: {
          select: {
            viewerId: true,
            viewedAt: true,
          },
        },
        reactions: {
          select: {
            userId: true,
            emoji: true,
          },
        },
        pollVotes: {
          select: {
            userId: true,
            optionIndex: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  async findActiveUserStories(userId: string, viewerId?: string, isCloseFriend = false) {
    const now = new Date();
    const isOwner = viewerId === userId;

    return this.prisma.story.findMany({
      where: {
        authorId: userId,
        expiresAt: { gt: now },
        ...(isOwner ? {} : isCloseFriend ? {} : { privacy: StoryPrivacy.ALL_FOLLOWERS }),
      },
      include: {
        author: {
          select: {
            id: true,
            username: true,
            displayName: true,
            displayNameStyle: true,
            avatar: true,
            activeDecoration: true,
            isVerified: true,
          },
        },
        views: {
          select: {
            viewerId: true,
            viewedAt: true,
          },
        },
        reactions: {
          select: {
            userId: true,
            emoji: true,
          },
        },
        pollVotes: {
          select: {
            userId: true,
            optionIndex: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  async findById(storyId: string) {
    return this.prisma.story.findUnique({
      where: { id: storyId },
      include: {
        author: {
          select: {
            id: true,
            username: true,
            displayName: true,
            displayNameStyle: true,
            avatar: true,
            activeDecoration: true,
            isVerified: true,
          },
        },
        views: {
          select: {
            viewerId: true,
            viewedAt: true,
          },
        },
        reactions: {
          select: {
            userId: true,
            emoji: true,
          },
        },
        pollVotes: {
          select: {
            userId: true,
            optionIndex: true,
          },
        },
      },
    });
  }

  async recordView(storyId: string, viewerId: string): Promise<StoryView> {
    return this.prisma.storyView.upsert({
      where: {
        storyId_viewerId: { storyId, viewerId },
      },
      update: {
        viewedAt: new Date(),
      },
      create: {
        storyId,
        viewerId,
      },
    });
  }

  async recordManyViews(
    views: { storyId: string; viewerId: string; viewedAt?: Date }[],
  ): Promise<void> {
    if (!views || views.length === 0) return;
    const storyIds = Array.from(new Set(views.map((v) => v.storyId)));
    const existing = await this.prisma.story.findMany({
      where: { id: { in: storyIds } },
      select: { id: true },
    });
    const existingSet = new Set(existing.map((s) => s.id));
    const validViews = views.filter((v) => existingSet.has(v.storyId));
    if (validViews.length === 0) return;
    await this.prisma.storyView.createMany({
      data: validViews.map((v) => ({
        storyId: v.storyId,
        viewerId: v.viewerId,
        viewedAt: v.viewedAt ?? new Date(),
      })),
      skipDuplicates: true,
    });
  }

  async recordReaction(storyId: string, userId: string, emoji: string): Promise<StoryReaction> {
    const existing = await this.prisma.storyReaction.findFirst({
      where: { storyId, userId },
    });

    if (existing) {
      if (existing.emoji === emoji) {
        // Toggle off if clicking the same emoji
        await this.prisma.storyReaction.delete({
          where: { id: existing.id },
        });
        return existing;
      }
      return this.prisma.storyReaction.update({
        where: { id: existing.id },
        data: { emoji, createdAt: new Date() },
      });
    }

    return this.prisma.storyReaction.create({
      data: {
        storyId,
        userId,
        emoji,
      },
    });
  }

  async recordPollVote(
    storyId: string,
    userId: string,
    optionIndex: number,
  ): Promise<StoryPollVote> {
    return this.prisma.storyPollVote.upsert({
      where: {
        storyId_userId: { storyId, userId },
      },
      update: {
        optionIndex,
      },
      create: {
        storyId,
        userId,
        optionIndex,
      },
    });
  }

  async getStoryViewers(storyId: string) {
    const [views, reactions, votes] = await Promise.all([
      this.prisma.storyView.findMany({
        where: { storyId },
        include: {
          viewer: {
            select: {
              id: true,
              username: true,
              displayName: true,
              displayNameStyle: true,
              avatar: true,
              activeDecoration: true,
              isVerified: true,
            },
          },
        },
        orderBy: { viewedAt: 'desc' },
      }),
      this.prisma.storyReaction.findMany({
        where: { storyId },
      }),
      this.prisma.storyPollVote.findMany({
        where: { storyId },
      }),
    ]);

    const reactionsMap = new Map<string, string>();
    for (const r of reactions) {
      reactionsMap.set(r.userId, r.emoji);
    }

    const votesMap = new Map<string, number>();
    for (const v of votes) {
      votesMap.set(v.userId, v.optionIndex);
    }

    return {
      totalViews: views.length,
      viewers: views.map((v) => ({
        user: v.viewer,
        viewedAt: v.viewedAt instanceof Date ? v.viewedAt.toISOString() : String(v.viewedAt),
        reaction: reactionsMap.get(v.viewerId) ?? null,
        pollVoteOption: votesMap.has(v.viewerId) ? votesMap.get(v.viewerId)! : null,
      })),
    };
  }

  async deleteStory(storyId: string, authorId: string): Promise<boolean> {
    const story = await this.prisma.story.findFirst({
      where: { id: storyId, authorId },
    });
    if (!story) return false;

    await this.prisma.story.delete({
      where: { id: storyId },
    });
    return true;
  }

  async isMediaReferenced(url: string, excludedStoryIds: string[] = []): Promise<boolean> {
    const story = await this.prisma.story.findFirst({
      where: {
        id: { notIn: excludedStoryIds },
        OR: [{ mediaUrl: url }, { mediaAssets: { array_contains: [url] } }],
      },
      select: { id: true },
    });
    return Boolean(story);
  }

  async findExpiredStories(take = 100) {
    const now = new Date();
    return this.prisma.story.findMany({
      where: {
        expiresAt: { lte: now },
      },
      take,
      orderBy: [{ expiresAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        mediaUrl: true,
        mediaAssets: true,
      },
    });
  }

  async deleteExpiredStories(ids: string[]): Promise<number> {
    if (ids.length === 0) return 0;
    const res = await this.prisma.story.deleteMany({
      where: { id: { in: ids } },
    });
    return res.count;
  }

  async getCloseFriends(userId: string) {
    return this.prisma.closeFriend.findMany({
      where: { userId },
      include: {
        friend: {
          select: {
            id: true,
            username: true,
            displayName: true,
            avatar: true,
            isVerified: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async canViewStoryAuthor(authorId: string, viewerId?: string): Promise<boolean> {
    if (authorId === viewerId) return true;
    const author = await this.prisma.user.findFirst({
      where: {
        id: authorId,
        ...(viewerId
          ? {
              blockedUsers: { none: { blockedId: viewerId } },
              blockedByUsers: { none: { blockerId: viewerId } },
              OR: [
                { isPrivate: false },
                { followers: { some: { followerId: viewerId, status: 'ACCEPTED' } } },
              ],
            }
          : { isPrivate: false }),
      },
      select: { id: true },
    });
    return Boolean(author);
  }

  async isCloseFriend(ownerId: string, friendId: string): Promise<boolean> {
    const record = await this.prisma.closeFriend.findUnique({
      where: {
        userId_friendId: { userId: ownerId, friendId },
      },
    });
    return Boolean(record);
  }

  async getAuthorsWhoAddedViewerAsCloseFriend(
    viewerId: string,
    authorIds: string[],
  ): Promise<string[]> {
    if (authorIds.length === 0) return [];
    const records = await this.prisma.closeFriend.findMany({
      where: {
        friendId: viewerId,
        userId: { in: authorIds },
      },
      select: { userId: true },
    });
    return records.map((r) => r.userId);
  }

  async toggleCloseFriend(userId: string, friendId: string): Promise<{ isCloseFriend: boolean }> {
    const existing = await this.prisma.closeFriend.findUnique({
      where: {
        userId_friendId: { userId, friendId },
      },
    });

    if (existing) {
      await this.prisma.closeFriend.delete({
        where: { id: existing.id },
      });
      return { isCloseFriend: false };
    }

    await this.prisma.closeFriend.create({
      data: {
        userId,
        friendId,
      },
    });
    return { isCloseFriend: true };
  }

  async getFollowingIds(userId: string, limit = 500): Promise<string[]> {
    const following = await this.prisma.follow.findMany({
      where: { followerId: userId, status: 'ACCEPTED' },
      select: { followingId: true },
      take: limit,
    });
    return following.map((f) => f.followingId);
  }

  async findUsersByUsernames(usernames: string[]): Promise<{ id: string; username: string }[]> {
    if (usernames.length === 0) return [];
    return this.prisma.user.findMany({
      where: { username: { in: usernames, mode: 'insensitive' } },
      select: { id: true, username: true },
    });
  }

  async findUserBasic(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        displayName: true,
        displayNameStyle: true,
        avatar: true,
        activeDecoration: true,
        isVerified: true,
      },
    });
  }
}
