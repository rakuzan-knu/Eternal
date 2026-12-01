import { roleControllers } from '../config/service-role';
import { Module, forwardRef } from '@nestjs/common';
import { IntegrationsController } from './integrations.controller';
import { IntegrationsMusicRepository } from './integrations-music.repository';
import { IntegrationsShowcaseRepository } from './integrations-showcase.repository';
import { SpotifyCallbackController } from './spotify-callback.controller';
import { IntegrationsService } from './integrations.service';
import { SteamAuthService } from './steam-auth.service';
import { SteamPresenceService } from './steam-presence.service';
import { SpotifyService } from './spotify.service';
import { SpotifyPresenceService } from './spotify-presence.service';
import { SoundCloudService } from './soundcloud.service';
import { YouTubeDesktopController } from './youtube-desktop.controller';
import { YouTubeDesktopService } from './youtube-desktop.service';
import { RedisModule } from '../redis/redis.module';
import { PrismaModule } from '@common/prisma';
import { ShowcaseModule } from '../showcase/showcase.module';
import { MessengerModule } from '../messenger/messenger.module';

@Module({
  imports: [
    RedisModule,
    PrismaModule,
    forwardRef(() => ShowcaseModule),
    forwardRef(() => MessengerModule),
  ],
  controllers: roleControllers('music', [
    IntegrationsController,
    SpotifyCallbackController,
    YouTubeDesktopController,
  ]),
  providers: [
    IntegrationsService,
    IntegrationsMusicRepository,
    IntegrationsShowcaseRepository,
    SteamAuthService,
    SteamPresenceService,
    SpotifyService,
    SpotifyPresenceService,
    SoundCloudService,
    YouTubeDesktopService,
  ],
  exports: [
    IntegrationsService,
    SteamPresenceService,
    SpotifyService,
    SpotifyPresenceService,
    SoundCloudService,
  ],
})
export class IntegrationsModule {}
