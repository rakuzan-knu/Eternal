import {
  FEATURE_SWITCHES_CHANGED,
  type FeatureSwitchesChangedEvent,
} from '../../feature-flags/feature-switches.service';
import { syncWorkerWithFeatures } from '../feature-worker-gate';
import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { Worker, type Job } from 'bullmq';
import Redis from 'ioredis';
import { QUEUE_MEDIA_PREVIEWS, MediaJobType } from '../queue.constants';
import { QueueService } from '../queue.service';
import sharp from 'sharp';
import { TraceContext } from '../../common/tracing/trace-context';
import { runsBackground } from '../../config/service-role';
import { CORE_SSE_USER_EVENT } from '../../events/core-event-stream.types';

export interface ImageOptimizeJobData {
  bufferBase64: string;
  width?: number;
  height?: number;
  quality?: number;
  userId?: string;
  postId?: string;
  storyId?: string;
  mediaId?: string;
}

export interface LinkPreviewJobData {
  url: string;
  userId?: string;
  postId?: string;
  storyId?: string;
  conversationId?: string;
  messageId?: string;
}

@Injectable()
export class MediaPreviewProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MediaPreviewProcessor.name);
  private worker?: Worker;

  @OnEvent(FEATURE_SWITCHES_CHANGED)
  onFeatureSwitchesChanged(event: FeatureSwitchesChangedEvent): void {
    syncWorkerWithFeatures(this.worker, QUEUE_MEDIA_PREVIEWS, event, this.logger);
  }
  private connection?: Redis;

  constructor(
    private readonly configService: ConfigService,
    @Optional() private readonly queueService?: QueueService,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  onModuleInit(): void {
    if (!runsBackground('core')) return;
    const redisUrl = this.configService.get<string>('REDIS_URL');
    if (
      !redisUrl ||
      redisUrl.startsWith('memory://') ||
      process.env.REDIS_IN_MEMORY === 'true' ||
      process.env.NODE_ENV === 'test'
    ) {
      return;
    }

    try {
      this.connection = new Redis(redisUrl, {
        maxRetriesPerRequest: null,
        connectTimeout: 4000,
        retryStrategy: (times) =>
          process.env.NODE_ENV === 'test' && times > 3 ? null : Math.min(times * 200, 10_000),
      });

      this.worker = new Worker(
        QUEUE_MEDIA_PREVIEWS,
        async (job: Job) => {
          const traceId =
            (job.data as { traceId?: string } | undefined)?.traceId ||
            `job-media-${job.name}-${job.id ?? 'unknown'}`;
          await TraceContext.runIsolated(
            {
              traceId,
              correlationId: traceId,
              reqMethod: 'BULLMQ_JOB',
              reqUrl: `queue:${QUEUE_MEDIA_PREVIEWS}:${job.name}`,
              startTime: Date.now(),
              startHrTime: process.hrtime.bigint(),
            },
            async () => {
              await this.processJob(job);
            },
          );
        },
        {
          connection: this.connection,
          concurrency: 5,
          skipVersionCheck: true,
        },
      );

      this.worker.on('error', (err) => {
        this.logger.warn(`Media preview Worker Redis error: ${err.message}`);
      });
      void this.worker.client
        ?.then((client) => {
          client?.on?.('error', () => {});
        })
        .catch(() => {});
      void this.worker.waitUntilReady().catch(() => {});

      this.worker.on('failed', (job, err) => {
        void this.handleJobFailed(job, err);
      });
    } catch (err) {
      this.logger.warn(`Failed to initialize Media Preview Worker: ${(err as Error).message}`);
    }
  }

  private async handleJobFailed(job: Job | undefined, err: Error): Promise<void> {
    this.logger.warn(
      `Media preview job ${job?.id} failed (attempt ${job?.attemptsMade}/${job?.opts?.attempts ?? 3}): ${err.message}`,
    );
    if (
      job &&
      (job.attemptsMade >= (job.opts?.attempts ?? 3) ||
        Boolean((err as unknown as { isPoisonPill?: boolean }).isPoisonPill))
    ) {
      await this.queueService?.moveToDeadLetterQueue(
        job,
        err,
        Boolean((err as unknown as { isPoisonPill?: boolean }).isPoisonPill),
      );
    }
  }

  async processJob(job: Job): Promise<void> {
    const jobName = job.name;

    if (jobName === (MediaJobType.IMAGE_OPTIMIZE as string)) {
      const imgData = job.data as ImageOptimizeJobData;
      if (!imgData?.bufferBase64) return;
      const inputBuffer = Buffer.from(imgData.bufferBase64, 'base64');
      await sharp(inputBuffer)
        .resize({
          width: imgData.width ?? 800,
          height: imgData.height,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: imgData.quality ?? 80 })
        .toBuffer();
      if (imgData.userId) {
        this.eventEmitter?.emit(CORE_SSE_USER_EVENT, {
          userId: imgData.userId,
          event: 'media.preview_ready',
          data: {
            postId: imgData.postId ?? null,
            storyId: imgData.storyId ?? null,
            mediaId: imgData.mediaId ?? null,
            kind: 'image_optimize',
          },
        });
      }
    } else if (jobName === (MediaJobType.LINK_PREVIEW as string)) {
      const linkData = job.data as LinkPreviewJobData;
      if (!linkData?.url) return;
      this.logger.debug(`Background processing OpenGraph preview for URL: ${linkData.url}`);
      if (linkData.userId) {
        this.eventEmitter?.emit(CORE_SSE_USER_EVENT, {
          userId: linkData.userId,
          event: 'media.preview_ready',
          data: {
            url: linkData.url,
            postId: linkData.postId ?? null,
            storyId: linkData.storyId ?? null,
            kind: 'link_preview',
          },
        });
      }
    } else {
      this.logger.debug(`Unknown media job type: ${jobName}`);
    }
  }

  async onModuleDestroy(): Promise<void> {
    try {
      await this.worker?.close().catch(() => {});
      if (this.connection) {
        if (this.connection.status === 'ready' || this.connection.status === 'connect') {
          await this.connection.quit().catch(() => {});
        } else {
          this.connection.disconnect();
        }
      }
    } catch {
      // ignore on teardown
    }
  }
}
