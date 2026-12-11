import {
  FEATURE_SWITCHES_CHANGED,
  type FeatureSwitchesChangedEvent,
} from '../../feature-flags/feature-switches.service';
import { syncWorkerWithFeatures } from '../feature-worker-gate';
import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
  Optional,
} from '@nestjs/common';
import { EventEmitter2, OnEvent } from '@nestjs/event-emitter';
import { REEL_TRANSCODE_STATUS_EVENT } from '../../reels/reel-status-stream.service';
import { GetObjectCommand, PutObjectCommand, type S3Client } from '@aws-sdk/client-s3';
import { ConfigService } from '@nestjs/config';
import { Worker, type Job } from 'bullmq';
import Redis from 'ioredis';
import { spawn } from 'child_process';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { Readable } from 'node:stream';
import { QUEUE_VIDEO_TRANSCODE, VideoJobType } from '../queue.constants';
import { generateBlurHash } from '../../common/media/image-processor';
import { VideoTranscodeRepository } from './video-transcode.repository';
import { REELS_S3_CLIENT } from '../../reels/s3-provider';
import { runsBackground } from '../../config/service-role';
import { MEDIA_POLICY } from '../../common/media/media-policy';

export const MAX_VIDEO_SOURCE_BYTES = MEDIA_POLICY.maxVideoBytes;

export interface VideoHlsTranscodeJobData {
  reelId?: string;
  mediaId?: string;
  videoUrl: string;
  sourceStorageKey?: string;
  /** Compatibility with jobs queued before source files moved out of Redis. */
  sourceBufferBase64?: string;
  traceId?: string;
}

export interface HlsQualityVariant {
  name: string;
  width: number;
  height: number;
  bitrate: number;
  bandwidth: number;
}

export const HLS_VARIANTS: HlsQualityVariant[] = [
  { name: '1080p', width: 1080, height: 1920, bitrate: 4500, bandwidth: 4800000 },
  { name: '720p', width: 720, height: 1280, bitrate: 2500, bandwidth: 2700000 },
  { name: '480p', width: 480, height: 854, bitrate: 1200, bandwidth: 1300000 },
  { name: '360p', width: 360, height: 640, bitrate: 600, bandwidth: 700000 },
];

