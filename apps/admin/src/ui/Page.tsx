import type { ReactNode } from 'react';
import { Icon, type IconName } from './Icon';

export function PageHeader({
  title,
  description,
  actions,
  icon,
  eyebrow,
}: {
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
  icon?: IconName;
  eyebrow?: string;
}) {
  return (
    <header className="flex animate-fade-up flex-wrap items-end justify-between gap-4 pb-6">
      <div className="flex min-w-0 items-start gap-3.5">
        {icon && (
          <span className="mt-0.5 grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-violet-400/25 bg-gradient-to-br from-violet-500/25 to-cyan-400/10 text-violet-200 shadow-[0_10px_30px_-12px_#8b5cf6]">
            <Icon name={icon} size={20} />
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && (
            <p className="mb-1 text-[11px] font-semibold tracking-[0.16em] text-violet-300/80 uppercase">
              {eyebrow}
            </p>
          )}
          <h1 className="text-2xl font-semibold tracking-tight text-ink">{title}</h1>
          {description && <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="no-print flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className = '',
  flush = false,
}: {
  title?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  flush?: boolean;
}) {
  return (
    <section className={`card animate-fade-up ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-line/70 px-5 py-3.5">
          <div className="min-w-0">
            {title && <h2 className="text-[13px] font-semibold text-ink">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-faint">{subtitle}</p>}
          </div>
          {actions}
        </header>
      )}
      <div className={flush ? '' : 'p-5'}>{children}</div>
    </section>
  );
}

export function Toolbar({ children }: { children: ReactNode }) {
  return (
    <div className="card mb-4 flex flex-wrap items-center gap-2 rounded-2xl p-2.5">{children}</div>
  );
}

/** Segmented control used for period pickers and filters. */
export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl border border-line bg-black/30 p-0.5">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`h-7 rounded-[10px] px-3 text-xs font-medium transition-all ${
            value === option.value
              ? 'bg-gradient-to-b from-white/12 to-white/5 text-ink shadow-[inset_0_1px_0_#ffffff1a]'
              : 'text-muted hover:text-ink'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
