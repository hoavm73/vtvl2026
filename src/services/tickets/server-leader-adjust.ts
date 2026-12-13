import { Prisma } from '@prisma/client';
import { findHcmuteUnit } from '@/configs/hcmute-units';
import { StaffWorkTicket, toCanonicalStatus } from '@/types/staff-ticket';
import {
  LeaderAdjustableFieldKey,
  LeaderTicketAdjustment,
  hasLeaderAdjustments,
  sanitizeLeaderAdjustmentFields
} from './leader-adjustment-helpers';
import { isDatabaseConfigured, prisma } from '@/services/storage/prisma';
import { isIsolatedLocalMode } from '@/services/storage/server-ticket-db';
import {
  allocateNextTaskCodeAsync,
  appendTicketStatusHistory,
  bumpTicketMutationWatermark,
  enrichTicket,
  getTicketById,
  getTicketsByUnit,
  loadTickets,
  persistTickets,
  syncSingleTicketFromSupabase
} from '@/services/storage/server-ticket-store';
import { recordReplacedWorkCode } from '@/services/storage/server-coordination-store';
import { applyTicketsToSheetArrays, syncUnitWorkbookIfRevisionChanged } from '@/services/storage/server-ticket-merge-helpers';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { getOrCreateWorkbook, normalizeEmail, saveServerWorkbookAndPersist, withUnitWorkbookLock } from '@/services/storage/server-workbook-store';
import { appendAuditLog, persistAuditLogToSupabase } from '@/services/storage/server-audit-store';
import { invalidateUnitMutationCache } from '@/services/storage/runtime-cache';

export interface SaveLeaderAdjustmentParams {
  ticketId: string;
  fields?: Partial<Record<LeaderAdjustableFieldKey, unknown>>;
  reason?: string;
  clear?: boolean;
  actorEmail: string;
  actorName: string;
  actorRole: 'admin' | 'unit_leader';
  actorUnitCode: string;
}

