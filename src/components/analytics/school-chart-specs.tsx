'use client';

import React from 'react';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { REVIEW_STATUS_ORDER, VTVL_GROUP_META } from '@/types/bgh-analytics';
import type { LegendItem } from './charts/ChartCard';
import { DonutChart } from './charts/DonutChart';
import { ColumnChart } from './charts/ColumnChart';
import { HorizontalBarChart } from './charts/HorizontalBarChart';
import { AnalyticsTotals, GROUP_SHORT_LABEL, HotspotFilter, OverviewSubTab, personnelColorOf } from './analytics-aggregate';
import type { KpiTile } from './AnalyticsKpiStrip';
import { formatNumber } from './charts/ChartCard';
import { UnitRankingTable } from './UnitRankingTable';
import { AnalyticsYearlyPersonnelPanel } from './AnalyticsYearlyPersonnelPanel';

export interface ChartSpec {
  id: string;
  title: string;
  keywords: string;
  zone: 'top' | 'bottom';
  subTab?: OverviewSubTab;
  span: 'third' | 'half' | 'full';
  meta?: string;
  legend?: LegendItem[];
  node: React.ReactNode;
}

const NEED_COLOR = '#0072BC';
const CUR_COLOR = '#8fb8de';
const AVAIL_COLOR = '#ED1C24';

export function buildSchoolKpis(
  t: AnalyticsTotals,
  onNavigateTab?: (tab: OverviewSubTab) => void
): KpiTile[] {
  const pctSubmitted = t.unitCount ? Math.round((t.submittedUnits / t.unitCount) * 100) : 0;
  const pctTicket = t.tickets.total ? Math.round((t.tickets.approved / t.tickets.total) * 100) : 0;
  return [
    { key: 'sub', label: 'Hồ sơ đã gửi TCNS', value: `${t.submittedUnits}/${t.unitCount}`, sub: `${t.approvedUnits} đơn vị đạt yêu cầu`, tone: 'blue', icon: 'unit', progress: pctSubmitted, onClick: onNavigateTab ? () => onNavigateTab('ranking') : undefined },
    { key: 'vtvl', label: 'Vị trí việc làm (C1)', value: formatNumber(t.vtvlCount), sub: `${t.vtvlByGroup.ql} quản lý · ${t.vtvlByGroup.cm} chuyên môn`, tone: 'navy', icon: 'vtvl', onClick: onNavigateTab ? () => onNavigateTab('staff') : undefined },
    { key: 'staff', label: 'Nhân lực 30/9/2026', value: formatNumber(t.staffCurrent), sub: 'người hiện có (Biểu D1)', tone: 'violet', icon: 'staff', onClick: onNavigateTab ? () => onNavigateTab('staff') : undefined },
    { key: 'need', label: 'Nhu cầu nhân lực', value: formatNumber(t.staffNeeded), sub: 'người cần bố trí (Biểu C3)', tone: 'blue', icon: 'need', onClick: onNavigateTab ? () => onNavigateTab('staff') : undefined },
    { key: 'gap', label: 'Chênh lệch (D1 − C3)', value: `${t.gap > 0 ? '+' : ''}${formatNumber(t.gap)}`, sub: `TB ${formatNumber(t.b1HoursPerStaff)} giờ B1/người`, tone: t.gap < 0 ? 'red' : 'green', icon: 'gap', onClick: onNavigateTab ? () => onNavigateTab('workload') : undefined },
    { key: 'tk', label: 'Phiếu đã duyệt', value: formatNumber(t.tickets.approved), sub: `/${formatNumber(t.tickets.total)} phiếu · ${t.tickets.pending} chờ duyệt`, tone: 'green', icon: 'ticket', progress: pctTicket, onClick: onNavigateTab ? () => onNavigateTab('progress') : undefined }
  ];
}

