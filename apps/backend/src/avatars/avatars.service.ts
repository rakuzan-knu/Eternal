import { DirectUploadsService } from '../common/media/direct-uploads.service';
import {
  BadRequestException,
  Injectable,
  Inject,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import type { S3Client } from '@aws-sdk/client-s3';
import { S3_CLIENT } from './s3-provider';
import { AVATAR_REPOSITORY } from './interfaces/avatars-repository.interface';
import type { IAvatarRepository, AvatarView } from './interfaces/avatars-repository.interface';
import { RedisService } from '../redis/redis.service';
import {
  optimizeAvatar,
  uploadToStorageWithFallback,
  deleteFromStorage,
} from '../common/media/image-processor';

@Injectable()
export class AvatarsService {
  @Inject(DirectUploadsService)
  private readonly directUploads!: DirectUploadsService;

  private readonly logger = new Logger(AvatarsService.name);
  private readonly bucket: string;
  private readonly publicUrl: string;

  constructor(
    @Inject(S3_CLIENT) private readonly s3: S3Client,
    @Inject(AVATAR_REPOSITORY) private readonly avatarRepository: IAvatarRepository,
    private readonly configService: ConfigService,
    @Optional() private readonly redis?: RedisService,
  ) {
    this.bucket =
      this.configService.get<string>('R2_BUCKET') ??
      this.configService.get<string>('MINIO_BUCKET', 'avatars');
    this.publicUrl =
      this.configService.get<string>('R2_PUBLIC_URL') ??
      this.configService.get<string>('MINIO_PUBLIC_URL') ??
      this.configService.get<string>('S3_PUBLIC_URL') ??
      'http://localhost:9000';
  }

  async uploadAvatar(userId: string, file: Express.Multer.File): Promise<AvatarView> {
    this.directUploads.assertLegacyAllowed();
    if (!file?.buffer) throw new BadRequestException('An image upload is required');
    const user = await this.avatarRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const { buffer: uploadBuffer, contentType, ext } = await optimizeAvatar(file.buffer);
    const key = `avatars/${userId}/${randomUUID()}.${ext}`;

    const url = await uploadToStorageWithFallback(this.s3, {
      bucket: this.bucket,
      key,
      buffer: uploadBuffer,
      contentType,
      publicUrl: this.publicUrl,
    });

    let updated: AvatarView;
    try {
      updated = await this.avatarRepository.updateAvatar(userId, url);
    } catch (error) {
      await deleteFromStorage(this.s3, {
        url,
        bucket: this.bucket,
        publicUrl: this.publicUrl,
      }).catch(() => undefined);
      throw error;
    }
    if (user.avatar) {
      await deleteFromStorage(this.s3, {
        url: user.avatar,
        bucket: this.bucket,
        publicUrl: this.publicUrl,
      }).catch((e) => {
        this.logger.warn(`Failed to delete old avatar storage file for ${userId}: ${String(e)}`);
      });
    }
    try {
      await this.redis?.del(`user:${userId}`);
      await this.redis?.del(`user${userId}`);
    } catch (e) {
      this.logger.warn(`Failed to invalidate user avatar cache for ${userId}: ${String(e)}`);
    }
    return updated;
  }

  async useDirectAvatar(userId: string, uploadId: string): Promise<AvatarView> {
    const media = await this.directUploads.resolve(userId, uploadId, 'avatar');
    const user = await this.avatarRepository.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    const updated = await this.avatarRepository.updateAvatar(userId, media.url);
    try {
      await this.redis?.del(`user:${userId}`);
    } catch (e) {
      this.logger.warn(`Failed to invalidate avatar cache for ${userId}: ${String(e)}`);
    }
    if (user.avatar && user.avatar !== media.url)
      await deleteFromStorage(this.s3, {
        url: user.avatar,
        bucket: this.bucket,
        publicUrl: this.publicUrl,
      }).catch(() => this.logger.warn('Previous profile media cleanup deferred'));
    return updated;
  }

  async deleteAvatar(userId: string): Promise<AvatarView> {
    const user = await this.avatarRepository.findById(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.avatar) {
      await deleteFromStorage(this.s3, {
        url: user.avatar,
        bucket: this.bucket,
        publicUrl: this.publicUrl,
      }).catch((e) => {
        this.logger.warn(`Failed to delete avatar storage file for ${userId}: ${String(e)}`);
      });
    }

    const updated = await this.avatarRepository.updateAvatar(userId, null);
    try {
      await this.redis?.del(`user:${userId}`);
      await this.redis?.del(`user${userId}`);
    } catch (e) {
      this.logger.warn(`Failed to invalidate user avatar cache for ${userId}: ${String(e)}`);
    }
    return updated;
  }
}
