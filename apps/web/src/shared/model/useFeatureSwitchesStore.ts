import { useMemo } from 'react';
import { create } from 'zustand';
import {
  DEFAULT_FEATURE_SNAPSHOT,
  blockedApiFeature,
  blockedWebFeature,
  featuresForWebPath,
  isFeatureEnabled,
  parseSwitches,
  type FeatureKey,
  type FeatureSnapshot,
} from '@social-network/shared-features';

const STORAGE_KEY = 'eternal:feature-switches';

function readCached(): FeatureSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return normalizeSnapshot(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

const cachedSnapshot = readCached();

export function normalizeSnapshot(input: unknown): FeatureSnapshot {
  if (!input || typeof input !== 'object') return DEFAULT_FEATURE_SNAPSHOT;
  const value = input as { version?: unknown; switches?: unknown; messages?: unknown };
  const messages: FeatureSnapshot['messages'] = {};
  const switches = parseSwitches(value.switches);
  if (value.messages && typeof value.messages === 'object') {
    for (const [key, message] of Object.entries(value.messages as Record<string, unknown>)) {
      if (key in switches && typeof message === 'string') {
        messages[key as FeatureKey] = message.slice(0, 500);
      }
    }
  }
  return {
    version: typeof value.version === 'string' ? value.version : '',
    switches,
    messages,
  };
}

interface FeatureSwitchesState {
  snapshot: FeatureSnapshot;
  ready: boolean;
  setSnapshot: (snapshot: FeatureSnapshot) => void;
  markReady: () => void;
  markDisabled: (feature: FeatureKey, message: string | null) => void;
}

export const useFeatureSwitchesStore = create<FeatureSwitchesState>((set) => ({
  snapshot: cachedSnapshot ?? DEFAULT_FEATURE_SNAPSHOT,
  ready: cachedSnapshot !== null,
  markReady: () => set({ ready: true }),
  setSnapshot: (snapshot) => {
    set({ snapshot, ready: true });
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      return;
    }
  },
  markDisabled: (feature, message) =>
    set((state) => ({
      snapshot: {
        version: state.snapshot.version,
        switches: { ...state.snapshot.switches, [feature]: false },
        messages: message
          ? { ...state.snapshot.messages, [feature]: message }
          : state.snapshot.messages,
      },
    })),
}));

export function isFeatureOn(feature: FeatureKey): boolean {
  return isFeatureEnabled(useFeatureSwitchesStore.getState().snapshot.switches, feature);
}

export function blockedFeatureForApi(url: string): FeatureKey | null {
  return blockedApiFeature(useFeatureSwitchesStore.getState().snapshot.switches, url);
}

export function useFeatureEnabled(feature: FeatureKey): boolean {
  return useFeatureSwitchesStore((state) => isFeatureEnabled(state.snapshot.switches, feature));
}

export function useBlockedWebFeature(pathname: string): FeatureKey | null {
  return useFeatureSwitchesStore((state) => blockedWebFeature(state.snapshot.switches, pathname));
}

export function useFeatureGatePending(pathname: string): boolean {
  return useFeatureSwitchesStore(
    (state) => !state.ready && featuresForWebPath(pathname).length > 0,
  );
}

export function useFeatureMessage(feature: FeatureKey | null): string | null {
  return useFeatureSwitchesStore((state) =>
    feature ? (state.snapshot.messages[feature] ?? null) : null,
  );
}

export function useVisibleNavItems<T extends { to: string }>(items: readonly T[]): T[] {
  const switches = useFeatureSwitchesStore((state) => state.snapshot.switches);
  return useMemo(
    () => items.filter((item) => blockedWebFeature(switches, item.to) === null),
    [items, switches],
  );
}
