import type { AnalyticsUnitRow } from '@/types/bgh-analytics';

export interface YearlyMatrixRow {
  key: string;
  unitCode: string;
  unitNameVi: string;
  maVtvl: string;
  tenVtvl: string;
  pl1Code: string;
  isEmptyUnit?: boolean;
  d1_2026: number;
  pp2_2026: number;
  c3_2026: number;
  d2_2027: number | null;
  d2_2028: number | null;
  d2_2029: number | null;
  d2_2030: number | null;
  d2_2031: number | null;
}

export type YearlySortField =
  | 'unitCode'
  | 'maVtvl'
  | 'd1_2026'
  | 'pp2_2026'
  | 'c3_2026'
  | 'd2_2027'
  | 'd2_2028'
  | 'd2_2029'
  | 'd2_2030'
  | 'd2_2031';

export interface YearlyUnitGroup {
  unitCode: string;
  unitNameVi: string;
  isEmptyUnit: boolean;
  vtvlCount: number;
  d1_2026: number;
  pp2_2026: number;
  c3_2026: number;
  d2_2027: number | null;
  d2_2028: number | null;
  d2_2029: number | null;
  d2_2030: number | null;
  d2_2031: number | null;
  rows: YearlyMatrixRow[];
}

export const r2 = (n: number) => Math.round(n * 100) / 100;

export function buildYearlyMatrixRows(units: AnalyticsUnitRow[]): YearlyMatrixRow[] {
  const out: YearlyMatrixRow[] = [];
  for (const u of units) {
    const byVtvl = new Map<string, YearlyMatrixRow>();
    const ensureRow = (code: string, pl1: string, name: string): YearlyMatrixRow => {
      const k = code.trim().toUpperCase();
      let row = byVtvl.get(k);
      if (!row) {
        row = {
          key: `${u.unitCode}__${k}`,
          unitCode: u.unitCode,
          unitNameVi: u.unitNameVi,
          maVtvl: code,
          tenVtvl: name,
          pl1Code: pl1 || code,
          d1_2026: 0,
          pp2_2026: 0,
          c3_2026: 0,
          d2_2027: null,
          d2_2028: null,
          d2_2029: null,
          d2_2030: null,
          d2_2031: null
        };
        byVtvl.set(k, row);
      }
      if (!row.tenVtvl && name) row.tenVtvl = name;
      return row;
    };

    for (const v of u.vtvlRows || []) {
      if (!v.code || (!v.inC1 && v.current === 0 && v.needed === 0 && (v.convertedPp2 ?? 0) === 0)) continue;
      const row = ensureRow(v.code, v.pl1Code || v.code, v.name);
      row.d1_2026 = r2(v.current);
      row.pp2_2026 = r2(v.convertedPp2 ?? 0);
      row.c3_2026 = r2(v.needed);
    }

    for (const d of u.d2Rows || []) {
      if (!d.maVtvl) continue;
      const row = ensureRow(d.maVtvl, d.pl1Code || d.maVtvl, d.tenVtvl);
      if (d.year === '2027') row.d2_2027 = r2((row.d2_2027 ?? 0) + d.need);
      else if (d.year === '2028') row.d2_2028 = r2((row.d2_2028 ?? 0) + d.need);
      else if (d.year === '2029') row.d2_2029 = r2((row.d2_2029 ?? 0) + d.need);
      else if (d.year === '2030') row.d2_2030 = r2((row.d2_2030 ?? 0) + d.need);
      else if (d.year === '2031') row.d2_2031 = r2((row.d2_2031 ?? 0) + d.need);
    }

    if (byVtvl.size === 0) {
      out.push({
        key: `${u.unitCode}__EMPTY`,
        unitCode: u.unitCode,
        unitNameVi: u.unitNameVi,
        maVtvl: '',
        tenVtvl: '',
        pl1Code: '',
        isEmptyUnit: true,
        d1_2026: 0,
        pp2_2026: 0,
        c3_2026: 0,
        d2_2027: null,
        d2_2028: null,
        d2_2029: null,
        d2_2030: null,
        d2_2031: null
      });
    } else {
      out.push(...byVtvl.values());
    }
  }
  return out;
}

export function groupYearlyRowsByUnit(
  rows: YearlyMatrixRow[],
  sortKey: YearlySortField = 'unitCode',
  asc = true
): YearlyUnitGroup[] {
  const byUnit = new Map<string, YearlyMatrixRow[]>();
  for (const r of rows) {
    const list = byUnit.get(r.unitCode);
    if (list) list.push(r);
    else byUnit.set(r.unitCode, [r]);
  }

  const groups: YearlyUnitGroup[] = [];
  for (const [unitCode, unitRows] of byUnit.entries()) {
    const validRows = unitRows.filter((r) => !r.isEmptyUnit);
    const isEmptyUnit = validRows.length === 0;
    let d1 = 0, pp2 = 0, c3 = 0, y27 = 0, y28 = 0, y29 = 0, y30 = 0, y31 = 0;
    let has27 = false, has28 = false, has29 = false, has30 = false, has31 = false;

    for (const r of validRows) {
      d1 += r.d1_2026;
      pp2 += r.pp2_2026;
      c3 += r.c3_2026;
      if (r.d2_2027 !== null) { y27 += r.d2_2027; has27 = true; }
      if (r.d2_2028 !== null) { y28 += r.d2_2028; has28 = true; }
      if (r.d2_2029 !== null) { y29 += r.d2_2029; has29 = true; }
      if (r.d2_2030 !== null) { y30 += r.d2_2030; has30 = true; }
      if (r.d2_2031 !== null) { y31 += r.d2_2031; has31 = true; }
    }

    const sortedChildren = [...validRows].sort((a, b) => {
      if (sortKey === 'unitCode') {
        return a.maVtvl.localeCompare(b.maVtvl, 'vi', { numeric: true });
      }
      if (sortKey === 'maVtvl') {
        const cmp = a.maVtvl.localeCompare(b.maVtvl, 'vi', { numeric: true });
        return asc ? cmp : -cmp;
      }
      const av = a[sortKey] ?? -1;
      const bv = b[sortKey] ?? -1;
      if (av !== bv) return asc ? av - bv : bv - av;
      return a.maVtvl.localeCompare(b.maVtvl, 'vi', { numeric: true });
    });

    groups.push({
      unitCode,
      unitNameVi: unitRows[0]?.unitNameVi || unitCode,
      isEmptyUnit,
      vtvlCount: validRows.length,
      d1_2026: r2(d1),
      pp2_2026: r2(pp2),
      c3_2026: r2(c3),
      d2_2027: has27 ? r2(y27) : null,
      d2_2028: has28 ? r2(y28) : null,
      d2_2029: has29 ? r2(y29) : null,
      d2_2030: has30 ? r2(y30) : null,
      d2_2031: has31 ? r2(y31) : null,
      rows: sortedChildren
    });
  }

  return groups.sort((a, b) => {
    if (sortKey === 'unitCode' || sortKey === 'maVtvl') {
      const cmp = a.unitCode.localeCompare(b.unitCode, 'vi', { numeric: true });
      return sortKey === 'unitCode' && !asc ? -cmp : cmp;
    }
    if (a.isEmptyUnit !== b.isEmptyUnit) return a.isEmptyUnit ? 1 : -1;
    const av = a[sortKey] ?? -1;
    const bv = b[sortKey] ?? -1;
    if (av !== bv) return asc ? av - bv : bv - av;
    return a.unitCode.localeCompare(b.unitCode, 'vi', { numeric: true });
  });
}
