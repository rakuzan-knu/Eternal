import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

@Injectable()
export class PushDispatchRepository {
  constructor(private readonly prisma: PrismaService) {}

  get user() {
    return this.prisma.user;
  }

  get message() {
    return this.prisma.message;
  }

  get communityMember() {
    return this.prisma.communityMember;
  }

  get userNotificationSettings() {
    return this.prisma.userNotificationSettings;
  }
}
