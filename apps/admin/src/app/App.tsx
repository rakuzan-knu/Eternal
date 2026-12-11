import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Permission } from '@social-network/shared-permissions';
import { lazy, useEffect, type ReactNode } from 'react';
import { Navigate, RouterProvider, createBrowserRouter } from 'react-router';
import { useAccess } from '@/lib/access';
import { ApiError } from '@/lib/api';
import { restoreSession, signOut } from '@/lib/auth';
import { useSession } from '@/lib/session';
import { StepUpProvider } from '@/lib/stepUp';
import { Button } from '@/ui/Button';
import { ErrorState, Skeleton } from '@/ui/States';
import { Toaster } from '@/ui/Toast';
import { Layout } from './Layout';
import { NAV } from './nav';

const Login = lazy(() => import('@/pages/Login'));
const Overview = lazy(() => import('@/pages/Overview'));
const Features = lazy(() => import('@/pages/Features'));
const Reports = lazy(() => import('@/pages/Reports'));
const Users = lazy(() => import('@/pages/Users'));
const UserDetail = lazy(() => import('@/pages/UserDetail'));
const Restrictions = lazy(() => import('@/pages/Restrictions'));
const Roles = lazy(() => import('@/pages/Roles'));
const Audit = lazy(() => import('@/pages/Audit'));
const Announcements = lazy(() => import('@/pages/Announcements'));
const Security = lazy(() => import('@/pages/Security'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      refetchOnWindowFocus: true,
      retry: (count, error) =>
        count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
    mutations: { retry: false },
  },
});

function Guard({ permission, children }: { permission: Permission; children: ReactNode }) {
  const { can } = useAccess();
  if (can(permission)) return <>{children}</>;
  const first = NAV.find((item) => can(item.permission));
  return first && first.permission !== permission ? (
    <Navigate to={first.to} replace />
  ) : (
    <ErrorState error={new ApiError(403, 'Forbidden', null)} />
  );
}

function NotFound() {
  return (
    <div className="py-16 text-center">
      <p className="text-lg font-semibold">Страница не найдена</p>
      <a href="/" className="mt-2 inline-block text-sm text-muted hover:text-ink">
        На главную панели
      </a>
    </div>
  );
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      { index: true, element: <Guard permission="dashboard.read"><Overview /></Guard> },
      { path: 'features', element: <Guard permission="flags.read"><Features /></Guard> },
      { path: 'reports', element: <Guard permission="report.read"><Reports /></Guard> },
      { path: 'users', element: <Guard permission="user.read"><Users /></Guard> },
      { path: 'users/:id', element: <Guard permission="user.read"><UserDetail /></Guard> },
      { path: 'restrictions', element: <Guard permission="user.read"><Restrictions /></Guard> },
      { path: 'roles', element: <Guard permission="roles.read"><Roles /></Guard> },
      { path: 'audit', element: <Guard permission="audit.read"><Audit /></Guard> },
      { path: 'announcements', element: <Guard permission="announcement.write"><Announcements /></Guard> },
      { path: 'security', element: <Security /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

function Splash() {
  return (
    <div role="status" aria-label="Загрузка" className="grid min-h-dvh place-items-center">
      <Skeleton className="h-5 w-5 rounded-md" />
    </div>
  );
}

function NoAccess() {
  const { user } = useSession();
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="max-w-sm text-center">
        <h1 className="text-lg font-semibold">Нет доступа к панели</h1>
        <p className="mt-2 text-sm text-muted">
          Аккаунт @{user?.username} не входит в команду модерации. Если это ошибка, попросите администратора выдать роль.
        </p>
        <Button className="mt-5" onClick={() => void signOut()}>
          Выйти
        </Button>
      </div>
    </main>
  );
}

function Gate() {
  const { status } = useSession();
  const access = useAccess();

  useEffect(() => {
    void restoreSession();
  }, []);

  useEffect(() => {
    if (status !== 'signed-in') queryClient.clear();
  }, [status]);

  if (status === 'loading') return <Splash />;
  if (status === 'signed-out') return <Login />;
  if (access.isPending) return <Splash />;
  if (access.isError)
    return (
      <main className="mx-auto max-w-md px-4 py-24">
        <ErrorState error={access.error} onRetry={() => void access.refetch()} />
      </main>
    );
  if (!access.can('moderation.panel')) return <NoAccess />;
  return (
    <StepUpProvider>
      <RouterProvider router={router} />
    </StepUpProvider>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Gate />
      <Toaster />
    </QueryClientProvider>
  );
}
