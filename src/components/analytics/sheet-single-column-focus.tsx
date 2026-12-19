'use client';

import React from 'react';
import type { SheetColumnAnalyticsMeta } from '@/configs/analytics-sheet-config';
import type { AnalyticsColumnStat, AnalyticsSheetStat, AnalyticsUnitRow } from '@/types/bgh-analytics';
import { DonutChart } from './charts/DonutChart';
import { HorizontalBarChart } from './charts/HorizontalBarChart';
import { formatNumber } from './charts/ChartCard';
import type { KpiTile } from './AnalyticsKpiStrip';
import type { ChartSpec } from './school-chart-specs';
import { EMPTY_SHEET_STAT, pct, toSegments } from './sheet-column-charts';

const EMPTY_COL: AnalyticsColumnStat = { filled: 0, distinct: 0, dupRows: 0, top: {} };

/** Phân tích chuyên sâu khi người dùng chọn 1 tiêu đề cột cụ thể trong biểu. */
export function buildSingleColumnFocus(params: {
  sheetKey: string;
  sheetLabel: string;
  col: SheetColumnAnalyticsMeta;
  merged: AnalyticsSheetStat;
  units: AnalyticsUnitRow[];
  selectedUnit: AnalyticsUnitRow | null;
  onSelectUnit: (code: string) => void;
}): { kpis: KpiTile[]; charts: ChartSpec[] } {
  const { sheetKey, sheetLabel, col, merged, units, selectedUnit, onSelectUnit } = params;
  const cs = merged.cols[col.field] || EMPTY_COL;
  const empty = Math.max(0, merged.rows - cs.filled);
  const fillPct = pct(cs.filled, merged.rows);
  const statOf = (u: AnalyticsUnitRow) => u.sheetStats?.[sheetKey] || EMPTY_SHEET_STAT;
  const colOf = (u: AnalyticsUnitRow) => statOf(u).cols?.[col.field] || EMPTY_COL;
  const unitsWithRows = units.filter((u) => statOf(u).rows > 0);
  const unitsFilled = unitsWithRows.filter((u) => colOf(u).filled > 0).length;
  const nonBlankEntries = Object.entries(cs.top).filter(([k, v]) => k !== '(Trống)' && v > 0).sort((a, b) => b[1] - a[1]);
  const kw = `${sheetLabel} ${sheetKey} cot ${col.colLetter} ${col.headerName}`.toLowerCase();

  const kpis: KpiTile[] = [
    { key: 'rows', label: 'Tổng số dòng', value: formatNumber(merged.rows), sub: `Cột ${col.colLetter} · ${sheetLabel}`, tone: 'navy', icon: 'vtvl' },
    { key: 'fill', label: 'Ô đã điền', value: `${fillPct}%`, sub: `${formatNumber(cs.filled)}/${formatNumber(merged.rows)} ô`, tone: fillPct >= 95 ? 'green' : fillPct >= 65 ? 'amber' : 'red', icon: 'ticket', progress: fillPct },
    { key: 'empty', label: 'Ô còn trống', value: formatNumber(empty), sub: col.required ? 'cột bắt buộc *' : col.isFormula ? 'cột công thức' : 'cột tùy chọn', tone: empty > 0 && col.required ? 'red' : empty > 0 ? 'amber' : 'green', icon: 'gap' }
  ];

  if (col.kind === 'number') {
    const sum = cs.sum || 0;
    const avg = cs.filled > 0 ? Math.round((sum / cs.filled) * 100) / 100 : 0;
    const range = cs.min !== null && cs.min !== undefined && cs.max !== null && cs.max !== undefined ? `${formatNumber(cs.min)} – ${formatNumber(cs.max)}` : '0';
    kpis.push(
      { key: 'sum', label: 'Tổng cộng cột', value: formatNumber(sum), sub: `${formatNumber(cs.nonZero || 0)} dòng ≠ 0`, tone: 'blue', icon: 'need' },
      { key: 'avg', label: 'Trung bình / dòng', value: formatNumber(avg), sub: 'trên các ô đã điền', tone: 'violet', icon: 'staff' },
      { key: 'range', label: 'Khoảng Min – Max', value: range, sub: selectedUnit ? selectedUnit.unitCode : `${unitsFilled}/${unitsWithRows.length} đơn vị`, tone: 'navy', icon: 'unit' }
    );
  } else {
    const distinctEst = selectedUnit ? cs.distinct : nonBlankEntries.length;
    kpis.push(
      { key: 'dist', label: selectedUnit ? 'Giá trị khác nhau' : 'Nhóm giá trị phổ biến', value: formatNumber(distinctEst), sub: col.kind === 'id' ? 'mã định danh' : 'giá trị', tone: 'blue', icon: 'staff' },
      { key: 'dup', label: col.kind === 'id' ? 'Dòng trùng mã' : 'Dòng lặp giá trị', value: formatNumber(cs.dupRows), sub: 'trong cùng đơn vị', tone: col.kind === 'id' && cs.dupRows > 0 ? 'red' : 'violet', icon: 'need' },
      { key: 'u', label: 'Đơn vị đã điền', value: selectedUnit ? (cs.filled > 0 ? 'Đã điền' : 'Chưa điền') : `${unitsFilled}/${unitsWithRows.length}`, sub: selectedUnit ? selectedUnit.unitCode : 'đơn vị có dữ liệu biểu', tone: 'green', icon: 'unit' }
    );
  }

  const charts: ChartSpec[] = [];
  const donutSource = col.kind === 'text' && cs.lenBuckets && Object.keys(cs.lenBuckets).length > 0
    ? cs.lenBuckets
    : col.kind === 'id'
      ? { 'Mã duy nhất': Math.max(0, cs.filled - cs.dupRows), ...(cs.dupRows > 0 ? { 'Dòng trùng mã': cs.dupRows } : {}), ...(empty > 0 ? { '(Trống)': empty } : {}) }
      : cs.top;

  charts.push({
    id: `focus-${sheetKey}-${col.field}-donut`,
    zone: 'top',
    span: 'third',
    title: col.kind === 'text' ? `Độ chi tiết · ${col.headerName}` : `Tỷ trọng · ${col.headerName}`,
    keywords: `${kw} ty trong do chi tiet`,
    meta: `Cột ${col.colLetter}`,
    node: <DonutChart segments={toSegments(donutSource, 6)} centerLabel="Dòng" />
  });

  charts.push({
    id: `focus-${sheetKey}-${col.field}-top`,
    zone: 'top',
    span: 'half',
    title: `Phân bố giá trị · Cột ${col.colLetter} (${col.headerName})`,
    keywords: `${kw} phan bo gia tri`,
    meta: `${formatNumber(nonBlankEntries.length)} giá trị`,
    node: (
      <HorizontalBarChart
        color="#0072BC"
        maxRows={15}
        rows={Object.entries(cs.top)
          .filter(([, v]) => v > 0)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 15)
          .map(([label, value], i) => ({ key: `${i}-${label}`, label, value, hint: `${label}: ${formatNumber(value)} dòng (${pct(value, merged.rows)}%)` }))}
      />
    )
  });

  if (!selectedUnit) {
    if (col.kind === 'number') {
      charts.push(
        {
          id: `focus-${sheetKey}-${col.field}-unit-sum`,
          zone: 'bottom',
          span: 'half',
          title: `Tổng "${col.headerName}" theo đơn vị`,
          keywords: `${kw} tong don vi`,
          meta: formatNumber(cs.sum || 0),
          node: (
            <HorizontalBarChart
              color="#004776"
              maxRows={16}
              onSelect={onSelectUnit}
              rows={unitsWithRows
                .map((u) => ({ key: u.unitCode, label: u.unitCode, value: colOf(u).sum || 0, hint: `${u.unitNameVi} · ${colOf(u).filled} dòng` }))
                .filter((r) => r.value !== 0)
                .sort((a, b) => b.value - a.value)}
            />
          )
        },
        {
          id: `focus-${sheetKey}-${col.field}-unit-avg`,
          zone: 'bottom',
          span: 'half',
          title: `Trung bình / dòng "${col.headerName}" theo đơn vị`,
          keywords: `${kw} trung binh don vi`,
          node: (
            <HorizontalBarChart
              color="#006cee"
              maxRows={16}
              onSelect={onSelectUnit}
              rows={unitsWithRows
                .filter((u) => colOf(u).filled > 0)
                .map((u) => ({
                  key: u.unitCode,
                  label: u.unitCode,
                  value: Math.round(((colOf(u).sum || 0) / colOf(u).filled) * 10) / 10,
                  hint: u.unitNameVi
                }))
                .sort((a, b) => b.value - a.value)}
            />
          )
        }
      );
    } else {
      charts.push(
        {
          id: `focus-${sheetKey}-${col.field}-unit-filled`,
          zone: 'bottom',
          span: 'half',
          title: `Số dòng đã điền "${col.headerName}" theo đơn vị`,
          keywords: `${kw} so dong da dien don vi`,
          meta: `${unitsFilled} đơn vị`,
          node: (
            <HorizontalBarChart
              color="#0072BC"
              maxRows={16}
              onSelect={onSelectUnit}
              rows={unitsWithRows
                .map((u) => ({ key: u.unitCode, label: u.unitCode, value: colOf(u).filled, hint: `${u.unitNameVi}: ${colOf(u).filled}/${statOf(u).rows} dòng` }))
                .sort((a, b) => b.value - a.value)}
            />
          )
        },
        {
          id: `focus-${sheetKey}-${col.field}-unit-pct`,
          zone: 'bottom',
          span: 'half',
          title: `Tỷ lệ điền đủ "${col.headerName}" theo đơn vị`,
          keywords: `${kw} ty le dien du don vi`,
          meta: '%',
          node: (
            <HorizontalBarChart
              unit="%"
              color="#00b87a"
              maxRows={16}
              onSelect={onSelectUnit}
              rows={unitsWithRows
                .map((u) => ({ key: u.unitCode, label: u.unitCode, value: pct(colOf(u).filled, statOf(u).rows), hint: `${u.unitNameVi}: ${colOf(u).filled}/${statOf(u).rows} ô` }))
                .sort((a, b) => a.value - b.value)}
            />
          )
        }
      );
    }
  }

  return { kpis, charts };
}
