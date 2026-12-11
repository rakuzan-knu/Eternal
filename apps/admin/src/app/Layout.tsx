import { useQuery } from '@tanstack/react-query';
import type { StepUpStatusView } from '@social-network/shared-contracts';
import { Suspense } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useAccess } from '@/lib/access';
import { api } from '@/lib/api';
import { signOut } from '@/lib/auth';
import { ROLE_LABEL } from '@/lib/labels';
import { useSession } from '@/lib/session';
import { STEP_UP_KEY } from '@/lib/stepUp';
import { Dot } from '@/ui/Badge';
import { Button } from '@/ui/Button';
import { TableSkeleton } from '@/ui/States';
import { NAV } from './nav';

const GROUPS = ['Работа', 'Управление', 'Аккаунт'] as const;

function StepUpIndicator() {
  const { data } = useQuery({
    queryKey: STEP_UP_KEY,
    queryFn: ({ signal }) => api.get<StepUpStatusView>('/auth/step-up', undefined, signal),
    refetchInterval: 60_000,
  });
  const active = data?.verifiedUntil && Date.parse(data.verifiedUntil) > Date.now();
  if (!active) return null;
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted" title="Опасные действия подтверждены">
      <Dot tone="ok" />
      Подтверждено
    </span>
  );
}

export function Layout() {
  const { user } = useSession();
  const { can, me } = useAccess();
  const visible = NAV.filter((item) => can(item.permission));

  return (
    <div className="grid min-h-dvh grid-cols-1 md:grid-cols-[220px_1fr]">
      <aside className="flex flex-col border-b border-line bg-surface md:sticky md:top-0 md:h-dvh md:border-r md:border-b-0">
        <div className="flex h-14 items-center gap-2 px-4">
          <span aria-hidden="true" className="h-5 w-5 rounded-md bg-accent" />
          <span className="font-semibold tracking-tight">Eternal</span>
          <span className="text-faint">панель</span>
        </div>
        <nav aria-label="Разделы" className="flex gap-4 overflow-x-auto px-2 pb-3 md:flex-1 md:flex-col md:overflow-visible">
          {GROUPS.map((group) => {
            const items = visible.filter((item) => item.group === group);
            if (items.length === 0) return null;
            return (
              <div key={group} className="flex shrink-0 gap-0.5 md:flex-col">
                <p className="hidden px-2 pb-1 text-[11px] font-medium tracking-wide text-faint uppercase md:block">
                  {group}
                </p>
                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    className={({ isActive }) =>
                      `rounded-lg px-2 py-1.5 text-[13px] whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-raised font-medium text-ink'
                          : 'text-muted hover:bg-raised/60 hover:text-ink'
                      }`
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <div className="hidden border-t border-line p-3 md:block">
          <p className="truncate text-[13px] font-medium">{user?.displayName ?? user?.username}</p>
          <p className="truncate text-xs text-faint">{me ? ROLE_LABEL[me.role] : '…'}</p>
          <div className="mt-2 flex items-center justify-between">
            <StepUpIndicator />
            <Button variant="ghost" size="sm" onClick={() => void signOut()}>
              Выйти
            </Button>
          </div>
        </div>
      </aside>
      <main className="min-w-0 px-4 py-6 md:px-8">
        <div className="mx-auto max-w-6xl">
          <Suspense fallback={<TableSkeleton />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
    </div>
  );
}
