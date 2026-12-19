'use client';

import React from 'react';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { REVIEW_STATUS_ORDER, VTVL_GROUP_META } from '@/types/bgh-analytics';
import { DonutChart } from './charts/DonutChart';
import { ColumnChart } from './charts/ColumnChart';
import { HorizontalBarChart } from './charts/HorizontalBarChart';
import { formatNumber } from './charts/ChartCard';
import { PERSONNEL_COLORS, TICKET_PARTS } from './analytics-aggregate';
import type { KpiTile } from './AnalyticsKpiStrip';
import type { ChartSpec } from './school-chart-specs';

const NEED_COLOR = '#0072BC';
const CUR_COLOR = '#8fb8de';
const AVAIL_COLOR = '#ED1C24';

export function buildUnitKpis(u: AnalyticsUnitRow): KpiTile[] {
  const statusColor = REVIEW_STATUS_ORDER.find((s) => s.key === u.reviewStatus);
  const approvedPct = u.tickets.total ? Math.round((u.tickets.approved / u.tickets.total) * 100) : 0;
  return [
    { key: 'st', label: 'Thẩm định hồ sơ', value: u.reviewStatusLabel, sub: `Hoàn thiện ${u.progressPercent}%`, tone: statusColor?.key === 'dat_yeu_cau' || statusColor?.key === 'da_khoa' ? 'green' : statusColor?.key === 'can_bo_sung' ? 'amber' : 'blue', icon: 'unit', progress: u.progressPercent },
    { key: 'vtvl', label: 'Vị trí việc làm', value: formatNumber(u.vtvlCount), sub: `${u.missionCount} nhiệm vụ · ${u.taskCount} công việc`, tone: 'navy', icon: 'vtvl' },
    { key: 'staff', label: 'Nhân lực 30/9/2026', value: formatNumber(u.staffCurrent), sub: 'người hiện có (D1)', tone: 'violet', icon: 'staff' },
    { key: 'need', label: 'Nhu cầu nhân lực', value: formatNumber(u.staffNeeded), sub: 'người cần bố trí (C3)', tone: 'blue', icon: 'need' },
    { key: 'gap', label: 'Chênh lệch', value: `${u.gap > 0 ? '+' : ''}${formatNumber(u.gap)}`, sub: u.gap < 0 ? 'thiếu so với nhu cầu' : u.gap > 0 ? 'thừa so với nhu cầu' : 'cân bằng', tone: u.gap < 0 ? 'red' : 'green', icon: 'gap' },
    { key: 'tk', label: 'Phiếu đã duyệt', value: formatNumber(u.tickets.approved), sub: `/${formatNumber(u.tickets.total)} phiếu · ${u.tickets.pending} chờ duyệt`, tone: 'green', icon: 'ticket', progress: approvedPct }
  ];
}

