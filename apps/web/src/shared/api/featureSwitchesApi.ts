import { apiClient as api } from './httpClient';
import { normalizeSnapshot } from '@/shared/model/useFeatureSwitchesStore';
import type { FeatureSnapshot } from '@social-network/shared-features';

export const featureSwitchesApi = {
  get: async (signal?: AbortSignal): Promise<FeatureSnapshot> => {
    const res = await api.get<unknown>('/flags/features', ...(signal ? [{ signal }] : []));
    return normalizeSnapshot(res.data);
  },
};
