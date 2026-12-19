'use client';

import React from 'react';
import { CheckCircle2, XCircle, MinusCircle } from 'lucide-react';
import type { AnalyticsKCheck, AnalyticsUnitRow } from '@/types/bgh-analytics';
import { ColumnChart } from './charts/ColumnChart';
import { HorizontalBarChart, StackedBarList } from './charts/HorizontalBarChart';
import { GROUP_SHORT_LABEL } from './analytics-aggregate';
import { MergedUnitTicketsCard } from './MergedUnitTicketsCard';
import type { ChartSpec } from './school-chart-specs';

// Giữ nguyên văn mã biểu chuẩn trong CSDL (không viết tắt biến đổi).
const SHEETS = ['A1', 'A2', 'C1', 'B1', 'B2_CT', 'B2', 'C2', 'C3', 'D1', 'DU_BAO', 'D2', 'DM_SP'];
const K_LABELS = ['K1', 'K2', 'K3', 'K4', 'K5', 'K6'];

function KCheckList({ checks }: { checks: AnalyticsKCheck[] }) {
  return (
    <ul className="divide-y divide-[#eef2f7] text-[12px]">
      {checks.map((k) => (
        <li key={k.code} className="flex items-center justify-between gap-2 py-2">
          <span className="inline-flex items-center gap-2 min-w-0 text-[#20446c]">
            {!k.hasData ? <MinusCircle className="w-4 h-4 text-[#94a3b8] shrink-0" /> : k.pass ? <CheckCircle2 className="w-4 h-4 text-[#00b87a] shrink-0" /> : <XCircle className="w-4 h-4 text-[#ED1C24] shrink-0" />}
            <strong className="text-[#004776]">{k.code}</strong>
            <span className="truncate">{k.label}</span>
          </span>
          <span className={`shrink-0 font-bold tabular-nums ${!k.hasData ? 'text-[#94a3b8]' : k.pass ? 'text-[#13653f]' : 'text-[#b42318]'}`}>
            {!k.hasData ? 'Chưa có' : k.pass ? 'Đạt' : `${k.errors} dòng lỗi`}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function buildSchoolTicketSheetCharts(units: AnalyticsUnitRow[], onSelect: (code: string) => void): ChartSpec[] {
  const groups = Object.keys(GROUP_SHORT_LABEL).filter((g) => units.some((u) => u.group === g));
  const byGroup = groups.map((g) => {
    const list = units.filter((u) => u.group === g);
    return {
      label: GROUP_SHORT_LABEL[g],
      ticket: Math.round(list.reduce((s, u) => s + u.ticketHours, 0) * 100) / 100,
      b1: Math.round(list.reduce((s, u) => s + u.b1Hours, 0) * 100) / 100
    };
  });
  const kPass = K_LABELS.map((_, i) => units.filter((u) => u.kChecks[i]?.hasData && u.kChecks[i]?.pass).length);
  const kFail = K_LABELS.map((_, i) => units.filter((u) => u.kChecks[i]?.hasData && !u.kChecks[i]?.pass).length);

  return [
    {
      id: 'chart-ticket-vs-b1', zone: 'bottom', subTab: 'workload', span: 'half', title: 'Đối chiếu giờ kê khai trên phiếu và giờ Biểu B1 theo khối',
      keywords: 'gio ke khai phieu bieu b1 doi chieu khoi',
      legend: [{ label: 'Giờ phiếu', color: '#8fb8de' }, { label: 'Giờ Biểu B1', color: '#0072BC' }],
      node: <ColumnChart categories={byGroup.map((g) => g.label)} series={[{ name: 'Giờ phiếu', color: '#8fb8de', values: byGroup.map((g) => g.ticket) }, { name: 'Giờ Biểu B1', color: '#0072BC', values: byGroup.map((g) => g.b1) }]} />
    },
    {
      id: 'chart-tickets-merged', zone: 'bottom', subTab: 'progress', span: 'half', title: 'Phiếu công việc theo đơn vị',
      keywords: 'phieu cong viec cho duyet yeu cau bo sung ty le da duyet don vi',
      node: <MergedUnitTicketsCard units={units} onSelect={onSelect} />
    },
    {
      id: 'chart-progress-units', zone: 'bottom', subTab: 'progress', span: 'half', title: 'Mức độ hoàn thiện hồ sơ theo đơn vị (%)',
      keywords: 'muc do hoan thien tien do ho so so bieu co du lieu don vi phan tram', meta: '%',
      node: <HorizontalBarChart unit="%" onSelect={onSelect} rows={[...units].sort((a, b) => b.progressPercent - a.progressPercent).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.progressPercent, hint: `${u.unitNameVi}: ${u.progressPercent}% · ${u.populatedSheets}/12 biểu · ${u.reviewStatusLabel}` }))} />
    },
    {
      id: 'chart-sheet-coverage', zone: 'bottom', subTab: 'progress', span: 'half', title: 'Số đơn vị đã có dữ liệu theo 12 biểu',
      keywords: 'bang bieu du lieu don vi a1 a2 c1 b1 b2_ct b2 c2 c3 d1 du_bao d2 dm_sp', meta: `${units.length} đơn vị`,
      node: <ColumnChart categories={SHEETS} series={[{ name: 'Đơn vị có dữ liệu', color: '#0072BC', values: SHEETS.map((s) => units.filter((u) => (u.sheetRows[s] || 0) > 0).length) }]} />
    },
    {
      id: 'chart-k-checks', zone: 'bottom', subTab: 'progress', span: 'half', title: 'Kiểm tra chéo K1–K6 & cảnh báo theo đơn vị',
      keywords: 'kiem tra cheo k1 k6 dat loi canh bao bang bieu lien thong',
      legend: [{ label: 'Đơn vị Đạt', color: '#00b87a' }, { label: 'Đơn vị có lỗi', color: '#ED1C24' }],
      node: <ColumnChart categories={K_LABELS} series={[{ name: 'Đạt', color: '#00b87a', values: kPass }, { name: 'Lỗi', color: '#ED1C24', values: kFail }]} />
    },
    {
      id: 'chart-ticket-owners', zone: 'bottom', subTab: 'progress', span: 'half', title: 'Số người kê khai phiếu theo đơn vị',
      keywords: 'so nguoi ke khai phieu can bo vien chuc don vi',
      node: <HorizontalBarChart color="#5b9bd5" onSelect={onSelect} rows={[...units].filter((u) => u.ticketOwners > 0).sort((a, b) => b.ticketOwners - a.ticketOwners).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.ticketOwners, hint: u.unitNameVi }))} />
    },
    {
      id: 'chart-sheet-errors', zone: 'bottom', subTab: 'progress', span: 'half', title: 'Số cảnh báo kiểm tra bảng biểu theo đơn vị',
      keywords: 'canh bao loi kiem tra bang bieu don vi chat luong du lieu',
      node: <HorizontalBarChart color="#ED1C24" onSelect={onSelect} rows={[...units].filter((u) => u.errorCount > 0).sort((a, b) => b.errorCount - a.errorCount).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.errorCount, hint: u.unitNameVi }))} />
    }
  ];
}

