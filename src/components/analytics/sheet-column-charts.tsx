'use client';

import React from 'react';
import type { SheetColumnAnalyticsMeta } from '@/configs/analytics-sheet-config';
import type { AnalyticsColumnStat, AnalyticsSheetStat, AnalyticsUnitRow } from '@/types/bgh-analytics';
import { HCMUTE_CHART_COLORS } from '@/types/bgh-analytics';
import { DonutChart } from './charts/DonutChart';
import { HorizontalBarChart } from './charts/HorizontalBarChart';
import { formatNumber } from './charts/ChartCard';
import type { KpiTile } from './AnalyticsKpiStrip';
import type { ChartSpec } from './school-chart-specs';

export const EMPTY_SHEET_STAT: AnalyticsSheetStat = { rows: 0, filledCells: 0, totalCells: 0, cols: {} };
const EMPTY_COL: AnalyticsColumnStat = { filled: 0, distinct: 0, dupRows: 0, top: {} };
export const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

export function mergeSheetStats(list: AnalyticsSheetStat[]): AnalyticsSheetStat {
  const out: AnalyticsSheetStat = { rows: 0, filledCells: 0, totalCells: 0, cols: {} };
  for (const s of list) {
    out.rows += s.rows;
    out.filledCells += s.filledCells;
    out.totalCells += s.totalCells;
    for (const [f, c] of Object.entries(s.cols || {})) {
      const cur: AnalyticsColumnStat = out.cols[f] || { filled: 0, distinct: 0, dupRows: 0, top: {} };
      cur.filled += c.filled;
      cur.distinct += c.distinct;
      cur.dupRows += c.dupRows;
      for (const [k, v] of Object.entries(c.top || {})) cur.top[k] = (cur.top[k] || 0) + v;
      if (c.lenBuckets) {
        cur.lenBuckets = cur.lenBuckets || {};
        for (const [k, v] of Object.entries(c.lenBuckets)) cur.lenBuckets[k] = (cur.lenBuckets[k] || 0) + v;
      }
      if (c.sum !== undefined) {
        cur.sum = Math.round(((cur.sum || 0) + c.sum) * 100) / 100;
        cur.nonZero = (cur.nonZero || 0) + (c.nonZero || 0);
        if (c.min !== null && c.min !== undefined) cur.min = cur.min === null || cur.min === undefined || c.min < cur.min ? c.min : cur.min;
        if (c.max !== null && c.max !== undefined) cur.max = cur.max === null || cur.max === undefined || c.max > cur.max ? c.max : cur.max;
      }
      out.cols[f] = cur;
    }
  }
  return out;
}

export function valueColor(label: string, idx: number): string {
  const l = label.toLowerCase();
  if (label === '(Trống)' || l.includes('trống')) return '#cbd5e1';
  if (/^(đạt|đã duyệt|đã kiểm chứng|tiếp tục|đã xác nhận|đã đối chiếu|chi tiết)/.test(l)) return '#00b87a';
  if (/(lỗi|vượt|trùng|thiếu|chưa đạt|bãi bỏ)/.test(l)) return '#ED1C24';
  if (/(chưa|chờ|cần|bổ sung|tính thử|đang|ngắn)/.test(l)) return '#f99c00';
  return HCMUTE_CHART_COLORS[idx % 5];
}

export function toSegments(m: Record<string, number> | undefined, maxSlices = 6) {
  const entries = Object.entries(m || {}).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const top = entries.slice(0, maxSlices);
  const rest = entries.slice(maxSlices).reduce((s, [, v]) => s + v, 0);
  if (rest > 0) top.push(['Khác', rest]);
  return top.map(([label, value], i) => ({ label, value, color: label === 'Khác' ? '#a7c7e7' : valueColor(label, i) }));
}

function toTopRows(m: Record<string, number> | undefined, limit = 12) {
  return Object.entries(m || {})
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, value], i) => ({ key: `${i}-${label}`, label, value, hint: `${label}: ${formatNumber(value)} dòng` }));
}

