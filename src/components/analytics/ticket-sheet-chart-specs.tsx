'use client';

import React from 'react';
import { CheckCircle2, XCircle, MinusCircle } from 'lucide-react';
import type { AnalyticsKCheck, AnalyticsUnitRow } from '@/types/bgh-analytics';
import { ColumnChart } from './charts/ColumnChart';
import { HorizontalBarChart, StackedBarList } from './charts/HorizontalBarChart';
import { GROUP_SHORT_LABEL } from './analytics-aggregate';
import type { ChartSpec } from './school-chart-specs';

const SHEETS = ['A1', 'A2', 'B1', 'B2_CT', 'B2', 'C1', 'C2', 'C3', 'D1', 'DU_BAO', 'D2'];
const SHEET_LABEL: Record<string, string> = { B2_CT: 'B2CT', DU_BAO: 'DB5N' };
const sheetCats = SHEETS.map((s) => SHEET_LABEL[s] || s);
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
  const withTickets = units.filter((u) => u.tickets.total > 0);
  const groups = Object.keys(GROUP_SHORT_LABEL).filter((g) => units.some((u) => u.group === g));
  const byGroup = groups.map((g) => {
    const list = units.filter((u) => u.group === g);
    return { label: GROUP_SHORT_LABEL[g], ticket: list.reduce((s, u) => s + u.ticketHours, 0), b1: Math.round(list.reduce((s, u) => s + u.b1Hours, 0)) };
  });
  const kPass = K_LABELS.map((_, i) => units.filter((u) => u.kChecks[i]?.hasData && u.kChecks[i]?.pass).length);
  const kFail = K_LABELS.map((_, i) => units.filter((u) => u.kChecks[i]?.hasData && !u.kChecks[i]?.pass).length);

  return [
    {
      id: 'chart-ticket-approval-rate', zone: 'tickets', span: 'half', title: 'Tỷ lệ phiếu đã duyệt theo đơn vị',
      keywords: 'ty le phieu da duyet don vi phan tram', meta: '%',
      node: <HorizontalBarChart unit="%" color="#00b87a" onSelect={onSelect} rows={withTickets.map((u) => ({ key: u.unitCode, label: u.unitCode, value: Math.round((u.tickets.approved / u.tickets.total) * 100), hint: `${u.unitNameVi}: ${u.tickets.approved}/${u.tickets.total} phiếu` })).sort((a, b) => a.value - b.value)} />
    },
    {
      id: 'chart-ticket-backlog', zone: 'tickets', span: 'half', title: 'Phiếu chờ xử lý theo đơn vị',
      keywords: 'phieu cho duyet yeu cau bo sung ton dong xu ly don vi',
      legend: [{ label: 'Chờ duyệt', color: '#006cee' }, { label: 'Yêu cầu bổ sung', color: '#f99c00' }],
      node: <StackedBarList onSelect={onSelect} rows={[...units].filter((u) => u.tickets.pending + u.tickets.changes > 0).sort((a, b) => (b.tickets.pending + b.tickets.changes) - (a.tickets.pending + a.tickets.changes)).map((u) => ({ key: u.unitCode, label: u.unitCode, parts: [{ label: 'Chờ duyệt', value: u.tickets.pending, color: '#006cee' }, { label: 'Yêu cầu bổ sung', value: u.tickets.changes, color: '#f99c00' }] }))} />
    },
    {
      id: 'chart-ticket-owners', zone: 'tickets', span: 'third', title: 'Số người kê khai phiếu theo đơn vị',
      keywords: 'so nguoi ke khai phieu can bo vien chuc don vi',
      node: <HorizontalBarChart color="#5b9bd5" onSelect={onSelect} rows={[...units].sort((a, b) => b.ticketOwners - a.ticketOwners).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.ticketOwners, hint: u.unitNameVi }))} />
    },
    {
      id: 'chart-ticket-vs-b1', zone: 'tickets', span: 'third', title: 'Giờ kê khai trên phiếu và giờ Biểu B1',
      keywords: 'gio ke khai phieu bieu b1 doi chieu khoi',
      legend: [{ label: 'Giờ phiếu', color: '#8fb8de' }, { label: 'Giờ B1', color: '#0072BC' }],
      node: <ColumnChart categories={byGroup.map((g) => g.label)} series={[{ name: 'Giờ phiếu', color: '#8fb8de', values: byGroup.map((g) => g.ticket) }, { name: 'Giờ B1', color: '#0072BC', values: byGroup.map((g) => g.b1) }]} />
    },
    {
      id: 'chart-ticket-revised', zone: 'tickets', span: 'third', title: 'Phiếu chỉnh sửa nhiều phiên bản',
      keywords: 'phieu chinh sua phien ban nop lai don vi',
      node: <HorizontalBarChart color="#f99c00" onSelect={onSelect} rows={[...units].sort((a, b) => b.revisedCount - a.revisedCount).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.revisedCount, hint: u.unitNameVi }))} />
    },
    {
      id: 'chart-sheet-coverage', zone: 'sheets', span: 'half', title: 'Số đơn vị đã có dữ liệu theo biểu',
      keywords: 'bang bieu du lieu don vi a1 a2 b1 c1 c3 d1 d2 day du', meta: `${units.length} đơn vị`,
      node: <ColumnChart categories={sheetCats} series={[{ name: 'Đơn vị có dữ liệu', color: '#0072BC', values: SHEETS.map((s) => units.filter((u) => (u.sheetRows[s] || 0) > 0).length) }]} />
    },
    {
      id: 'chart-k-checks', zone: 'sheets', span: 'half', title: 'Kiểm tra chéo K1–K6 toàn trường',
      keywords: 'kiem tra cheo k1 k6 dat loi bang bieu lien thong',
      legend: [{ label: 'Đạt', color: '#00b87a' }, { label: 'Lỗi', color: '#ED1C24' }],
      node: <ColumnChart categories={K_LABELS} series={[{ name: 'Đạt', color: '#00b87a', values: kPass }, { name: 'Lỗi', color: '#ED1C24', values: kFail }]} />
    },
    {
      id: 'chart-sheet-completeness', zone: 'sheets', span: 'half', title: 'Số biểu có dữ liệu theo đơn vị',
      keywords: 'muc do day du bang bieu so bieu co du lieu don vi', meta: '/11 biểu',
      node: <HorizontalBarChart color="#004776" onSelect={onSelect} rows={[...units].sort((a, b) => a.populatedSheets - b.populatedSheets).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.populatedSheets, hint: `${u.unitNameVi}: ${u.populatedSheets}/11 biểu` }))} />
    },
    {
      id: 'chart-sheet-errors', zone: 'sheets', span: 'half', title: 'Cảnh báo kiểm tra bảng biểu theo đơn vị',
      keywords: 'canh bao loi kiem tra bang bieu don vi chat luong du lieu',
      node: <HorizontalBarChart color="#ED1C24" onSelect={onSelect} rows={[...units].filter((u) => u.errorCount > 0).sort((a, b) => b.errorCount - a.errorCount).map((u) => ({ key: u.unitCode, label: u.unitCode, value: u.errorCount, hint: u.unitNameVi }))} />
    }
  ];
}

