import { roleControllers } from '../config/service-role';
import { Module } from '@nestjs/common';
import { FamilyModule } from '../family/family.module';
import { FeatureFlagsModule } from '../feature-flags/feature-flags.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { PostsModule } from '../posts/posts.module';
import { RedisModule } from '../redis';
import { ShowcaseModule } from '../showcase/showcase.module';
import { StoriesModule } from '../stories/stories.module';
import { UsersModule } from '../users/users.module';
import { CoreBffController } from './core-bff.controller';
import { CoreBffService } from './core-bff.service';
import { FeedBffController } from './feed-bff.controller';
import { FeedBffService } from './feed-bff.service';

@Module({
  imports: [
    UsersModule,
    FeatureFlagsModule,
    NotificationsModule,
    FamilyModule,
    ShowcaseModule,
    PostsModule,
    StoriesModule,
    RedisModule,
  ],
  controllers: roleControllers('core', [FeedBffController, CoreBffController]),
  providers: [FeedBffService, CoreBffService],
  exports: [FeedBffService, CoreBffService],
})
export class BffModule {}
