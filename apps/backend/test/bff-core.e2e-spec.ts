import {
  NotFoundException,
  VersioningType,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  bffBootstrapResponseSchema,
  bffProfileResponseSchema,
  FollowStatusView,
  type UserProfileDto,
} from '@common/contracts';
import request from 'supertest';
import type { App } from 'supertest/types';
import { OptionalJwtAuthGuard } from '../src/auth/guards/optional-jwt-auth.guard';
import { CoreBffController } from '../src/bff/core-bff.controller';
import { CoreBffService } from '../src/bff/core-bff.service';
import { HttpCacheInterceptor } from '../src/common/interceptors/http-cache.interceptor';
import { FamilyService } from '../src/family/family.service';
import { FeatureFlagsService } from '../src/feature-flags/feature-flags.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { PostsService } from '../src/posts/posts.service';
import { ShowcaseService } from '../src/showcase/showcase.service';
import { StoriesService } from '../src/stories/stories.service';
import { UsersService } from '../src/users/users.service';

const NOW = new Date('2026-01-01T00:00:00.000Z');

const MOCK_ME: UserProfileDto = {
  id: 'user-me',
  username: 'alice',
  displayName: 'Alice',
  avatar: 'https://cdn.example.com/alice.png',
  isPrivate: false,
  isVerified: true,
  createdAt: NOW,
  updatedAt: NOW,
  activeDecoration: {
    id: 'dec-1',
    slug: 'aurora',
    name: 'Aurora',
    description: 'Aurora ring',
    assetType: 'css_canvas',
    assetUrl: 'https://cdn.example.com/aurora.png',
    previewUrl: 'https://cdn.example.com/aurora-preview.png',
    rarity: 'rare',
    priceCents: 0,
    isAvailable: true,
  },
  activeNameplate: null,
  activeProfileFrame: null,
  activeProfileEffect: null,
};

const MOCK_PUBLIC_PROFILE: UserProfileDto = {
  id: 'user-bob',
  username: 'bob',
  displayName: 'Bob',
  avatar: 'https://cdn.example.com/bob.png',
  isPrivate: false,
  isVerified: false,
  createdAt: NOW,
  updatedAt: NOW,
  followStatus: FollowStatusView.NONE,
  isFollowing: false,
  followsYou: false,
  isFriend: false,
  activeDecoration: null,
  activeNameplate: null,
  activeProfileFrame: null,
  activeProfileEffect: null,
};

const MOCK_PRIVATE_PROFILE: UserProfileDto = {
  ...MOCK_PUBLIC_PROFILE,
  id: 'user-private',
  username: 'secret_user',
  displayName: 'Secret User',
  isPrivate: true,
};

