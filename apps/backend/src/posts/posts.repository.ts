import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { IPostRepository } from './interfaces/posts-repository.interface';
import { PrismaService } from '@common/prisma';
import { SnowflakeService } from '../common/id/snowflake.service';
import {
  FollowStatus,
  Prisma,
  type Post,
  type PostMedia,
  type ReportCategory,
} from '@prisma/client';
import type { PostWithRelations } from '@common/contracts';
import { postFeedBoundary, withPostFeedBoundary } from './post-feed-cursor';
import {
  decodePostSearchCursor,
  encodePostSearchCursor,
  escapeLikePattern,
} from './post-search-cursor';

type PrismaPostQueryResult = {
  id: string;
  content: string;
  sharesCount?: number;
  authorId: string;
  createdAt: Date;
  updatedAt: Date;
  media?: PostMedia[];
  poll?: {
    id: string;
    title: string;
    description?: string | null;
    isMultiple: boolean;
    isActive: boolean;
    options: {
      id: string;
      optionText: string;
      votesCount: number;
    }[];
    votes?: { optionId: string }[];
  } | null;
  author?: {
    id?: string;
    username?: string;
    displayName?: string | null;
    displayNameStyle?: any;
    avatar?: string | null;
    activeDecoration?: any;
    isVerified?: boolean;
    primaryBadge?: string | null;
    followers?: { id: string }[];
  } | null;
  savedPosts?: { id: string }[] | null;
  reposts?: { id: string }[] | null;
  likes?: { id: string }[] | null;
  _count?: { likes?: number; reposts?: number; comments?: number } | null;
};

@Injectable()
export class PostsRepository implements IPostRepository {
  constructor(
    private readonly prisma: PrismaService,
    @Optional()
    private readonly snowflake?: SnowflakeService,
  ) {}

  private async getBlockedUserIds(userId: string): Promise<string[]> {
    const blocks = await this.prisma.userBlock.findMany({
      where: {
        OR: [{ blockerId: userId }, { blockedId: userId }],
      },
      select: { blockerId: true, blockedId: true },
    });

    const set = new Set<string>();
    for (const b of blocks) {
      if (b.blockerId === userId) set.add(b.blockedId);
      if (b.blockedId === userId) set.add(b.blockerId);
    }
    return Array.from(set);
  }

  private postInclude(viewerId?: string) {
    return {
      media: { orderBy: { order: 'asc' as const } },
      author: {
        select: {
          id: true,
          username: true,
          displayName: true,
          displayNameStyle: true,
          avatar: true,
          activeDecoration: true,
          isVerified: true,
          primaryBadge: true,
          ...(viewerId
            ? {
                followers: {
                  where: { followerId: viewerId, status: FollowStatus.ACCEPTED },
                  select: { id: true },
                  take: 1,
                },
              }
            : {}),
        },
      },
      poll: {
        include: {
          options: {
            orderBy: { sortOrder: 'asc' as const },
          },
          ...(viewerId
            ? {
                votes: {
                  where: { userId: viewerId },
                  select: { optionId: true },
                },
              }
            : {}),
        },
      },
      ...(viewerId
        ? {
            likes: {
              where: { userId: viewerId },
              select: { id: true },
              take: 1,
            },
            savedPosts: {
              where: { userId: viewerId },
              select: { id: true },
              take: 1,
            },
            reposts: {
              where: { userId: viewerId },
              select: { id: true },
              take: 1,
            },
          }
        : {}),
      _count: {
        select: {
          likes: true,
          reposts: true,
          comments: true,
        },
      },
    };
  }

