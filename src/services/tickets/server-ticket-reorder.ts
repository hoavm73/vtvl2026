import { isDatabaseConfigured, withPgTransaction } from '@/services/storage/prisma';
import { appendAuditLog, persistAuditLogToSupabase } from '@/services/storage/server-audit-store';
import { invalidateUnitMutationCache } from '@/services/storage/runtime-cache';
import {
  bumpTicketMutationWatermark,
  getTicketsByUnit,
  loadTickets,
  persistTickets,
  syncUnitTicketsAuthoritative
} from '@/services/storage/server-ticket-store';
import { getWorkbookForUnitReadOnly, saveServerWorkbookAndPersist, withUnitWorkbookLock } from '@/services/storage/server-workbook-store';
import { isWorkbookStatusLocked } from '@/services/workbooks/workbook-lock-guard';
import { GenericGridRow } from '@/components/excel-grid/excel-grid-types';

export interface ReorderMissionResult {
  ok: true;
  updated: number;
  workbookReordered: boolean;
  workbookLocked: boolean;
}

const norm = (v: unknown) => String(v ?? '').trim().toUpperCase();

/** Hoán vị các dòng thuộc danh sách mã (giữ nguyên vị trí các dòng khác) theo thứ tự mới. */
export function permuteRowsByCodes(rows: GenericGridRow[], orderedCodes: string[]): { rows: GenericGridRow[]; changed: boolean } {
  const rank = new Map(orderedCodes.map((c, i) => [c, i]));
  const slots: number[] = [];
  const picked: GenericGridRow[] = [];
  rows.forEach((r, i) => {
    if (rank.has(norm(r.maCongViec))) { slots.push(i); picked.push(r); }
  });
  if (picked.length < 2) return { rows, changed: false };
  const sorted = [...picked].sort((a, b) => (rank.get(norm(a.maCongViec)) ?? 0) - (rank.get(norm(b.maCongViec)) ?? 0));
  const next = [...rows];
  let changed = false;
  slots.forEach((slot, k) => {
    if (next[slot] !== sorted[k]) changed = true;
    next[slot] = sorted[k];
  });
  return { rows: next, changed };
}

/**
 * Lưu thứ tự hiển thị công việc trong một nhiệm vụ (KHÔNG đổi mã công việc) và đồng bộ thứ tự dòng tại Biểu A2 & B1.
 * Hồ sơ đã phê duyệt/lưu trữ chỉ cập nhật thứ tự phiếu, không chạm bảng tính.
 */
export async function reorderMissionTickets(params: {
  unitCode: string;
  missionCode: string;
  orderedIds: string[];
  actorEmail: string;
  actorRole: string;
}): Promise<ReorderMissionResult | { ok: false; status: number; error: string }> {
  const uc = norm(params.unitCode);
  const mission = norm(params.missionCode);
  if (!uc || !mission) return { ok: false, status: 400, error: 'Thiếu mã đơn vị hoặc mã nhiệm vụ.' };

  await syncUnitTicketsAuthoritative(uc).catch(() => []);
  const inMission = getTicketsByUnit(uc).filter((t) => norm(t.maNhiemVu) === mission);
  if (inMission.length === 0) return { ok: false, status: 404, error: 'Không tìm thấy công việc thuộc nhiệm vụ này.' };

  const byId = new Map(inMission.map((t) => [t.id, t]));
  const requested = Array.from(new Set((params.orderedIds || []).map((id) => String(id))));
  if (requested.some((id) => !byId.has(id))) {
    return { ok: false, status: 400, error: 'Danh sách sắp xếp có phiếu không thuộc nhiệm vụ hoặc đơn vị đã chọn. Vui lòng tải lại trang.' };
  }
  const rest = inMission
    .filter((t) => !requested.includes(t.id))
    .sort((a, b) => (a.sortOrder ?? 1e9) - (b.sortOrder ?? 1e9) || a.maCongViec.localeCompare(b.maCongViec, 'vi', { numeric: true }));
  const finalOrder = [...requested.map((id) => byId.get(id)!), ...rest];
  const assignments = finalOrder.map((t, i) => ({ id: t.id, sortOrder: (i + 1) * 10 }));

  if (isDatabaseConfigured()) {
    await withPgTransaction(async (client) => {
      for (const a of assignments) {
        await client.query('UPDATE public.staff_work_tickets SET sort_order = $2 WHERE id = $1 AND unit_code = $3', [a.id, a.sortOrder, uc]);
      }
    });
  }
  const store = loadTickets();
  for (const a of assignments) {
    const t = store.get(a.id);
    if (t) store.set(a.id, { ...t, sortOrder: a.sortOrder });
  }
  persistTickets();
  bumpTicketMutationWatermark(uc);
  invalidateUnitMutationCache(uc);

  // Đồng bộ thứ tự dòng tại Biểu A2 & B1 theo mã công việc (chỉ hoán vị các dòng của nhiệm vụ này)
  const orderedCodes = finalOrder.map((t) => norm(t.maCongViec)).filter(Boolean);
  let workbookReordered = false;
  let workbookLocked = false;
  await withUnitWorkbookLock(uc, async () => {
    const wb = getWorkbookForUnitReadOnly(uc);
    if (!wb || wb.isDeleted) return;
    if (isWorkbookStatusLocked(wb.status)) { workbookLocked = true; return; }
    const a2 = permuteRowsByCodes(Array.isArray(wb.data?.A2) ? wb.data.A2 : [], orderedCodes);
    const b1 = permuteRowsByCodes(Array.isArray(wb.data?.B1) ? wb.data.B1 : [], orderedCodes);
    if (!a2.changed && !b1.changed) return;
    const res = await saveServerWorkbookAndPersist({
      workbookId: wb.id, baseRevision: wb.currentRevision, data: { ...wb.data, A2: a2.rows, B1: b1.rows },
      actorEmail: params.actorEmail, actorTitle: 'Sắp xếp thứ tự công việc', unitCode: uc,
      changeSummary: `Sắp xếp lại thứ tự ${orderedCodes.length} công việc của nhiệm vụ ${mission} tại Biểu A2 & B1`
    });
    workbookReordered = Boolean(res.success);
    invalidateUnitMutationCache(uc, wb.id);
  });

  const log = appendAuditLog({
    unitCode: uc, unitName: uc, action: 'REORDER_MISSION_TASKS',
    details: `Sắp xếp thứ tự ${assignments.length} công việc của nhiệm vụ ${mission}${workbookReordered ? ' (đã đồng bộ Biểu A2 & B1)' : ''}.`,
    actorEmail: params.actorEmail, actorRole: params.actorRole, targetEntity: 'staff_work_tickets', targetId: mission
  });
  void persistAuditLogToSupabase(log).catch(() => {});
  return { ok: true, updated: assignments.length, workbookReordered, workbookLocked };
}
