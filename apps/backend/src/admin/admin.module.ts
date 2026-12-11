import { Module } from '@nestjs/common';
import { PrismaModule } from '@common/prisma';
import { roleControllers } from '../config/service-role';
import { PostsModule } from '../posts/posts.module';
import { AdminContentRepository } from './admin-content.repository';
import { AdminContentService } from './admin-content.service';
import { AdminController } from './admin.controller';
import { AdminInsightsRepository } from './admin-insights.repository';
import { AdminBusinessService } from './admin-business.service';
import { AdminSecurityService } from './admin-security.service';
import { AuthModule } from '../auth/auth.module';
import { AdminStatsService } from './admin-stats.service';
import { AdminUsersRepository } from './admin-users.repository';
import { AdminUsersService } from './admin-users.service';
import { AdminAnnouncementsController, AnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';

@Module({
  imports: [PrismaModule, PostsModule, AuthModule],
  controllers: roleControllers('core', [
    AdminController,
    AdminAnnouncementsController,
    AnnouncementsController,
  ]),
  providers: [
    AdminUsersRepository,
    AdminUsersService,
    AdminContentRepository,
    AdminContentService,
    AdminInsightsRepository,
    AdminStatsService,
    AdminBusinessService,
    AdminSecurityService,
    AnnouncementsService,
  ],
})
export class AdminModule {}