export async function saveLeaderTicketAdjustment(
  params: SaveLeaderAdjustmentParams
): Promise<{ ok: true; ticket: StaffWorkTicket; workbookSynced: boolean } | { ok: false; status: number; error: string }> {
  const tid = String(params.ticketId || '').trim();
  if (!tid) return { ok: false, status: 400, error: 'Thiếu mã định danh phiếu.' };

  let existing = getTicketById(tid);
  if (!existing) existing = await syncSingleTicketFromSupabase(tid).catch(() => null);
  if (!existing || existing.isArchived) {
    return { ok: false, status: 404, error: 'Không tìm thấy phiếu công việc.' };
  }

  const uc = existing.unitCode.toUpperCase();
  if (params.actorRole !== 'admin' && uc !== params.actorUnitCode.toUpperCase()) {
    return { ok: false, status: 403, error: 'Lãnh đạo đơn vị chỉ được điều chỉnh phiếu thuộc đơn vị mình.' };
  }

  const reason = String(params.reason || '').trim();
  const nowIso = new Date().toISOString();
  let nextAdj: LeaderTicketAdjustment | undefined;

  if (!params.clear) {
    const cleaned = sanitizeLeaderAdjustmentFields(existing, params.fields || {});
    if (Object.keys(cleaned).length === 0) {
      return { ok: false, status: 400, error: 'Chưa có mục nào thay đổi so với bản kê khai gốc của cán bộ.' };
    }
    if (!reason) {
      return { ok: false, status: 400, error: 'Vui lòng nhập lý do hoặc yêu cầu điều chỉnh của Lãnh đạo.' };
    }
    nextAdj = {
      fields: cleaned,
      reason,
      adjustedBy: normalizeEmail(params.actorEmail),
      adjustedByName: params.actorName || params.actorEmail,
      adjustedAt: nowIso
    };
  }

  const prevEffMission = String(existing.leaderAdjustments?.fields?.maNhiemVu || existing.maNhiemVu || '').trim();
  const nextEffMission = String(nextAdj?.fields?.maNhiemVu || existing.maNhiemVu || '').trim();
  const oldWorkCode = String(existing.maCongViec || '').trim();
  const prefixMismatch = Boolean(nextEffMission && oldWorkCode && !oldWorkCode.toUpperCase().startsWith(`${nextEffMission.toUpperCase()}.`));
  const missionChanged = Boolean(nextEffMission && (prevEffMission.toUpperCase() !== nextEffMission.toUpperCase() || prefixMismatch));
  let newWorkCode = oldWorkCode;

  if (missionChanged) {
    const curWb = getOrCreateWorkbook(uc, '01/10/2025–30/9/2026', params.actorEmail);
    newWorkCode = await allocateNextTaskCodeAsync(uc, nextEffMission, curWb.data.A2 || [], getTicketsByUnit(uc, true), existing.id);
  }
  const codeReallocated = Boolean(missionChanged && oldWorkCode && newWorkCode && oldWorkCode !== newWorkCode);

  const updatedTicket: StaffWorkTicket = {
    ...existing,
    maCongViec: newWorkCode || existing.maCongViec,
    leaderAdjustments: nextAdj,
    updatedAt: nowIso
  };

  if (!isIsolatedLocalMode() && isDatabaseConfigured()) {
    await prisma.staff_work_tickets.update({
      where: { id: existing.id },
      data: {
        ...(codeReallocated ? { ma_cong_viec: newWorkCode } : {}),
        leader_adjustments: (nextAdj ? nextAdj : Prisma.DbNull) as unknown as Prisma.InputJsonValue,
        updated_at: new Date(nowIso)
      }
    });
  }

  const store = loadTickets();
  store.set(updatedTicket.id, updatedTicket);
  bumpTicketMutationWatermark(uc);
  persistTickets();

  const curCanon = toCanonicalStatus(existing.status);
  if (codeReallocated) {
    recordReplacedWorkCode({
      surveyId: updatedTicket.id,
      unitCode: uc,
      oldMissionCode: prevEffMission,
      newMissionCode: nextEffMission,
      oldWorkCode,
      newWorkCode,
      status: 'replaced',
      ticketStatusAtChange: curCanon,
      previousVersionNo: existing.currentVersionNo || 1,
      currentVersionNo: existing.currentVersionNo || 1,
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      replacedAt: nowIso
    });
  }

  const codeNote = codeReallocated
    ? `Đổi Mã nhiệm vụ ${prevEffMission} → ${nextEffMission}; cấp lại Mã công việc ${oldWorkCode} → ${newWorkCode}.`
    : '';
  const historyReason = params.clear
    ? [codeNote, 'Hủy nội dung điều chỉnh Cột 3 (quay về bản khai gốc của cán bộ)'].filter(Boolean).join(' ')
    : [codeNote, reason].filter(Boolean).join(' ');

  await appendTicketStatusHistory(updatedTicket, {
    surveyId: updatedTicket.id,
    fromStatus: curCanon,
    toStatus: curCanon,
    action: params.clear ? 'LEADER_ADJUST_CLEAR' : (codeReallocated ? 'CHANGE_MISSION_CODE' : 'LEADER_ADJUST'),
    reason: historyReason,
    actorId: params.actorEmail,
    actorRole: params.actorRole,
    unitId: uc,
    ...(codeReallocated ? { oldMissionCode: prevEffMission, newMissionCode: nextEffMission, oldWorkCode, newWorkCode } : {})
  }).catch(() => {});

  // Nếu phiếu đã duyệt & đã đưa vào A2/B1 → tự động cập nhật ngay dòng A2 & B1 (xóa mã cũ, cập nhật B2_CT/B2 nếu có)
  let workbookSynced = false;
  if (curCanon === 'approved' && updatedTicket.isMergedToB1B2) {
    const unit = findHcmuteUnit(uc);
    await withUnitWorkbookLock(unit.code, async () => {
      await syncUnitWorkbookIfRevisionChanged(unit.code);
      const wb = getOrCreateWorkbook(unit.code, '01/10/2025–30/9/2026', params.actorEmail);
      const { nextData } = applyTicketsToSheetArrays(wb.data, [updatedTicket]);
      if (codeReallocated) {
        nextData.A2 = (nextData.A2 || []).filter((r) => String(r.maCongViec || '').trim() !== oldWorkCode || r.sourceTicketId === updatedTicket.id);
        nextData.B1 = (nextData.B1 || []).filter((r) => String(r.maCongViec || '').trim() !== oldWorkCode || r.sourceTicketId === updatedTicket.id);
        nextData.B2_CT = (nextData.B2_CT || []).map((r) => (String(r.maCongViec || '').trim() === oldWorkCode ? { ...r, maCongViec: newWorkCode } : r));
        nextData.B2 = (nextData.B2 || []).map((r) => (String(r.maCongViec || '').trim() === oldWorkCode ? { ...r, maCongViec: newWorkCode } : r));
      }
      const updatedData = recalculateGridFormulas(nextData, unit.code, unit.nameVi);
      const saved = await saveServerWorkbookAndPersist({
        workbookId: wb.id,
        baseRevision: wb.currentRevision,
        data: updatedData,
        actorEmail: params.actorEmail,
        changeSummary: params.clear
          ? `[Khôi phục bản gốc Cột 2] ${updatedTicket.maCongViec}`
          : `[Lãnh đạo điều chỉnh Cột 3] ${codeReallocated ? `${oldWorkCode} → ${newWorkCode}` : updatedTicket.maCongViec}: ${reason}`,
        unitCode: unit.code
      });
      if (!saved.conflict) workbookSynced = true;
    });
  }

  invalidateUnitMutationCache(uc);
  const audit = appendAuditLog({
    unitCode: uc,
    unitName: findHcmuteUnit(uc).nameVi,
    action: params.clear ? 'HUY_DIEU_CHINH_LANH_DAO' : 'LANH_DAO_DIEU_CHINH_PHIEU',
    targetId: updatedTicket.id,
    targetEntity: 'staff_work_tickets',
    details: params.clear
      ? `Hủy điều chỉnh Cột 3 phiếu ${updatedTicket.maCongViec}`
      : `Lãnh đạo điều chỉnh Cột 3 phiếu ${updatedTicket.maCongViec} (${Object.keys(nextAdj?.fields || {}).join(', ')}): ${reason}`,
    actorEmail: params.actorEmail,
    actorRole: params.actorRole,
    oldValues: existing.leaderAdjustments ? { leaderAdjustments: existing.leaderAdjustments } : {},
    newValues: hasLeaderAdjustments(nextAdj) ? { leaderAdjustments: nextAdj, workbookSynced } : { cleared: true, workbookSynced }
  });
  void persistAuditLogToSupabase(audit).catch(() => {});

  return { ok: true, ticket: enrichTicket(getTicketById(updatedTicket.id) || updatedTicket), workbookSynced };
}
