'use client';

import React, { useEffect } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { ChartSpec } from '../school-chart-specs';
import { ChartExpandContext } from './ChartCard';

interface ChartFullscreenModalProps {
  charts: ChartSpec[];
  activeId: string | null;
  scopeLabel: string;
  onSelectChart: (id: string) => void;
  onClose: () => void;
}

/** Popup phóng to toàn màn hình cho từng biểu đồ — hỗ trợ phím tắt Esc / ← / → và hiển thị đủ 100% số dòng. */
export function ChartFullscreenModal({
  charts,
  activeId,
  scopeLabel,
  onSelectChart,
  onClose
}: ChartFullscreenModalProps) {
  const idx = activeId ? charts.findIndex((c) => c.id === activeId) : -1;
  const chart = idx >= 0 ? charts[idx] : null;
  const hasPrev = idx > 0;
  const hasNext = idx >= 0 && idx < charts.length - 1;

  useEffect(() => {
    if (!chart) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
      if (e.key === 'Escape') onClose();
      else if (!inField && e.key === 'ArrowLeft' && hasPrev) onSelectChart(charts[idx - 1].id);
      else if (!inField && e.key === 'ArrowRight' && hasNext) onSelectChart(charts[idx + 1].id);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chart, idx, charts, hasPrev, hasNext, onSelectChart, onClose]);

  if (!chart) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={chart.title}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
      className="fixed inset-0 z-[100] bg-[#002b49]/55 backdrop-blur-[2px] p-2 sm:p-5 flex items-center justify-center"
    >
      <div className="w-full max-w-[1280px] max-h-[94dvh] bg-white rounded-[16px] border border-[#cbd5e1] shadow-2xl flex flex-col overflow-hidden">
        <header className="px-3.5 sm:px-6 py-3 sm:py-3.5 border-b border-[#e2e8f0] bg-[#f8fbff] flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="text-[11.5px] font-semibold text-[#476885] truncate">{scopeLabel}</div>
            <div className="flex flex-wrap items-baseline gap-2">
              <h2 className="text-[14.5px] sm:text-[17.5px] font-bold text-[#0072BC] leading-snug">{chart.title}</h2>
              {chart.meta && (
                <span className="px-2 py-0.5 rounded-full bg-[#eef5ff] border border-[#cfe2fc] text-[11px] sm:text-[11.5px] font-semibold text-[#004776] tabular-nums">
                  {chart.meta}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            {charts.length > 1 && (
              <div className="inline-flex items-center gap-1 mr-0.5 sm:mr-1">
                <button
                  type="button"
                  disabled={!hasPrev}
                  onClick={() => hasPrev && onSelectChart(charts[idx - 1].id)}
                  aria-label="Biểu đồ trước"
                  title="Biểu đồ trước (←)"
                  className="h-8 px-2 sm:px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" /><span className="hidden sm:inline">Trước</span>
                </button>
                <span className="px-1 text-xs font-semibold text-[#476885] tabular-nums">
                  {idx + 1}/{charts.length}
                </span>
                <button
                  type="button"
                  disabled={!hasNext}
                  onClick={() => hasNext && onSelectChart(charts[idx + 1].id)}
                  aria-label="Biểu đồ tiếp theo"
                  title="Biểu đồ tiếp theo (→)"
                  className="h-8 px-2 sm:px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] inline-flex items-center gap-1 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <span className="hidden sm:inline">Tiếp</span><ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng biểu đồ toàn màn hình"
              title="Đóng (Esc)"
              className="h-8 px-2.5 sm:px-3 rounded-[8px] bg-[#004776] hover:bg-[#00365a] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Đóng
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-6">
          <ChartExpandContext.Provider value={true}>
            {chart.node}
          </ChartExpandContext.Provider>
        </div>

        {chart.legend && chart.legend.length > 0 && (
          <footer className="px-3.5 sm:px-6 py-2.5 border-t border-[#e2e8f0] bg-[#f8fafc] flex flex-wrap items-center justify-between gap-2 text-xs text-[#20446c]">
            <ul className="flex flex-wrap gap-x-3 sm:gap-x-4 gap-y-1.5">
              {chart.legend.map((l) => (
                <li key={l.label} className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[3px] shrink-0" style={{ background: l.color }} />
                  <span>{l.label}</span>
                  {l.value !== undefined && <strong className="text-[#004776] tabular-nums">{l.value}</strong>}
                </li>
              ))}
            </ul>
            <span className="hidden sm:inline text-[11px] text-[#476885]">Phím tắt: ← / → chuyển biểu đồ · Esc đóng</span>
          </footer>
        )}
      </div>
    </div>
  );
}
