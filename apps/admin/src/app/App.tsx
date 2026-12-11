import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Permission } from '@social-network/shared-permissions';
import { lazy, useEffect, type ReactNode } from 'react';
import { Link, Navigate, RouterProvider, createBrowserRouter } from 'react-router';
import { useAccess } from '@/lib/access';
import { ApiError } from '@/lib/api';
import { restoreSession, signOut } from '@/lib/auth';
import { useSession } from '@/lib/session';
import { StepUpProvider } from '@/lib/stepUp';
import { Backdrop, LogoMark } from '@/ui/Brand';
import { Button } from '@/ui/Button';
import { Mascot } from '@/ui/Mascot';
import { ErrorState } from '@/ui/States';
import { Toaster } from '@/ui/Toast';
import { Layout } from './Layout';
import { NAV } from './nav';
import { tr } from '@/i18n';

const Login = lazy(() => import('@/pages/Login'));
const Overview = lazy(() => import('@/pages/Overview'));
const Business = lazy(() => import('@/pages/Business'));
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
  const first = NAV.find((item) => can(item.permission) || !!item.anyOf?.some(can));
  return first && first.permission !== permission ? (
    <Navigate to={first.to} replace />
  ) : (
    <ErrorState error={new ApiError(403, 'Forbidden', null)} />
  );
}

function NotFound() {
  return (
    <div className="flex animate-fade-up flex-col items-center py-16 text-center">
      <Mascot mood="sad" size={150} />
      <p className="mt-4 text-6xl font-semibold tracking-tight text-ink">404</p>
      <p className="mt-2 text-lg font-semibold">
        {tr("Vechik searched everywhere, but this page isn't here")}
      </p>
      <p className="mt-1 text-sm text-muted">
        {tr('The link may be outdated or the section has moved.')}
      </p>
      <Link to="/" className="mt-6">
        <Button variant="primary">{tr('Back to dashboard')}</Button>
      </Link>
    </div>
  );
}

const router = createBrowserRouter([
  {
    element: <Layout />,
    children: [
      {
        index: true,
        element: (
          <Guard permission="dashboard.read">
            <Overview />
          </Guard>
        ),
      },
      {
        path: 'business',
        element: (
          <Guard permission="business.read">
            <Business />
          </Guard>
        ),
      },
      {
        path: 'features',
        element: (
          <Guard permission="flags.read">
            <Features />
          </Guard>
        ),
      },
      {
        path: 'reports',
        element: (
          <Guard permission="report.read">
            <Reports />
          </Guard>
        ),
      },
      {
        path: 'users',
        element: (
          <Guard permission="user.read">
            <Users />
          </Guard>
        ),
      },
      {
        path: 'users/:id',
        element: (
          <Guard permission="user.read">
            <UserDetail />
          </Guard>
        ),
      },
      {
        path: 'restrictions',
        element: (
          <Guard permission="user.read">
            <Restrictions />
          </Guard>
        ),
      },
      {
        path: 'roles',
        element: (
          <Guard permission="roles.read">
            <Roles />
          </Guard>
        ),
      },
      {
        path: 'audit',
        element: (
          <Guard permission="audit.read">
            <Audit />
          </Guard>
        ),
      },
      {
        path: 'announcements',
        element: (
          <Guard permission="announcement.write">
            <Announcements />
          </Guard>
        ),
      },
      { path: 'security', element: <Security /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

function Splash() {
  return (
    <div
      role="status"
      aria-label={tr('Loading')}
      className="relative grid min-h-dvh place-items-center"
    >
      <Backdrop subtle />
      <div className="relative flex flex-col items-center gap-4">
        <LogoMark size={64} />
        <div className="h-1 w-32 overflow-hidden rounded-full bg-white/5">
          <div className="shimmer h-full w-full" />
        </div>
      </div>
    </div>
  );
}

function NoAccess() {
  const { user } = useSession();
  return (
    <main className="relative grid min-h-dvh place-items-center px-4">
      <Backdrop subtle />
      <div className="glass relative max-w-md animate-fade-up rounded-3xl p-8 text-center">
        <div className="flex justify-center">
          <Mascot mood="guard" size={140} />
        </div>
        <h1 className="mt-3 text-xl font-semibold tracking-tight">{tr('Team members only')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          {tr(
            '@{{v0}} is not on the moderation team yet. If this is a mistake, ask an administrator to grant you a role in “Roles”.',
            { v0: user?.username },
          )}
        </p>
        <Button className="mt-6" onClick={() => void signOut()}>
          {tr('Sign out')}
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
  if (
    !access.can('moderation.panel') &&
    !access.can('business.read') &&
    !access.can('security.read')
  )
    return <NoAccess />;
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