export function buildUnitCharts(u: AnalyticsUnitRow): ChartSpec[] {
  const rows = [...u.vtvlRows].sort((a, b) => b.needed - a.needed);
  const topRows = rows.slice(0, 8);
  const personnel = Object.entries(u.personnelTypes).sort((a, b) => b[1] - a[1]).map(([label, value]) => ({ label, value, color: PERSONNEL_COLORS[label] || '#a7c7e7' }));

  return [
    {
      id: 'chart-unit-tickets', zone: 'top', span: 'third', title: 'Trạng thái phiếu công việc',
      keywords: 'trang thai phieu cong viec duyet cho duyet nhap bo sung', meta: `${u.tickets.total} phiếu`,
      node: <DonutChart segments={TICKET_PARTS.map((p) => ({ label: p.label, value: u.tickets[p.key], color: p.color }))} centerValue={formatNumber(u.tickets.approved)} centerLabel="Đã duyệt" />
    },
    {
      id: 'chart-unit-staff-vtvl', zone: 'top', span: 'third', title: 'Nhân lực hiện có và nhu cầu theo VTVL',
      keywords: 'nhan luc hien co nhu cau vi tri viec lam vtvl c3 d1',
      meta: rows.length > 8 ? `8/${rows.length} VTVL` : undefined,
      legend: [{ label: 'Hiện có', color: CUR_COLOR }, { label: 'Nhu cầu', color: NEED_COLOR }],
      node: <ColumnChart categories={topRows.map((r) => r.code.split('.').pop() || r.code)} series={[{ name: 'Hiện có', color: CUR_COLOR, values: topRows.map((r) => r.current) }, { name: 'Nhu cầu', color: NEED_COLOR, values: topRows.map((r) => r.needed) }]} />
    },
    {
      id: 'chart-unit-forecast', zone: 'top', span: 'third', title: 'Dự báo nhu cầu nhân lực 2027–2031',
      keywords: 'du bao nhu cau nhan luc 2027 2031 phuong an d2 5 nam',
      legend: [{ label: 'Nhu cầu', color: NEED_COLOR }, { label: 'Có thể bố trí', color: AVAIL_COLOR }],
      node: <ColumnChart categories={u.forecast.map((f) => f.year)} series={[{ name: 'Nhu cầu', color: NEED_COLOR, values: u.forecast.map((f) => f.need) }, { name: 'Có thể bố trí', color: AVAIL_COLOR, values: u.forecast.map((f) => f.available) }]} lineSeriesIndex={1} />
    },
    {
      id: 'chart-unit-gap-vtvl', zone: 'bottom', span: 'half', title: 'Chênh lệch nhân lực theo VTVL',
      keywords: 'chenh lech thua thieu nhan luc vi tri viec lam vtvl',
      legend: [{ label: 'Thiếu', color: '#ED1C24' }, { label: 'Thừa', color: '#00b87a' }],
      node: <HorizontalBarChart diverging rows={[...rows].map((r) => ({ key: r.code, label: r.code, value: Math.round((r.current - r.needed) * 100) / 100, hint: `${r.name}: hiện có ${r.current}, nhu cầu ${r.needed}` })).filter((r) => r.value !== 0).sort((a, b) => a.value - b.value)} />
    },
    {
      id: 'chart-unit-workload-vtvl', zone: 'bottom', span: 'half', title: 'Khối lượng công việc theo VTVL (giờ/năm)',
      keywords: 'khoi luong cong viec gio nam b1 vi tri viec lam vtvl', meta: `${formatNumber(u.b1Hours)} giờ`,
      node: <HorizontalBarChart rows={[...rows].sort((a, b) => b.b1Hours - a.b1Hours).map((r) => ({ key: r.code, label: r.code, value: r.b1Hours, hint: `${r.name} · ${r.taskCount} công việc` }))} />
    },
    {
      id: 'chart-unit-vtvl-groups', zone: 'bottom', span: 'third', title: 'Cơ cấu vị trí việc làm theo nhóm',
      keywords: 'co cau vi tri viec lam vtvl nhom quan ly chuyen mon ho tro phuc vu c1',
      node: <DonutChart segments={(Object.keys(VTVL_GROUP_META) as Array<keyof typeof VTVL_GROUP_META>).map((k) => ({ label: VTVL_GROUP_META[k].label, value: u.vtvlByGroup[k], color: VTVL_GROUP_META[k].color }))} centerLabel="Vị trí" />
    },
    {
      id: 'chart-unit-personnel', zone: 'bottom', span: 'third', title: 'Cơ cấu loại nhân lực',
      keywords: 'co cau loai nhan luc vien chuc hop dong lao dong d1',
      node: <DonutChart segments={personnel} centerLabel="Người" />
    },
    {
      id: 'chart-unit-tasks-vtvl', zone: 'bottom', span: 'third', title: 'Số công việc theo VTVL',
      keywords: 'so cong viec a2 vi tri viec lam vtvl', meta: `${u.taskCount} công việc`,
      node: <HorizontalBarChart color="#004776" rows={[...rows].sort((a, b) => b.taskCount - a.taskCount).map((r) => ({ key: r.code, label: r.code, value: r.taskCount, hint: r.name }))} />
    }
  ];
}
