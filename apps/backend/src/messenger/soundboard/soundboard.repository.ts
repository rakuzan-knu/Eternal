import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

@Injectable()
export class SoundboardRepository {
  constructor(private readonly prisma: PrismaService) {}

  executeRawUnsafe(query: string, ...values: unknown[]): Promise<number> {
    return this.prisma.$executeRawUnsafe(query, ...values);
  }

  queryRawUnsafe<T = unknown>(query: string, ...values: unknown[]): Promise<T> {
    return this.prisma.$queryRawUnsafe<T>(query, ...values);
  }
}
