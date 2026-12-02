import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  bffBootstrapResponseSchema,
  bffProfileResponseSchema,
  type BffBootstrapResponseDto,
  type BffProfileResponseDto,
} from '@social-network/shared-contracts';
import { apiClient } from './httpClient';
import { queryKeys } from './queryKeys';

export async function fetchBffBootstrap(signal?: AbortSignal): Promise<BffBootstrapResponseDto> {
  const { data } = await apiClient.get<unknown>('/bff/bootstrap', signal ? { signal } : undefined);
  return bffBootstrapResponseSchema.parse(data);
}

export async function fetchBffProfile(
  username: string,
  postsLimit = 12,
  signal?: AbortSignal,
): Promise<BffProfileResponseDto> {
  const { data } = await apiClient.get<unknown>(`/bff/profile/${encodeURIComponent(username)}`, {
    params: { postsLimit },
    ...(signal ? { signal } : {}),
  });
  return bffProfileResponseSchema.parse(data);
}

export function hydrateBootstrapCache(
  queryClient: QueryClient,
  payload: BffBootstrapResponseDto,
): void {
  queryClient.setQueryData(queryKeys.featureFlags.all, { flags: payload.featureFlags });

  if (payload.user) {
    queryClient.setQueryData(queryKeys.user.current(payload.user.id), payload.user);
    queryClient.setQueryData(queryKeys.user.byUsername(payload.user.username), payload.user);
    queryClient.setQueryData(queryKeys.notifications.unreadCount, payload.unreadNotifications);
  }
}

export function hydrateProfileCache(
  queryClient: QueryClient,
  username: string,
  payload: BffProfileResponseDto,
): void {
  queryClient.setQueryData(queryKeys.user.byUsername(username), payload.profile);
  queryClient.setQueryData(queryKeys.user.byUsername(payload.profile.username), payload.profile);

  if (payload.showcase) {
    queryClient.setQueryData(
      queryKeys.profile.showcase(payload.profile.username),
      payload.showcase,
    );
  }

  queryClient.setQueryData(queryKeys.stories.user(payload.profile.id), payload.stories);
  queryClient.setQueryData(queryKeys.feed.userPosts(payload.profile.id), {
    pages: [payload.posts],
    pageParams: [undefined],
  });
}

export function useBffBootstrap(userId: string | null, enabled = true) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: queryKeys.bff.bootstrap(userId),
    queryFn: async ({ signal }) => {
      const payload = await fetchBffBootstrap(signal);
      hydrateBootstrapCache(queryClient, payload);
      return payload;
    },
    enabled,
    staleTime: 30_000,
  });
}

export function useBffProfile(username: string | undefined, postsLimit = 12, enabled = true) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: queryKeys.bff.profile(username ?? ''),
    queryFn: async ({ signal }) => {
      const payload = await fetchBffProfile(username!, postsLimit, signal);
      hydrateProfileCache(queryClient, username!, payload);
      return payload;
    },
    enabled: Boolean(enabled && username),
    staleTime: 30_000,
  });
}
