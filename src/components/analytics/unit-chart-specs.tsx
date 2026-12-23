'use client';

import React from 'react';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { REVIEW_STATUS_ORDER, VTVL_GROUP_META } from '@/types/bgh-analytics';
import { DonutChart } from './charts/DonutChart';
import { ColumnChart } from './charts/ColumnChart';
import { HorizontalBarChart } from './charts/HorizontalBarChart';
import { formatNumber } from './charts/ChartCard';
import { OverviewSubTab, personnelColorOf, TICKET_PARTS } from './analytics-aggregate';
import type { KpiTile } from './AnalyticsKpiStrip';
import type { ChartSpec } from './school-chart-specs';
import { AnalyticsYearlyPersonnelPanel } from './AnalyticsYearlyPersonnelPanel';

const NEED_COLOR = '#0072BC';
const CUR_COLOR = '#8fb8de';
const AVAIL_COLOR = '#ED1C24';

export function buildUnitKpis(u: AnalyticsUnitRow, onNavigateTab?: (tab: OverviewSubTab) => void): KpiTile[] {
  const statusColor = REVIEW_STATUS_ORDER.find((s) => s.key === u.reviewStatus);
  const approvedPct = u.tickets.total ? Math.round((u.tickets.approved / u.tickets.total) * 100) : 0;
  return [
    { key: 'st', label: 'Thẩm định hồ sơ', value: u.reviewStatusLabel, sub: `Hoàn thiện ${u.progressPercent}% · ${u.populatedSheets}/12 biểu`, tone: statusColor?.key === 'dat_yeu_cau' || statusColor?.key === 'da_khoa' ? 'green' : statusColor?.key === 'can_bo_sung' ? 'amber' : 'blue', icon: 'unit', progress: u.progressPercent, onClick: onNavigateTab ? () => onNavigateTab('progress') : undefined },
    { key: 'vtvl', label: 'Vị trí việc làm (C1)', value: formatNumber(u.vtvlCount), sub: `${u.missionCount} nhiệm vụ · ${u.taskCount} công việc`, tone: 'navy', icon: 'vtvl', onClick: onNavigateTab ? () => onNavigateTab('staff') : undefined },
    { key: 'staff', label: 'Nhân lực 30/9/2026', value: formatNumber(u.staffCurrent), sub: 'người hiện có (Biểu D1)', tone: 'violet', icon: 'staff', onClick: onNavigateTab ? () => onNavigateTab('staff') : undefined },
    { key: 'need', label: 'Nhu cầu nhân lực', value: formatNumber(u.staffNeeded), sub: 'người cần bố trí (Biểu C3)', tone: 'blue', icon: 'need', onClick: onNavigateTab ? () => onNavigateTab('staff') : undefined },
    { key: 'gap', label: 'Chênh lệch (D1 − C3)', value: `${u.gap > 0 ? '+' : ''}${formatNumber(u.gap)}`, sub: `TB ${formatNumber(u.b1HoursPerStaff)} giờ B1/người`, tone: u.gap < 0 ? 'red' : 'green', icon: 'gap', onClick: onNavigateTab ? () => onNavigateTab('workload') : undefined },
    { key: 'tk', label: 'Phiếu đã duyệt', value: formatNumber(u.tickets.approved), sub: `/${formatNumber(u.tickets.total)} phiếu · ${u.tickets.pending} chờ duyệt`, tone: 'green', icon: 'ticket', progress: approvedPct, onClick: onNavigateTab ? () => onNavigateTab('progress') : undefined }
  ];
}

