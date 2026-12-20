'use client';

import React, { useState } from 'react';
import { ChartEmpty, formatNumber, useChartExpanded } from './ChartCard';

export interface DonutSegment {
  label: string;
  value: number;
  color: string;
}

interface DonutChartProps {
  segments: DonutSegment[];
  centerValue?: string;
  centerLabel?: string;
  size?: number;
}

/** Biểu đồ vành khuyên SVG thuần, tự động mở rộng kích thước & hiện trọn vẹn nhãn trong popup toàn màn hình. */
export function DonutChart({ segments, centerValue, centerLabel, size = 180 }: DonutChartProps) {
  const expanded = useChartExpanded();
  const [active, setActive] = useState<number | null>(null);
  const data = segments.filter((s) => s.value > 0);
  const total = data.reduce((s, d) => s + d.value, 0);
  if (total <= 0) return <ChartEmpty />;

  const renderSize = expanded ? 260 : size;
  const r = 70;
  const stroke = 22;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const shown = active !== null ? data[active] : null;

  return (
    <div className={`flex flex-col sm:flex-row items-center ${expanded ? 'gap-8 justify-center py-2' : 'gap-4'}`}>
      <svg viewBox="0 0 180 180" width={renderSize} height={renderSize} className="shrink-0" role="img" aria-label={centerLabel || 'Biểu đồ cơ cấu'}>
        <circle cx="90" cy="90" r={r} fill="none" stroke="#eef2f7" strokeWidth={stroke} />
        {data.map((s, i) => {
          const len = (s.value / total) * c;
          const el = (
            <circle
              key={s.label}
              cx="90" cy="90" r={r} fill="none"
              stroke={s.color}
              strokeWidth={active === i ? stroke + 5 : stroke}
              strokeDasharray={`${Math.max(len - 1.5, 0.5)} ${c}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 90 90)"
              className="cursor-pointer transition-all duration-200"
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
            >
              <title>{`${s.label}: ${formatNumber(s.value)} (${Math.round((s.value / total) * 100)}%)`}</title>
            </circle>
          );
          offset += len;
          return el;
        })}
        <text x="90" y="88" textAnchor="middle" className="fill-[#004776]" style={{ fontSize: 24, fontWeight: 800 }}>
          {shown ? formatNumber(shown.value) : centerValue ?? formatNumber(total)}
        </text>
        <text x="90" y="108" textAnchor="middle" className="fill-[#476885]" style={{ fontSize: 10.5, fontWeight: 600 }}>
          {shown ? `${Math.round((shown.value / total) * 100)}%` : centerLabel || 'Tổng'}
        </text>
      </svg>
      <ul className={`w-full min-w-0 ${expanded ? 'max-w-[540px] space-y-2 text-[13.5px]' : 'space-y-1.5 text-[12px]'}`}>
        {data.map((s, i) => (
          <li
            key={s.label}
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
            className={`flex items-center justify-between gap-3 px-2.5 py-1.5 rounded-md cursor-default ${active === i ? 'bg-[#eef6ff]' : ''}`}
          >
            <span className="inline-flex items-center gap-2 min-w-0 text-[#20446c]">
              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
              <span className={expanded ? 'break-words' : 'truncate'}>{s.label}</span>
            </span>
            <span className="shrink-0 font-bold text-[#004776] tabular-nums">
              {formatNumber(s.value)} <span className="font-medium text-[#476885]">· {Math.round((s.value / total) * 100)}%</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
