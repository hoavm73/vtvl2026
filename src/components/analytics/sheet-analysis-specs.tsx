'use client';

import React from 'react';
import { findSheetAnalyticsConfig, getSheetColumnsMeta, type SheetColumnAnalyticsMeta } from '@/configs/analytics-sheet-config';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { DonutChart } from './charts/DonutChart';
import { HorizontalBarChart } from './charts/HorizontalBarChart';
import { formatNumber } from './charts/ChartCard';
import type { KpiTile } from './AnalyticsKpiStrip';
import type { ChartSpec } from './school-chart-specs';
import { buildAllColumnCards, EMPTY_SHEET_STAT, mergeSheetStats, pct } from './sheet-column-charts';
import { buildSingleColumnFocus } from './sheet-single-column-focus';

export function buildSheetAnalysis(params: {
  units: AnalyticsUnitRow[];
  selectedUnit: AnalyticsUnitRow | null;
  sheetKey: string;
  colFilter: string;
  showEmptyCols: boolean;
  onSelect: (code: string) => void;
  onSelectColumn: (field: string) => void;
}): { kpis: KpiTile[]; charts: ChartSpec[]; emptyCols: SheetColumnAnalyticsMeta[] } {
  const { units, selectedUnit, sheetKey, colFilter, showEmptyCols, onSelect, onSelectColumn } = params;
  const cfg = findSheetAnalyticsConfig(sheetKey);
  const columns = getSheetColumnsMeta(sheetKey);
  const statOf = (u: AnalyticsUnitRow) => u.sheetStats?.[sheetKey] || EMPTY_SHEET_STAT;
  const scope = selectedUnit ? [selectedUnit] : units;
  const st = mergeSheetStats(scope.map(statOf));

  const focusedCol = colFilter !== 'ALL' ? columns.find((c) => c.field === colFilter) : undefined;
  if (focusedCol) {
    const res = buildSingleColumnFocus({
      sheetKey,
      sheetLabel: cfg.label,
      col: focusedCol,
      merged: st,
      units,
      selectedUnit,
      onSelectUnit: onSelect
    });
    return { ...res, emptyCols: [] };
  }

  const withData = units.filter((u) => statOf(u).rows > 0).length;
  const fillPct = pct(st.filledCells, st.totalCells);
  const incompleteCols = columns.filter((c) => st.rows > 0 && (st.cols[c.field]?.filled || 0) < st.rows).length;
  const kw = `${cfg.label} ${sheetKey}`.toLowerCase();

  const kpis: KpiTile[] = [
    { key: 'rows', label: 'Số dòng dữ liệu', value: formatNumber(st.rows), sub: cfg.label, tone: 'navy', icon: 'vtvl' },
    selectedUnit
      ? { key: 'cols', label: 'Tổng tiêu đề cột', value: formatNumber(columns.length), sub: `${columns.filter((c) => c.required).length} cột bắt buộc *`, tone: 'blue', icon: 'unit' }
      : { key: 'units', label: 'Đơn vị có dữ liệu', value: `${withData}/${units.length}`, sub: `${units.length - withData} đơn vị chưa nhập`, tone: 'blue', icon: 'unit', progress: pct(withData, units.length) },
    { key: 'fill', label: 'Tỷ lệ điền đủ', value: `${fillPct}%`, sub: `${formatNumber(st.filledCells)}/${formatNumber(st.totalCells)} ô nhập liệu`, tone: fillPct >= 90 ? 'green' : fillPct >= 60 ? 'amber' : 'red', icon: 'ticket', progress: fillPct },
    { key: 'miss', label: 'Cột còn ô trống', value: `${incompleteCols}/${columns.length}`, sub: 'tiêu đề cột chưa kín 100%', tone: incompleteCols > 0 ? 'amber' : 'green', icon: 'gap' }
  ];

  for (const [i, f] of cfg.primaryNumFields.slice(0, 2).entries()) {
    const cm = columns.find((c) => c.field === f);
    if (!cm) continue;
    const sum = st.cols[f]?.sum || 0;
    const val = cm.discreteNumber
      ? formatNumber(st.cols[f]?.filled ? Math.round((sum / st.cols[f].filled) * 100) / 100 : 0)
      : formatNumber(sum);
    kpis.push({
      key: `num-${f}`,
      label: cm.headerName,
      value: val,
      sub: cm.discreteNumber ? 'trung bình / dòng' : 'tổng cộng toàn phạm vi',
      tone: i === 0 ? 'violet' : 'green',
      icon: i === 0 ? 'need' : 'staff'
    });
  }

  const extras: KpiTile[] = [
    { key: 'all-cols', label: 'Tổng tiêu đề cột', value: formatNumber(columns.length), sub: 'phân tích từng cột bên dưới', tone: 'violet', icon: 'need' },
    { key: 'avg', label: 'Trung bình dòng/đơn vị', value: formatNumber(selectedUnit ? st.rows : withData ? Math.round((st.rows / withData) * 10) / 10 : 0), sub: 'dòng / đơn vị có dữ liệu', tone: 'navy', icon: 'staff' }
  ];
  for (const e of extras) if (kpis.length < 6 && !kpis.some((k) => k.label === e.label)) kpis.push(e);

  const colFillRows = columns
    .map((c) => {
      const filled = st.cols[c.field]?.filled || 0;
      return {
        key: c.field,
        label: `[${c.colLetter}] ${c.headerName}`,
        value: pct(filled, st.rows),
        hint: `Cột ${c.colLetter} · ${c.headerName}: ${formatNumber(filled)}/${formatNumber(st.rows)} ô đã điền (bấm để xem sâu cột này)`
      };
    })
    .sort((a, b) => a.value - b.value);

  const charts: ChartSpec[] = [
    {
      id: `sheet-${sheetKey}-col-fill`,
      zone: 'top',
      span: 'half',
      title: `Tỷ lệ điền theo từng tiêu đề cột (${columns.length} cột)`,
      keywords: `${kw} ty le dien tieu de cot thieu du lieu`,
      meta: 'Bấm cột để xem sâu',
      node: <HorizontalBarChart unit="%" color="#00b87a" rows={colFillRows} maxRows={20} onSelect={onSelectColumn} />
    }
  ];

  if (!selectedUnit) {
    charts.push({
      id: `sheet-${sheetKey}-rows-unit`,
      zone: 'top',
      span: 'half',
      title: 'Số dòng dữ liệu theo đơn vị',
      keywords: `${kw} so dong don vi`,
      meta: `${withData} đơn vị`,
      node: (
        <HorizontalBarChart
          color="#0072BC"
          onSelect={onSelect}
          rows={[...units]
            .sort((a, b) => statOf(b).rows - statOf(a).rows)
            .map((u) => ({ key: u.unitCode, label: u.unitCode, value: statOf(u).rows, hint: `${u.unitNameVi} · điền đủ ${pct(statOf(u).filledCells, statOf(u).totalCells)}%` }))}
        />
      )
    });
  } else {
    const totalAllCells = columns.length * st.rows;
    const filledAllCells = columns.reduce((s, c) => s + (st.cols[c.field]?.filled || 0), 0);
    charts.push({
      id: `sheet-${sheetKey}-cell-summary`,
      zone: 'top',
      span: 'half',
      title: 'Tình trạng điền toàn bộ ô trong biểu',
      keywords: `${kw} tinh trang o du lieu`,
      meta: `${formatNumber(totalAllCells)} ô`,
      node: (
        <DonutChart
          centerLabel="Ô dữ liệu"
          segments={[
            { label: 'Đã có dữ liệu', value: filledAllCells, color: '#00b87a' },
            { label: 'Còn trống', value: Math.max(0, totalAllCells - filledAllCells), color: '#cbd5e1' }
          ]}
        />
      )
    });
  }

  const populatedCols = columns.filter((c) => (st.cols[c.field]?.filled || 0) > 0);
  const emptyCols = columns.filter((c) => (st.cols[c.field]?.filled || 0) === 0);
  const visibleColumns = showEmptyCols || populatedCols.length === 0 ? columns : populatedCols;

  charts.push(
    ...buildAllColumnCards({
      sheetKey,
      sheetLabel: cfg.label,
      columns: visibleColumns,
      merged: st,
      units,
      selectedUnit,
      onSelectUnit: onSelect
    })
  );

  return { kpis: kpis.slice(0, 6), charts, emptyCols: populatedCols.length > 0 ? emptyCols : [] };
}
