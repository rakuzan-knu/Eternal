import { useEffect, useId, useRef, useState } from 'react';

export type MascotMood = 'idle' | 'watch' | 'shy' | 'happy' | 'sad' | 'sleep' | 'reading' | 'guard';

interface MascotProps {
  mood?: MascotMood;
  size?: number;
  className?: string;
  /** Text read by screen readers; the mascot is decorative by default. */
  label?: string;
}

/**
 * Вечик, the panel's mascot: a small star fox that keeps watch over the
 * platform. Pure SVG, animated with CSS so it respects reduced motion.
 */
export function Mascot({ mood = 'idle', size = 160, className = '', label }: MascotProps) {
  const id = useId();
  const root = useRef<SVGSVGElement>(null);
  const [look, setLook] = useState({ x: 0, y: 0 });
  const follows = mood === 'watch' || mood === 'idle' || mood === 'happy';

  useEffect(() => {
    if (!follows) {
      setLook({ x: 0, y: mood === 'reading' ? 1 : 0 });
      return;
    }
    let frame = 0;
    const onMove = (event: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const box = root.current?.getBoundingClientRect();
        if (!box) return;
        const dx = event.clientX - (box.left + box.width / 2);
        const dy = event.clientY - (box.top + box.height * 0.45);
        const dist = Math.max(1, Math.hypot(dx, dy));
        const reach = Math.min(1, dist / 260);
        setLook({ x: (dx / dist) * reach, y: (dy / dist) * reach });
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('pointermove', onMove);
    };
  }, [follows, mood]);

  const eyesClosed = mood === 'sleep' || mood === 'happy';
  const pupil = { transform: `translate(${look.x * 3.2}px, ${look.y * 2.6}px)` };
  const pawsUp = mood === 'shy';

  return (
    <svg
      ref={root}
      width={size}
      height={size}
      viewBox="0 0 200 200"
      className={`mascot select-none ${className}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <radialGradient id={`${id}-body`} cx="0.35" cy="0.25" r="0.9">
          <stop stopColor="#e9e3ff" />
          <stop offset="0.55" stopColor="#a78bfa" />
          <stop offset="1" stopColor="#5b3fd1" />
        </radialGradient>
        <linearGradient id={`${id}-tail`} x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#a78bfa" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
        <radialGradient id={`${id}-glow`} cx="0.5" cy="0.5" r="0.5">
          <stop stopColor="#8b5cf6" stopOpacity="0.55" />
          <stop offset="1" stopColor="#8b5cf6" stopOpacity="0" />
        </radialGradient>
      </defs>

      <ellipse className="halo" cx="100" cy="108" rx="92" ry="86" fill={`url(#${id}-glow)`} />
      <ellipse cx="100" cy="186" rx="46" ry="6" fill="#000" opacity="0.35" />

      {/* tail */}
      <path
        className="tail"
        d="M136 150c26 4 44-12 42-34-1-12-12-18-18-10 6 12-4 26-26 26Z"
        fill={`url(#${id}-tail)`}
      />
      <path
        d="M170 104l3 6 6 2-6 2-3 6-3-6-6-2 6-2Z"
        fill="#fff"
        opacity="0.9"
        className="logo-spark"
      />

      {/* body */}
      <path
        d="M58 150c0-30 18-48 42-48s42 18 42 48c0 20-18 32-42 32s-42-12-42-32Z"
        fill={`url(#${id}-body)`}
      />
      <ellipse cx="100" cy="156" rx="22" ry="18" fill="#f5f3ff" opacity="0.65" />

      {/* ears */}
      <path className="ear-l" d="M58 62 50 18l34 26Z" fill="#8b5cf6" />
      <path className="ear-l" d="M60 54 56 30l16 14Z" fill="#f0abfc" opacity="0.8" />
      <path className="ear-r" d="M142 62l8-44-34 26Z" fill="#8b5cf6" />
      <path className="ear-r" d="M140 54l4-24-16 14Z" fill="#f0abfc" opacity="0.8" />

      {/* head */}
      <path
        d="M46 78c0-28 24-44 54-44s54 16 54 44c0 30-24 46-54 46S46 108 46 78Z"
        fill={`url(#${id}-body)`}
      />
      <path
        d="M70 96c6 12 18 18 30 18s24-6 30-18c-8 4-18 6-30 6s-22-2-30-6Z"
        fill="#f5f3ff"
        opacity="0.8"
      />
      {/* forehead star */}
      <path
        d="M100 48l2.2 5.6 5.8 2.2-5.8 2.2L100 64l-2.2-5.8-5.8-2.2 5.8-2.2Z"
        fill="#fff"
        opacity="0.9"
      />

      {/* eyes */}
      {eyesClosed ? (
        <g stroke="#1e1240" strokeWidth="4" strokeLinecap="round" fill="none">
          {mood === 'happy' ? (
            <>
              <path d="M70 80q8-9 16 0" />
              <path d="M114 80q8-9 16 0" />
            </>
          ) : (
            <>
              <path d="M70 82q8 6 16 0" />
              <path d="M114 82q8 6 16 0" />
            </>
          )}
        </g>
      ) : (
        <g>
          <ellipse cx="78" cy="80" rx="10" ry={mood === 'sad' ? 9 : 11} fill="#fff" />
          <ellipse cx="122" cy="80" rx="10" ry={mood === 'sad' ? 9 : 11} fill="#fff" />
          <g className="pupil" style={pupil}>
            <circle cx="78" cy="81" r="6" fill="#1e1240" />
            <circle cx="122" cy="81" r="6" fill="#1e1240" />
            <circle cx="80" cy="78" r="2" fill="#fff" />
            <circle cx="124" cy="78" r="2" fill="#fff" />
          </g>
          <rect className="eye-lid" x="66" y="68" width="24" height="24" rx="12" fill="#a78bfa" />
          <rect className="eye-lid" x="110" y="68" width="24" height="24" rx="12" fill="#a78bfa" />
          {mood === 'sad' && (
            <g stroke="#1e1240" strokeWidth="3" strokeLinecap="round">
              <path d="M68 66l16 4" />
              <path d="M132 66l-16 4" />
            </g>
          )}
        </g>
      )}

      {/* cheeks, nose, mouth */}
      <ellipse cx="64" cy="96" rx="7" ry="4" fill="#f472b6" opacity="0.45" />
      <ellipse cx="136" cy="96" rx="7" ry="4" fill="#f472b6" opacity="0.45" />
      <path d="M96 92h8l-4 4Z" fill="#1e1240" />
      {mood === 'sad' ? (
        <path
          d="M92 106q8-6 16 0"
          stroke="#1e1240"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      ) : mood === 'happy' ? (
        <path d="M90 100q10 12 20 0Z" fill="#1e1240" />
      ) : (
        <path
          d="M92 100q4 4 8 0 4 4 8 0"
          stroke="#1e1240"
          strokeWidth="2.6"
          fill="none"
          strokeLinecap="round"
        />
      )}

      {/* paws */}
      <g
        className="paw"
        style={{ transform: pawsUp ? 'translate(10px,-82px) rotate(12deg)' : 'none' }}
      >
        <ellipse cx="74" cy="168" rx="13" ry="10" fill="#c4b5fd" />
      </g>
      <g
        className="paw"
        style={{ transform: pawsUp ? 'translate(-10px,-82px) rotate(-12deg)' : 'none' }}
      >
        <ellipse cx="126" cy="168" rx="13" ry="10" fill="#c4b5fd" />
      </g>

      {mood === 'reading' && (
        <g>
          <rect
            x="62"
            y="128"
            width="76"
            height="52"
            rx="6"
            fill="#fef3c7"
            stroke="#d6a74a"
            strokeWidth="2"
          />
          <path
            d="M72 142h56M72 152h48M72 162h52"
            stroke="#a16207"
            strokeWidth="2.4"
            strokeLinecap="round"
            opacity="0.6"
          />
          <circle cx="128" cy="170" r="6" fill="#ef4444" />
        </g>
      )}
      {mood === 'guard' && (
        <g>
          <path
            d="M100 126l30 10v18c0 16-14 26-30 30-16-4-30-14-30-30v-18Z"
            fill="#0e7490"
            stroke="#67e8f9"
            strokeWidth="2.5"
          />
          <path
            d="M88 154l8 8 16-16"
            stroke="#fff"
            strokeWidth="4"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      )}
      {mood === 'sleep' && (
        <g fill="#c4b5fd" fontFamily="Inter, sans-serif" fontWeight="700">
          <text x="150" y="52" fontSize="18" opacity="0.9">
            z
          </text>
          <text x="164" y="36" fontSize="13" opacity="0.6">
            z
          </text>
        </g>
      )}
    </svg>
  );
}
