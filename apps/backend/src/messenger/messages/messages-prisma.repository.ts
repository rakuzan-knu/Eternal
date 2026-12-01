import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

@Injectable()
export class MessagesPrismaRepository {
  constructor(private readonly prisma: PrismaService) {}

  get $transaction() {
    return this.prisma.$transaction.bind(this.prisma);
  }

  get message() {
    return this.prisma.message;
  }

  get userBlock() {
    return this.prisma.userBlock;
  }

  get conversation() {
    return this.prisma.conversation;
  }
}
