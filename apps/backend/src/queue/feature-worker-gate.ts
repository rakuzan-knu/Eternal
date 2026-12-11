import type { Logger } from '@nestjs/common';
import type { Worker } from 'bullmq';
import { featureForQueue } from '@social-network/shared-features';
import type { FeatureSwitchesChangedEvent } from '../feature-flags/feature-switches.service';

export function syncWorkerWithFeatures(
  worker: Worker | undefined,
  queue: string,
  event: FeatureSwitchesChangedEvent,
  logger: Logger,
): void {
  if (!worker) return;
  const feature = featureForQueue(queue);
  if (!feature) return;
  const disabled = event.disabled.includes(feature);
  if (disabled && !worker.isPaused()) {
    logger.log(`Pausing ${queue}: feature "${feature}" is switched off`);
    void worker
      .pause(true)
      .catch((error: unknown) => logger.warn(`Pause ${queue} failed: ${String(error)}`));
  } else if (!disabled && worker.isPaused()) {
    logger.log(`Resuming ${queue}: feature "${feature}" is switched on`);
    worker.resume();
  }
}