export function buildSchoolCharts(params: {
  units: AnalyticsUnitRow[];
  totals: AnalyticsTotals;
  hotspot: HotspotFilter;
  onHotspotChange: (h: HotspotFilter) => void;
  onSelectUnit: (code: string) => void;
}): ChartSpec[] {
  const { units, totals: t, hotspot, onHotspotChange, onSelectUnit } = params;
  const statusSegments = REVIEW_STATUS_ORDER.map((s) => ({ label: s.label, value: t.statusCounts[s.key] || 0, color: s.color }));
  const groups = Object.keys(GROUP_SHORT_LABEL).filter((g) => units.some((u) => u.group === g));
  const byGroup = groups.map((g) => {
    const list = units.filter((u) => u.group === g);
    return {
      label: GROUP_SHORT_LABEL[g],
      cur: list.reduce((s, u) => s + u.staffCurrent, 0),
      need: Math.round(list.reduce((s, u) => s + u.staffNeeded, 0) * 100) / 100
    };
  });
  const personnel = Object.entries(t.personnelTypes)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], i) => ({ label, value, color: personnelColorOf(label, i) }));

  return [
    {
      id: 'chart-review-status', zone: 'top', span: 'third', title: 'Tiến độ thẩm định hồ sơ',
      keywords: 'tien do tham dinh ho so trang thai gui tcns dat yeu cau', meta: `${t.unitCount} đơn vị`,
      node: <DonutChart segments={statusSegments} centerValue={`${t.approvedUnits}`} centerLabel="Đạt yêu cầu" />
    },
    {
      id: 'chart-staff-by-group', zone: 'top', span: 'third', title: 'Nhân lực hiện có và nhu cầu theo khối',
      keywords: 'nhan luc hien co nhu cau khoi don vi so sanh d1 c3',
      legend: [{ label: 'Hiện có (D1)', color: CUR_COLOR }, { label: 'Nhu cầu (C3)', color: NEED_COLOR }],
      node: <ColumnChart categories={byGroup.map((g) => g.label)} series={[{ name: 'Hiện có', color: CUR_COLOR, values: byGroup.map((g) => g.cur) }, { name: 'Nhu cầu', color: NEED_COLOR, values: byGroup.map((g) => g.need) }]} />
    },
    {
      id: 'chart-forecast', zone: 'top', span: 'third', title: 'Dự báo nhu cầu nhân lực 2027–2031 (Biểu D2)',
      keywords: 'du bao nhu cau nhan luc 2027 2031 phuong an d2 5 nam',
      legend: [{ label: 'Nhu cầu', color: NEED_COLOR }, { label: 'Có thể bố trí', color: AVAIL_COLOR }],
      node: <ColumnChart categories={t.forecast.map((f) => f.year)} series={[{ name: 'Nhu cầu', color: NEED_COLOR, values: t.forecast.map((f) => f.need) }, { name: 'Có thể bố trí', color: AVAIL_COLOR, values: t.forecast.map((f) => f.available) }]} lineSeriesIndex={1} />
    },
    {
      id: 'chart-yearly-personnel', zone: 'bottom', subTab: 'roadmap', span: 'full',
      title: 'Thống kê số người cần bố trí theo từng năm (2026–2031)',
      keywords: 'thong ke nhan su hang nam tung nam 2026 2027 2028 2029 2030 2031 can bo tri co the bo tri d1 c3 bien che duoc giao de nghi dieu chinh d2 bang chi tiet lo trinh',
      meta: 'Biểu D1 · C3 · D2',
      node: <AnalyticsYearlyPersonnelPanel units={units} selectedUnit={null} onSelectUnit={onSelectUnit} />
    },
    {
      id: 'chart-gap-units', zone: 'bottom', subTab: 'staff', span: 'half', title: 'Chênh lệch nhân lực theo đơn vị (D1 − C3)',
      keywords: 'chenh lech thua thieu nhan luc don vi d1 c3', meta: 'Nhấp để chọn đơn vị',
      legend: [{ label: 'Thiếu', color: '#ED1C24' }, { label: 'Thừa', color: '#00b87a' }],
      node: <HorizontalBarChart diverging onSelect={onSelectUnit} rows={[...units].filter((u) => u.gap !== 0).sort((a, b) => a.gap - b.gap).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.gap, hint: `${u.unitNameVi}: hiện có ${u.staffCurrent}, nhu cầu ${u.staffNeeded}` }))} />
    },
    {
      id: 'chart-vtvl-units', zone: 'bottom', subTab: 'staff', span: 'half', title: 'Số vị trí việc làm (Biểu C1) theo đơn vị',
      keywords: 'so vi tri viec lam c1 theo don vi', meta: `${formatNumber(t.vtvlCount)} VTVL`,
      node: <HorizontalBarChart color="#004776" onSelect={onSelectUnit} rows={[...units].filter((u) => u.vtvlCount > 0).sort((a, b) => b.vtvlCount - a.vtvlCount).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.vtvlCount, hint: u.unitNameVi }))} />
    },
    {
      id: 'chart-vtvl-groups', zone: 'bottom', subTab: 'staff', span: 'half', title: 'Cơ cấu vị trí việc làm theo nhóm (Biểu C1)',
      keywords: 'co cau vi tri viec lam vtvl nhom quan ly chuyen mon ho tro phuc vu c1',
      node: <DonutChart segments={(Object.keys(VTVL_GROUP_META) as Array<keyof typeof VTVL_GROUP_META>).map((k) => ({ label: VTVL_GROUP_META[k].label, value: t.vtvlByGroup[k], color: VTVL_GROUP_META[k].color }))} centerLabel="Vị trí" />
    },
    {
      id: 'chart-personnel-types', zone: 'bottom', subTab: 'staff', span: 'half', title: 'Cơ cấu loại nhân lực (nguyên văn cột Loại nhân lực D1)',
      keywords: 'co cau loai nhan luc vien chuc hop dong lao dong d1',
      node: <DonutChart segments={personnel} centerLabel="Người" />
    },
    {
      id: 'chart-workload-units', zone: 'bottom', subTab: 'workload', span: 'half', title: 'Tổng khối lượng công việc Biểu B1 theo đơn vị (giờ/năm)',
      keywords: 'khoi luong cong viec gio nam b1 don vi', meta: `${formatNumber(t.b1Hours)} giờ`,
      node: <HorizontalBarChart color="#0072BC" onSelect={onSelectUnit} rows={[...units].filter((u) => u.b1Hours > 0).sort((a, b) => b.b1Hours - a.b1Hours).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.b1Hours, hint: u.unitNameVi }))} />
    },
    {
      id: 'chart-b1-per-staff', zone: 'bottom', subTab: 'workload', span: 'half', title: 'Giờ Biểu B1 bình quân / nhân sự hiện có (chuẩn 1.904 giờ)',
      keywords: 'gio b1 binh quan nhan su dinh muc 1904 nang suat qua tai', meta: `TB ${formatNumber(t.b1HoursPerStaff)} giờ`,
      node: <HorizontalBarChart color="#006cee" onSelect={onSelectUnit} rows={[...units].filter((u) => u.b1HoursPerStaff > 0).sort((a, b) => b.b1HoursPerStaff - a.b1HoursPerStaff).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.b1HoursPerStaff, hint: `${u.unitNameVi}: ${formatNumber(u.b1Hours)} giờ / ${u.staffCurrent} người` }))} />
    },
    {
      id: 'chart-b2-impact', zone: 'bottom', subTab: 'workload', span: 'half', title: 'Tác động ròng chuyển đổi số, tự chủ & việc mới (Biểu B2)',
      keywords: 'chuyen doi so tu chu thue dich vu viec moi b2 tac dong rong gio giam',
      meta: `Giảm ${formatNumber(t.b2ReducedHours)}h · Mới +${formatNumber(t.b2NewWorkHours)}h`,
      legend: [{ label: 'Giảm giờ ròng', color: '#00b87a' }, { label: 'Tăng giờ ròng', color: '#f99c00' }],
      node: <HorizontalBarChart diverging onSelect={onSelectUnit} rows={[...units].filter((u) => u.b2NetHours !== 0).sort((a, b) => a.b2NetHours - b.b2NetHours).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.b2NetHours, hint: `${u.unitNameVi}: giảm ${formatNumber(u.b2ReducedHours)}h, việc mới +${formatNumber(u.b2NewWorkHours)}h` }))} />
    },
    {
      id: 'chart-ranking', zone: 'bottom', subTab: 'ranking', span: 'full', title: 'Bảng tổng hợp & đối chiếu toàn bộ đơn vị',
      keywords: 'bang tong hop xep hang don vi trang thai chenh lech gio b1 b2 loi',
      meta: `${units.length} đơn vị`,
      node: <UnitRankingTable units={units} hotspot={hotspot} onHotspotChange={onHotspotChange} onSelect={onSelectUnit} />
    }
  ];
}
