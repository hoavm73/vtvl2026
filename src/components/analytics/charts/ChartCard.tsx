'use client';

import React from 'react';

export interface LegendItem {
  label: string;
  color: string;
  value?: string | number;
}

interface ChartCardProps {
  id: string;
  title: string;
  meta?: string;
  legend?: LegendItem[];
  className?: string;
  highlighted?: boolean;
  children: React.ReactNode;
}

const fmt = new Intl.NumberFormat('vi-VN');
export const formatNumber = (n: number): string => fmt.format(Math.round(n * 100) / 100);

/** Khung phẳng cho 1 biểu đồ: tiêu đề #0072BC, chú giải gọn, không mô tả thừa. */
export function ChartCard({ id, title, meta, legend, className = '', highlighted = false, children }: ChartCardProps) {
  return (
    <section
      id={id}
      aria-label={title}
      className={`bg-white rounded-[14px] border p-4 flex flex-col gap-3 min-w-0 scroll-mt-24 transition-shadow ${
        highlighted ? 'border-[#006cee] shadow-[0_0_0_3px_rgba(0,108,238,0.12)]' : 'border-[#e2e8f0]'
      } ${className}`}
    >
      <header className="flex items-start justify-between gap-2 min-w-0">
        <h3 className="text-[13.5px] font-bold text-[#0072BC] leading-snug">{title}</h3>
        {meta && <span className="shrink-0 text-[11px] font-semibold text-[#476885] tabular-nums">{meta}</span>}
      </header>
      <div className="flex-1 min-h-0">{children}</div>
      {legend && legend.length > 0 && (
        <ul className="flex flex-wrap gap-x-3.5 gap-y-1.5 text-[11px] text-[#20446c]">
          {legend.map((l) => (
            <li key={l.label} className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: l.color }} />
              <span>{l.label}</span>
              {l.value !== undefined && <strong className="text-[#004776] tabular-nums">{l.value}</strong>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ChartEmpty({ text = 'Chưa có dữ liệu' }: { text?: string }) {
  return (
    <div className="h-full min-h-[160px] flex items-center justify-center rounded-[10px] bg-[#f8fafc] text-xs text-[#476885]">
      {text}
    </div>
  );
}
