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
  variant?: 'card' | 'cell';
  className?: string;
  highlighted?: boolean;
  onExpand?: () => void;
  children: React.ReactNode;
}

const fmt = new Intl.NumberFormat('vi-VN');
export const formatNumber = (n: number): string => fmt.format(Math.round(n * 100) / 100);

const INTERACTIVE_SELECTOR = 'button, a, select, input, textarea, label, [role="button"], [role="tab"], [data-no-expand], th, td';

/** Khung biểu đồ hỗ trợ 2 chế độ: 'cell' (ô phẳng liền mạch không viền hộp lặp) và 'card' (thẻ độc lập). */
export function ChartCard({
  id,
  title,
  meta,
  legend,
  variant = 'card',
  className = '',
  highlighted = false,
  onExpand,
  children
}: ChartCardProps) {
  const handleCardClick = (e: React.MouseEvent<HTMLElement>) => {
    if (!onExpand) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest(INTERACTIVE_SELECTOR)) return;
    onExpand();
  };

  const surfaceCls =
    variant === 'cell'
      ? `bg-white p-4 sm:p-5 ${highlighted ? 'bg-[#f2f8ff]' : ''}`
      : `bg-white rounded-[14px] border p-4 ${
          highlighted ? 'border-[#006cee] shadow-[0_0_0_3px_rgba(0,108,238,0.12)]' : 'border-[#e2e8f0]'
        } ${onExpand ? 'hover:border-[#94bde8]' : ''}`;

  return (
    <section
      id={id}
      aria-label={title}
      onClick={handleCardClick}
      className={`group/card flex flex-col gap-3 min-w-0 scroll-mt-24 transition-colors ${
        onExpand ? 'cursor-pointer' : ''
      } ${surfaceCls} ${className}`}
    >
      <header className="flex items-start justify-between gap-2 min-w-0">
        <h3 className="text-[13.5px] font-bold text-[#0072BC] leading-snug">{title}</h3>
        <div className="flex items-center gap-1.5 shrink-0">
          {meta && <span className="text-[11px] font-medium text-[#476885] tabular-nums">{meta}</span>}
          {onExpand && (
            <button
              type="button"
              onClick={onExpand}
              aria-label={`Phóng to biểu đồ: ${title}`}
              title="Phóng to toàn màn hình"
              className="w-6 h-6 rounded-[6px] inline-flex items-center justify-center text-[#94a3b8] group-hover/card:text-[#006cee] hover:bg-[#eef5ff] cursor-pointer transition-colors"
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
              <span className="w-2 h-2 rounded-[2px] shrink-0" style={{ background: l.color }} />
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
    <div className="h-full min-h-[150px] flex items-center justify-center rounded-[10px] bg-[#f8fafc] text-xs text-[#476885]">
      {text}
    </div>
  );
}
