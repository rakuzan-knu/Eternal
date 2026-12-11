import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import type { Permission } from '@social-network/shared-permissions';
import type { MePermissionsView } from '@common/contracts';
import { useAuthStore } from '@/shared/model/useAuthStore';
import { moderationApi } from '../api/moderationApi';

export const MY_PERMISSIONS_KEY = ['moderation', 'me'] as const;

const STAFF_SIGNALS: readonly Permission[] = [
  'post.hide.any',
  'post.delete.any',
  'comment.hide.any',
  'comment.delete.any',
  'reel.hide.any',
  'reel.delete.any',
  'user.ban.temp',
];

export function useMyPermissions() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const query = useQuery<MePermissionsView>({
    queryKey: MY_PERMISSIONS_KEY,
    queryFn: ({ signal }) => moderationApi.myPermissions(signal),
    enabled: isAuthenticated,
    staleTime: 5 * 60_000,
    retry: 1,
  });
  const granted = useMemo(() => new Set(query.data?.permissions ?? []), [query.data]);
  const can = useCallback((permission: Permission) => granted.has(permission), [granted]);
  const isStaff = useMemo(() => STAFF_SIGNALS.some((p) => granted.has(p)), [granted]);
  return {
    data: query.data,
    can,
    isStaff,
    restrictions: query.data?.restrictions ?? [],
  };
}
