import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { formatNumber } from '@/lib/format';
import { Icon } from './Icon';
import { tr } from '@/i18n';

/** Fixed categorical order, validated for the dark surface. */
export const SERIES = ['#9887ef', '#e76624', '#00a888', '#d28e05'] as const;

/** Animates a number from its previous value to the next one. */
export function useCountUp(target: number, duration = 900): number {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setValue(target);
      from.current = target;
      return;
    }
    const start = performance.now();
    const origin = from.current;
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(origin + (target - origin) * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = target;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, duration]);
  return value;
}

export function CountUp({
  value,
  format = formatNumber,
}: {
  value: number;
  format?: (n: number) => string;
}) {
  const shown = useCountUp(value);
  return <>{format(Math.round(shown))}</>;
}

/** Percent change between two periods; null when the base is zero. */
export function delta(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return ((current - previous) / previous) * 100;
}

export function DeltaBadge({ value, invert = false }: { value: number | null; invert?: boolean }) {
  if (value === null) return <span className="text-xs text-faint">{tr('no baseline')}</span>;
  const up = value > 0.05;
  const down = value < -0.05;
  const good = invert ? down : up;
  const bad = invert ? up : down;
  const word = up ? tr('up') : down ? tr('down') : tr('no change');
  return (
    <span
      className={`text-xs font-medium whitespace-nowrap tabular-nums ${good ? 'text-emerald-400' : bad ? 'text-red-400' : 'text-faint'}`}
      title={tr('{{v0}} vs previous period', { v0: word })}
    >
      <span aria-hidden="true">{up ? '▲ ' : down ? '▼ ' : ''}</span>
      <span className="sr-only">{word} </span>
      {up ? '+' : ''}
      {value.toFixed(Math.abs(value) < 10 ? 1 : 0)}%
    </span>
  );
}

export function Sparkline({
  values,
  color = SERIES[0],
  height = 36,
  label,
}: {
  values: number[];
  color?: string;
  height?: number;
  label?: string;
}) {
  const id = useId();
  const path = useMemo(() => {
    if (values.length < 2) return null;
    const max = Math.max(...values);
    const min = Math.min(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => [
      (i / (values.length - 1)) * 100,
      height - 2 - ((v - min) / span) * (height - 6),
    ]);
    const line = pts
      .map(([x, y], i) => `${i ? 'L' : 'M'}${x!.toFixed(2)},${y!.toFixed(2)}`)
      .join('');
    return { line, area: `${line}L100,${height}L0,${height}Z`, last: pts[pts.length - 1]! };
  }, [values, height]);
  if (!path) return <div style={{ height }} />;
  return (
    <svg
      viewBox={`0 0 100 ${height}`}
      preserveAspectRatio="none"
      width="100%"
      height={height}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className="overflow-visible"
    >
      <defs>
        <linearGradient id={`${id}-f`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={color} stopOpacity="0.35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={path.area} fill={`url(#${id}-f)`} />
      <path
        d={path.line}
        fill="none"
        stroke={color}
        strokeWidth="2"
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface BarDatum {
  label: string;
  value: number;
  detail?: string;
}

/**
 * Vertical bars with a floating tooltip on hover and focus. Arrow keys move
 * between bars, and the order can switch between time and value.
 */
export function BarChart({
  data,
  color = SERIES[0],
  height = 180,
  format = formatNumber,
  label,
}: {
  data: BarDatum[];
  color?: string;
  height?: number;
  format?: (n: number) => string;
  label: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const [byValue, setByValue] = useState(false);
  const rows = useMemo(
    () => (byValue ? [...data].sort((a, b) => b.value - a.value) : data),
    [data, byValue],
  );
  const max = Math.max(...rows.map((d) => d.value), 1);
  const total = rows.reduce((sum, d) => sum + d.value, 0);
  const gap = rows.length > 60 ? 1 : 2;
  const active = hover !== null ? rows[hover] : null;
  const move = (next: number) => setHover(Math.max(0, Math.min(rows.length - 1, next)));

  return (
    <figure className="relative" aria-label={label}>
      <div className="mb-3 flex items-center justify-between gap-3 text-xs">
        <span className="text-muted tabular-nums">
          {tr('Total')} <span className="font-semibold text-ink">{format(total)}</span>
          <span className="mx-1.5 text-faint">·</span>
          {tr('max {{v0}}', { v0: format(max) })}
        </span>
        <div
          role="group"
          aria-label={tr('Column order')}
          className="flex rounded-lg bg-white/[0.04] p-0.5"
        >
          {[
            { v: false, t: tr('By date') },
            { v: true, t: tr('By value') },
          ].map((o) => (
            <button
              key={o.t}
              type="button"
              aria-pressed={byValue === o.v}
              onClick={() => {
                setByValue(o.v);
                setHover(null);
              }}
              className={`rounded-md px-2 py-0.5 transition-colors ${byValue === o.v ? 'bg-white/10 text-ink' : 'text-faint hover:text-muted'}`}
            >
              {o.t}
            </button>
          ))}
        </div>
      </div>
      <div
        className="relative rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent"
        style={{ height }}
        tabIndex={0}
        role="group"
        aria-roledescription={tr('chart')}
        aria-label={tr('{{v0}}. Left and right arrows switch columns.', { v0: label })}
        onPointerLeave={() => setHover(null)}
        onBlur={() => setHover(null)}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') move((hover ?? -1) + 1);
          else if (event.key === 'ArrowLeft') move((hover ?? rows.length) - 1);
          else if (event.key === 'Home') move(0);
          else if (event.key === 'End') move(rows.length - 1);
          else if (event.key === 'Escape') setHover(null);
          else return;
          event.preventDefault();
        }}
      >
        <div aria-hidden="true" className="absolute inset-0 flex flex-col justify-between">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="border-t border-dashed border-white/[0.05]" />
          ))}
        </div>
        <div className="relative flex h-full items-end" style={{ gap: `${gap}px` }}>
          {rows.map((d, i) => (
            <div
              key={d.label}
              className="flex h-full min-w-0 flex-1 cursor-crosshair items-end"
              onPointerEnter={() => setHover(i)}
            >
              <div
                className="bar-grow w-full rounded-t-[4px] transition-[opacity,filter] duration-150"
                style={{
                  height: `${Math.max(d.value > 0 ? 2 : 0.5, (d.value / max) * 100)}%`,
                  background: color,
                  animationDelay: `${Math.min(i * 10, 400)}ms`,
                  opacity: hover === null || hover === i ? (d.value > 0 ? 0.95 : 0.25) : 0.3,
                  filter: hover === i ? 'brightness(1.25)' : undefined,
                }}
              />
            </div>
          ))}
        </div>
        {active && hover !== null && (
          <div
            role="status"
            className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-xl border border-white/10 bg-[#15151f]/95 px-3 py-2 text-xs whitespace-nowrap shadow-xl backdrop-blur"
            style={{
              left: `clamp(60px, ${((hover + 0.5) / rows.length) * 100}%, calc(100% - 60px))`,
            }}
          >
            <p className="text-faint">{active.label}</p>
            <p className="mt-0.5 text-sm font-semibold text-ink tabular-nums">
              {format(active.value)}
            </p>
            {active.detail && <p className="text-muted">{active.detail}</p>}
            {total > 0 && (
              <p className="text-faint tabular-nums">
                {tr('{{v0}}% of total', { v0: ((active.value / total) * 100).toFixed(1) })}
              </p>
            )}
          </div>
        )}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-faint tabular-nums">
        <span>{byValue ? tr('more') : rows[0]?.label}</span>
        <span>{byValue ? tr('less') : rows[rows.length - 1]?.label}</span>
      </div>
    </figure>
  );
}

