'use client';

import React from 'react';
import { Building2, Briefcase, Users, Target, Scale, ClipboardCheck } from 'lucide-react';
import { formatNumber } from './charts/ChartCard';

export interface KpiTile {
  key: string;
  label: string;
  value: string;
  sub?: string;
  tone: 'blue' | 'green' | 'amber' | 'red' | 'violet' | 'navy';
  icon: 'unit' | 'vtvl' | 'staff' | 'need' | 'gap' | 'ticket';
  progress?: number;
  onClick?: () => void;
  active?: boolean;
}

const ACCENT: Record<KpiTile['tone'], { icon: string; value: string; bar: string }> = {
  blue: { icon: 'text-[#0072BC]', value: 'text-[#004776]', bar: '#0072BC' },
  navy: { icon: 'text-[#004776]', value: 'text-[#004776]', bar: '#004776' },
  violet: { icon: 'text-[#0072BC]', value: 'text-[#004776]', bar: '#0072BC' },
  green: { icon: 'text-[#008f5d]', value: 'text-[#004776]', bar: '#00b87a' },
  amber: { icon: 'text-[#8f4f00]', value: 'text-[#8f4f00]', bar: '#f99c00' },
  red: { icon: 'text-[#b42318]', value: 'text-[#b42318]', bar: '#ED1C24' }
};

const ICONS = { unit: Building2, vtvl: Briefcase, staff: Users, need: Target, gap: Scale, ticket: ClipboardCheck };

/** Dải 6 chỉ số KPI phẳng đồng nhất (không tách màu cầu vồng, phân tách thuần bằng đường kẻ mảnh). */
export function AnalyticsKpiStrip({ tiles, loading }: { tiles: KpiTile[]; loading?: boolean }) {
  return (
    <div
      className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-x divide-y xl:divide-y-0 divide-[#e8eef5] bg-gradient-to-b from-[#f8fbff] to-white"
      aria-busy={loading}
    >
      {tiles.map((t) => {
        const Icon = ICONS[t.icon];
        const acc = ACCENT[t.tone];
        const Tag = t.onClick ? 'button' : 'div';
        return (
          <Tag
            key={t.key}
            {...(t.onClick ? { type: 'button' as const, onClick: t.onClick } : {})}
            className={`px-4 py-3.5 min-w-0 text-left transition-colors ${
              t.onClick ? 'cursor-pointer hover:bg-[#eef6ff]/70' : ''
            } ${t.active ? 'bg-[#eef6ff]' : ''}`}
          >
            <div className="flex items-center justify-between gap-1.5 text-[11.5px] font-medium text-[#476885]">
              <span className="truncate">{t.label}</span>
              <Icon className={`w-3.5 h-3.5 shrink-0 opacity-80 ${acc.icon}`} />
            </div>
            {loading ? (
              <div className="mt-2 h-7 w-20 rounded-md bg-[#e9f0f8] animate-pulse" />
            ) : (
              <div className={`mt-1 text-[22px] sm:text-[24px] font-extrabold tracking-tight tabular-nums leading-tight truncate ${acc.value}`}>
                {t.value}
              </div>
            )}
            {t.sub && !loading && <div className="mt-0.5 text-[11px] text-[#476885] truncate">{t.sub}</div>}
            {typeof t.progress === 'number' && !loading && (
              <div className="mt-2 h-1 rounded-full bg-[#e6edf5] overflow-hidden">
                <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(Math.max(t.progress, 0), 100)}%`, background: acc.bar }} />
              </div>
            )}
          </Tag>
        );
      })}
    </div>
  );
}

export const kpiNum = (n: number) => formatNumber(n);
