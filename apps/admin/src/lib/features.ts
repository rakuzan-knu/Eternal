import { FEATURE_BY_KEY, type FeatureKey } from '@social-network/shared-features';

export function featureTitle(key: FeatureKey | string): string {
  return FEATURE_BY_KEY.get(key as FeatureKey)?.title.ru ?? key;
}
