'use client';

import React from 'react';
import { ChartEmpty, formatNumber } from './ChartCard';

export interface HBarRow {
  key: string;
  label: string;
  value: number;
  hint?: string;
}

interface HorizontalBarChartProps {
  rows: HBarRow[];
  color?: string;
  /** Chế độ phân kỳ: âm = đỏ (thiếu), dương = xanh (thừa). */
  diverging?: boolean;
  unit?: string;
  maxRows?: number;
  onSelect?: (key: string) => void;
}

/** Thanh ngang HTML/CSS gọn nhẹ, hỗ trợ chế độ phân kỳ âm/dương và nhấp để lọc. */
export function HorizontalBarChart({ rows, color = '#0072BC', diverging = false, unit = '', maxRows = 12, onSelect }: HorizontalBarChartProps) {
  const data = rows.slice(0, maxRows);
  if (data.length === 0 || data.every((r) => !r.value)) return <ChartEmpty />;
  const maxAbs = Math.max(...data.map((r) => Math.abs(r.value)), 1);

  return (
    <ul className="space-y-1.5">
      {data.map((r) => {
        const pct = (Math.abs(r.value) / maxAbs) * 100;
        const neg = r.value < 0;
        const barColor = diverging ? (neg ? '#ED1C24' : '#00b87a') : color;
        const Tag = onSelect ? 'button' : 'div';
        return (
          <li key={r.key}>
            <Tag
              {...(onSelect ? { type: 'button' as const, onClick: () => onSelect(r.key) } : {})}
              title={r.hint || `${r.label}: ${formatNumber(r.value)}${unit}`}
              className={`w-full grid grid-cols-[minmax(84px,34%)_1fr_auto] items-center gap-2 text-left text-[11.5px] rounded-md px-1.5 py-1 ${onSelect ? 'hover:bg-[#eef6ff] cursor-pointer' : ''}`}
            >
              <span className="truncate font-semibold text-[#20446c]">{r.label}</span>
              {diverging ? (
                <span className="relative h-3.5 grid grid-cols-2">
                  <span className="flex justify-end border-r border-[#cbd5e1]">
                    {neg && <span className="h-full rounded-l-[3px]" style={{ width: `${pct}%`, background: barColor }} />}
                  </span>
                  <span className="flex">
                    {!neg && <span className="h-full rounded-r-[3px]" style={{ width: `${pct}%`, background: barColor }} />}
                  </span>
                </span>
              ) : (
                <span className="h-3.5 rounded-[3px] bg-[#eef2f7] overflow-hidden">
                  <span className="block h-full rounded-[3px] transition-all duration-500" style={{ width: `${pct}%`, background: barColor }} />
                </span>
              )}
              <span className={`tabular-nums font-bold min-w-[44px] text-right ${diverging ? (neg ? 'text-[#b42318]' : 'text-[#13653f]') : 'text-[#004776]'}`}>
                {diverging && r.value > 0 ? '+' : ''}{formatNumber(r.value)}{unit}
              </span>
            </Tag>
          </li>
        );
      })}
      {rows.length > maxRows && (
        <li className="text-[11px] text-[#476885] px-1.5 pt-1">+{rows.length - maxRows} mục khác</li>
      )}
    </ul>
  );
}

export interface StackedRow {
  key: string;
  label: string;
  parts: Array<{ label: string; value: number; color: string }>;
}

/** Thanh ngang xếp chồng (vd. trạng thái phiếu theo đơn vị). */
export function StackedBarList({ rows, maxRows = 12, onSelect }: { rows: StackedRow[]; maxRows?: number; onSelect?: (key: string) => void }) {
  const data = rows.slice(0, maxRows);
  const max = Math.max(...data.map((r) => r.parts.reduce((s, p) => s + p.value, 0)), 0);
  if (data.length === 0 || max === 0) return <ChartEmpty />;

  return (
    <ul className="space-y-1.5">
      {data.map((r) => {
        const total = r.parts.reduce((s, p) => s + p.value, 0);
        return (
          <li key={r.key}>
            <button
              type="button"
              onClick={() => onSelect?.(r.key)}
              className="w-full grid grid-cols-[minmax(84px,34%)_1fr_auto] items-center gap-2 text-left text-[11.5px] rounded-md px-1.5 py-1 hover:bg-[#eef6ff] cursor-pointer"
            >
              <span className="truncate font-semibold text-[#20446c]">{r.label}</span>
              <span className="h-3.5 flex rounded-[3px] overflow-hidden bg-[#eef2f7]" style={{ width: `${Math.max((total / max) * 100, 2)}%` }}>
                {r.parts.filter((p) => p.value > 0).map((p) => (
                  <span key={p.label} className="h-full" style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={`${p.label}: ${formatNumber(p.value)}`} />
                ))}
              </span>
              <span className="tabular-nums font-bold text-[#004776] min-w-[36px] text-right">{formatNumber(total)}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
