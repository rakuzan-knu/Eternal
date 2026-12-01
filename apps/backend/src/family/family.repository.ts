import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';
import { hasActiveFamily } from './family.persistence';

@Injectable()
export class FamilyRepository {
  constructor(private readonly prisma: PrismaService) {}

  get familyLink() {
    return this.prisma.familyLink;
  }

  get familyInvite() {
    return this.prisma.familyInvite;
  }

  get familySettings() {
    return this.prisma.familySettings;
  }

  get familySafeguard() {
    return this.prisma.familySafeguard;
  }

  get familyScreenUsage() {
    return this.prisma.familyScreenUsage;
  }

  get familyPairAttempts() {
    return this.prisma.familyPairAttempts;
  }

  get follow() {
    return this.prisma.follow;
  }

  get user() {
    return this.prisma.user;
  }

  get conversationParticipant() {
    return this.prisma.conversationParticipant;
  }

  get message() {
    return this.prisma.message;
  }

  get callParticipant() {
    return this.prisma.callParticipant;
  }

  get report() {
    return this.prisma.report;
  }

  get $transaction() {
    return this.prisma.$transaction.bind(this.prisma);
  }

  hasActiveFamily(childId: string, parentId?: string) {
    return hasActiveFamily(this.prisma, childId, parentId);
  }
}
