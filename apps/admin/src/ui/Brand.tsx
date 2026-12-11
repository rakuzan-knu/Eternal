/** Eternal symbol: the real brand tile (violet to pink gradient, white E). */
export function LogoMark({ size = 32 }: { size?: number; animated?: boolean }) {
  return (
    <img
      src="/logo-mark.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      draggable={false}
      className="shrink-0 select-none"
    />
  );
}

/** Full brand logo: symbol plus the white bold "Eternal" wordmark. */
export function Wordmark({ subtitle }: { subtitle?: string }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={30} />
      <span className="text-[18px] font-bold tracking-[-0.02em] text-white">Eternal</span>
      {subtitle && <span className="sr-only">{subtitle}</span>}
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