@Injectable()
export class VideoTranscodeProcessor implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(VideoTranscodeProcessor.name);
  private worker?: Worker;

  @OnEvent(FEATURE_SWITCHES_CHANGED)
  onFeatureSwitchesChanged(event: FeatureSwitchesChangedEvent): void {
    syncWorkerWithFeatures(this.worker, QUEUE_VIDEO_TRANSCODE, event, this.logger);
  }
  private connection?: Redis;

  constructor(
    private readonly configService: ConfigService,
    private readonly repo: VideoTranscodeRepository,
    @Inject(REELS_S3_CLIENT) private readonly s3: S3Client,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  onModuleInit(): void {
    if (
      !runsBackground('reels') ||
      this.configService.get<string>('VIDEO_TRANSCODE_ENABLED') !== 'true'
    )
      return;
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
        QUEUE_VIDEO_TRANSCODE,
        async (job: Job) => {
          await this.processJob(job);
        },
        {
          connection: this.connection,
          concurrency: 1,
          skipVersionCheck: true,
        },
      );

      this.worker.on('error', (err) => {
        this.logger.warn(`Video Transcode Worker Redis error: ${err.message}`);
      });
      void this.worker.waitUntilReady().catch(() => {});
    } catch (err) {
      this.logger.warn(`Failed to initialize Video Transcode Worker: ${(err as Error).message}`);
    }
  }

  async processJob(job: Job): Promise<void> {
    const jobName = job.name;
    if (jobName !== (VideoJobType.HLS_TRANSCODE as string)) {
      this.logger.debug(`Unknown video job: ${jobName}`);
      return;
    }

    const data = job.data as VideoHlsTranscodeJobData;
    this.logger.log(`Starting adaptive HLS transcoding for reel=${data.reelId ?? 'n/a'}`);

    if (data.reelId) {
      this.eventEmitter?.emit(REEL_TRANSCODE_STATUS_EVENT, {
        reelId: data.reelId,
        status: 'processing',
        progress: 10,
      });
    }

    let output: { masterPlaylistUrl: string | null; thumbnailUrl?: string; blurhash?: string };
    try {
      output = await this.transcodeToAdaptiveHls(data);
    } catch (err) {
      if (data.reelId) {
        this.eventEmitter?.emit(REEL_TRANSCODE_STATUS_EVENT, {
          reelId: data.reelId,
          status: 'failed',
          progress: 100,
          error: (err as Error).message,
        });
      }
      throw err;
    }

    if (!output.masterPlaylistUrl) {
      this.logger.warn(
        `Adaptive HLS is unavailable for reel=${data.reelId ?? 'n/a'}; retaining original media`,
      );
    }
    if (!output.masterPlaylistUrl && !output.thumbnailUrl && !output.blurhash) {
      if (data.reelId) {
        this.eventEmitter?.emit(REEL_TRANSCODE_STATUS_EVENT, {
          reelId: data.reelId,
          status: 'ready',
          progress: 100,
          masterPlaylistUrl: null,
          thumbnailUrl: null,
        });
      }
      return;
    }

    // Persist processed HLS & BlurHash metadata in database
    if (data.reelId) {
      await this.repo.reel.update({
        where: { id: data.reelId },
        data: {
          ...(output.masterPlaylistUrl ? { hlsUrl: output.masterPlaylistUrl } : {}),
          ...(output.thumbnailUrl ? { thumbnailUrl: output.thumbnailUrl } : {}),
          ...(output.blurhash ? { blurhash: output.blurhash } : {}),
        },
      });
      this.eventEmitter?.emit(REEL_TRANSCODE_STATUS_EVENT, {
        reelId: data.reelId,
        status: 'ready',
        progress: 100,
        masterPlaylistUrl: output.masterPlaylistUrl ?? null,
        thumbnailUrl: output.thumbnailUrl ?? null,
      });
    } else if (data.mediaId) {
      await this.repo.postMedia.update({
        where: { id: data.mediaId },
        data: {
          ...(output.masterPlaylistUrl ? { hlsUrl: output.masterPlaylistUrl } : {}),
          ...(output.blurhash ? { blurhash: output.blurhash } : {}),
        },
      });
    }

    if (output.masterPlaylistUrl) {
      this.logger.log(`Adaptive HLS transcode completed for reel=${data.reelId ?? 'n/a'}`);
    }
  }

  async transcodeToAdaptiveHls(data: VideoHlsTranscodeJobData): Promise<{
    masterPlaylistUrl: string | null;
    thumbnailUrl?: string;
    blurhash?: string;
  }> {
    const hasFfmpeg = await this.checkFfmpegAvailable();

    if (hasFfmpeg && (data.sourceStorageKey || data.sourceBufferBase64)) {
      const sourceBuffer = await this.readSourceBuffer(data);
      return this.executeFfmpegHls(data, sourceBuffer);
    }

    // A URL fragment cannot turn the original MP4 into an HLS manifest.
    // Keep progressive playback until variants and segments are uploaded.
    return { masterPlaylistUrl: null };
  }

  private async readSourceBuffer(data: VideoHlsTranscodeJobData): Promise<Buffer> {
    if (!data.sourceStorageKey) {
      const encoded = data.sourceBufferBase64;
      if (!encoded || encoded.length > 4 * Math.ceil(MAX_VIDEO_SOURCE_BYTES / 3)) {
        throw new Error('Video source exceeds 20MiB limit or is missing');
      }
      const buffer = Buffer.from(encoded, 'base64');
      if (buffer.length > MAX_VIDEO_SOURCE_BYTES) {
        throw new Error('Video source exceeds 20MiB limit');
      }
      return buffer;
    }

    // Object keys only: never fetch a user-supplied URL or arbitrary bucket.
    if (!/^reels\/[a-z0-9_-]+\.[a-z0-9]{1,16}$/i.test(data.sourceStorageKey)) {
      throw new Error('Invalid video source storage key');
    }
    const bucket =
      this.configService.get<string>('R2_BUCKET') ??
      this.configService.get<string>('MINIO_BUCKET', 'posts');
    const response = await this.s3.send(
      new GetObjectCommand({ Bucket: bucket, Key: data.sourceStorageKey }),
      { abortSignal: AbortSignal.timeout(30_000) },
    );
    const body = response.Body;
    if (!(body instanceof Readable)) {
      throw new Error('Video source stream is unavailable');
    }
    if (response.ContentLength !== undefined && response.ContentLength > MAX_VIDEO_SOURCE_BYTES) {
      body.destroy();
      throw new Error('Video source exceeds 20MiB limit');
    }
    const timer = setTimeout(() => body.destroy(new Error('Video source read timed out')), 30_000);
    const chunks: Buffer[] = [];
    let size = 0;
    try {
      for await (const chunk of body) {
        if (!Buffer.isBuffer(chunk)) throw new Error('Invalid video source stream');
        size += chunk.length;
        if (size > MAX_VIDEO_SOURCE_BYTES) throw new Error('Video source exceeds 20MiB limit');
        chunks.push(chunk);
      }
      if (size === 0) throw new Error('Video source is empty');
      return Buffer.concat(chunks, size);
    } finally {
      clearTimeout(timer);
      body.destroy();
    }
  }

  generateMasterPlaylist(baseVideoUrl: string): string {
    const lines = [
      '#EXTM3U',
      '#EXT-X-VERSION:3',
      '# Generated by Eternal Social Enterprise HLS Transcoder',
    ];

    for (const v of HLS_VARIANTS) {
      lines.push(
        `#EXT-X-STREAM-INF:BANDWIDTH=${v.bandwidth},RESOLUTION=${v.width}x${v.height},NAME="${v.name}"`,
      );
      lines.push(`${baseVideoUrl}?resolution=${v.name}`);
    }

    return lines.join('\n');
  }

  private async checkFfmpegAvailable(): Promise<boolean> {
    return new Promise((resolve) => {
      const proc = spawn('ffmpeg', ['-version'], { timeout: 3_000 });
      proc.on('error', () => resolve(false));
      proc.on('close', (code) => resolve(code === 0));
    });
  }

  private async executeFfmpegHls(
    data: VideoHlsTranscodeJobData,
    sourceBuffer: Buffer,
  ): Promise<{
    masterPlaylistUrl: string | null;
    thumbnailUrl?: string;
    blurhash?: string;
  }> {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hls-'));

    const inputPath = path.join(tempDir, 'input.mp4');
    await fs.writeFile(inputPath, sourceBuffer);

    // ── 1. Thumbnail + blurhash (same as before) ──
    const thumbPath = path.join(tempDir, 'thumb.jpg');
    await new Promise<void>((resolve) => {
      const proc = spawn(
        'ffmpeg',
        [
          '-threads',
          '1',
          '-filter_threads',
          '1',
          '-i',
          inputPath,
          '-ss',
          '00:00:00.500',
          '-vframes',
          '1',
          thumbPath,
        ],
        { timeout: 15_000 },
      );
      proc.on('close', () => resolve());
      proc.on('error', () => resolve());
    });

    let blurhash: string | undefined;
    try {
      const thumbBuf = await fs.readFile(thumbPath);
      const res = await generateBlurHash(thumbBuf);
      blurhash = res.blurhash;
    } catch {
      // ignore
    }

    // ── 2. HLS ladder: 720p + 360p ──
    const hlsDir720 = path.join(tempDir, '720p');
    const hlsDir360 = path.join(tempDir, '360p');
    await fs.mkdir(hlsDir720, { recursive: true });
    await fs.mkdir(hlsDir360, { recursive: true });

    await new Promise<void>((resolve, reject) => {
      const proc = spawn(
        'ffmpeg',
        [
          '-y',
          '-nostdin',
          '-threads',
          '1',
          '-filter_threads',
          '1',
          '-i',
          inputPath,
          '-t',
          String(Math.min(90, Math.max(10, sourceBuffer.length / 8 + 10))), // bounded duration
          '-map',
          '0:v:0',
          '-map',
          '0:a:0?',
          '-sn',
          '-dn',
          '-vf',
          'scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2',
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-profile:v',
          'main',
          '-pix_fmt',
          'yuv420p',
          '-b:v',
          '2000k',
          '-maxrate',
          '2200k',
          '-bufsize',
          '4000k',
          '-force_key_frames',
          'expr:gte(t,n_forced*4)',
          '-sc_threshold',
          '0',
          '-c:a',
          'aac',
          '-b:a',
          '96k',
          '-ac',
          '2',
          '-ar',
          '48000',
          '-f',
          'hls',
          '-hls_time',
          '4',
          '-hls_playlist_type',
          'vod',
          '-hls_list_size',
          '0',
          '-hls_segment_filename',
          path.join(hlsDir720, 'segment_%03d.ts'),
        ],
        { timeout: 60_000 },
      );
      let out = '';
      proc.stdout?.on('data', (d) => (out += d.toString()));
      proc.stderr?.on('data', (d) => (out += d.toString()));
      proc.on('close', (code) =>
        code === 0 ? resolve() : reject(new Error(`ffmpeg 720p exit ${code}: ${out}`)),
      );
      proc.on('error', reject);
    });

    await new Promise<void>((resolve, reject) => {
      const proc = spawn(
        'ffmpeg',
        [
          '-y',
          '-nostdin',
          '-threads',
          '1',
          '-filter_threads',
          '1',
          '-i',
          inputPath,
          '-t',
          String(Math.min(90, Math.max(10, sourceBuffer.length / 8 + 10))),
          '-map',
          '0:v:0',
          '-map',
          '0:a:0?',
          '-sn',
          '-dn',
          '-vf',
          'scale=360:640:force_original_aspect_ratio=decrease:force_divisible_by=2',
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-profile:v',
          'main',
          '-pix_fmt',
          'yuv420p',
          '-b:v',
          '500k',
          '-maxrate',
          '600k',
          '-bufsize',
          '1000k',
          '-force_key_frames',
          'expr:gte(t,n_forced*4)',
          '-sc_threshold',
          '0',
          '-c:a',
          'aac',
          '-b:a',
          '96k',
          '-ac',
          '2',
          '-ar',
          '48000',
          '-f',
          'hls',
          '-hls_time',
          '4',
          '-hls_playlist_type',
          'vod',
          '-hls_list_size',
          '0',
          '-hls_segment_filename',
          path.join(hlsDir360, 'segment_%03d.ts'),
        ],
        { timeout: 60_000 },
      );
      let out = '';
      proc.stdout?.on('data', (d) => (out += d.toString()));
      proc.stderr?.on('data', (d) => (out += d.toString()));
      proc.on('close', (code) =>
        code === 0 ? resolve() : reject(new Error(`ffmpeg 360p exit ${code}: ${out}`)),
      );
      proc.on('error', reject);
    });

    // ── 3. Upload variants to R2/MinIO ──
    const bucket =
      this.configService.get<string>('R2_BUCKET') ??
      this.configService.get<string>('MINIO_BUCKET', 'posts');

    const upload = async (baseDir: string, baseUrlKey: string): Promise<string | null> => {
      const files = await fs.readdir(baseDir);
      const tsFiles = files.filter((f: string) => f.endsWith('.ts')).sort();
      if (tsFiles.length === 0) return null;

      const masterKey = `hls/${baseUrlKey}/master.m3u8`;
      const masterParts = [
        '#EXTM3U',
        '#EXT-X-VERSION:3',
        '#EXT-X-INDEPENDENT-SEGMENTS',
        `#EXT-X-STREAM-INF:BANDWIDTH=2400000,RESOLUTION=720x1280,NAME="720p"`,
        `720p/index.m3u8`,
        `#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=360x640,NAME="360p"`,
        `360p/index.m3u8`,
      ];
      await this.s3.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: masterKey,
          Body: masterParts.join('\n'),
          ContentType: 'application/vnd.apple.mpegurl',
          CacheControl: 'public, max-age=300',
        }),
      );
      // upload variant playlists + segments
      for (const variantDir of [hlsDir720, hlsDir360]) {
        const vKey = `hls/${baseUrlKey}/${path.basename(variantDir)}/index.m3u8`;
        const vFiles = await fs.readdir(variantDir);
        const segmentFiles = vFiles.filter((f: string) => f.endsWith('.ts')).sort();
        const bandwidth = variantDir.endsWith('720p') ? 2400000 : 800000;
        const resolution = variantDir.endsWith('720p') ? '720x1280' : '360x640';
        const playlistParts = [
          '#EXTM3U',
          '#EXT-X-VERSION:3',
          '#EXT-X-TARGETDURATION:4',
          '#EXT-X-MEDIA-SEQUENCE:0',
        ];
        // generate EXTINF lines + segment refs
        for (let i = 0; i < segmentFiles.length; i++) {
          const tsFile = segmentFiles[i];
          const duration = 4.0;
          playlistParts.push(`#EXTINF:${duration},`);
          playlistParts.push(tsFile);
        }
        playlistParts.push('#EXT-X-ENDLIST');
        await this.s3.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: vKey,
            Body: playlistParts.join('\n'),
            ContentType: 'application/vnd.apple.mpegurl',
            CacheControl: 'public, max-age=300',
          }),
        );
        // upload segments
        for (const sf of segmentFiles) {
          const sfKey = `hls/${baseUrlKey}/${path.basename(variantDir)}/${sf}`;
          await this.s3.send(
            new PutObjectCommand({
              Bucket: bucket,
              Key: sfKey,
              Body: await fs.readFile(path.join(variantDir, sf)),
              ContentType: 'video/mp2t',
              CacheControl: 'public, max-age=31536000, immutable',
            }),
          );
        }
      }
      // return public URL for the master
      const publicBase =
        this.configService.get<string>('R2_PUBLIC_URL') ??
        this.configService.get<string>('MINIO_PUBLIC_URL') ??
        '';
      return publicBase
        ? `${publicBase.replace(/\/$/, '')}/${masterKey}`
        : `/${bucket}/${masterKey}`;
    };

    const masterUrl = await upload(
      hlsDir720,
      data.sourceStorageKey ?? 'reels-' + (data.reelId ?? data.mediaId ?? 'unknown'),
    );

    // Clean up temp dir
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch {
      // ignore
    }

    return {
      masterPlaylistUrl: masterUrl ?? null,
      ...(blurhash ? { blurhash } : {}),
    };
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
