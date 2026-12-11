import { Injectable } from '@nestjs/common';
import type { StaffPasskey } from '@prisma/client';
import { PrismaService } from '@common/prisma';

@Injectable()
export class StepUpRepository {
  constructor(private readonly prisma: PrismaService) {}

  passwordHash(userId: string): Promise<string | null> {
    return this.prisma.user
      .findUnique({ where: { id: userId }, select: { passwordHash: true } })
      .then((row) => row?.passwordHash ?? null);
  }

  userName(userId: string): Promise<string | null> {
    return this.prisma.user
      .findUnique({ where: { id: userId }, select: { username: true } })
      .then((row) => row?.username ?? null);
  }

  passkeys(userId: string): Promise<StaffPasskey[]> {
    return this.prisma.staffPasskey.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });
  }

  countPasskeys(userId: string): Promise<number> {
    return this.prisma.staffPasskey.count({ where: { userId } });
  }

  findPasskey(credentialId: string): Promise<StaffPasskey | null> {
    return this.prisma.staffPasskey.findUnique({ where: { credentialId } });
  }

  createPasskey(data: {
    userId: string;
    credentialId: string;
    publicKey: Uint8Array<ArrayBuffer>;
    counter: bigint;
    transports: string[];
    name: string;
  }): Promise<StaffPasskey> {
    return this.prisma.staffPasskey.create({ data });
  }

  touchPasskey(id: string, counter: bigint): Promise<StaffPasskey> {
    return this.prisma.staffPasskey.update({
      where: { id },
      data: { counter, lastUsedAt: new Date() },
    });
  }

  async deletePasskey(userId: string, id: string): Promise<boolean> {
    const result = await this.prisma.staffPasskey.deleteMany({ where: { id, userId } });
    return result.count > 0;
  }
}
