import { Injectable } from '@nestjs/common';
import { PrismaService } from '@common/prisma';

@Injectable()
export class IntegrationsMusicRepository {
  constructor(private readonly prisma: PrismaService) {}

  get userLikedTrack() {
    return this.prisma.userLikedTrack;
  }

  get userMusicFolder() {
    return this.prisma.userMusicFolder;
  }

  get userPlaylist() {
    return this.prisma.userPlaylist;
  }

  get userPlaylistTrack() {
    return this.prisma.userPlaylistTrack;
  }
}
