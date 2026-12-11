import { createHash } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { FeatureFlag } from '@prisma/client';
import {
  DEFAULT_FEATURE_SNAPSHOT,
  FEATURES,
  FEATURE_BY_KEY,
  FEATURE_DISABLED_CODE,
  blockedApiFeature,
  blockedSocketFeature,
  featureForBackground,
  featureKeyFromFlagKey,
  isFeatureEnabled,
  killSwitchFlagKey,
  type FeatureDisabledBody,
  type FeatureKey,
  type FeatureSnapshot,
  type FeatureSwitches,
} from '@social-network/shared-features';
import type {
  FeatureSwitchView,
  FeatureSwitchesPublicView,
  KillSwitchUpdateDto,
} from '@common/contracts';
import { RedisService } from '../redis/redis.service';
import { CORE_SSE_BROADCAST_EVENT } from '../events/core-event-stream.types';
import type { AccessActor } from '../access/actor';
import { auditEntryFor } from '../access/audit.service';
import {
  FEATURE_FLAGS_REPOSITORY,
  type IFeatureFlagsRepository,
} from './interfaces/feature-flags-repository.interface';

export const FEATURE_SWITCHES_CHANGED = 'feature.switches.changed';
export interface FeatureSwitchesChangedEvent {
  snapshot: FeatureSnapshot;
  disabled: readonly FeatureKey[];
}

const SNAPSHOT_KEY = 'ff:ks:snapshot';
const SNAPSHOT_TTL_SECONDS = 24 * 3600;
const POLL_INTERVAL_MS = 5_000;
const DATABASE_REFRESH_MS = 60_000;

function buildSnapshot(rows: readonly FeatureFlag[]): FeatureSnapshot {
  const switches: FeatureSwitches = {};
  const messages: Partial<Record<FeatureKey, string>> = {};
  for (const row of rows) {
    const key = featureKeyFromFlagKey(row.key);
    if (!key) continue;
    switches[key] = row.isEnabled;
    if (row.disabledMessage) messages[key] = row.disabledMessage;
  }
  const version = createHash('sha256')
    .update(JSON.stringify([switches, messages]))
    .digest('base64url')
    .slice(0, 16);
  return { version, switches, messages };
}

function parseSnapshot(raw: string | null): FeatureSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FeatureSnapshot>;
    if (
      typeof parsed.version !== 'string' ||
      !parsed.switches ||
      typeof parsed.switches !== 'object'
    ) {
      return null;
    }
    return { version: parsed.version, switches: parsed.switches, messages: parsed.messages ?? {} };
  } catch {
    return null;
  }
}

