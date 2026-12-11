import { useId } from 'react';

/** Eternal mark: an endless loop with a spark at the crossing point. */
export function LogoMark({ size = 32, animated = true }: { size?: number; animated?: boolean }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" fill="none">
      <defs>
        <linearGradient id={`${id}-g`} x1="4" y1="8" x2="44" y2="40" gradientUnits="userSpaceOnUse">
          <stop stopColor="#c4b5fd" />
          <stop offset="0.5" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
        <radialGradient id={`${id}-bg`} cx="0.3" cy="0.2" r="1">
          <stop stopColor="#2a1f4d" />
          <stop offset="1" stopColor="#0d0b18" />
        </radialGradient>
      </defs>
      <rect x="1" y="1" width="46" height="46" rx="13" fill={`url(#${id}-bg)`} />
      <rect x="1.5" y="1.5" width="45" height="45" rx="12.5" stroke="#ffffff1f" />
      <path
        pathLength={120}
        className={animated ? 'logo-loop' : undefined}
        d="M24 24c-3.6-4.6-6.4-7-10-7a7 7 0 1 0 0 14c3.6 0 6.4-2.4 10-7s6.4-7 10-7a7 7 0 1 1 0 14c-3.6 0-6.4-2.4-10-7Z"
        stroke={`url(#${id}-g)`}
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        className={animated ? 'logo-spark' : undefined}
        d="M24 20.6l.9 2.5 2.5.9-2.5.9-.9 2.5-.9-2.5-2.5-.9 2.5-.9Z"
        fill="#fff"
      />
    </svg>
  );
}

export function Wordmark({ subtitle = 'Control' }: { subtitle?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={30} />
      <span className="flex flex-col leading-none">
        <span className="text-[15px] font-semibold tracking-tight text-ink">Eternal</span>
        <span className="mt-0.5 text-[10px] font-medium tracking-[0.18em] text-faint uppercase">
          {subtitle}
        </span>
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
      <div className="grid-lines" />
      {!subtle && <div className="stars" />}
      <div className="grain" />
    </div>
  );
}
