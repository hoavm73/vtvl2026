import {
  getSheetColumnsMeta,
  SHEET_ANALYTICS_CONFIG,
  type SheetColumnAnalyticsMeta
} from '@/configs/analytics-sheet-config';
import type { AnalyticsColumnStat, AnalyticsSheetStat } from '@/types/bgh-analytics';

type Row = Record<string, unknown>;
const MAX_CAT_TOP = 18;
const MAX_TEXT_DUP_TOP = 12;
const MAX_TEXT_SAMPLE = 6;
const MAX_VAL_LEN = 64;

const isBlank = (v: unknown) => v === undefined || v === null || String(v).trim() === '';

function cleanLabel(raw: unknown): string {
  const s = String(raw ?? '').replace(/\s+/g, ' ').trim();
  return s.length > MAX_VAL_LEN ? `${s.slice(0, MAX_VAL_LEN - 1)}…` : s;
}

function parseFiniteNum(v: unknown): number | null {
  if (isBlank(v)) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const cleaned = String(v).trim().replace(/,/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function buildColumnStat(rows: Row[], col: SheetColumnAnalyticsMeta): AnalyticsColumnStat {
  const freq = new Map<string, number>();
  const exactSet = new Set<string>();
  let filled = 0;
  let sum = 0;
  let nonZero = 0;
  let min: number | null = null;
  let max: number | null = null;
  const lenBuckets: Record<string, number> =
    col.kind === 'text'
      ? { 'Chi tiết (>100 ký tự)': 0, 'Đầy đủ (30–100 ký tự)': 0, 'Ngắn (<30 ký tự)': 0 }
      : {};

  for (const r of rows) {
    const raw = r[col.field];
    if (isBlank(raw)) continue;
    filled += 1;
    const rawTrim = String(raw).replace(/\s+/g, ' ').trim();
    exactSet.add(rawTrim);

    if (col.kind === 'number') {
      const n = parseFiniteNum(raw);
      if (n !== null) {
        const rounded = Math.round(n * 100) / 100;
        sum += n;
        if (n !== 0) nonZero += 1;
        min = min === null || rounded < min ? rounded : min;
        max = max === null || rounded > max ? rounded : max;
        const lbl = String(rounded);
        freq.set(lbl, (freq.get(lbl) || 0) + 1);
        continue;
      }
    }

    if (col.kind === 'text') {
      if (rawTrim.length > 100) lenBuckets['Chi tiết (>100 ký tự)'] += 1;
      else if (rawTrim.length >= 30) lenBuckets['Đầy đủ (30–100 ký tự)'] += 1;
      else lenBuckets['Ngắn (<30 ký tự)'] += 1;
    }

    const label = cleanLabel(rawTrim);
    freq.set(label, (freq.get(label) || 0) + 1);
  }

  const empty = rows.length - filled;
  if (col.kind === 'text' && empty > 0) lenBuckets['(Trống)'] = empty;

  const sorted = Array.from(freq.entries()).sort((a, b) => b[1] - a[1]);
  let picked: Array<[string, number]>;
  if (col.kind === 'id' || col.kind === 'text') {
    const dups = sorted.filter(([, c]) => c >= 2).slice(0, MAX_TEXT_DUP_TOP);
    const singles = sorted.filter(([, c]) => c === 1).slice(0, MAX_TEXT_SAMPLE);
    picked = [...dups, ...singles];
  } else {
    picked = sorted.slice(0, MAX_CAT_TOP);
  }
  const top = Object.fromEntries(picked);
  if (empty > 0) top['(Trống)'] = empty;

  const base: AnalyticsColumnStat = {
    filled,
    distinct: exactSet.size,
    dupRows: Math.max(0, filled - exactSet.size),
    top
  };
  if (col.kind === 'text') {
    base.lenBuckets = Object.fromEntries(Object.entries(lenBuckets).filter(([, c]) => c > 0));
  }
  if (col.kind === 'number') {
    base.sum = Math.round(sum * 100) / 100;
    base.nonZero = nonZero;
    base.min = min;
    base.max = max;
  }
  return base;
}

/** Thống kê chỉ-đọc theo từng biểu & toàn bộ tiêu đề cột của 1 đơn vị (không ghi CSDL). */
export function buildSheetStats(data: Record<string, Row[]> | undefined): Record<string, AnalyticsSheetStat> {
  const out: Record<string, AnalyticsSheetStat> = {};
  for (const cfg of SHEET_ANALYTICS_CONFIG) {
    const rows = Array.isArray(data?.[cfg.key]) ? (data![cfg.key] as Row[]) : [];
    const columns = getSheetColumnsMeta(cfg.key);
    const cols: Record<string, AnalyticsColumnStat> = {};
    for (const col of columns) {
      cols[col.field] = buildColumnStat(rows, col);
    }
    const requiredInputs = columns.filter((c) => !c.isFormula && c.kind !== 'status' && c.required);
    const measureCols = requiredInputs.length > 0
      ? requiredInputs
      : columns.filter((c) => !c.isFormula && c.kind !== 'status');
    const finalMeasure = measureCols.length > 0 ? measureCols : columns;
    const filledCells = finalMeasure.reduce((s, c) => s + (cols[c.field]?.filled || 0), 0);

    out[cfg.key] = {
      rows: rows.length,
      filledCells,
      totalCells: finalMeasure.length * rows.length,
      cols
    };
  }
  return out;
}
