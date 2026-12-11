import { useId } from 'react';

/** Eternal symbol from the brand kit: white tile with a black E (dark theme). */
export function LogoMark({ size = 32 }: { size?: number; animated?: boolean }) {
  const id = useId();
  return (
    <svg width={size} height={size} viewBox="12 12 56 56" aria-hidden="true" fill="none">
      <defs>
        <linearGradient
          id={`${id}-w`}
          x1="12"
          y1="12"
          x2="68"
          y2="68"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#e2e8f0" />
        </linearGradient>
      </defs>
      <rect width="56" height="56" x="12" y="12" rx="18" fill={`url(#${id}-w)`} />
      <text
        x="40"
        y="50"
        fontFamily="system-ui, -apple-system, sans-serif"
        fontSize="34"
        fontWeight="900"
        textAnchor="middle"
        fill="#07050f"
      >
        E
      </text>
    </svg>
  );
}

/** Full brand logo: symbol plus the black-weight "Eternal" wordmark. */
export function Wordmark({ subtitle = 'Admin' }: { subtitle?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={28} />
      <span className="text-[17px] font-black tracking-[-0.03em] text-white">Eternal</span>
      {subtitle && <span className="text-[13px] font-medium text-faint">{subtitle}</span>}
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
