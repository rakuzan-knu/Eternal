import { FeatureSwitchesService } from '../feature-flags/feature-switches.service';
import { Injectable, Logger, OnModuleInit, OnModuleDestroy, Optional } from '@nestjs/common';
import { IntegrationsShowcaseRepository } from './integrations-showcase.repository';
import { MessengerGateway } from '../messenger/gateway/messenger.gateway';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
  SpotifyService,
  type SpotifyConnectedAccount,
  type SpotifyLiveActivity,
} from './spotify.service';
import { Prisma } from '@prisma/client';
import { runsBackground } from '../config/service-role';

interface GameLiveActivity {
  type?: string;
  title?: string;
  isPaused?: boolean;
  trackId?: string;
  [key: string]: unknown;
}

interface ConnectedAccountsWithSpotify {
  spotify?: SpotifyConnectedAccount;
  steam?: {
    currentActivity?: GameLiveActivity | null;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

type PrimaryActivitySummary = GameLiveActivity | SpotifyLiveActivity;

@Injectable()
export class SpotifyPresenceService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(SpotifyPresenceService.name);
  private pollInterval: NodeJS.Timeout | null = null;
  private initialPollTimer: NodeJS.Timeout | null = null;
  private isPolling = false;

  constructor(
    private readonly showcaseRepo: IntegrationsShowcaseRepository,
    private readonly messengerGateway: MessengerGateway,
    private readonly eventEmitter: EventEmitter2,
    private readonly spotifyService: SpotifyService,
    @Optional() private readonly featureSwitches?: FeatureSwitchesService,
  ) {}

  onModuleInit() {
    if (!runsBackground('messenger')) return;
    // Initial poll after short delay to let sockets and gateway settle
    this.initialPollTimer = setTimeout(() => void this.pollOnlineSpotifyUsers(), 6000);
    // Poll every 15 seconds (safe for rate limits with client-side interpolation)
    this.pollInterval = setInterval(() => void this.pollOnlineSpotifyUsers(), 15_000);
    this.logger.log('SpotifyPresenceService initialized: poller scheduled every 15s.');
  }

  onModuleDestroy() {
    if (this.initialPollTimer) {
      clearTimeout(this.initialPollTimer);
      this.initialPollTimer = null;
    }
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
  }

  async pollOnlineSpotifyUsers(): Promise<void> {
    if (!runsBackground('messenger')) return;
    if (this.featureSwitches?.backgroundEnabled('spotify-presence') === false) return;
    if (this.isPolling) return;
    this.isPolling = true;

    try {
      // 1. Get unique online user IDs from gateway
      const onlineUserIds = this.messengerGateway.getOnlineUserIds();
      if (!onlineUserIds || onlineUserIds.length === 0) {
        return;
      }

      const uniqueOnlineIds = Array.from(new Set(onlineUserIds));

      // 2. Query showcases of online users
      const showcases = await this.showcaseRepo.profileShowcase.findMany({
        where: {
          userId: { in: uniqueOnlineIds },
        },
        select: {
          userId: true,
          connectedAccounts: true,
          activityStatus: true,
          privacyActivity: true,
        },
      });

      // 3. Filter down to users with linked & verified Spotify accounts
      for (const sc of showcases) {
        const connected = (sc.connectedAccounts as ConnectedAccountsWithSpotify | null) || {};
        const spotify = connected.spotify;

        if (!spotify || !spotify.verified || !spotify.accessToken) {
          continue;
        }

        const isPrivateActivity =
          sc.privacyActivity === 'PRIVATE' || spotify.displayOnProfile === false;

        // Fetch currently playing track safely
        const liveTrack = await this.spotifyService.getCurrentlyPlayingTrack(sc.userId, spotify);

        const prevSpotifyActivity = spotify.currentActivity || null;
        const steamActivity = connected.steam?.currentActivity || null;

        let hasSpotifyChanged = false;

        if (!liveTrack) {
          if (prevSpotifyActivity !== null) {
            delete spotify.currentActivity;
            hasSpotifyChanged = true;
          }
        } else {
          const isSameTrack =
            prevSpotifyActivity && prevSpotifyActivity.trackId === liveTrack.trackId;

          const isPauseChanged =
            Boolean(prevSpotifyActivity?.isPaused) !== Boolean(liveTrack.isPaused);

          spotify.currentActivity = liveTrack;

          if (!isSameTrack || !prevSpotifyActivity || isPauseChanged) {
            hasSpotifyChanged = true;
          } else {
            // If track progress drifted or user seeks, trigger update
            const progressDiff = Math.abs(
              (prevSpotifyActivity.progressMs || 0) - liveTrack.progressMs,
            );
            if (progressDiff > 10000) {
              hasSpotifyChanged = true;
            }
          }
        }

        // Check if there is an active in-app platform music playback currently active
        const prevPrimary = sc.activityStatus as
          | (PrimaryActivitySummary & {
              isPlatformTrack?: boolean;
              updatedAt?: number;
              isPaused?: boolean;
            })
          | null;

        const isPlatformMusicActive = Boolean(
          prevPrimary &&
          (prevPrimary.isPlatformTrack ||
            (prevPrimary as any).source === 'platform' ||
            (prevPrimary as any).source === 'soundcloud') &&
          (prevPrimary.isPaused
            ? Date.now() - ((prevPrimary as any).pausedAt || prevPrimary.updatedAt || 0) <
              30 * 60_000
            : Date.now() - (prevPrimary.updatedAt || 0) < 5 * 60_000),
        );

        // Priority resolution: Game always takes priority over Music in single-line status
        const activeGame = steamActivity && steamActivity.title ? steamActivity : null;
        // In-app platform music (SoundCloud / Music Hub) takes priority over external background Spotify
        // so listening to music inside the application is never preempted by external Spotify desktop/mobile polling!
        const activeMusic = isPlatformMusicActive
          ? prevPrimary
          : (liveTrack ?? spotify.currentActivity ?? null);

        const effectivePrimaryActivity: PrimaryActivitySummary | null =
          activeGame ?? activeMusic ?? null;

        // Check if primary activityStatus changed
        const isPauseChangedInPrimary =
          Boolean(prevPrimary?.isPaused) !== Boolean(effectivePrimaryActivity?.isPaused);

        const isPrimaryChanged =
          (!prevPrimary && Boolean(effectivePrimaryActivity)) ||
          (Boolean(prevPrimary) && !effectivePrimaryActivity) ||
          prevPrimary?.title !== effectivePrimaryActivity?.title ||
          prevPrimary?.type !== effectivePrimaryActivity?.type ||
          isPauseChangedInPrimary ||
          (effectivePrimaryActivity?.type === 'spotify' &&
            prevPrimary?.trackId !== effectivePrimaryActivity?.trackId);

        if (hasSpotifyChanged || isPrimaryChanged) {
          connected.spotify = spotify;

          await this.showcaseRepo.profileShowcase.update({
            where: { userId: sc.userId },
            data: {
              connectedAccounts: connected as unknown as Prisma.InputJsonValue,
              activityStatus: effectivePrimaryActivity
                ? (effectivePrimaryActivity as unknown as Prisma.InputJsonValue)
                : Prisma.DbNull,
            },
          });

          this.eventEmitter.emit('showcase.presence.updated', {
            userId: sc.userId,
            activityStatus: effectivePrimaryActivity || null,
            connectedAccounts: connected,
            isPrivate: isPrivateActivity,
          });
        }
      }
    } catch (err) {
      this.logger.warn(`Error during Spotify presence polling: ${(err as Error).message}`);
    } finally {
      this.isPolling = false;
    }
  }
}