  private mapPost(post: PrismaPostQueryResult, viewerId?: string): PostWithRelations {
    const authorRecord = post.author;

    const isFollowing = viewerId != null ? (authorRecord?.followers?.length ?? 0) > 0 : false;
    const isSaved = viewerId != null ? (post.savedPosts?.length ?? 0) > 0 : false;
    const isReposted = viewerId != null ? (post.reposts?.length ?? 0) > 0 : false;
    const isLiked = viewerId != null ? (post.likes?.length ?? 0) > 0 : false;
    const isOwner = viewerId != null ? post.authorId === viewerId : false;

    return {
      id: post.id,
      content: post.content,
      sharesCount: post.sharesCount ?? 0,
      authorId: post.authorId,
      author: authorRecord
        ? {
            id: authorRecord.id ?? post.authorId,
            username: authorRecord.username ?? 'user',
            displayName: authorRecord.displayName ?? null,
            displayNameStyle: authorRecord.displayNameStyle ?? null,
            avatar: authorRecord.avatar ?? null,
            activeDecoration: authorRecord.activeDecoration ?? null,
            isVerified: authorRecord.isVerified ?? false,
            primaryBadge: authorRecord.primaryBadge ?? null,
          }
        : null,
      createdAt: post.createdAt,
      updatedAt: post.updatedAt,
      media: post.media ?? [],
      poll: post.poll ?? null,
      isFollowing,
      isSaved,
      isReposted,
      isLiked,
      isOwner,
      _count: post._count ?? undefined,
    };
  }

  async incrementShareCount(postId: string): Promise<void> {
    await this.prisma.post.update({
      where: { id: postId },
      data: {
        sharesCount: { increment: 1 },
      },
    });
  }

  async incrementManyShareCounts(entries: { postId: string; count: number }[]): Promise<void> {
    if (!entries || entries.length === 0) return;
    await this.prisma.$transaction(
      entries.map(({ postId, count }) =>
        this.prisma.post.updateMany({
          where: { id: postId },
          data: {
            sharesCount: { increment: count },
          },
        }),
      ),
    );
  }

  async createPost(data: Prisma.PostCreateInput): Promise<PostWithRelations> {
    const authorId = (data.author as { connect?: { id?: string } })?.connect?.id;
    const postId = data.id ?? (this.snowflake ? this.snowflake.generate() : undefined);
    const created = await this.prisma.$transaction(async (tx) => {
      const post = await tx.post.create({
        data: {
          ...data,
          ...(postId ? { id: postId } : {}),
        },
        include: this.postInclude(),
      });

      await tx.outboxEvent.create({
        data: {
          aggregateType: 'POST',
          aggregateId: post.id,
          eventType: 'POST_CREATED',
          payload: {
            postId: post.id,
            authorId: post.authorId,
            content: post.content,
          },
          status: 'PENDING',
        },
      });

      return post;
    });

    return this.mapPost(created, authorId);
  }

  private visiblePostWhere(
    viewerId?: string,
    author: Prisma.UserWhereInput = this.visibleAuthorWhere(viewerId),
  ): Prisma.PostWhereInput {
    return {
      author,
      deletedAt: null,
      NOT: viewerId
        ? { hiddenAt: { not: null }, authorId: { not: viewerId } }
        : { hiddenAt: { not: null } },
    };
  }

  private visibleAuthorWhere(viewerId?: string): Prisma.UserWhereInput {
    if (!viewerId) {
      return { isPrivate: false, isBanned: false };
    }
    return {
      isBanned: false,
      OR: [
        { isPrivate: false },
        { id: viewerId },
        {
          followers: {
            some: { followerId: viewerId, status: FollowStatus.ACCEPTED },
          },
        },
      ],
    };
  }

