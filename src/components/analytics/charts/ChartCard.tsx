'use client';

import React, { createContext, useContext } from 'react';
import { Maximize2 } from 'lucide-react';

export const ChartExpandContext = createContext(false);
export const useChartExpanded = () => useContext(ChartExpandContext);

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
  onExpand?: () => void;
  children: React.ReactNode;
}

const fmt = new Intl.NumberFormat('vi-VN');
export const formatNumber = (n: number): string => fmt.format(Math.round(n * 100) / 100);

const INTERACTIVE_SELECTOR = 'button, a, select, input, textarea, label, [role="tab"], th';

/** Khung phẳng cho 1 biểu đồ: tiêu đề #0072BC, bấm thẻ hoặc nút góc phải để mở popup toàn màn hình. */
export function ChartCard({ id, title, meta, legend, className = '', highlighted = false, onExpand, children }: ChartCardProps) {
  const handleCardClick = (e: React.MouseEvent<HTMLElement>) => {
    if (!onExpand) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_SELECTOR)) return;
    onExpand();
  };

  return (
    <section
      id={id}
      aria-label={title}
      onClick={handleCardClick}
      className={`group/card bg-white rounded-[14px] border p-4 flex flex-col gap-3 min-w-0 scroll-mt-24 transition-all ${
        onExpand ? 'cursor-pointer hover:border-[#94bde8] hover:shadow-[0_4px_14px_rgba(0,71,118,0.06)]' : ''
      } ${
        highlighted ? 'border-[#006cee] shadow-[0_0_0_3px_rgba(0,108,238,0.12)]' : 'border-[#e2e8f0]'
      } ${className}`}
    >
      <header className="flex items-start justify-between gap-2 min-w-0">
        <h3 className="text-[13.5px] font-bold text-[#0072BC] leading-snug">{title}</h3>
        <div className="flex items-center gap-1.5 shrink-0">
          {meta && <span className="text-[11px] font-semibold text-[#476885] tabular-nums">{meta}</span>}
          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              aria-label={`Phóng to biểu đồ: ${title}`}
              title="Phóng to toàn màn hình"
              className="w-6 h-6 rounded-[6px] inline-flex items-center justify-center text-[#64748b] hover:text-[#006cee] hover:bg-[#eef5ff] cursor-pointer transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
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
