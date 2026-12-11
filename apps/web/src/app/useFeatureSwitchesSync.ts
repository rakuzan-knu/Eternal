import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { featureSwitchesApi } from '@/shared/api/featureSwitchesApi';
import { queryKeys } from '@/shared/api/queryKeys';
import { useFeatureSwitchesStore } from '@/shared/model/useFeatureSwitchesStore';

export function useFeatureSwitchesSync(): void {
  const setSnapshot = useFeatureSwitchesStore((state) => state.setSnapshot);
  const markReady = useFeatureSwitchesStore((state) => state.markReady);
  const { data, isError } = useQuery({
    queryKey: queryKeys.featureFlags.switches,
    queryFn: ({ signal }) => featureSwitchesApi.get(signal),
    staleTime: 15_000,
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });
  useEffect(() => {
    if (isError) {
      markReady();
      return;
    }
    const timer = window.setTimeout(markReady, 2500);
    return () => window.clearTimeout(timer);
  }, [isError, markReady]);
  useEffect(() => {
    if (data) setSnapshot(data);
  }, [data, setSnapshot]);
}
