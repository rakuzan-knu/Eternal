import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

@Injectable()
export class IntegrationsShowcaseRepository {
  constructor(private readonly prisma: PrismaService) {}

  get profileShowcase() {
    return this.prisma.profileShowcase;
  }
}
