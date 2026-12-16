import type { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { buildMergedA2B1Rows } from '@/services/storage/server-ticket-merge-helpers';
import { toCanonicalStatus, type StaffWorkTicket } from '@/types/staff-ticket';
import { getEffectiveTicketValues } from './leader-adjustment-helpers';

export interface UnitTicketSyncSummary {
  unitCode: string;
  revision: number;
  approvedTickets: number;
  changedTickets: number;
  missingA2: number;
  missingB1: number;
  updatedA2: number;
  updatedB1: number;
  preservedA2: number;
  preservedB1: number;
  blockers: string[];
  snapshot: string;
}

const code = (v: unknown) => String(v ?? '').trim().toUpperCase();
const numericFields = new Set(['soSpNam', 'phutThucTe', 'gioBoSung', 'sourceVersion']);
const equal = (a: GenericGridRow, b: GenericGridRow) => Object.keys(b).every((key) =>
  numericFields.has(key) ? Number(a[key]) === Number(b[key]) : String(a[key] ?? '').trim() === String(b[key] ?? '').trim()
);

/** One pass per sheet, keyed by sourceTicketId; legacy task-code matching must be unambiguous. */
export function buildUnitTicketSyncPlan(
  unitCode: string,
  revision: number,
  data: Record<ExcelSheetKey, GenericGridRow[]>,
  unitTickets: StaffWorkTicket[]
) {
  const tickets = unitTickets.filter((t) => code(t.unitCode) === unitCode && toCanonicalStatus(t.status) === 'approved' && !t.isTestData && !t.isArchived);
  const ticketById = new Map(tickets.map((t) => [t.id, t]));
  const allTicketIds = new Set(unitTickets.map((t) => t.id));
  const ticketsByCode = new Map<string, StaffWorkTicket[]>();
  const missions = new Set((data.A1 || []).map((r) => code(r.maNhiemVu)));
  const positions = new Set((data.C1 || []).map((r) => code(r.maVtvl)));
  const blockers: string[] = [];
  for (const t of tickets) {
    const key = code(t.maCongViec);
    const group = ticketsByCode.get(key);
    if (group) group.push(t); else ticketsByCode.set(key, [t]);
    const eff = getEffectiveTicketValues(t);
    if (!key || !missions.has(code(eff.maNhiemVu)) || !positions.has(code(eff.maVtvl))) {
      blockers.push(`${t.maCongViec || t.id}: mã nhiệm vụ/VTVL chưa khớp A1/C1.`);
    }
    if ([eff.soSpNam, eff.phutThucTe, eff.gioBoSung].some((n) => !Number.isFinite(n) || n < 0)) {
      blockers.push(`${t.maCongViec || t.id}: sản lượng hoặc thời gian trên phiếu không hợp lệ.`);
    }
  }
  const changedIds = new Set<string>();
  const summary: UnitTicketSyncSummary = {
    unitCode, revision, approvedTickets: tickets.length, changedTickets: 0,
    missingA2: 0, missingB1: 0, updatedA2: 0, updatedB1: 0, preservedA2: 0, preservedB1: 0,
    blockers, snapshot: ''
  };
  const targets = new Map(tickets.map((t) => [t.id, buildMergedA2B1Rows(t, Math.max(1, t.currentVersionNo || 1))]));
  const rebuild = (sheet: 'A2' | 'B1') => {
    const seen = new Set<string>();
    const rows: GenericGridRow[] = [];
    for (const row of data[sheet] || []) {
      const source = String(row.sourceTicketId || '').trim();
      const id = String(row.id || '');
      const direct = source || (id.startsWith(sheet.toLowerCase() + '-') ? id.slice(3) : '');
      const candidates = ticketsByCode.get(code(row.maCongViec)) || [];
      if (!source && !ticketById.has(direct) && candidates.length > 1) {
        blockers.push(`${row.maCongViec}: dòng ${sheet} chưa có liên kết nguồn nhưng có nhiều phiếu cùng mã.`);
      }
      const match = ticketById.get(direct) || (!source && !allTicketIds.has(direct) && !id.startsWith(`${sheet.toLowerCase()}-tkt-`) && candidates.length === 1 ? candidates[0] : undefined);
      if (!match) {
        summary[sheet === 'A2' ? 'preservedA2' : 'preservedB1']++;
        rows.push(row);
        continue;
      }
      const target = targets.get(match.id)!;
      const expected = sheet === 'A2'
        ? buildMergedA2B1Rows(match, target.a2Row.sourceVersion as number, String(row.dvt || '')).a2Row
        : target.b1Row;
      if (seen.has(match.id)) {
        blockers.push(`${match.maCongViec}: nhiều dòng ${sheet} cùng một phiếu; cần rà soát trước.`);
        rows.push(row);
        continue;
      }
      seen.add(match.id);
      // Preserve extra workbook fields; keep old minute aliases consistent with the canonical field.
      const nextRow = { ...row, ...expected };
      if (sheet === 'B1') for (const alias of ['phutSpThucTe', 'phutSp']) {
        if (row[alias] !== undefined) nextRow[alias] = expected.phutThucTe;
      }
      if (!equal(row, expected) || (sheet === 'B1' && ['phutSpThucTe', 'phutSp'].some((k) => row[k] !== undefined && Number(row[k]) !== Number(expected.phutThucTe)))) {
        summary[sheet === 'A2' ? 'updatedA2' : 'updatedB1']++;
        changedIds.add(match.id);
      }
      rows.push(nextRow);
    }
    for (const t of tickets) if (!seen.has(t.id)) {
      const target = targets.get(t.id)!;
      rows.push(sheet === 'A2' ? target.a2Row : target.b1Row);
      summary[sheet === 'A2' ? 'missingA2' : 'missingB1']++;
      changedIds.add(t.id);
    }
    return rows;
  };
  const A2 = rebuild('A2'), B1 = rebuild('B1');
  const a2Sources = new Set(A2.map((r) => String(r.sourceTicketId || '')).filter(Boolean));
  const b1IdsFromA2 = new Set(A2.filter((r) => r.id.startsWith('a2-')).map((r) => `b1-${r.id.slice(3)}`));
  const manualA2Codes = new Set(A2.filter((r) => !r.sourceTicketId).map((r) => code(r.maCongViec)));
  for (const r of B1) {
    if (!a2Sources.has(String(r.sourceTicketId || '')) && !b1IdsFromA2.has(r.id) && !(!r.sourceTicketId && manualA2Codes.has(code(r.maCongViec)))) {
      blockers.push(`${r.maCongViec || r.id}: dòng B1 ngoài phạm vi không có dòng A2 tương ứng; cần rà soát trước.`);
    }
  }
  summary.changedTickets = changedIds.size;
  return { summary, nextData: { ...data, A2, B1 }, tickets };
}