export interface DonutSlice {
  label: string;
  value: number;
  color: string;
}

export function Donut({
  slices,
  center,
  format = formatNumber,
  label,
}: {
  slices: DonutSlice[];
  center: ReactNode;
  format?: (n: number) => string;
  label: string;
}) {
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const r = 42;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative h-40 w-40 shrink-0">
        <svg
          viewBox="0 0 100 100"
          className="h-full w-full -rotate-90"
          role="img"
          aria-label={label}
        >
          <circle cx="50" cy="50" r={r} fill="none" stroke="#ffffff0d" strokeWidth="10" />
          {total > 0 &&
            slices.map((s) => {
              const len = (s.value / total) * c;
              const dash = Math.max(0, len - 1.5);
              const el = (
                <circle
                  key={s.label}
                  cx="50"
                  cy="50"
                  r={r}
                  fill="none"
                  stroke={s.color}
                  strokeWidth="10"
                  strokeDasharray={`${dash} ${c - dash}`}
                  strokeDashoffset={-offset}
                  strokeLinecap="butt"
                  className="transition-all duration-700"
                />
              );
              offset += len;
              return el;
            })}
        </svg>
        <div className="absolute inset-0 grid place-items-center text-center">{center}</div>
      </div>
      <ul className="flex min-w-40 flex-1 flex-col gap-2.5">
        {slices.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 text-muted">
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
              {s.label}
            </span>
            <span className="text-ink tabular-nums">
              {format(s.value)}
              <span className="ml-2 text-xs text-faint">
                {total ? Math.round((s.value / total) * 100) : 0}%
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Headline number tile with delta and an optional sparkline. */
export function StatCard({
  label,
  value,
  previous,
  icon: _icon,
  trend,
  hint,
  format,
  invert,
  color = SERIES[0],
}: {
  label: string;
  value: number;
  previous?: number;
  icon?: Parameters<typeof Icon>[0]['name'];
  trend?: number[];
  hint?: ReactNode;
  format?: (n: number) => string;
  invert?: boolean;
  color?: string;
}) {
  return (
    <div className="card flex flex-col gap-2 overflow-hidden p-5">
      <span className="text-[13px] text-muted">{label}</span>
      <span className="flex items-baseline gap-2.5">
        <span className="text-[30px] leading-none font-semibold tracking-[-0.03em] text-ink tabular-nums">
          <CountUp value={value} format={format} />
        </span>
        {previous !== undefined && <DeltaBadge value={delta(value, previous)} invert={invert} />}
      </span>
      {hint && <span className="text-xs text-faint">{hint}</span>}
      {trend && trend.length > 1 && (
        <div className="-mx-4 -mb-4 mt-1">
          <Sparkline values={trend} color={color} height={40} />
        </div>
      )}
    </div>
  );
}
