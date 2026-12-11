import React from 'react';
import { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import { create } from 'zustand';
import {
  DEFAULT_FEATURE_SNAPSHOT,
  FEATURE_DISABLED_CODE,
  blockedApiFeature,
  isFeatureEnabled,
  isFeatureKey,
  parseSwitches,
  type FeatureKey,
  type FeatureSnapshot,
} from '@social-network/shared-features';

const REFRESH_MS = 60_000;

interface FeatureSwitchesState {
  snapshot: FeatureSnapshot;
  setSnapshot: (snapshot: FeatureSnapshot) => void;
  markDisabled: (feature: FeatureKey) => void;
}

export const useFeatureSwitches = create<FeatureSwitchesState>((set) => ({
  snapshot: DEFAULT_FEATURE_SNAPSHOT,
  setSnapshot: (snapshot) => set({ snapshot }),
  markDisabled: (feature) =>
    set((state) => ({
      snapshot: {
        ...state.snapshot,
        switches: { ...state.snapshot.switches, [feature]: false },
      },
    })),
}));

export function useFeatureEnabled(feature: FeatureKey): boolean {
  return useFeatureSwitches((state) => isFeatureEnabled(state.snapshot.switches, feature));
}

function toSnapshot(input: unknown): FeatureSnapshot {
  if (!input || typeof input !== 'object') return DEFAULT_FEATURE_SNAPSHOT;
  const value = input as { version?: unknown; switches?: unknown; messages?: unknown };
  const messages: FeatureSnapshot['messages'] = {};
  if (value.messages && typeof value.messages === 'object') {
    for (const [key, message] of Object.entries(value.messages as Record<string, unknown>)) {
      if (isFeatureKey(key) && typeof message === 'string') messages[key] = message.slice(0, 500);
    }
  }
  return {
    version: typeof value.version === 'string' ? value.version : '',
    switches: parseSwitches(value.switches),
    messages,
  };
}

export function installFeatureGate(client: AxiosInstance): void {
  client.interceptors.request.use((config: InternalAxiosRequestConfig) => {
    const feature = blockedApiFeature(
      useFeatureSwitches.getState().snapshot.switches,
      config.url ?? '',
    );
    if (!feature) return config;
    const data = { statusCode: 404, code: FEATURE_DISABLED_CODE, feature, message: null };
    throw new AxiosError('Feature disabled', 'ERR_FEATURE_DISABLED', config, undefined, {
      data,
      status: 404,
      statusText: 'Not Found',
      headers: {},
      config,
    });
  });
  client.interceptors.response.use(undefined, (error: unknown) => {
    if (error instanceof AxiosError && error.response?.status === 404) {
      const body = error.response.data as { code?: unknown; feature?: unknown } | undefined;
      if (
        body?.code === FEATURE_DISABLED_CODE &&
        typeof body.feature === 'string' &&
        isFeatureKey(body.feature)
      ) {
        useFeatureSwitches.getState().markDisabled(body.feature);
      }
    }
    return Promise.reject(error);
  });
}

export function useFeatureSwitchesSync(getClient: () => AxiosInstance): void {
  React.useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const response = await getClient().get<unknown>('/flags/features');
        if (!cancelled) useFeatureSwitches.getState().setSnapshot(toSnapshot(response.data));
      } catch {
        return;
      }
    };
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [getClient]);
}
