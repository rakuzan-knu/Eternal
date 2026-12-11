import { useEffect, useRef } from 'react';
import uPlot from 'uplot';

export interface ChartSeries {
  label: string;
  color: string;
  values: number[];
}

interface LineChartProps {
  label: string;
  dates: string[];
  series: ChartSeries[];
  height?: number;
  area?: boolean;
}

export function LineChart({ label, dates, series, height = 220, area = true }: LineChartProps) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = container.current;
    if (!element || dates.length === 0) return;
    const x = dates.map((date) => Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 1000));
    const axis = {
      stroke: '#6c6c82',
      grid: { stroke: '#ffffff0d', width: 1, dash: [3, 4] },
      ticks: { show: false },
      font: '11px Inter, system-ui, sans-serif',
    };
    const plot = new uPlot(
      {
        width: element.clientWidth,
        height,
        cursor: { drag: { x: false, y: false } },
        legend: { show: true },
        scales: { x: { time: true } },
        axes: [axis, { ...axis, size: 48 }],
        series: [
          {},
          ...series.map((item) => ({
            label: item.label,
            stroke: item.color,
            width: 2,
            points: { show: false },
            fill: area
              ? (u: uPlot) => {
                  const { top, height: h } = u.bbox;
                  if (!Number.isFinite(top) || !Number.isFinite(h) || h <= 0)
                    return `${item.color}33`;
                  const gradient = u.ctx.createLinearGradient(0, top, 0, top + h);
                  gradient.addColorStop(0, `${item.color}40`);
                  gradient.addColorStop(1, `${item.color}00`);
                  return gradient;
                }
              : undefined,
          })),
        ],
      },
      [x, ...series.map((item) => item.values)],
      element,
    );
    const observer = new ResizeObserver(() => plot.setSize({ width: element.clientWidth, height }));
    observer.observe(element);
    return () => {
      observer.disconnect();
      plot.destroy();
    };
  }, [dates, series, height, area]);

  return <div ref={container} role="img" aria-label={label} className="w-full" />;
}
