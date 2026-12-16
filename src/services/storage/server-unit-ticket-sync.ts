import { createHash, randomUUID } from 'crypto';
import { findHcmuteUnit } from '@/configs/hcmute-units';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { buildUnitTicketSyncPlan } from '@/services/tickets/unit-ticket-sync-plan';
import { isWorkbookStatusLocked } from '@/services/workbooks/workbook-lock-guard';
import { withCrossProcessLock } from './server-file-lock';
import { syncUnitTicketsAuthoritative } from './server-ticket-store';
import { getWorkbookById, saveServerWorkbookAndPersist, syncServerWorkbooksFromSupabase, withUnitWorkbookLock } from './server-workbook-store';
import { getCanonicalWorkbookId } from '@/services/context/workbook-context';

const fail = (message: string, code: string, status = 409) => Object.assign(new Error(message), { code, status });

async function loadSyncPlan(unitCode: string) {
  // Both reads are scoped to this unit and fail closed when PostgreSQL cannot be read.
  await syncServerWorkbooksFromSupabase(true, unitCode);
  const tickets = await syncUnitTicketsAuthoritative(unitCode);
  const workbook = getWorkbookById(getCanonicalWorkbookId(unitCode));
  if (!workbook || workbook.unitId.toUpperCase() !== unitCode) throw fail('Đơn vị chưa có bảng tính.', 'WORKBOOK_NOT_FOUND', 404);
  if (isWorkbookStatusLocked(workbook.status) || workbook.status === 'under_review') {
    throw fail('Hồ sơ đang khóa thẩm định. Vui lòng mở lại hồ sơ trước khi đồng bộ.', 'FORBIDDEN_UNIT_APPROVED_LOCKED', 403);
  }
  const plan = buildUnitTicketSyncPlan(unitCode, workbook.currentRevision, workbook.data, tickets);
  plan.summary.snapshot = createHash('sha256').update(JSON.stringify({
    id: workbook.id, revision: workbook.currentRevision, status: workbook.status, data: workbook.data,
    tickets: plan.tickets.map((t) => [t.id, t.updatedAt, t.status, t.currentVersionNo, t.leaderAdjustments, t.maNhiemVu, t.maVtvl, t.maCongViec,
      t.tenCongViec, t.sanPham, t.donViTinh, t.chatLuong, t.canCu, t.soSpNam, t.phutThucTe, t.gioBoSung, t.nguonSoLieu, t.maVtvlPhoiHop, t.coordinatedVtvls])
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])))
  })).digest('hex');
  return { workbook, plan };
}

export async function previewUnitTicketSync(unitCode: string) {
  return (await loadSyncPlan(unitCode)).plan.summary;
}

export async function applyUnitTicketSync(unitCode: string, actorEmail: string, snapshot: string, reason: string, options?: { simulateTxError?: boolean }) {
  return withCrossProcessLock(`ticket_unit_${unitCode}`, () => withUnitWorkbookLock(unitCode, async () => {
    const { workbook, plan } = await loadSyncPlan(unitCode);
    if (plan.summary.snapshot !== snapshot) throw fail('Phiếu hoặc bảng tính đã thay đổi. Vui lòng xem trước lại.', 'SYNC_PREVIEW_STALE');
    if (plan.summary.blockers.length) throw fail('Còn dòng chưa đủ điều kiện đồng bộ. Vui lòng xử lý theo bản xem trước.', 'SYNC_SOURCE_INVALID', 400);
    if (!plan.summary.changedTickets) return { ...plan.summary, workbookWrites: 0 };
    const unit = findHcmuteUnit(unitCode);
    const nextData = recalculateGridFormulas(plan.nextData, unitCode, unit.nameVi);
    const b1Inputs = new Map(plan.nextData.B1.map((r) => [r.id, r]));
    const syncedIds = new Set(plan.tickets.map((t) => t.id));
    nextData.B1 = nextData.B1.map((r) => {
      const input = b1Inputs.get(r.id);
      return { ...input, ...r, ...(!syncedIds.has(String(input?.sourceTicketId || '')) ? { trangThaiPhieu: input?.trangThaiPhieu } : {}) };
    });
    const outputIds = new Set(nextData.B1.map((r) => r.id));
    if (plan.nextData.B1.some((r) => !outputIds.has(r.id))) throw fail('Có dòng B1 chưa thể bảo toàn khi tính lại. Vui lòng rà soát các mã công việc trùng.', 'SYNC_SOURCE_INVALID', 400);
    const message = `Đồng bộ toàn bộ A2/B1 từ ${plan.summary.approvedTickets} phiếu đã duyệt: ${plan.summary.changedTickets} phiếu có thay đổi`;
    nextData.S = [...(nextData.S || []), {
      id: `s-sync-${randomUUID()}`, thoiGian: new Date().toISOString(), nguoiThaoTac: actorEmail,
      bieuThayDoi: 'A2, B1', noiDungThayDoi: message, canCuThayDoi: reason
    }];
    const saved = await saveServerWorkbookAndPersist({
      workbookId: workbook.id, baseRevision: workbook.currentRevision, data: nextData,
      actorEmail, actorTitle: 'Quản trị viên', unitCode, changeSummary: `${message}. ${reason}`, requireAtomicRpc: true,
      simulateTxError: options?.simulateTxError
    });
    if (!saved.success || saved.conflict) throw fail('Xung đột phiên bản bảng tính. Vui lòng xem trước lại.', 'REVISION_CONFLICT');
    return { ...plan.summary, revision: saved.currentRevision!, workbookWrites: 1 };
  }));
}
