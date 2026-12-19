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

const TONE: Record<KpiTile['tone'], { wash: string; icon: string; bar: string }> = {
  blue: { wash: 'from-[#eef6ff] via-[#f5f9ff] to-white', icon: 'text-[#006cee]', bar: '#006cee' },
  green: { wash: 'from-[#e8fbf2] via-[#f3fcf8] to-white', icon: 'text-[#008f5d]', bar: '#00b87a' },
  amber: { wash: 'from-[#fff6e5] via-[#fffaf0] to-white', icon: 'text-[#8f4f00]', bar: '#f99c00' },
  red: { wash: 'from-[#fef2f2] via-[#fff7f7] to-white', icon: 'text-[#b42318]', bar: '#ED1C24' },
  violet: { wash: 'from-[#f3efff]/90 via-[#f9f7ff] to-white', icon: 'text-[#6d4bd8]', bar: '#6d4bd8' },
  navy: { wash: 'from-[#eaf2fb] via-[#f4f8fd] to-white', icon: 'text-[#004776]', bar: '#004776' }
};

const ICONS = { unit: Building2, vtvl: Briefcase, staff: Users, need: Target, gap: Scale, ticket: ClipboardCheck };

export function AnalyticsKpiStrip({ tiles, loading }: { tiles: KpiTile[]; loading?: boolean }) {
  return (
    <div className="bg-white rounded-[14px] border border-[#e2e8f0] overflow-hidden grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 divide-x divide-y xl:divide-y-0 divide-[#e2e8f0]" aria-busy={loading}>
      {tiles.map((t) => {
        const Icon = ICONS[t.icon];
        const tone = TONE[t.tone];
        const Tag = t.onClick ? 'button' : 'div';
        return (
          <Tag
            key={t.key}
            {...(t.onClick ? { type: 'button' as const, onClick: t.onClick } : {})}
            className={`p-3.5 sm:p-4 bg-gradient-to-br ${tone.wash} min-w-0 text-left transition-shadow ${
              t.onClick ? 'cursor-pointer hover:brightness-[0.985]' : ''
            } ${t.active ? 'ring-2 ring-inset ring-[#006cee]' : ''}`}
          >
            <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[#476885]">
              <Icon className={`w-3.5 h-3.5 shrink-0 ${tone.icon}`} />
              <span className="truncate">{t.label}</span>
            </div>
            {loading ? (
              <div className="mt-2 h-7 w-20 rounded-md bg-[#e9f0f8] animate-pulse" />
            ) : (
              <div className="mt-1 text-[22px] sm:text-[24px] font-extrabold tracking-tight text-[#004776] tabular-nums leading-tight truncate">{t.value}</div>
            )}
            {t.sub && !loading && <div className="text-[11px] text-[#20446c] truncate">{t.sub}</div>}
            {typeof t.progress === 'number' && !loading && (
              <div className="mt-2 h-1.5 rounded-full bg-[#e2e8f0] overflow-hidden">
                <div className="h-full rounded-full transition-all duration-700" style={{ width: `${Math.min(Math.max(t.progress, 0), 100)}%`, background: tone.bar }} />
              </div>
            )}
          </Tag>
        );
      })}
    </div>
  );
}

export const kpiNum = (n: number) => formatNumber(n);
