'use client';

import React from 'react';
import { ChartEmpty, formatNumber, useChartExpanded } from './ChartCard';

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

/** Thanh ngang HTML/CSS gọn nhẹ; khi mở popup toàn màn hình sẽ tự bung đủ 100% số dòng không cắt bớt. */
export function HorizontalBarChart({ rows, color = '#0072BC', diverging = false, unit = '', maxRows = 12, onSelect }: HorizontalBarChartProps) {
  const expanded = useChartExpanded();
  const limit = expanded ? rows.length : maxRows;
  const data = rows.slice(0, limit);
  if (data.length === 0 || data.every((r) => !r.value)) return <ChartEmpty />;
  const maxAbs = Math.max(...data.map((r) => Math.abs(r.value)), 1);
  const gridCols = expanded ? 'grid-cols-[minmax(150px,40%)_1fr_auto]' : 'grid-cols-[minmax(84px,34%)_1fr_auto]';

  return (
    <ul className={expanded ? 'space-y-2' : 'space-y-1.5'}>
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
              className={`w-full grid ${gridCols} items-center gap-2.5 text-left ${expanded ? 'text-[13px] py-1.5 px-2' : 'text-[11.5px] py-1 px-1.5'} rounded-md ${onSelect ? 'hover:bg-[#eef6ff] cursor-pointer' : ''}`}
            >
              <span className={`${expanded ? 'break-words' : 'truncate'} font-semibold text-[#20446c]`}>
                {r.label}
                {expanded && r.hint && !r.hint.startsWith(r.label) && (
                  <span className="ml-1.5 font-normal text-[12px] text-[#476885]">· {r.hint}</span>
                )}
              </span>
              {diverging ? (
                <span className={`relative ${expanded ? 'h-4' : 'h-3.5'} grid grid-cols-2`}>
                  <span className="flex justify-end border-r border-[#cbd5e1]">
                    {neg && <span className="h-full rounded-l-[3px]" style={{ width: `${pct}%`, background: barColor }} />}
                  </span>
                  <span className="flex">
                    {!neg && <span className="h-full rounded-r-[3px]" style={{ width: `${pct}%`, background: barColor }} />}
                  </span>
                </span>
              ) : (
                <span className={`${expanded ? 'h-4' : 'h-3.5'} rounded-[3px] bg-[#eef2f7] overflow-hidden`}>
                  <span className="block h-full rounded-[3px] transition-all duration-500" style={{ width: `${pct}%`, background: barColor }} />
                </span>
              )}
              <span className={`tabular-nums font-bold min-w-[50px] text-right ${diverging ? (neg ? 'text-[#b42318]' : 'text-[#13653f]') : 'text-[#004776]'}`}>
                {diverging && r.value > 0 ? '+' : ''}{formatNumber(r.value)}{unit}
              </span>
            </Tag>
          </li>
        );
      })}
      {rows.length > limit && (
        <li className="text-[11px] text-[#476885] px-1.5 pt-1">+{rows.length - limit} mục khác (bấm phóng to biểu đồ để xem hết)</li>
      )}
    </ul>
  );
}

export interface StackedRow {
  key: string;
  label: string;
  parts: Array<{ label: string; value: number; color: string }>;
}

/** Thanh ngang xếp chồng; tự bung đủ 100% số dòng khi mở popup toàn màn hình. */
export function StackedBarList({ rows, maxRows = 12, onSelect }: { rows: StackedRow[]; maxRows?: number; onSelect?: (key: string) => void }) {
  const expanded = useChartExpanded();
  const limit = expanded ? rows.length : maxRows;
  const data = rows.slice(0, limit);
  const max = Math.max(...data.map((r) => r.parts.reduce((s, p) => s + p.value, 0)), 0);
  if (data.length === 0 || max === 0) return <ChartEmpty />;
  const gridCols = expanded ? 'grid-cols-[minmax(150px,40%)_1fr_auto]' : 'grid-cols-[minmax(84px,34%)_1fr_auto]';

  return (
    <ul className={expanded ? 'space-y-2' : 'space-y-1.5'}>
      {data.map((r) => {
        const total = r.parts.reduce((s, p) => s + p.value, 0);
        return (
          <li key={r.key}>
            <button
              type="button"
              onClick={() => onSelect?.(r.key)}
              className={`w-full grid ${gridCols} items-center gap-2.5 text-left ${expanded ? 'text-[13px] py-1.5 px-2' : 'text-[11.5px] py-1 px-1.5'} rounded-md hover:bg-[#eef6ff] cursor-pointer`}
            >
              <span className={`${expanded ? 'break-words' : 'truncate'} font-semibold text-[#20446c]`}>{r.label}</span>
              <span className={`${expanded ? 'h-4' : 'h-3.5'} flex rounded-[3px] overflow-hidden bg-[#eef2f7]`} style={{ width: `${Math.max((total / max) * 100, 2)}%` }}>
                {r.parts.filter((p) => p.value > 0).map((p) => (
                  <span key={p.label} className="h-full" style={{ width: `${(p.value / total) * 100}%`, background: p.color }} title={`${p.label}: ${formatNumber(p.value)}`} />
                ))}
              </span>
              <span className="tabular-nums font-bold text-[#004776] min-w-[40px] text-right">{formatNumber(total)}</span>
            </button>
          </li>
        );
      })}
      {rows.length > limit && (
        <li className="text-[11px] text-[#476885] px-1.5 pt-1">+{rows.length - limit} mục khác (bấm phóng to biểu đồ để xem hết)</li>
      )}
    </ul>
  );
}
