import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import type { MePermissionsView } from '@social-network/shared-contracts';
import type { Permission } from '@social-network/shared-permissions';
import { api } from './api';
import { useSession } from './session';

export const ME_KEY = ['me', 'permissions'] as const;

export function useAccess() {
  const { status } = useSession();
  const query = useQuery({
    queryKey: ME_KEY,
    queryFn: ({ signal }) => api.get<MePermissionsView>('/me/permissions', undefined, signal),
    enabled: status === 'signed-in',
    staleTime: 60_000,
  });
  const granted = useMemo(() => new Set<Permission>(query.data?.permissions ?? []), [query.data]);
  const can = useCallback((permission: Permission) => granted.has(permission), [granted]);
  const canAny = useCallback(
    (permissions: readonly Permission[]) =>
      permissions.some((permission) => granted.has(permission)),
    [granted],
  );
  return { ...query, me: query.data, can, canAny };
}
