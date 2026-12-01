import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

@Injectable()
export class PushDevicesRepository {
  constructor(private readonly prisma: PrismaService) {}

  get session() {
    return this.prisma.session;
  }

  get pushDevice() {
    return this.prisma.pushDevice;
  }
}