export function buildUnitCharts(u: AnalyticsUnitRow): ChartSpec[] {
  const rows = [...u.vtvlRows].sort((a, b) => b.needed - a.needed);
  const topRows = rows.slice(0, 8);
  const personnel = Object.entries(u.personnelTypes)
    .sort((a, b) => b[1] - a[1])
    .map(([label, value], i) => ({ label, value, color: personnelColorOf(label, i) }));

  return [
    {
      id: 'chart-unit-tickets', zone: 'top', span: 'third', title: 'Trạng thái phiếu công việc',
      keywords: 'trang thai phieu cong viec duyet cho duyet nhap bo sung', meta: `${u.tickets.total} phiếu`,
      node: <DonutChart segments={TICKET_PARTS.map((p) => ({ label: p.label, value: u.tickets[p.key], color: p.color }))} centerValue={formatNumber(u.tickets.approved)} centerLabel="Đã duyệt" />
    },
    {
      id: 'chart-unit-staff-vtvl', zone: 'top', span: 'third', title: 'Nhân lực hiện có và nhu cầu theo Mã VTVL',
      keywords: 'nhan luc hien co nhu cau vi tri viec lam vtvl c3 d1',
      meta: rows.length > 8 ? `8/${rows.length} VTVL` : undefined,
      legend: [{ label: 'Hiện có (D1)', color: CUR_COLOR }, { label: 'Nhu cầu (C3)', color: NEED_COLOR }],
      // Giữ nguyên văn Mã VTVL lưu trong CSDL (không cắt tiền tố đơn vị).
      node: <ColumnChart categories={topRows.map((r) => r.code)} series={[{ name: 'Hiện có', color: CUR_COLOR, values: topRows.map((r) => r.current) }, { name: 'Nhu cầu', color: NEED_COLOR, values: topRows.map((r) => r.needed) }]} />
    },
    {
      id: 'chart-unit-forecast', zone: 'top', span: 'third', title: 'Dự báo nhu cầu nhân lực 2027–2031 (Biểu D2)',
      keywords: 'du bao nhu cau nhan luc 2027 2031 phuong an d2 5 nam',
      legend: [{ label: 'Nhu cầu', color: NEED_COLOR }, { label: 'Có thể bố trí', color: AVAIL_COLOR }],
      node: <ColumnChart categories={u.forecast.map((f) => f.year)} series={[{ name: 'Nhu cầu', color: NEED_COLOR, values: u.forecast.map((f) => f.need) }, { name: 'Có thể bố trí', color: AVAIL_COLOR, values: u.forecast.map((f) => f.available) }]} lineSeriesIndex={1} />
    },
    {
      id: 'chart-unit-yearly-personnel', zone: 'bottom', subTab: 'roadmap', span: 'full',
      title: 'Thống kê số người cần bố trí theo từng năm (2026–2031)',
      keywords: 'thong ke nhan su hang nam tung nam 2026 2027 2028 2029 2030 2031 can bo tri co the bo tri d1 c3 bien che duoc giao de nghi dieu chinh d2 bang chi tiet lo trinh',
      meta: 'Biểu D1 · C3 · D2',
      node: <AnalyticsYearlyPersonnelPanel units={[u]} selectedUnit={u} />
    },
    {
      id: 'chart-unit-gap-vtvl', zone: 'bottom', subTab: 'staff', span: 'half', title: 'Chênh lệch nhân lực theo Mã VTVL (D1 − C3)',
      keywords: 'chenh lech thua thieu nhan luc vi tri viec lam vtvl',
      legend: [{ label: 'Thiếu', color: '#ED1C24' }, { label: 'Thừa', color: '#00b87a' }],
      node: <HorizontalBarChart diverging rows={[...rows].map((r) => ({ key: r.code, label: r.code, value: Math.round((r.current - r.needed) * 100) / 100, hint: `${r.name}: hiện có ${r.current}, nhu cầu ${r.needed}` })).filter((r) => r.value !== 0).sort((a, b) => a.value - b.value)} />
    },
    {
      id: 'chart-unit-tasks-vtvl', zone: 'bottom', subTab: 'staff', span: 'half', title: 'Số công việc (Biểu A2) theo Mã VTVL',
      keywords: 'so cong viec a2 vi tri viec lam vtvl', meta: `${u.taskCount} công việc`,
      node: <HorizontalBarChart color="#004776" rows={[...rows].sort((a, b) => b.taskCount - a.taskCount).map((r) => ({ key: r.code, label: r.code, value: r.taskCount, hint: r.name }))} />
    },
    {
      id: 'chart-unit-vtvl-groups', zone: 'bottom', subTab: 'staff', span: 'half', title: 'Cơ cấu vị trí việc làm theo nhóm (Biểu C1)',
      keywords: 'co cau vi tri viec lam vtvl nhom quan ly chuyen mon ho tro phuc vu c1',
      node: <DonutChart segments={(Object.keys(VTVL_GROUP_META) as Array<keyof typeof VTVL_GROUP_META>).map((k) => ({ label: VTVL_GROUP_META[k].label, value: u.vtvlByGroup[k], color: VTVL_GROUP_META[k].color }))} centerLabel="Vị trí" />
    },
    {
      id: 'chart-unit-personnel', zone: 'bottom', subTab: 'staff', span: 'half', title: 'Cơ cấu loại nhân lực (nguyên văn Biểu D1)',
      keywords: 'co cau loai nhan luc vien chuc hop dong lao dong d1',
      node: <DonutChart segments={personnel} centerLabel="Người" />
    },
    {
      id: 'chart-unit-workload-vtvl', zone: 'bottom', subTab: 'workload', span: 'half', title: 'Khối lượng công việc Biểu B1 theo Mã VTVL (giờ/năm)',
      keywords: 'khoi luong cong viec gio nam b1 vi tri viec lam vtvl', meta: `${formatNumber(u.b1Hours)} giờ`,
      node: <HorizontalBarChart rows={[...rows].sort((a, b) => b.b1Hours - a.b1Hours).map((r) => ({ key: r.code, label: r.code, value: r.b1Hours, hint: `${r.name} · ${r.taskCount} công việc` }))} />
    },
    {
      id: 'chart-unit-b2-summary', zone: 'bottom', subTab: 'workload', span: 'half', title: 'Chuyển đổi số, tự chủ & việc mới (Biểu B2)',
      keywords: 'chuyen doi so tu chu viec moi b2 gio giam tac dong rong',
      meta: `Ròng ${u.b2NetHours > 0 ? '+' : ''}${formatNumber(u.b2NetHours)} giờ`,
      node: <ColumnChart categories={['Giờ B1 gốc', 'Giờ giảm hợp lệ', 'Giờ việc mới', 'Sau tác động B2']} series={[{ name: 'Giờ', color: '#0072BC', values: [u.b1Hours, u.b2ReducedHours, u.b2NewWorkHours, Math.max(0, Math.round((u.b1Hours + u.b2NetHours) * 100) / 100)] }]} />
    }
  ];
}
