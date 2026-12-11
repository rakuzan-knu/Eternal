import { useId } from 'react';

/** Eternal app icon: the gradient tile with the E, same as the main site. */
export function LogoMark({ size = 32 }: { size?: number; animated?: boolean }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id={`${id}-g`} x1="4" y1="4" x2="116" y2="116" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6366f1" />
          <stop offset="50%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
      </defs>
      <rect width="112" height="112" x="4" y="4" rx="34" fill={`url(#${id}-g)`} />
      <text x="60" y="86" fontFamily="system-ui, -apple-system, sans-serif" fontSize="76" fontWeight="900" textAnchor="middle" fill="#fff">
        E
      </text>
    </svg>
  );
}

export function Wordmark({ subtitle = 'Admin' }: { subtitle?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={28} />
      <span className="text-[15px] font-semibold tracking-tight text-ink">
        Eternal {subtitle && <span className="font-normal text-faint">{subtitle}</span>}
      </span>
    </span>
  );
}

/** Animated background used behind the whole app. */
export function Backdrop({ subtle = false }: { subtle?: boolean }) {
  return (
    <div aria-hidden="true" className={`backdrop ${subtle ? 'subtle' : ''}`}>
      <div className="blob blob-a" />
      <div className="blob blob-b" />
      <div className="blob blob-c" />
      {!subtle && <div className="grid-lines" />}
      <div className="grain" />
    </div>
  );
}
