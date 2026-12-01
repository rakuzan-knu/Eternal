import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

@Injectable()
export class DataLoaderRepository {
  constructor(private readonly prisma: PrismaService) {}

  get user() {
    return this.prisma.user;
  }

  get messageReaction() {
    return this.prisma.messageReaction;
  }

  get message() {
    return this.prisma.message;
  }

  get like() {
    return this.prisma.like;
  }

  get comment() {
    return this.prisma.comment;
  }

  get repost() {
    return this.prisma.repost;
  }

  get commentLike() {
    return this.prisma.commentLike;
  }

  get userBadge() {
    return this.prisma.userBadge;
  }

  get savedPost() {
    return this.prisma.savedPost;
  }

  get follow() {
    return this.prisma.follow;
  }
}
