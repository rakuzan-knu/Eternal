import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

@Injectable()
export class ConversationsPrismaRepository {
  constructor(private readonly prisma: PrismaService) {}

  get $queryRaw() {
    return this.prisma.$queryRaw.bind(this.prisma);
  }

  get $transaction() {
    return this.prisma.$transaction.bind(this.prisma);
  }

  get chatFolder() {
    return this.prisma.chatFolder;
  }

  get conversation() {
    return this.prisma.conversation;
  }

  get conversationParticipant() {
    return this.prisma.conversationParticipant;
  }

  get follow() {
    return this.prisma.follow;
  }

  get message() {
    return this.prisma.message;
  }

  get report() {
    return this.prisma.report;
  }

  get user() {
    return this.prisma.user;
  }

  get userBlock() {
    return this.prisma.userBlock;
  }

  get userPrivacy() {
    return this.prisma.userPrivacy;
  }
}