describe('Core BFF Endpoints (e2e)', () => {
  let app: INestApplication<App>;

  const usersServiceMock = {
    getMe: vi.fn(async () => MOCK_ME),
    getProfileByUsername: vi.fn(async (username: string) => {
      if (username === 'blocked_user') {
        throw new NotFoundException('User not found');
      }
      if (username === 'secret_user') {
        return MOCK_PRIVATE_PROFILE;
      }
      return MOCK_PUBLIC_PROFILE;
    }),
  };

  const featureFlagsServiceMock = {
    evaluateAllFlags: vi.fn(async () => ({
      new_profile: { enabled: true, variant: 'v2', metadata: null },
    })),
  };

  const notificationsServiceMock = {
    getUnreadCounts: vi.fn(async () => ({
      total: 3,
      likes: 1,
      comments: 1,
      follows: 1,
      mentions: 0,
      reposts: 0,
      system: 0,
    })),
  };

  const familyServiceMock = {
    getMembers: vi.fn(async () => ({
      connectedChildren: [{ id: 'link-1' }],
      connectedParents: [],
    })),
    getPendingInvite: vi.fn(async () => null),
    getFamilySettings: vi.fn(async () => ({ hasPin: true })),
  };

  const showcaseServiceMock = {
    getShowcase: vi.fn(async () => ({ items: [] })),
  };

  const postsServiceMock = {
    getUserPosts: vi.fn(async () => ({
      data: [{ id: 'post-1', content: 'Hello world' }],
      meta: {
        nextCursor: 'cursor-1',
        hasNextPage: true,
      },
    })),
  };

  const storiesServiceMock = {
    getUserStories: vi.fn(async () => ({
      user: { id: 'user-bob', username: 'bob' },
      hasUnviewed: true,
      hasCloseFriendsStory: false,
      stories: [{ id: 'story-1' }],
      latestStoryTimestamp: NOW.toISOString(),
    })),
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      controllers: [CoreBffController],
      providers: [
        CoreBffService,
        { provide: UsersService, useValue: usersServiceMock },
        { provide: FeatureFlagsService, useValue: featureFlagsServiceMock },
        { provide: NotificationsService, useValue: notificationsServiceMock },
        { provide: FamilyService, useValue: familyServiceMock },
        { provide: ShowcaseService, useValue: showcaseServiceMock },
        { provide: PostsService, useValue: postsServiceMock },
        { provide: StoriesService, useValue: storiesServiceMock },
        { provide: APP_INTERCEPTOR, useClass: HttpCacheInterceptor },
      ],
    })
      .overrideGuard(OptionalJwtAuthGuard)
      .useValue({
        canActivate: (ctx: ExecutionContext) => {
          const req = ctx.switchToHttp().getRequest<{
            headers: Record<string, string | undefined>;
            user?: { id: string; username: string };
          }>();
          if (req.headers.authorization === 'Bearer valid-token') {
            req.user = { id: 'user-me', username: 'alice' };
          }
          return true;
        },
      })
      .compile();

    app = moduleFixture.createNestApplication();
    app.enableVersioning({
      type: VersioningType.URI,
      defaultVersion: '1',
    });
    await app.init();
  });

  afterAll(async () => {
    if (app) {
      await app.close();
    }
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('GET /v1/bff/bootstrap (anonymous) returns Zod-valid payload with public Cache-Control and ETag 304', async () => {
    const res = await request(app.getHttpServer()).get('/v1/bff/bootstrap').expect(200);

    const parsed = bffBootstrapResponseSchema.parse(res.body);
    expect(parsed.user).toBeNull();
    expect(parsed.featureFlags.new_profile?.enabled).toBe(true);
    expect(parsed.unreadNotifications.total).toBe(0);
    expect(parsed.familyStatus.activeLinksCount).toBe(0);
    expect(res.headers['cache-control']).toBe('public, max-age=30, stale-while-revalidate=60');
    expect(res.headers.etag).toMatch(/^W\/"[A-Za-z0-9_-]+"$/);

    await request(app.getHttpServer())
      .get('/v1/bff/bootstrap')
      .set('If-None-Match', res.headers.etag as string)
      .expect(304);
  });

  it('GET /v1/bff/bootstrap (authenticated) returns user, flags, unread, family status, cosmetics and private Cache-Control', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/bff/bootstrap')
      .set('Authorization', 'Bearer valid-token')
      .expect(200);

    const parsed = bffBootstrapResponseSchema.parse(res.body);
    expect(parsed.user?.username).toBe('alice');
    expect(parsed.unreadNotifications.total).toBe(3);
    expect(parsed.familyStatus).toEqual({
      isParent: true,
      isChild: false,
      activeLinksCount: 1,
      hasPendingInvite: false,
      hasPin: true,
    });
    expect(parsed.activeCosmetics.decoration?.id).toBe('dec-1');
    expect(res.headers['cache-control']).toBe('private, no-cache');
    expect(res.headers.etag).toMatch(/^W\/"[A-Za-z0-9_-]+"$/);
  });

  it('GET /v1/bff/profile/:username returns Zod-valid profile aggregate with ETag 304', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/bff/profile/bob?postsLimit=5')
      .expect(200);

    const parsed = bffProfileResponseSchema.parse(res.body);
    expect(parsed.profile.username).toBe('bob');
    expect(parsed.access.isPrivateRestricted).toBe(false);
    expect(parsed.posts.data).toHaveLength(1);
    expect(parsed.stories).not.toBeNull();
    expect(postsServiceMock.getUserPosts).toHaveBeenCalledWith('user-bob', 5, undefined, undefined);
    expect(res.headers.etag).toMatch(/^W\/"[A-Za-z0-9_-]+"$/);

    await request(app.getHttpServer())
      .get('/v1/bff/profile/bob?postsLimit=5')
      .set('If-None-Match', res.headers.etag as string)
      .expect(304);
  });

  it('GET /v1/bff/profile/:username enforces privacy restriction on private accounts', async () => {
    const res = await request(app.getHttpServer()).get('/v1/bff/profile/secret_user').expect(200);

    const parsed = bffProfileResponseSchema.parse(res.body);
    expect(parsed.access.isPrivateRestricted).toBe(true);
    expect(parsed.posts.data).toEqual([]);
    expect(parsed.stories).toBeNull();
    expect(postsServiceMock.getUserPosts).not.toHaveBeenCalled();
    expect(storiesServiceMock.getUserStories).not.toHaveBeenCalled();
  });

  it('GET /v1/bff/profile/:username returns 404 when blocked', async () => {
    await request(app.getHttpServer())
      .get('/v1/bff/profile/blocked_user')
      .set('Authorization', 'Bearer valid-token')
      .expect(404);
  });

  it('GET /v1/bff/profile/:username validates postsLimit bounds', async () => {
    await request(app.getHttpServer()).get('/v1/bff/profile/bob?postsLimit=100').expect(400);
  });
});
