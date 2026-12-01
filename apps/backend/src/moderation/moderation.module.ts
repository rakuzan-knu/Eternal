import { roleControllers } from '../config/service-role';
import { Module } from '@nestjs/common';
import { PrismaModule } from '@common/prisma';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { PostsModule } from '../posts/posts.module';
import { ModerationController } from './moderation.controller';
import { ModerationService } from './moderation.service';
import { ModerationRepository } from './moderation.repository';
import { MODERATION_REPOSITORY } from './interfaces/moderation-repository.interface';

@Module({
  imports: [PrismaModule, AuthModule, UsersModule, PostsModule],
  controllers: roleControllers('core', [ModerationController]),
  providers: [
    ModerationService,
    { provide: MODERATION_REPOSITORY, useClass: ModerationRepository },
  ],
  exports: [ModerationService],
})
export class ModerationModule {}