@Injectable()
export class FeatureSwitchesService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(FeatureSwitchesService.name);
  private current: FeatureSnapshot = DEFAULT_FEATURE_SNAPSHOT;
  private timer: NodeJS.Timeout | null = null;
  private lastDatabaseLoad = 0;
  private refreshing: Promise<void> | null = null;

  constructor(
    @Inject(FEATURE_FLAGS_REPOSITORY)
    private readonly repository: IFeatureFlagsRepository,
    private readonly redis: RedisService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.refresh(true);
    if (process.env.NODE_ENV === 'test') return;
    this.timer = setInterval(() => void this.refresh(false), POLL_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  snapshot(): FeatureSnapshot {
    return this.current;
  }

  isEnabled(key: FeatureKey): boolean {
    return isFeatureEnabled(this.current.switches, key);
  }

  assertEnabled(key: FeatureKey): void {
    if (this.isEnabled(key)) return;
    throw new NotFoundException({ statusCode: 404, ...this.disabledBodyFor(key) });
  }

  backgroundEnabled(task: string): boolean {
    const feature = featureForBackground(task);
    return feature ? this.isEnabled(feature) : true;
  }

  disabledBodyFor(feature: FeatureKey): FeatureDisabledBody {
    return {
      code: FEATURE_DISABLED_CODE,
      feature,
      message: this.current.messages[feature] ?? null,
    };
  }

  blockApi(url: string): FeatureDisabledBody | null {
    const feature = blockedApiFeature(this.current.switches, url);
    return feature ? this.disabledBodyFor(feature) : null;
  }

  blockSocketEvent(event: string): FeatureKey | null {
    return blockedSocketFeature(this.current.switches, event);
  }

  publicView(): FeatureSwitchesPublicView {
    return { ...this.current };
  }

  async list(): Promise<FeatureSwitchView[]> {
    const rows = await this.repository.findKillSwitches();
    const byKey = new Map(rows.map((row) => [featureKeyFromFlagKey(row.key), row]));
    const switches = buildSnapshot(rows).switches;
    return FEATURES.map((feature) => {
      const row = byKey.get(feature.key);
      return {
        key: feature.key,
        parent: feature.parent ?? null,
        enabled: row ? row.isEnabled : true,
        effective: isFeatureEnabled(switches, feature.key),
        disabledMessage: row?.disabledMessage ?? null,
        updatedAt: row?.updatedAt.toISOString() ?? null,
        updatedBy: row?.updatedById ? { id: row.updatedById, username: '' } : null,
      };
    });
  }

  async setSwitch(
    actor: AccessActor,
    key: FeatureKey,
    dto: KillSwitchUpdateDto,
  ): Promise<FeatureSwitchView> {
    const feature = FEATURE_BY_KEY.get(key);
    if (!feature) throw new NotFoundException('Unknown feature');
    await this.repository.setKillSwitch(
      {
        key: killSwitchFlagKey(key),
        description: feature.title.en,
        enabled: dto.enabled,
        disabledMessage: dto.disabledMessage ?? null,
        updatedById: actor.id,
      },
      auditEntryFor(actor, {
        action: dto.enabled ? 'feature.enable' : 'feature.disable',
        targetType: 'feature',
        targetId: key,
        reason: dto.reason,
      }),
    );
    await this.reloadFromDatabase(true);
    this.events?.emit(CORE_SSE_BROADCAST_EVENT, {
      event: 'feature_flags.updated',
      data: {
        key: killSwitchFlagKey(key),
        isEnabled: dto.enabled,
        action: 'switch',
        version: this.current.version,
      },
    });
    const view = (await this.list()).find((item) => item.key === key);
    if (!view) throw new NotFoundException('Unknown feature');
    return view;
  }

  private async refresh(force: boolean): Promise<void> {
    if (this.refreshing) return this.refreshing;
    this.refreshing = (async () => {
      try {
        const shared = parseSnapshot(await this.redis.get(SNAPSHOT_KEY));
        const fresh = Date.now() - this.lastDatabaseLoad <= DATABASE_REFRESH_MS;
        if (shared && fresh && !force) {
          this.apply(shared);
          return;
        }
        await this.reloadFromDatabase(!shared);
      } catch (error) {
        this.logger.warn(`Feature switch refresh failed, keeping last state: ${String(error)}`);
      } finally {
        this.refreshing = null;
      }
    })();
    return this.refreshing;
  }

  private async reloadFromDatabase(publish: boolean): Promise<void> {
    const next = buildSnapshot(await this.repository.findKillSwitches());
    this.lastDatabaseLoad = Date.now();
    if (publish) {
      await this.redis
        .set(SNAPSHOT_KEY, JSON.stringify(next), SNAPSHOT_TTL_SECONDS)
        .catch(() => undefined);
    }
    this.apply(next);
  }

  private apply(next: FeatureSnapshot): void {
    if (next.version === this.current.version) return;
    const previous = this.current;
    this.current = next;
    const disabled = FEATURES.map((feature) => feature.key).filter(
      (key) => !isFeatureEnabled(next.switches, key),
    );
    if (previous !== DEFAULT_FEATURE_SNAPSHOT || disabled.length > 0) {
      this.logger.log(`Feature switches ${next.version}: disabled=[${disabled.join(',')}]`);
    }
    this.events?.emit(FEATURE_SWITCHES_CHANGED, {
      snapshot: next,
      disabled,
    } satisfies FeatureSwitchesChangedEvent);
  }
}