export function buildUnitTicketSheetCharts(u: AnalyticsUnitRow): ChartSpec[] {
  return [
    {
      id: 'chart-unit-ticket-hours', zone: 'bottom', subTab: 'workload', span: 'half', title: 'Đối chiếu giờ kê khai trên phiếu và giờ Biểu B1',
      keywords: 'gio ke khai phieu da duyet bieu b1 doi chieu', meta: 'giờ/năm',
      node: <ColumnChart categories={['Phiếu kê khai', 'Phiếu đã duyệt', 'Biểu B1']} series={[{ name: 'Giờ', color: '#0072BC', values: [u.ticketHours, u.approvedTicketHours, u.b1Hours] }]} />
    },
    {
      id: 'chart-unit-owners', zone: 'bottom', subTab: 'progress', span: 'half', title: 'Phiếu theo người kê khai',
      keywords: 'phieu nguoi ke khai can bo vien chuc da duyet', meta: `${u.ticketOwners} người`,
      legend: [{ label: 'Đã duyệt', color: '#00b87a' }, { label: 'Chưa duyệt', color: '#8fb8de' }],
      node: <StackedBarList rows={u.topOwners.map((o) => ({ key: o.name, label: o.name, parts: [{ label: 'Đã duyệt', value: o.approved, color: '#00b87a' }, { label: 'Chưa duyệt', value: o.count - o.approved, color: '#8fb8de' }] }))} />
    },
    {
      id: 'chart-unit-missions', zone: 'bottom', subTab: 'progress', span: 'half', title: 'Phiếu theo Mã nhiệm vụ (Biểu A1)',
      keywords: 'phieu nhiem vu a1 ma nhiem vu',
      // Giữ nguyên văn Mã nhiệm vụ trong CSDL (không cắt tiền tố).
      node: <HorizontalBarChart color="#0072BC" rows={u.ticketsByMission.map((m) => ({ key: m.code, label: m.code, value: m.count, hint: `${m.code}: ${m.count} phiếu` }))} />
    },
    {
      id: 'chart-unit-sheet-rows', zone: 'bottom', subTab: 'progress', span: 'half', title: 'Số dòng dữ liệu theo 12 biểu',
      keywords: 'so dong du lieu bang bieu a1 a2 c1 b1 b2_ct b2 c2 c3 d1 du_bao d2 dm_sp', meta: `${u.populatedSheets}/12 biểu`,
      node: <ColumnChart categories={SHEETS} series={[{ name: 'Số dòng', color: '#004776', values: SHEETS.map((s) => u.sheetRows[s] || 0) }]} />
    },
    {
      id: 'chart-unit-k-checks', zone: 'bottom', subTab: 'progress', span: 'half', title: 'Kiểm tra chéo K1–K6 (Biểu 13. K_KiemTra)',
      keywords: 'kiem tra cheo k1 k6 dat loi bang bieu lien thong', meta: `${u.errorCount} cảnh báo`,
      node: <KCheckList checks={u.kChecks} />
    }
  ];
}
