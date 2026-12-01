import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

@Injectable()
export class VideoTranscodeRepository {
  constructor(private readonly prisma: PrismaService) {}

  get reel() {
    return this.prisma.reel;
  }

  get postMedia() {
    return this.prisma.postMedia;
  }
}