  async getAllPosts(
    limit: number,
    after?: string,
    viewerId?: string,
  ): Promise<PostWithRelations[]> {
    const blockedIds = viewerId ? await this.getBlockedUserIds(viewerId) : [];
    const boundary = postFeedBoundary(after);

    const posts = await this.prisma.post.findMany({
      where: {
        ...(blockedIds.length > 0 ? { authorId: { notIn: blockedIds } } : {}),
        ...this.visiblePostWhere(viewerId),
        ...boundary,
      },
      take: limit + 1,
      skip: after && !boundary ? 1 : 0,
      ...(after && !boundary ? { cursor: { id: after } } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: this.postInclude(viewerId),
    });

    return posts.map((post) => this.mapPost(post, viewerId));
  }

  async getPostById(id: string, viewerId?: string): Promise<PostWithRelations | null> {
    const blockedIds = viewerId ? await this.getBlockedUserIds(viewerId) : [];

    const post = await this.prisma.post.findFirst({
      where: { id, ...this.visiblePostWhere(viewerId) },
      include: this.postInclude(viewerId),
    });

    if (!post) return null;
    if (blockedIds.includes(post.authorId)) return null;

    return this.mapPost(post, viewerId);
  }

  async getPostsByUserId(
    userId: string,
    limit: number,
    after?: string,
    viewerId?: string,
  ): Promise<PostWithRelations[]> {
    if (viewerId) {
      const blockedIds = await this.getBlockedUserIds(viewerId);
      if (blockedIds.includes(userId)) return [];
    }

    const boundary = postFeedBoundary(after);
    const posts = await this.prisma.post.findMany({
      where: { authorId: userId, ...this.visiblePostWhere(viewerId), ...boundary },
      take: limit + 1,
      skip: after && !boundary ? 1 : 0,
      ...(after && !boundary ? { cursor: { id: after } } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: this.postInclude(viewerId),
    });

    return posts.map((post) => this.mapPost(post, viewerId));
  }

  async getRepostsByUserId(
    userId: string,
    limit: number,
    after?: string,
    viewerId?: string,
  ): Promise<PostWithRelations[]> {
    if (viewerId) {
      const blockedIds = await this.getBlockedUserIds(viewerId);
      if (blockedIds.includes(userId)) return [];
    }

    const boundary = postFeedBoundary(after);
    const reposts = await this.prisma.repost.findMany({
      where: {
        userId,
        user: this.visibleAuthorWhere(viewerId),
        post: this.visiblePostWhere(viewerId),
        ...boundary,
      },
      take: limit + 1,
      skip: after && !boundary ? 1 : 0,
      ...(after && !boundary ? { cursor: { id: after } } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        post: {
          include: this.postInclude(viewerId),
        },
      },
    });

    const blockedIds = viewerId ? await this.getBlockedUserIds(viewerId) : [];
    return reposts
      .filter((r) => !blockedIds.includes(r.post.authorId))
      .map((r) => withPostFeedBoundary(this.mapPost(r.post, viewerId), r));
  }

  async getSavedPostsByUserId(
    userId: string,
    limit: number,
    after?: string,
  ): Promise<PostWithRelations[]> {
    const blockedIds = await this.getBlockedUserIds(userId);
    const boundary = postFeedBoundary(after);

    const saved = await this.prisma.savedPost.findMany({
      where: {
        userId,
        ...boundary,
        post: {
          ...this.visiblePostWhere(userId, { isBanned: false }),
          ...(blockedIds.length > 0 ? { authorId: { notIn: blockedIds } } : {}),
        },
      },
      take: limit + 1,
      skip: after && !boundary ? 1 : 0,
      ...(after && !boundary ? { cursor: { postId_userId: { postId: after, userId } } } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        post: {
          include: this.postInclude(userId),
        },
      },
    });

    return saved.map((s) => withPostFeedBoundary(this.mapPost(s.post, userId), s));
  }

  async getExploreMediaPosts(
    limit: number,
    after?: string,
    viewerId?: string,
  ): Promise<PostWithRelations[]> {
    const blockedIds = viewerId ? await this.getBlockedUserIds(viewerId) : [];

    const andFilters: Prisma.PostWhereInput[] = [
      { media: { some: {} } },
      this.visiblePostWhere(viewerId),
    ];

    if (blockedIds.length > 0) {
      andFilters.push({ authorId: { notIn: blockedIds } });
    }

    const posts = await this.prisma.post.findMany({
      where: { AND: andFilters },
      take: limit + 1,
      skip: after ? 1 : 0,
      ...(after ? { cursor: { id: after } } : {}),
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: this.postInclude(viewerId),
    });

    if (posts.length === 0 && !after) {
      const fallbackFilters: Prisma.PostWhereInput[] = [this.visiblePostWhere(viewerId)];
      if (blockedIds.length > 0) {
        fallbackFilters.push({ authorId: { notIn: blockedIds } });
      }

      const fallbackPosts = await this.prisma.post.findMany({
        ...(fallbackFilters.length > 0 ? { where: { AND: fallbackFilters } } : {}),
        take: limit + 1,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: this.postInclude(viewerId),
      });

      return fallbackPosts.map((post) => this.mapPost(post, viewerId));
    }

    return posts.map((post) => this.mapPost(post, viewerId));
  }

  async getPostsByHashtag(
    hashtag: string,
    limit: number,
    after?: string,
    viewerId?: string,
  ): Promise<{ posts: PostWithRelations[]; totalCount: number }> {
    const cleanTag = hashtag.replace(/^#+/, '').trim();
    const blockedIds = viewerId ? await this.getBlockedUserIds(viewerId) : [];

    const andFilters: Prisma.PostWhereInput[] = [
      { content: { contains: `#${cleanTag}`, mode: 'insensitive' } },
      this.visiblePostWhere(viewerId),
    ];

    if (blockedIds.length > 0) {
      andFilters.push({ authorId: { notIn: blockedIds } });
    }

    const whereClause: Prisma.PostWhereInput = { AND: andFilters };

    const [posts, totalCount] = await Promise.all([
      this.prisma.post.findMany({
        where: whereClause,
        take: limit + 1,
        skip: after ? 1 : 0,
        ...(after ? { cursor: { id: after } } : {}),
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: this.postInclude(viewerId),
      }),
      this.prisma.post.count({ where: whereClause }),
    ]);

    return {
      posts: posts.map((post) => this.mapPost(post, viewerId)),
      totalCount,
    };
  }

  async searchPosts(
    query: string,
    limit: number,
    after?: string,
    viewerId?: string,
    mediaOnly?: boolean,
  ): Promise<{ posts: PostWithRelations[]; nextCursor: string | null }> {
    const term = (query || '').trim().slice(0, 100);
    if (!term) return { posts: [], nextCursor: null };

    const blockedIds = viewerId ? await this.getBlockedUserIds(viewerId) : [];
    const pattern = `%${escapeLikePattern(term)}%`;
    const poolSize = Math.min(Math.max(limit * 5, limit + 1), 250);
    const collected: Array<{ post: PrismaPostQueryResult; index: number }> = [];
    let offset = decodePostSearchCursor(after);
    let exhausted = false;

    for (let attempt = 0; attempt < 3 && collected.length < limit + 1 && !exhausted; attempt++) {
      const rows = await this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
        SELECT p."id"
        FROM "Post" p
        WHERE (
            to_tsvector('simple'::regconfig, p."content") @@ websearch_to_tsquery('simple'::regconfig, ${term})
            OR p."content" ILIKE ${pattern}
          )
          ${mediaOnly ? Prisma.sql`AND EXISTS (SELECT 1 FROM "PostMedia" pm WHERE pm."postId" = p."id")` : Prisma.empty}
        ORDER BY (
            ts_rank_cd(to_tsvector('simple'::regconfig, p."content"), websearch_to_tsquery('simple'::regconfig, ${term})) * 4
            + similarity(p."content", ${term})
          ) DESC,
          p."createdAt" DESC,
          p."id" DESC
        LIMIT ${poolSize} OFFSET ${offset}
      `);
      if (rows.length === 0) {
        exhausted = true;
        break;
      }

      const pageStart = offset;
      offset += rows.length;
      if (rows.length < poolSize) exhausted = true;

      const allowed = await this.prisma.post.findMany({
        where: {
          id: { in: rows.map((row) => row.id) },
          ...this.visiblePostWhere(viewerId),
          ...(blockedIds.length > 0 ? { authorId: { notIn: blockedIds } } : {}),
        },
        include: this.postInclude(viewerId),
      });
      const byId = new Map(allowed.map((post) => [post.id, post]));
      rows.forEach((row, index) => {
        const post = byId.get(row.id);
        if (post) collected.push({ post, index: pageStart + index });
      });
    }

    const page = collected.slice(0, limit);
    const last = page[page.length - 1];
    const hasMore = collected.length > limit || !exhausted;
    const nextCursor = hasMore && last ? encodePostSearchCursor(last.index + 1) : null;

    return {
      posts: page.map((entry) => this.mapPost(entry.post, viewerId)),
      nextCursor,
    };
  }

  async editPost(id: string, data: Prisma.PostUpdateInput): Promise<PostWithRelations> {
    const edited = await this.prisma.post.update({
      where: { id },
      data,
      include: this.postInclude(),
    });
    return this.mapPost(edited);
  }

  async deletePost(id: string): Promise<Post> {
    return this.prisma.post.delete({ where: { id } });
  }

  async savePost(postId: string, userId: string): Promise<void> {
    await this.prisma.savedPost.upsert({
      where: { postId_userId: { postId, userId } },
      create: { postId, userId },
      update: {},
    });
  }

  async unsavePost(postId: string, userId: string): Promise<void> {
    await this.prisma.savedPost.deleteMany({
      where: { postId, userId },
    });
  }

  async repost(postId: string, userId: string): Promise<void> {
    await this.prisma.repost.upsert({
      where: { postId_userId: { postId, userId } },
      create: { postId, userId },
      update: {},
    });
  }

  async unrepost(postId: string, userId: string): Promise<void> {
    await this.prisma.repost.deleteMany({
      where: { postId, userId },
    });
  }

  async reportPost(
    postId: string,
    reporterId: string,
    category: ReportCategory,
    details?: string,
  ): Promise<{ id: string }> {
    const post = await this.prisma.post.findUnique({
      where: { id: postId },
      select: { authorId: true },
    });
    if (!post) throw new NotFoundException('Post not found');

    const report = await this.prisma.report.create({
      data: {
        reporterId,
        reportedId: post.authorId,
        postId,
        category,
        details: details ?? null,
      },
      select: { id: true },
    });

    return report;
  }

  async createPollForPost(
    authorId: string,
    postId: string,
    title: string,
    options: string[],
  ): Promise<unknown> {
    return this.prisma.poll.create({
      data: {
        authorId,
        postId,
        title,
        options: {
          createMany: {
            data: options.map((text: string, index: number) => ({
              optionText: text,
              sortOrder: index,
            })),
          },
        },
      },
      include: {
        options: { orderBy: { sortOrder: 'asc' } },
        votes: true,
      },
    });
  }

  async findMentionUsers(
    usernames: string[],
    excludeUserId: string,
  ): Promise<{ id: string; username: string }[]> {
    return this.prisma.user.findMany({
      where: {
        username: { in: usernames, mode: 'insensitive' },
        id: { not: excludeUserId },
      },
      select: { id: true, username: true },
    });
  }

  async findUserBasic(id: string): Promise<{
    id: string;
    username: string;
    displayName: string | null;
    avatar: string | null;
  } | null> {
    return this.prisma.user.findUnique({
      where: { id },
      select: { id: true, username: true, displayName: true, avatar: true },
    });
  }

  async getPollForVote(postId: string): Promise<{
    id: string;
    isActive: boolean;
    options: { id: string; optionText: string; votesCount: number }[];
    votes: { id: string; userId: string; optionId: string }[];
  } | null> {
    return this.prisma.poll.findUnique({
      where: { postId },
      include: { options: true, votes: true },
    });
  }

  async updateVote(voteId: string, oldOptionId: string, newOptionId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.vote.update({
        where: { id: voteId },
        data: { optionId: newOptionId },
      }),
      this.prisma.pollOption.update({
        where: { id: oldOptionId },
        data: { votesCount: { decrement: 1 } },
      }),
      this.prisma.pollOption.update({
        where: { id: newOptionId },
        data: { votesCount: { increment: 1 } },
      }),
    ]);
  }

  async createVote(pollId: string, optionId: string, userId: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.vote.create({
        data: {
          pollId,
          optionId,
          userId,
        },
      }),
      this.prisma.pollOption.update({
        where: { id: optionId },
        data: { votesCount: { increment: 1 } },
      }),
    ]);
  }

  async getPollVoters(postId: string): Promise<{
    options: { id: string }[];
    votes: {
      optionId: string;
      user: { id: string; username: string; displayName?: string | null; avatar?: string | null };
    }[];
  } | null> {
    return this.prisma.poll.findUnique({
      where: { postId },
      include: {
        options: true,
        votes: {
          include: {
            user: {
              select: {
                id: true,
                username: true,
                displayName: true,
                avatar: true,
              },
            },
          },
        },
      },
    });
  }
}
