'use client';

import React from 'react';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { REVIEW_STATUS_ORDER, VTVL_GROUP_META } from '@/types/bgh-analytics';
import type { LegendItem } from './charts/ChartCard';
import { DonutChart } from './charts/DonutChart';
import { ColumnChart } from './charts/ColumnChart';
import { HorizontalBarChart, StackedBarList } from './charts/HorizontalBarChart';
import { AnalyticsTotals, GROUP_SHORT_LABEL, PERSONNEL_COLORS, TICKET_PARTS } from './analytics-aggregate';
import type { KpiTile } from './AnalyticsKpiStrip';
import { formatNumber } from './charts/ChartCard';
import { UnitRankingTable } from './UnitRankingTable';

export interface ChartSpec {
  id: string;
  title: string;
  keywords: string;
  zone: 'top' | 'bottom' | 'tickets' | 'sheets';
  span: 'third' | 'half' | 'full';
  meta?: string;
  legend?: LegendItem[];
  node: React.ReactNode;
}

const NEED_COLOR = '#0072BC';
const CUR_COLOR = '#8fb8de';
const AVAIL_COLOR = '#ED1C24';

export function buildSchoolKpis(t: AnalyticsTotals): KpiTile[] {
  const pctSubmitted = t.unitCount ? Math.round((t.submittedUnits / t.unitCount) * 100) : 0;
  const pctTicket = t.tickets.total ? Math.round((t.tickets.approved / t.tickets.total) * 100) : 0;
  return [
    { key: 'sub', label: 'Hồ sơ đã gửi TCNS', value: `${t.submittedUnits}/${t.unitCount}`, sub: `${t.approvedUnits} đơn vị đạt yêu cầu`, tone: 'blue', icon: 'unit', progress: pctSubmitted },
    { key: 'vtvl', label: 'Vị trí việc làm', value: formatNumber(t.vtvlCount), sub: `${t.vtvlByGroup.ql} quản lý · ${t.vtvlByGroup.cm} chuyên môn`, tone: 'navy', icon: 'vtvl' },
    { key: 'staff', label: 'Nhân lực 30/9/2026', value: formatNumber(t.staffCurrent), sub: 'người hiện có (D1)', tone: 'violet', icon: 'staff' },
    { key: 'need', label: 'Nhu cầu nhân lực', value: formatNumber(t.staffNeeded), sub: 'người cần bố trí (C3)', tone: 'blue', icon: 'need' },
    { key: 'gap', label: 'Chênh lệch', value: `${t.gap > 0 ? '+' : ''}${formatNumber(t.gap)}`, sub: t.gap < 0 ? 'thiếu so với nhu cầu' : t.gap > 0 ? 'thừa so với nhu cầu' : 'cân bằng', tone: t.gap < 0 ? 'red' : 'green', icon: 'gap' },
    { key: 'tk', label: 'Phiếu đã duyệt', value: `${formatNumber(t.tickets.approved)}`, sub: `/${formatNumber(t.tickets.total)} phiếu · ${t.tickets.pending} chờ duyệt`, tone: 'green', icon: 'ticket', progress: pctTicket }
  ];
}