export function buildUnitTicketSheetCharts(u: AnalyticsUnitRow): ChartSpec[] {
  return [
    {
      id: 'chart-unit-owners', zone: 'tickets', span: 'half', title: 'Phiếu theo người kê khai',
      keywords: 'phieu nguoi ke khai can bo vien chuc da duyet', meta: `${u.ticketOwners} người`,
      legend: [{ label: 'Đã duyệt', color: '#00b87a' }, { label: 'Chưa duyệt', color: '#8fb8de' }],
      node: <StackedBarList rows={u.topOwners.map((o) => ({ key: o.name, label: o.name, parts: [{ label: 'Đã duyệt', value: o.approved, color: '#00b87a' }, { label: 'Chưa duyệt', value: o.count - o.approved, color: '#8fb8de' }] }))} />
    },
    {
      id: 'chart-unit-missions', zone: 'tickets', span: 'half', title: 'Phiếu theo nhiệm vụ (A1)',
      keywords: 'phieu nhiem vu a1 ma nhiem vu',
      node: <HorizontalBarChart color="#0072BC" rows={u.ticketsByMission.map((m) => ({ key: m.code, label: m.code.split('.').pop() || m.code, value: m.count, hint: m.code }))} />
    },
    {
      id: 'chart-unit-ticket-hours', zone: 'tickets', span: 'third', title: 'Giờ kê khai và giờ Biểu B1',
      keywords: 'gio ke khai phieu da duyet bieu b1 doi chieu', meta: 'giờ/năm',
      node: <ColumnChart categories={['Phiếu kê khai', 'Phiếu đã duyệt', 'Biểu B1']} series={[{ name: 'Giờ', color: '#0072BC', values: [u.ticketHours, u.approvedTicketHours, Math.round(u.b1Hours)] }]} />
    },
    {
      id: 'chart-unit-sheet-rows', zone: 'sheets', span: 'third', title: 'Số dòng dữ liệu theo biểu',
      keywords: 'so dong du lieu bang bieu a1 a2 b1 c1 c3 d1 d2', meta: `${u.populatedSheets}/11 biểu`,
      node: <ColumnChart categories={sheetCats} series={[{ name: 'Số dòng', color: '#004776', values: SHEETS.map((s) => u.sheetRows[s] || 0) }]} />
    },
    {
      id: 'chart-unit-k-checks', zone: 'sheets', span: 'third', title: 'Kiểm tra chéo K1–K6',
      keywords: 'kiem tra cheo k1 k6 dat loi bang bieu lien thong', meta: `${u.errorCount} cảnh báo`,
      node: <KCheckList checks={u.kChecks} />
    }
  ];
}

