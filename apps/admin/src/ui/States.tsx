import type { ReactNode } from 'react';
import { ApiError } from '@/lib/api';
import { Button } from './Button';
import { Mascot, type MascotMood } from './Mascot';
import { tr } from '@/i18n';

export function errorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return tr("You don't have permission for this action.");
    if (error.status === 404) return tr('Not found.');
    if (error.status === 429) return tr('Too many requests. Please wait a moment.');
    if (error.status >= 500) return tr("The server didn't respond. Please try again.");
    return error.message;
  }
  if (error instanceof TypeError) return tr('No connection to the server.');
  return tr('Something went wrong.');
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex animate-fade-up items-center justify-between gap-4 rounded-2xl border border-red-500/25 bg-gradient-to-r from-red-500/10 to-transparent px-4 py-3 text-sm"
    >
      <span className="flex items-center gap-3 text-red-200">
        <Mascot mood="sad" size={44} />
        {errorText(error)}
      </span>
      {onRetry && (
        <Button size="sm" onClick={onRetry}>
          {tr('Retry')}
        </Button>
      )}
    </div>
  );
}

export function EmptyState({
  title,
  children,
  mood = 'sleep',
  action,
}: {
  title: string;
  children?: ReactNode;
  mood?: MascotMood;
  action?: ReactNode;
}) {
  return (
    <div className="flex animate-fade-up flex-col items-center gap-1 rounded-2xl border border-dashed border-line-strong/60 bg-white/[0.015] px-6 py-10 text-center">
      <Mascot mood={mood} size={110} />
      <p className="mt-2 font-medium text-ink">{title}</p>
      {children && <p className="max-w-sm text-sm text-muted">{children}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden="true" className={`shimmer rounded-xl ${className}`} />;
}

export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div role="status" aria-label={tr('Loading')} className="flex flex-col gap-2">
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-10" />
      ))}
    </div>
  );
}