/** Sinh danh sách thẻ biểu đồ cho TẤT CẢ tiêu đề cột của biểu đang chọn. */
export function buildAllColumnCards(params: {
  sheetKey: string;
  sheetLabel: string;
  columns: SheetColumnAnalyticsMeta[];
  merged: AnalyticsSheetStat;
  units: AnalyticsUnitRow[];
  selectedUnit: AnalyticsUnitRow | null;
  onSelectUnit: (code: string) => void;
}): ChartSpec[] {
  const { sheetKey, sheetLabel, columns, merged, units, selectedUnit, onSelectUnit } = params;
  const statOf = (u: AnalyticsUnitRow) => u.sheetStats?.[sheetKey] || EMPTY_SHEET_STAT;
  const colOf = (u: AnalyticsUnitRow, f: string) => statOf(u).cols?.[f] || EMPTY_COL;

  return columns.map((col): ChartSpec => {
    const cs = merged.cols[col.field] || EMPTY_COL;
    const fillPct = pct(cs.filled, merged.rows);
    const nonBlankEntries = Object.entries(cs.top).filter(([k, v]) => k !== '(Trống)' && v > 0);
    const distinctShown = selectedUnit ? cs.distinct : Math.max(nonBlankEntries.length, cs.distinct > 0 ? nonBlankEntries.length : 0);
    const title = `Cột ${col.colLetter} · ${col.headerName}`;
    const kw = `${sheetLabel} ${sheetKey} cot ${col.colLetter} ${col.headerName} ${col.field}`.toLowerCase();

    if (col.kind === 'number') {
      const sum = cs.sum || 0;
      const avg = cs.filled > 0 ? Math.round((sum / cs.filled) * 10) / 10 : 0;
      const range = cs.min !== null && cs.min !== undefined && cs.max !== null && cs.max !== undefined ? `${formatNumber(cs.min)}–${formatNumber(cs.max)}` : '0';
      const useDist = Boolean(col.discreteNumber || selectedUnit || nonBlankEntries.length <= 4);
      const meta = col.discreteNumber
        ? `Min–Max ${range} · ${fillPct}% điền`
        : `Tổng ${formatNumber(sum)} · TB ${formatNumber(avg)}`;
      const node = useDist
        ? (Object.keys(cs.top).length <= 5
            ? <DonutChart segments={toSegments(cs.top, 5)} centerLabel="Dòng" />
            : <HorizontalBarChart color="#0072BC" rows={toTopRows(cs.top, 10)} />)
        : (
            <HorizontalBarChart
              color="#004776"
              onSelect={onSelectUnit}
              rows={units
                .map((u) => ({ key: u.unitCode, label: u.unitCode, value: colOf(u, col.field).sum || 0, hint: `${u.unitNameVi} · ${colOf(u, col.field).filled} dòng` }))
                .filter((r) => r.value !== 0)
                .sort((a, b) => b.value - a.value)}
            />
          );
      return { id: `col-${sheetKey}-${col.field}`, zone: 'bottom', span: useDist && Object.keys(cs.top).length <= 5 ? 'third' : 'half', title, keywords: `${kw} so tong trung binh`, meta, node };
    }

    if (col.kind === 'id') {
      const meta = `${formatNumber(cs.filled)}/${formatNumber(merged.rows)} (${fillPct}%)${cs.dupRows > 0 ? ` · Trùng ${cs.dupRows}` : ''}`;
      if (!selectedUnit) {
        return {
          id: `col-${sheetKey}-${col.field}`, zone: 'bottom', span: 'half', title, keywords: `${kw} ma dinh danh`, meta,
          node: (
            <HorizontalBarChart
              color="#0072BC"
              onSelect={onSelectUnit}
              rows={units
                .map((u) => ({ key: u.unitCode, label: u.unitCode, value: colOf(u, col.field).filled, hint: `${u.unitNameVi}: ${colOf(u, col.field).filled}/${statOf(u).rows} dòng` }))
                .filter((r) => r.value > 0)
                .sort((a, b) => b.value - a.value)}
            />
          )
        };
      }
      const uniqueValid = Math.max(0, cs.filled - cs.dupRows);
      const empty = Math.max(0, merged.rows - cs.filled);
      return {
        id: `col-${sheetKey}-${col.field}`, zone: 'bottom', span: 'third', title, keywords: `${kw} ma dinh danh duy nhat`, meta,
        node: <DonutChart centerLabel="Dòng" segments={[
          { label: 'Mã duy nhất', value: uniqueValid, color: '#00b87a' },
          ...(cs.dupRows > 0 ? [{ label: 'Dòng trùng mã', value: cs.dupRows, color: '#ED1C24' }] : []),
          ...(empty > 0 ? [{ label: '(Trống)', value: empty, color: '#cbd5e1' }] : [])
        ]} />
      };
    }

    if (col.kind === 'text') {
      const repeated = nonBlankEntries.filter(([, c]) => c >= 2);
      const meta = `${formatNumber(cs.filled)}/${formatNumber(merged.rows)} (${fillPct}%)${repeated.length > 0 ? ` · ${repeated.length} mẫu lặp` : ''}`;
      if (repeated.length >= 2) {
        return {
          id: `col-${sheetKey}-${col.field}`, zone: 'bottom', span: 'half', title, keywords: `${kw} noi dung`, meta,
          node: <HorizontalBarChart color="#0072BC" rows={toTopRows(cs.top, 10)} />
        };
      }
      return {
        id: `col-${sheetKey}-${col.field}`, zone: 'bottom', span: 'third', title, keywords: `${kw} do chi tiet noi dung`, meta,
        node: <DonutChart segments={toSegments(cs.lenBuckets, 4)} centerLabel="Dòng" />
      };
    }

    const totalKeys = Object.keys(cs.top).filter((k) => (cs.top[k] || 0) > 0).length;
    const useDonut = totalKeys > 0 && totalKeys <= 6 && (col.kind === 'status' || col.kind === 'select' || totalKeys <= 4);
    const meta = `${fillPct}% điền · ${formatNumber(distinctShown)} giá trị`;
    return {
      id: `col-${sheetKey}-${col.field}`,
      zone: 'bottom',
      span: useDonut ? 'third' : 'half',
      title,
      keywords: `${kw} phan bo danh muc`,
      meta,
      node: useDonut
        ? <DonutChart segments={toSegments(cs.top, 6)} centerLabel="Dòng" />
        : <HorizontalBarChart color="#0072BC" rows={toTopRows(cs.top, 10)} />
    };
  });
}
