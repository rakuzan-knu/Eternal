import { z } from 'zod';
import { avatarDecorationSchema } from './decorations';
import { nameplateSchema } from './nameplates';
import { profileEffectSchema } from './profile-effects';
import { profileFrameSchema } from './profile-frames';
import { FollowStatusView, userProfileSchema } from './users';
import type { PostResponseDto, PostWithRelations } from './posts';
import type { ProfileShowcaseDto } from './showcase';
import type { UserStoriesGroup } from './stories';

export const getCompactFeedQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  after: z.string().max(128).optional(),
  algorithm: z.enum(['latest', 'ml']).optional(),
});
export type GetCompactFeedQueryDto = z.infer<typeof getCompactFeedQuerySchema>;

export class CompactAuthorDto {
  id!: string;
  username!: string;
  displayName!: string;
  avatar!: string | null;
  activeDecoration?: any;
  displayNameStyle?: any;
  isVerified!: boolean;
}

export class CompactMediaPreviewDto {
  type!: 'IMAGE' | 'VIDEO';
  url!: string;
  poster?: string | null;
  totalCount!: number;
}

export class CompactStatsDto {
  likes!: number;
  comments!: number;
  reposts!: number;
}

export class CompactViewerStateDto {
  isLiked!: boolean;
  isSaved!: boolean;
  isReposted!: boolean;
  isOwner!: boolean;
}

export class CompactPostDto {
  id!: string;
  author!: CompactAuthorDto;
  content!: string;
  mediaPreview?: CompactMediaPreviewDto | null;
  stats!: CompactStatsDto;
  viewer!: CompactViewerStateDto;
  createdAt!: string;

  static fromPost(this: void, post: PostWithRelations): CompactPostDto {
    const author: CompactAuthorDto = {
      id: post.authorId,
      username: post.author?.username || 'user',
      displayName: post.author?.displayName || post.author?.username || 'User',
      avatar: post.author?.avatar || null,
      activeDecoration: post.author?.activeDecoration ?? null,
      displayNameStyle: post.author?.displayNameStyle ?? null,
      isVerified: Boolean(post.author?.isVerified),
    };

    let mediaPreview: CompactMediaPreviewDto | null = null;
    if (post.media && post.media.length > 0) {
      const first = post.media[0];
      if (first) {
        mediaPreview = {
          type: first.type === 'VIDEO' ? 'VIDEO' : 'IMAGE',
          url: first.url,
          poster: first.poster ?? null,
          totalCount: post.media.length,
        };
      }
    }

    const stats: CompactStatsDto = {
      likes: post._count?.likes ?? 0,
      comments: post._count?.comments ?? 0,
      reposts: post._count?.reposts ?? 0,
    };

    const viewer: CompactViewerStateDto = {
      isLiked: Boolean(post.isLiked),
      isSaved: Boolean(post.isSaved),
      isReposted: Boolean(post.isReposted),
      isOwner: Boolean(post.isOwner),
    };

    const createdAt =
      post.createdAt instanceof Date ? post.createdAt.toISOString() : String(post.createdAt || '');

    return {
      id: post.id,
      author,
      content: post.content,
      mediaPreview,
      stats,
      viewer,
      createdAt,
    };
  }
}

export class CompactFeedMetaDto {
  nextCursor!: string | null;
  hasMore!: boolean;
  count!: number;
}

export class CompactFeedResponseDto {
  data!: CompactPostDto[];
  meta!: CompactFeedMetaDto;
}

const jsonDateSchema = z.union([z.string(), z.date()]);

export const bffUserProfileSchema = userProfileSchema.extend({
  createdAt: jsonDateSchema,
  updatedAt: jsonDateSchema,
});
export type BffUserProfileDto = z.infer<typeof bffUserProfileSchema>;

export const bffFeatureFlagEvaluationSchema = z.object({
  enabled: z.boolean(),
  variant: z.string().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});
export type BffFeatureFlagEvaluationDto = z.infer<typeof bffFeatureFlagEvaluationSchema>;

export const bffUnreadNotificationsSchema = z.object({
  total: z.number().int().min(0),
  likes: z.number().int().min(0),
  comments: z.number().int().min(0),
  follows: z.number().int().min(0),
  mentions: z.number().int().min(0),
  reposts: z.number().int().min(0),
  system: z.number().int().min(0),
});
export type BffUnreadNotificationsDto = z.infer<typeof bffUnreadNotificationsSchema>;

export const bffFamilyStatusSchema = z.object({
  isParent: z.boolean(),
  isChild: z.boolean(),
  activeLinksCount: z.number().int().min(0),
  hasPendingInvite: z.boolean(),
  hasPin: z.boolean(),
});
export type BffFamilyStatusDto = z.infer<typeof bffFamilyStatusSchema>;

export const bffActiveCosmeticsSchema = z.object({
  decoration: avatarDecorationSchema.nullable(),
  nameplate: nameplateSchema.nullable(),
  profileFrame: profileFrameSchema.nullable(),
  profileEffect: profileEffectSchema.nullable(),
});
export type BffActiveCosmeticsDto = z.infer<typeof bffActiveCosmeticsSchema>;

export const bffBootstrapResponseSchema = z.object({
  user: bffUserProfileSchema.nullable(),
  featureFlags: z.record(z.string(), bffFeatureFlagEvaluationSchema),
  unreadNotifications: bffUnreadNotificationsSchema,
  familyStatus: bffFamilyStatusSchema,
  activeCosmetics: bffActiveCosmeticsSchema,
});
export type BffBootstrapResponseDto = z.infer<typeof bffBootstrapResponseSchema>;

export const getProfileBffQuerySchema = z.object({
  postsLimit: z.coerce.number().int().min(1).max(30).default(12),
});
export type GetProfileBffQueryDto = z.infer<typeof getProfileBffQuerySchema>;

export const bffProfileFollowStatusSchema = z.object({
  status: z.nativeEnum(FollowStatusView),
  isFollowing: z.boolean(),
  followsYou: z.boolean(),
  isFriend: z.boolean(),
});
export type BffProfileFollowStatusDto = z.infer<typeof bffProfileFollowStatusSchema>;

export const bffProfilePostsPageSchema = z.object({
  data: z.array(z.custom<PostResponseDto>()),
  nextCursor: z.string().nullable(),
  hasMore: z.boolean(),
});
export type BffProfilePostsPageDto = z.infer<typeof bffProfilePostsPageSchema>;

export const bffProfileAccessSchema = z.object({
  isOwner: z.boolean(),
  isPrivateRestricted: z.boolean(),
});
export type BffProfileAccessDto = z.infer<typeof bffProfileAccessSchema>;

export const bffProfileResponseSchema = z.object({
  profile: bffUserProfileSchema,
  showcase: z.custom<ProfileShowcaseDto>().nullable(),
  cosmetics: bffActiveCosmeticsSchema,
  follow: bffProfileFollowStatusSchema,
  posts: bffProfilePostsPageSchema,
  stories: z.custom<UserStoriesGroup>().nullable(),
  access: bffProfileAccessSchema,
});
export type BffProfileResponseDto = z.infer<typeof bffProfileResponseSchema>;
