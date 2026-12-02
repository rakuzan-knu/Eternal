import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import {
  bffBootstrapResponseSchema,
  bffProfileResponseSchema,
  type BffBootstrapResponseDto,
  type BffProfileResponseDto,
} from '@social-network/shared-contracts';
import { getMobileApi } from './client';

export const mobileBffQueryKeys = {
  bootstrap: (userId: string | null) => ['bff', 'bootstrap', userId ?? 'anon'] as const,
  profile: (username: string) => ['bff', 'profile', username] as const,
} as const;

export const bffApi = {
  bootstrap: async (signal?: AbortSignal): Promise<BffBootstrapResponseDto> => {
    const { data } = await getMobileApi().get<unknown>(
      '/bff/bootstrap',
      signal ? { signal } : undefined,
    );
    return bffBootstrapResponseSchema.parse(data);
  },
  profile: async (
    username: string,
    postsLimit = 10,
    signal?: AbortSignal,
  ): Promise<BffProfileResponseDto> => {
    const { data } = await getMobileApi().get<unknown>(
      `/bff/profile/${encodeURIComponent(username)}`,
      {
        params: { postsLimit },
        ...(signal ? { signal } : {}),
      },
    );
    return bffProfileResponseSchema.parse(data);
  },
};

export function hydrateMobileBootstrapCache(
  queryClient: QueryClient,
  payload: BffBootstrapResponseDto,
): void {
  queryClient.setQueryData(['feature-flags'], { flags: payload.featureFlags });

  if (payload.user) {
    queryClient.setQueryData(['profile', payload.user.username], payload.user);
    queryClient.setQueryData(['notifications', 'unread'], payload.unreadNotifications);
  }
}

export function hydrateMobileProfileCache(
  queryClient: QueryClient,
  username: string,
  payload: BffProfileResponseDto,
): void {
  queryClient.setQueryData(['profile', username], payload.profile);
  queryClient.setQueryData(['profile', payload.profile.username], payload.profile);
  queryClient.setQueryData(['profile', 'posts', payload.profile.id, 'posts'], {
    pages: [payload.posts],
    pageParams: [undefined],
  });
  queryClient.setQueryData(['stories', 'user', payload.profile.id], payload.stories);

  if (payload.showcase) {
    queryClient.setQueryData(['showcase', payload.profile.username], payload.showcase);
  }
}

export function useMobileBffBootstrap(userId: string | null, enabled = true) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: mobileBffQueryKeys.bootstrap(userId),
    queryFn: async ({ signal }) => {
      const payload = await bffApi.bootstrap(signal);
      hydrateMobileBootstrapCache(queryClient, payload);
      return payload;
    },
    enabled,
    staleTime: 30_000,
  });
}

export function useMobileBffProfile(username: string | undefined, postsLimit = 10, enabled = true) {
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: mobileBffQueryKeys.profile(username ?? ''),
    queryFn: async ({ signal }) => {
      const payload = await bffApi.profile(username!, postsLimit, signal);
      hydrateMobileProfileCache(queryClient, username!, payload);
      return payload;
    },
    enabled: Boolean(enabled && username),
    staleTime: 30_000,
  });
}
