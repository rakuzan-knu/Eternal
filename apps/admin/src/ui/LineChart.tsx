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
}

export function LineChart({ label, dates, series, height = 220 }: LineChartProps) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = container.current;
    if (!element || dates.length === 0) return;
    const x = dates.map((date) => Math.floor(new Date(`${date}T00:00:00Z`).getTime() / 1000));
    const axis = {
      stroke: '#6b6b78',
      grid: { stroke: '#24242c', width: 1 },
      ticks: { stroke: '#24242c', width: 1 },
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
            width: 1.75,
            points: { show: false },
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
  }, [dates, series, height]);

  return <div ref={container} role="img" aria-label={label} className="w-full" />;
}
