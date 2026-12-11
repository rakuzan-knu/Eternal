import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { runsBackground } from '../config/service-role';
import { AuditRepository } from './audit.repository';
import { RetentionRepository, type SoftDeletedModel } from './retention.repository';

const DAY_MS = 24 * 60 * 60 * 1000;
export const SOFT_DELETE_RETENTION_DAYS = 30;
export const AUDIT_RETENTION_DAYS = 731;
const MAX_BATCHES = 20;
const MODELS: readonly SoftDeletedModel[] = ['comment', 'post', 'reel'];

@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);
  private running = false;

  constructor(
    private readonly retention: RetentionRepository,
    private readonly audit: AuditRepository,
  ) {}

  @Cron('0 30 3 * * *')
  async run(): Promise<void> {
    if (!runsBackground('core') || this.running) return;
    this.running = true;
    try {
      const now = Date.now();
      const contentCutoff = new Date(now - SOFT_DELETE_RETENTION_DAYS * DAY_MS);
      for (const model of MODELS) {
        let removed = 0;
        for (let batch = 0; batch < MAX_BATCHES; batch++) {
          const count = await this.retention.purgeSoftDeleted(model, contentCutoff);
          removed += count;
          if (count === 0) break;
        }
        if (removed > 0) this.logger.log(`Purged ${removed} soft-deleted ${model} rows`);
      }
      const auditRemoved = await this.audit.purgeOlderThan(
        new Date(now - AUDIT_RETENTION_DAYS * DAY_MS),
      );
      if (auditRemoved > 0) this.logger.log(`Purged ${auditRemoved} audit rows`);
    } catch (error) {
      this.logger.error(
        `Retention run failed: ${error instanceof Error ? error.message : 'unknown'}`,
      );
    } finally {
      this.running = false;
    }
  }
}