export function buildSchoolCharts(units: AnalyticsUnitRow[], t: AnalyticsTotals, onSelectUnit: (code: string) => void): ChartSpec[] {
  const statusSegments = REVIEW_STATUS_ORDER.map((s) => ({ label: s.label, value: t.statusCounts[s.key] || 0, color: s.color }));
  const groups = Object.keys(GROUP_SHORT_LABEL).filter((g) => units.some((u) => u.group === g));
  const byGroup = groups.map((g) => {
    const list = units.filter((u) => u.group === g);
    return {
      label: GROUP_SHORT_LABEL[g],
      cur: list.reduce((s, u) => s + u.staffCurrent, 0),
      need: Math.round(list.reduce((s, u) => s + u.staffNeeded, 0) * 10) / 10
    };
  });
  const personnel = Object.entries(t.personnelTypes).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, color: PERSONNEL_COLORS[label] || '#a7c7e7' }));
  const short = (u: AnalyticsUnitRow) => u.unitCode;

  return [
    {
      id: 'chart-review-status', zone: 'top', span: 'third', title: 'Tiến độ thẩm định hồ sơ',
      keywords: 'tien do tham dinh ho so trang thai gui tcns dat yeu cau', meta: `${t.unitCount} đơn vị`,
      node: <DonutChart segments={statusSegments} centerValue={`${t.approvedUnits}`} centerLabel="Đạt yêu cầu" />
    },
    {
      id: 'chart-staff-by-group', zone: 'top', span: 'third', title: 'Nhân lực hiện có và nhu cầu theo khối',
      keywords: 'nhan luc hien co nhu cau khoi don vi so sanh d1 c3',
      legend: [{ label: 'Hiện có', color: CUR_COLOR }, { label: 'Nhu cầu', color: NEED_COLOR }],
      node: <ColumnChart categories={byGroup.map((g) => g.label)} series={[{ name: 'Hiện có', color: CUR_COLOR, values: byGroup.map((g) => g.cur) }, { name: 'Nhu cầu', color: NEED_COLOR, values: byGroup.map((g) => g.need) }]} />
    },
    {
      id: 'chart-forecast', zone: 'top', span: 'third', title: 'Dự báo nhu cầu nhân lực 2027–2031',
      keywords: 'du bao nhu cau nhan luc 2027 2031 phuong an d2 5 nam',
      legend: [{ label: 'Nhu cầu', color: NEED_COLOR }, { label: 'Có thể bố trí', color: AVAIL_COLOR }],
      node: <ColumnChart categories={t.forecast.map((f) => f.year)} series={[{ name: 'Nhu cầu', color: NEED_COLOR, values: t.forecast.map((f) => f.need) }, { name: 'Có thể bố trí', color: AVAIL_COLOR, values: t.forecast.map((f) => f.available) }]} lineSeriesIndex={1} />
    },
    {
      id: 'chart-gap-units', zone: 'bottom', span: 'half', title: 'Chênh lệch nhân lực theo đơn vị',
      keywords: 'chenh lech thua thieu nhan luc don vi', meta: 'Nhấp để xem đơn vị',
      legend: [{ label: 'Thiếu', color: '#ED1C24' }, { label: 'Thừa', color: '#00b87a' }],
      node: <HorizontalBarChart diverging onSelect={onSelectUnit} rows={[...units].filter((u) => u.gap !== 0).sort((a, b) => a.gap - b.gap).map((u) => ({ key: u.unitCode, label: short(u), value: u.gap, hint: `${u.unitNameVi}: hiện có ${u.staffCurrent}, nhu cầu ${u.staffNeeded}` }))} />
    },
    {
      id: 'chart-progress-units', zone: 'bottom', span: 'half', title: 'Mức độ hoàn thiện hồ sơ theo đơn vị',
      keywords: 'muc do hoan thien tien do ho so don vi phan tram', meta: '%',
      node: <HorizontalBarChart unit="%" onSelect={onSelectUnit} rows={[...units].sort((a, b) => b.progressPercent - a.progressPercent).map((u) => ({ key: u.unitCode, label: short(u), value: u.progressPercent, hint: `${u.unitNameVi}: ${u.progressPercent}% · ${u.reviewStatusLabel}` }))} />
    },
    {
      id: 'chart-vtvl-groups', zone: 'bottom', span: 'third', title: 'Cơ cấu vị trí việc làm theo nhóm',
      keywords: 'co cau vi tri viec lam vtvl nhom quan ly chuyen mon ho tro phuc vu c1',
      node: <DonutChart segments={(Object.keys(VTVL_GROUP_META) as Array<keyof typeof VTVL_GROUP_META>).map((k) => ({ label: VTVL_GROUP_META[k].label, value: t.vtvlByGroup[k], color: VTVL_GROUP_META[k].color }))} centerLabel="Vị trí" />
    },
    {
      id: 'chart-personnel-types', zone: 'bottom', span: 'third', title: 'Cơ cấu loại nhân lực',
      keywords: 'co cau loai nhan luc vien chuc hop dong lao dong d1',
      node: <DonutChart segments={personnel} centerLabel="Người" />
    },
    {
      id: 'chart-tickets-units', zone: 'bottom', span: 'third', title: 'Phiếu công việc theo đơn vị',
      keywords: 'phieu cong viec trang thai duyet cho duyet nhap don vi',
      legend: TICKET_PARTS.map((p) => ({ label: p.label, color: p.color })),
      node: <StackedBarList onSelect={onSelectUnit} rows={[...units].sort((a, b) => b.tickets.total - a.tickets.total).map((u) => ({ key: u.unitCode, label: short(u), parts: TICKET_PARTS.map((p) => ({ label: p.label, color: p.color, value: u.tickets[p.key] })) }))} />
    },
    {
      id: 'chart-workload-units', zone: 'bottom', span: 'half', title: 'Khối lượng công việc theo đơn vị (giờ/năm)',
      keywords: 'khoi luong cong viec gio nam b1 don vi', meta: `${formatNumber(t.b1Hours)} giờ`,
      node: <HorizontalBarChart color="#0072BC" onSelect={onSelectUnit} rows={[...units].sort((a, b) => b.b1Hours - a.b1Hours).map((u) => ({ key: u.unitCode, label: short(u), value: u.b1Hours, hint: u.unitNameVi }))} />
    },
    {
      id: 'chart-ranking', zone: 'bottom', span: 'half', title: 'Bảng tổng hợp đơn vị',
      keywords: 'bang tong hop xep hang don vi trang thai chenh lech',
      node: <UnitRankingTable units={units} onSelect={onSelectUnit} />
    }
  ];
}
