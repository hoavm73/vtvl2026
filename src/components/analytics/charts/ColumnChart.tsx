'use client';

import React, { useState } from 'react';
import { ChartEmpty, formatNumber, useChartExpanded } from './ChartCard';

export interface ColumnSeries {
  name: string;
  color: string;
  values: number[];
}

interface ColumnChartProps {
  categories: string[];
  series: ColumnSeries[];
  height?: number;
  /** Vẽ series thứ 2 dạng đường nối (vd. dự báo có thể bố trí). */
  lineSeriesIndex?: number;
}

function niceMax(v: number): number {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

/** Biểu đồ cột nhóm SVG thuần, tự hiển thị nhãn số trực tiếp trên cột khi mở popup toàn màn hình. */
export function ColumnChart({ categories, series, height = 220, lineSeriesIndex }: ColumnChartProps) {
  const expanded = useChartExpanded();
  const [hover, setHover] = useState<number | null>(null);
  const all = series.flatMap((s) => s.values);
  if (categories.length === 0 || all.every((v) => !v)) return <ChartEmpty />;

  const W = expanded ? 860 : 560;
  const H = expanded ? 320 : height;
  const pad = { l: 46, r: 16, t: expanded ? 22 : 14, b: expanded ? 44 : 36 };
  const max = niceMax(Math.max(...all));
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const band = plotW / categories.length;
  const barSeries = series.filter((_, i) => i !== lineSeriesIndex);
  const barW = Math.min(expanded ? 38 : 26, (band * 0.72) / Math.max(barSeries.length, 1));
  const y = (v: number) => pad.t + plotH - (v / max) * plotH;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const lineS = lineSeriesIndex !== undefined ? series[lineSeriesIndex] : null;
  const maxCatLen = expanded ? 24 : 14;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Biểu đồ cột">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#e2e8f0" strokeDasharray={t === 0 ? '' : '3 4'} />
          <text x={pad.l - 6} y={y(t) + 3.5} textAnchor="end" className="fill-[#476885]" style={{ fontSize: expanded ? 11 : 10 }}>{formatNumber(t)}</text>
        </g>
      ))}
      {categories.map((cat, ci) => {
        const cx = pad.l + band * ci + band / 2;
        const groupW = barW * barSeries.length;
        return (
          <g key={cat} onMouseEnter={() => setHover(ci)} onMouseLeave={() => setHover(null)}>
            <rect x={pad.l + band * ci} y={pad.t} width={band} height={plotH} fill={hover === ci ? '#f1f7ff' : 'transparent'} />
            {barSeries.map((s, si) => {
              const v = s.values[ci] || 0;
              const bx = cx - groupW / 2 + si * barW;
              const showLabel = (expanded || hover === ci) && v > 0;
              return (
                <g key={s.name}>
                  <rect x={bx + 1} y={y(v)} width={Math.max(barW - 2, 2)} height={Math.max(pad.t + plotH - y(v), 0)} rx={3} fill={s.color} className="transition-opacity" opacity={hover === null || hover === ci ? 1 : 0.55}>
                    <title>{`${cat} · ${s.name}: ${formatNumber(v)}`}</title>
                  </rect>
                  {showLabel && (
                    <text x={bx + barW / 2} y={y(v) - 5} textAnchor="middle" className="fill-[#004776]" style={{ fontSize: expanded ? 10.5 : 10, fontWeight: 700 }}>{formatNumber(v)}</text>
                  )}
                </g>
              );
            })}
            <text x={cx} y={H - pad.b + 17} textAnchor="middle" className="fill-[#20446c]" style={{ fontSize: expanded ? 11.5 : 10.5, fontWeight: 600 }}>
              {cat.length > maxCatLen ? `${cat.slice(0, maxCatLen - 1)}…` : cat}
              <title>{cat}</title>
            </text>
          </g>
        );
      })}
      {lineS && (
        <g>
          <polyline
            fill="none" stroke={lineS.color} strokeWidth={2.5} strokeLinejoin="round"
            points={lineS.values.map((v, i) => `${pad.l + band * i + band / 2},${y(v || 0)}`).join(' ')}
          />
          {lineS.values.map((v, i) => (
            <circle key={i} cx={pad.l + band * i + band / 2} cy={y(v || 0)} r={hover === i || expanded ? 4.5 : 3.5} fill="#fff" stroke={lineS.color} strokeWidth={2}>
              <title>{`${categories[i]} · ${lineS.name}: ${formatNumber(v || 0)}`}</title>
            </circle>
          ))}
        </g>
      )}
    </svg>
  );
}
