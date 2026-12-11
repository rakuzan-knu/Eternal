import { language } from '@/i18n';
import { FEATURE_BY_KEY, type FeatureKey } from '@social-network/shared-features';

export function featureTitle(key: FeatureKey | string): string {
  return FEATURE_BY_KEY.get(key as FeatureKey)?.title[language] ?? key;
}
