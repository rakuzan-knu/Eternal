import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  FollowStatusView,
  type BffBootstrapResponseDto,
  type BffFamilyStatusDto,
  type BffProfileResponseDto,
  type BffUnreadNotificationsDto,
} from '@common/contracts';
import { FamilyService } from '../family/family.service';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PostsService } from '../posts/posts.service';
import { ShowcaseService } from '../showcase/showcase.service';
import { StoriesService } from '../stories/stories.service';
import { UsersService } from '../users/users.service';

const EMPTY_UNREAD_NOTIFICATIONS: BffUnreadNotificationsDto = {
  total: 0,
  likes: 0,
  comments: 0,
  follows: 0,
  mentions: 0,
  reposts: 0,
  system: 0,
};

const EMPTY_FAMILY_STATUS: BffFamilyStatusDto = {
  isParent: false,
  isChild: false,
  activeLinksCount: 0,
  hasPendingInvite: false,
  hasPin: false,
};

@Injectable()
export class CoreBffService {
  private readonly logger = new Logger(CoreBffService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly featureFlagsService: FeatureFlagsService,
    private readonly notificationsService: NotificationsService,
    private readonly postsService: PostsService,
    private readonly showcaseService: ShowcaseService,
    private readonly storiesService: StoriesService,
    @Optional()
    private readonly familyService?: FamilyService,
  ) {}

  async getBootstrap(userId?: string): Promise<BffBootstrapResponseDto> {
    if (!userId) {
      const featureFlags = await this.featureFlagsService.evaluateAllFlags(undefined);
      return {
        user: null,
        featureFlags,
        unreadNotifications: { ...EMPTY_UNREAD_NOTIFICATIONS },
        familyStatus: { ...EMPTY_FAMILY_STATUS },
        activeCosmetics: {
          decoration: null,
          nameplate: null,
          profileFrame: null,
          profileEffect: null,
        },
      };
    }

    const [user, featureFlags, unreadNotifications, familyStatus] = await Promise.all([
      this.usersService.getMe(userId),
      this.featureFlagsService.evaluateAllFlags(userId),
      this.notificationsService
        .getUnreadCounts(userId)
        .catch(() => ({ ...EMPTY_UNREAD_NOTIFICATIONS })),
      this.resolveFamilyStatus(userId),
    ]);

    return {
      user,
      featureFlags,
      unreadNotifications,
      familyStatus,
      activeCosmetics: {
        decoration: user.activeDecoration ?? null,
        nameplate: user.activeNameplate ?? null,
        profileFrame: user.activeProfileFrame ?? null,
        profileEffect: user.activeProfileEffect ?? null,
      },
    };
  }

  async getProfile(
    username: string,
    viewerId?: string,
    postsLimit: number = 12,
  ): Promise<BffProfileResponseDto> {
    // UsersService.getProfileByUsername enforces bidirectional block checks (404)
    // and privacy rules on profile fields.
    const profile = await this.usersService.getProfileByUsername(username, viewerId ?? null);

    const isOwner = Boolean(viewerId && viewerId === profile.id);
    const isFollowing = Boolean(
      profile.isFollowing || profile.followStatus === FollowStatusView.FOLLOWING,
    );
    const isPrivateRestricted = Boolean(profile.isPrivate && !isOwner && !isFollowing);

    const [showcase, rawPosts, stories] = await Promise.all([
      this.showcaseService.getShowcase(profile.username, viewerId ?? null).catch(() => null),
      isPrivateRestricted
        ? Promise.resolve(null)
        : this.postsService.getUserPosts(profile.id, postsLimit, undefined, viewerId),
      isPrivateRestricted
        ? Promise.resolve(null)
        : this.storiesService.getUserStories(profile.id, viewerId).catch(() => null),
    ]);

    const posts = rawPosts
      ? {
          data: rawPosts.data ?? [],
          nextCursor: rawPosts.meta?.nextCursor ?? null,
          hasMore: Boolean(rawPosts.meta?.hasNextPage),
        }
      : { data: [], nextCursor: null, hasMore: false };

    return {
      profile,
      showcase,
      cosmetics: {
        decoration: profile.activeDecoration ?? null,
        nameplate: profile.activeNameplate ?? null,
        profileFrame: profile.activeProfileFrame ?? null,
        profileEffect: profile.activeProfileEffect ?? null,
      },
      follow: {
        status:
          profile.followStatus ??
          (isFollowing ? FollowStatusView.FOLLOWING : FollowStatusView.NONE),
        isFollowing,
        followsYou: Boolean(profile.followsYou),
        isFriend: Boolean(profile.isFriend),
      },
      posts,
      stories,
      access: {
        isOwner,
        isPrivateRestricted,
      },
    };
  }

  private async resolveFamilyStatus(userId: string): Promise<BffFamilyStatusDto> {
    if (!this.familyService) {
      return { ...EMPTY_FAMILY_STATUS };
    }

    try {
      const [members, pendingInvite, settings] = await Promise.all([
        this.familyService.getMembers(userId),
        this.familyService.getPendingInvite(userId),
        this.familyService.getFamilySettings(userId),
      ]);

      const activeChildren = members.connectedChildren ?? [];
      const activeParents = members.connectedParents ?? [];
      const settingsObj = settings as { hasPin?: boolean; pinEnabled?: boolean } | null | undefined;

      return {
        isParent: activeChildren.length > 0,
        isChild: activeParents.length > 0,
        activeLinksCount: activeChildren.length + activeParents.length,
        hasPendingInvite: Boolean(pendingInvite),
        hasPin: Boolean(settingsObj?.hasPin ?? settingsObj?.pinEnabled),
      };
    } catch (error) {
      this.logger.warn(
        `Failed to resolve family status for user ${userId}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return { ...EMPTY_FAMILY_STATUS };
    }
  }
}
