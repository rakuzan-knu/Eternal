import { FEATURE_KEYS, featureAncestors, isFeatureKey, type FeatureKey } from './registry.js';
import { featuresForApiPath, featuresForSocketEvent, featuresForWebPath } from './matcher.js';

export type FeatureSwitches = Partial<Record<FeatureKey, boolean>>;

export interface FeatureSnapshot {
  readonly version: string;
  readonly switches: FeatureSwitches;
  readonly messages: Partial<Record<FeatureKey, string>>;
}

export const DEFAULT_FEATURE_SNAPSHOT: FeatureSnapshot = Object.freeze({
  version: 'default',
  switches: {},
  messages: {},
});

export function isSwitchOn(switches: FeatureSwitches, key: FeatureKey): boolean {
  return switches[key] !== false;
}

export function isFeatureEnabled(switches: FeatureSwitches, key: FeatureKey): boolean {
  if (!isSwitchOn(switches, key)) return false;
  return featureAncestors(key).every((ancestor) => isSwitchOn(switches, ancestor));
}

export function disabledFeatures(switches: FeatureSwitches): FeatureKey[] {
  return FEATURE_KEYS.filter((key) => !isFeatureEnabled(switches, key));
}

export function firstDisabled(
  switches: FeatureSwitches,
  keys: readonly FeatureKey[],
): FeatureKey | null {
  for (const key of keys) {
    if (!isFeatureEnabled(switches, key)) return key;
  }
  return null;
}

export function blockedApiFeature(switches: FeatureSwitches, url: string): FeatureKey | null {
  return firstDisabled(switches, featuresForApiPath(url));
}

export function blockedWebFeature(switches: FeatureSwitches, pathname: string): FeatureKey | null {
  return firstDisabled(switches, featuresForWebPath(pathname));
}

export function blockedSocketFeature(switches: FeatureSwitches, event: string): FeatureKey | null {
  return firstDisabled(switches, featuresForSocketEvent(event));
}

export function parseSwitches(input: unknown): FeatureSwitches {
  const result: FeatureSwitches = {};
  if (!input || typeof input !== 'object') return result;
  for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
    if (isFeatureKey(key) && typeof value === 'boolean') result[key] = value;
  }
  return result;
}

export const FEATURE_DISABLED_CODE = 'feature_disabled';

export interface FeatureDisabledBody {
  code: typeof FEATURE_DISABLED_CODE;
  feature: FeatureKey;
  message: string | null;
}
