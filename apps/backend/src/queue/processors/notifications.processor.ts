import {
  FEATURE_SWITCHES_CHANGED,
  type FeatureSwitchesChangedEvent,
} from '../../feature-flags/feature-switches.service';
import { syncWorkerWithFeatures } from '../feature-worker-gate';
import { OnEvent } from '@nestjs/event-emitter';
import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Worker, type Job } from 'bullmq';
import Redis from 'ioredis';
import { QUEUE_NOTIFICATIONS, NotificationJobType } from '../queue.constants';
import { QueueService } from '../queue.service';
import { MessengerGateway } from '../../messenger/gateway/messenger.gateway';
import { TraceContext } from '../../common/tracing/trace-context';
import { runsBackground } from '../../config/service-role';
import { PushDispatchService } from '../../notifications/push/push-dispatch.service';

export interface NotificationJobData {
  userId: string;
  type: string;
  payload: {
    actorId?: string | null;
    postId?: string | null;
    commentId?: string | null;
    text?: string | null;
    allowGrouping?: boolean;
  };
}

@Injectable()
export class NotificationsProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsProcessor.name);
  private worker?: Worker;

  @OnEvent(FEATURE_SWITCHES_CHANGED)
  onFeatureSwitchesChanged(event: FeatureSwitchesChangedEvent): void {
    syncWorkerWithFeatures(this.worker, QUEUE_NOTIFICATIONS, event, this.logger);
  }
  private connection?: Redis;

  constructor(
    private readonly configService: ConfigService,
    @Inject(forwardRef(() => MessengerGateway))
    @Optional()
    private readonly gateway?: MessengerGateway,
    @Optional() private readonly queueService?: QueueService,
    @Optional() private readonly push?: PushDispatchService,
  ) {}

  onModuleInit(): void {
    if (!runsBackground('messenger')) return;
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
        QUEUE_NOTIFICATIONS,
        async (job: Job) => {
          const notifData = job.data as NotificationJobData | undefined;
          const traceId =
            (job.data as { traceId?: string } | undefined)?.traceId ||
            `job-notif-${job.name}-${job.id ?? 'unknown'}`;
          await TraceContext.runIsolated(
            {
              traceId,
              correlationId: traceId,
              userId: notifData?.userId,
              reqMethod: 'BULLMQ_JOB',
              reqUrl: `queue:${QUEUE_NOTIFICATIONS}:${job.name}`,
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
          concurrency: 10,
          skipVersionCheck: true,
        },
      );

      this.worker.on('error', (err) => {
        this.logger.warn(`Notifications Worker Redis error: ${err.message}`);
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
      this.logger.warn(`Failed to initialize Notifications Worker: ${(err as Error).message}`);
    }
  }

  private async handleJobFailed(job: Job | undefined, err: Error): Promise<void> {
    this.logger.warn(
      `Notification job ${job?.id} failed (attempt ${job?.attemptsMade}/${job?.opts?.attempts ?? 3}): ${err.message}`,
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
    const notifData = job.data as NotificationJobData;

    if (
      jobName === (NotificationJobType.PUSH as string) ||
      jobName === (NotificationJobType.CREATE as string)
    ) {
      if (!notifData?.userId) return;

      // Perform async push notification fanout (WS emission is handled in NotificationsService gated by isPushAllowed)
      if (jobName === (NotificationJobType.PUSH as string))
        await this.push?.notify({
          userId: notifData.userId,
          type: notifData.type,
          actorId: notifData.payload?.actorId ?? null,
          postId: notifData.payload?.postId ?? null,
          text: notifData.payload?.text ?? null,
        });
    } else {
      this.logger.debug(`Unknown notification job type: ${jobName}`);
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
