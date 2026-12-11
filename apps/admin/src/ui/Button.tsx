import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

const VARIANT: Record<Variant, string> = {
  primary:
    'bg-gradient-to-b from-violet-500 to-violet-700 text-white shadow-[0_8px_24px_-10px_#8b5cf6,inset_0_1px_0_#ffffff33] hover:from-violet-400 hover:to-violet-600 active:translate-y-px',
  secondary:
    'border border-line-strong bg-raised/80 text-ink shadow-[inset_0_1px_0_#ffffff0d] hover:border-faint hover:bg-raised active:translate-y-px',
  ghost: 'text-muted hover:bg-white/5 hover:text-ink',
  danger:
    'bg-gradient-to-b from-red-500 to-red-700 text-white shadow-[0_8px_24px_-12px_#ef4444,inset_0_1px_0_#ffffff33] hover:from-red-400 hover:to-red-600 active:translate-y-px',
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md';
  busy?: boolean;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  busy = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xl font-medium whitespace-nowrap transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-45 ${
        size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-9 px-3.5 text-sm'
      } ${VARIANT[variant]} ${className}`}
      {...rest}
    >
      {busy && (
        <span
          aria-hidden="true"
          className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-r-transparent"
        />
      )}
      {children}
    </button>
  );
}
