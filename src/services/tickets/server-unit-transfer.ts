import { findHcmuteUnit } from '@/configs/hcmute-units';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { StaffWorkTicket, TicketStatus, toCanonicalStatus } from '@/types/staff-ticket';
import { WorkSurveyUnitTransferRecord } from '@/types/ticket-transfer';
import { getEffectiveTicketValues } from './leader-adjustment-helpers';
import { syncSubmittedCoordinationProjection } from './vtvl-coordination-service';
import { getAllUserAccounts, getUserAccountByEmail, syncAccountsFromSupabase, upsertUserAccount } from '@/services/storage/server-account-store';
import { appendAuditLog, persistAuditLogToSupabase } from '@/services/storage/server-audit-store';
import { recordReplacedWorkCode } from '@/services/storage/server-coordination-store';
import { withCrossProcessLock } from '@/services/storage/server-file-lock';
import { invalidateCacheTags, invalidateUnitMutationCache } from '@/services/storage/runtime-cache';
import { isIsolatedLocalMode, persistTicketToSupabase } from '@/services/storage/server-ticket-db';
import { mergeApprovedTicketToUnitWorkbook } from '@/services/storage/server-ticket-merge';
import {
  allocateNextTaskCodeAsync, appendTicketStatusHistory, bumpTicketMutationWatermark, enrichTicket,
  getTicketById, getTicketsByUnit, loadTickets, persistTickets, syncSingleTicketFromSupabase
} from '@/services/storage/server-ticket-store';
import { recordUnitTransfer } from '@/services/storage/server-ticket-transfer-store';
import { clearLocalMergeLinks, createImmutableSurveyVersion } from '@/services/storage/server-ticket-version-store';
import { invalidateWorkRelationshipsCache } from '@/services/storage/server-work-relationship-store';
import {
  getOrCreateWorkbook, normalizeEmail, saveServerWorkbookAndPersist, syncServerWorkbooksFromSupabase, withUnitWorkbookLock
} from '@/services/storage/server-workbook-store';
import { isDatabaseConfigured, prisma } from '@/services/storage/prisma';

export interface TransferTicketUnitInput {
  ticketId: string;
  toUnitCode: string;
  newMissionCode: string;
  newVtvlCode: string;
  ownerMode: 'move_account' | 'reassign_in_target';
  newOwnerEmail?: string;
  targetStatus: 'draft' | 'submitted' | 'approved';
  reason: string;
  actorEmail: string;
}

export interface TransferTicketUnitResult {
  ticket: StaffWorkTicket;
  transfer: WorkSurveyUnitTransferRecord;
  sourceWorkbookRemovedRows: number;
  sourceWorkbookRevision: number;
  targetWorkbookRevision?: number;
}

async function stripTicketFromSourceWorkbook(existing: StaffWorkTicket, actorEmail: string, toUnitCode: string, reason: string) {
  const fromUnit = findHcmuteUnit(existing.unitCode);
  return withUnitWorkbookLock(fromUnit.code, async () => {
    await syncServerWorkbooksFromSupabase(false, fromUnit.code);
    const wb = getOrCreateWorkbook(fromUnit.code, '01/10/2025–30/9/2026', actorEmail, existing.ownerTitle);
    const curA2 = wb.data.A2 || [];
    const curB1 = wb.data.B1 || [];
    const a2Id = `a2-${existing.id}`;
    const b1Id = `b1-${existing.id}`;
    const matchRow = (r: { id?: string; sourceTicketId?: unknown; maCongViec?: unknown }, rowId: string) =>
      String(r.sourceTicketId || '').trim() === existing.id ||
      r.id === rowId ||
      (!r.sourceTicketId && String(r.maCongViec || '').trim() === existing.maCongViec);

    const matchedA2 = curA2.find((r) => matchRow(r, a2Id));
    const inheritedA2Dvt = matchedA2 ? String(matchedA2.dvt || '').trim() : '';
    const nextA2 = curA2.filter((r) => !matchRow(r, a2Id));
    const nextB1 = curB1.filter((r) => !matchRow(r, b1Id));
    const removedRows = (curA2.length - nextA2.length) + (curB1.length - nextB1.length);

    let rev = wb.currentRevision;
    if (removedRows > 0) {
      const stillHasCode = nextA2.some((r) => String(r.maCongViec || '').trim() === existing.maCongViec);
      const nextB2Ct = stillHasCode
        ? (wb.data.B2_CT || [])
        : (wb.data.B2_CT || []).filter((c) => String(c.maCongViec || '').trim() !== existing.maCongViec);
      const recalculated = recalculateGridFormulas({ ...wb.data, A2: nextA2, B1: nextB1, B2_CT: nextB2Ct }, fromUnit.code, fromUnit.nameVi);
      const saved = await saveServerWorkbookAndPersist({
        workbookId: wb.id, baseRevision: wb.currentRevision, data: recalculated,
        actorEmail, actorTitle: 'Quản trị viên (Phòng TCNS)',
        changeSummary: `[Điều chuyển sang ${toUnitCode}] Gỡ ${existing.maCongViec}: ${reason}`,
        unitCode: fromUnit.code
      });
      if (saved.conflict) throw Object.assign(new Error('Xung đột phiên bản bảng tính đơn vị nguồn khi gỡ công việc.'), { code: 'REVISION_CONFLICT', status: 409 });
      rev = saved.currentRevision || wb.currentRevision;
    }

    clearLocalMergeLinks(existing.id);
    if (!isIsolatedLocalMode() && isDatabaseConfigured()) {
      await prisma.work_survey_merge_links.deleteMany({ where: { survey_id: existing.id } }).catch(() => {});
    }
    return { removedRows, revision: rev, inheritedA2Dvt };
  });
}

export async function executeSingleTicketUnitTransfer(input: TransferTicketUnitInput): Promise<TransferTicketUnitResult> {
  const tid = String(input.ticketId || '').trim();
  const reason = String(input.reason || '').trim();
  if (!tid) throw Object.assign(new Error('Thiếu mã phiếu cần điều chuyển.'), { code: 'MISSING_TICKET_ID', status: 400 });
  if (!reason) throw Object.assign(new Error('Vui lòng nhập lý do điều chuyển công việc.'), { code: 'MISSING_TRANSFER_REASON', status: 400 });

  let initial = getTicketById(tid);
  if (!initial) initial = await syncSingleTicketFromSupabase(tid).catch(() => null);
  if (!initial || initial.isArchived) throw Object.assign(new Error('Không tìm thấy phiếu công việc cần chuyển.'), { code: 'TICKET_NOT_FOUND', status: 404 });

  const fromUnit = findHcmuteUnit(initial.unitCode);
  const toUnit = findHcmuteUnit(input.toUnitCode);
  if (fromUnit.code.toUpperCase() === toUnit.code.toUpperCase()) {
    throw Object.assign(new Error('Đơn vị nhận phải khác đơn vị hiện tại của phiếu.'), { code: 'SAME_UNIT_TRANSFER', status: 400 });
  }

  const newMission = String(input.newMissionCode || '').trim().toUpperCase();
  const newVtvl = String(input.newVtvlCode || '').trim().toUpperCase();
  if (!newMission || !newVtvl) {
    throw Object.assign(new Error('Vui lòng chọn Mã nhiệm vụ (A1) và Mã VTVL chính (C1) của đơn vị nhận.'), { code: 'MISSING_TARGET_CODES', status: 400 });
  }

  await syncAccountsFromSupabase().catch(() => {});
  const [firstLock, secondLock] = [fromUnit.code.toUpperCase(), toUnit.code.toUpperCase()].sort();

  return withCrossProcessLock(`ticket_unit_${firstLock}`, () =>
    withCrossProcessLock(`ticket_unit_${secondLock}`, async () => {
      const store = loadTickets();
      const existing = store.get(tid) || initial!;
      const eff = getEffectiveTicketValues(existing);
      const nowIso = new Date().toISOString();

      await syncServerWorkbooksFromSupabase(false, toUnit.code);
      const toWb = getOrCreateWorkbook(toUnit.code, '01/10/2025–30/9/2026', input.actorEmail, 'Quản trị viên');
      const a1Set = new Set((toWb.data.A1 || []).map((r) => String(r.maNhiemVu || '').trim().toUpperCase()).filter(Boolean));
      const c1Set = new Set((toWb.data.C1 || []).map((r) => String(r.maVtvl || '').trim().toUpperCase()).filter(Boolean));
      if (a1Set.size > 0 && !a1Set.has(newMission)) {
        throw Object.assign(new Error(`Mã nhiệm vụ "${newMission}" không tồn tại trong Biểu A1 của ${toUnit.nameVi}.`), { code: 'INVALID_TARGET_MISSION', status: 400 });
      }
      if (c1Set.size > 0 && !c1Set.has(newVtvl)) {
        throw Object.assign(new Error(`Mã VTVL "${newVtvl}" không tồn tại trong Biểu C1 của ${toUnit.nameVi}.`), { code: 'INVALID_TARGET_VTVL', status: 400 });
      }

      // Xác định người sở hữu phiếu sau điều chuyển (TH1: chuyển cả người vs TH2: người cũ ở lại đơn vị cũ)
      let newOwnerEmail = normalizeEmail(existing.ownerEmail);
      let newOwnerName = existing.ownerName;
      let newOwnerTitle = existing.ownerTitle;
      let movedOwnerAccount = false;

      if (input.ownerMode === 'move_account') {
        const oldAcc = getUserAccountByEmail(existing.ownerEmail);
        if (oldAcc && oldAcc.role !== 'admin' && oldAcc.unitCode.toUpperCase() !== toUnit.code.toUpperCase()) {
          await upsertUserAccount({ ...oldAcc, unitCode: toUnit.code, hasSelectedUnit: true }, true);
          movedOwnerAccount = true;
        }
      } else {
        const requestedOwner = normalizeEmail(input.newOwnerEmail || '');
        const unitAccs = getAllUserAccounts().filter((a) => a.unitCode.toUpperCase() === toUnit.code.toUpperCase() && a.status !== 'suspended');
        const chosenAcc = (requestedOwner ? getUserAccountByEmail(requestedOwner) : null) ||
          unitAccs.find((a) => a.role === 'unit_leader') || unitAccs[0] || null;
        if (chosenAcc) {
          newOwnerEmail = normalizeEmail(chosenAcc.email);
          newOwnerName = chosenAcc.displayName || newOwnerEmail.split('@')[0];
          newOwnerTitle = chosenAcc.role === 'unit_leader' ? 'Lãnh đạo đơn vị' : (chosenAcc.title || 'Cán bộ – Giảng viên');
        } else if (requestedOwner && requestedOwner.includes('@')) {
          newOwnerEmail = requestedOwner;
          newOwnerName = requestedOwner.split('@')[0];
          newOwnerTitle = 'Cán bộ – Giảng viên';
        } else {
          throw Object.assign(new Error(`Không tìm thấy tài khoản người tiếp nhận tại đơn vị ${toUnit.code}. Vui lòng chọn người tiếp nhận.`), { code: 'MISSING_TARGET_OWNER', status: 400 });
        }
      }

      // 1. Gỡ khỏi bộ biểu đơn vị nguồn & tính lại công thức C3/DU_BAO/D2 của đơn vị nguồn
      const stripped = await stripTicketFromSourceWorkbook(existing, input.actorEmail, toUnit.code, reason);
      const resolvedDvt = (eff.donViTinh || '').trim() || stripped.inheritedA2Dvt || '';

      // 2. Cấp mã công việc mới tại đơn vị nhận
      const newWorkCode = await allocateNextTaskCodeAsync(toUnit.code, newMission, toWb.data.A2 || [], getTicketsByUnit(toUnit.code, true), existing.id);

      // 3. Chụp snapshot gốc trước khi đổi đơn vị để người khai gốc & đơn vị cũ xem lại chỉ-đọc
      const preTransferSnapshot: Partial<StaffWorkTicket> = {
        id: existing.id, unitCode: fromUnit.code, ownerEmail: existing.ownerEmail, ownerName: existing.ownerName, ownerTitle: existing.ownerTitle,
        status: existing.status, maNhiemVu: eff.maNhiemVu, maCongViec: existing.maCongViec, tenCongViec: eff.tenCongViec,
        maVtvl: eff.maVtvl, maVtvlPhoiHop: eff.maVtvlPhoiHop, sanPham: eff.sanPham, donViTinh: resolvedDvt || 'Sản phẩm / Hồ sơ',
        chatLuong: eff.chatLuong, canCu: eff.canCu, soSpNam: eff.soSpNam, phutThucTe: eff.phutThucTe, gioBoSung: eff.gioBoSung,
        nguonSoLieu: eff.nguonSoLieu, submittedAt: existing.submittedAt, approvedAt: existing.approvedAt, updatedAt: existing.updatedAt
      };

      const isDraftTarget = input.targetStatus === 'draft';
      const isApprovedTarget = input.targetStatus === 'approved';
      const nextDisplayStatus: TicketStatus = isDraftTarget ? 'Nháp' : isApprovedTarget ? 'Đã duyệt' : 'Đã nộp';
      const nextCanonStatus = isDraftTarget ? 'draft' : isApprovedTarget ? 'approved' : 'submitted';
      const crossUnitCoords = (existing.coordinatedVtvls || []).filter((c) => c.targetUnitCode.toUpperCase() !== fromUnit.code.toUpperCase());

      const updatedTicket: StaffWorkTicket = {
        ...existing,
        unitCode: toUnit.code, unitId: toUnit.code,
        ownerEmail: newOwnerEmail, ownerId: newOwnerEmail, ownerName: newOwnerName, ownerTitle: newOwnerTitle,
        status: nextDisplayStatus,
        maNhiemVu: newMission, maCongViec: newWorkCode, maVtvl: newVtvl,
        maVtvlPhoiHop: '',
        coordinatedVtvls: crossUnitCoords,
        tenCongViec: eff.tenCongViec, sanPham: eff.sanPham, donViTinh: resolvedDvt,
        chatLuong: eff.chatLuong, canCu: eff.canCu, soSpNam: eff.soSpNam,
        phutThucTe: eff.phutThucTe, gioBoSung: eff.gioBoSung, nguonSoLieu: eff.nguonSoLieu,
        leaderAdjustments: undefined, sortOrder: undefined,
        isMergedToB1B2: false, a2RowId: undefined, b1RowId: undefined, b2RowId: undefined,
        mergedAt: undefined, mergedBy: undefined, mergedByName: undefined,
        submittedAt: isDraftTarget ? undefined : (existing.submittedAt || nowIso),
        resubmittedAt: undefined,
        approvedAt: isApprovedTarget ? nowIso : undefined,
        approvedBy: isApprovedTarget ? normalizeEmail(input.actorEmail) : undefined,
        approvedByName: undefined,
        lastChangeSummary: `Điều chuyển từ ${fromUnit.code} (${existing.maCongViec}) sang ${toUnit.code} (${newWorkCode}): ${reason}`,
        updatedAt: nowIso
      };

      await persistTicketToSupabase(updatedTicket, false);
      store.set(updatedTicket.id, updatedTicket);
      bumpTicketMutationWatermark(fromUnit.code);
      bumpTicketMutationWatermark(toUnit.code);
      persistTickets();

      // 4. Ghi bảng lưu vết điều chuyển, bảng mã thay thế, phiên bản mới (khi Chờ duyệt / Đã duyệt) & lịch sử
      const transferRec = await recordUnitTransfer({
        surveyId: updatedTicket.id, fromUnitCode: fromUnit.code, toUnitCode: toUnit.code,
        oldMissionCode: eff.maNhiemVu, newMissionCode: newMission, oldWorkCode: existing.maCongViec, newWorkCode,
        oldVtvlCode: eff.maVtvl, newVtvlCode: newVtvl, oldOwnerEmail: existing.ownerEmail, oldOwnerName: existing.ownerName,
        newOwnerEmail, newOwnerName, movedOwnerAccount, targetStatus: input.targetStatus,
        reason, snapshot: preTransferSnapshot, transferredBy: input.actorEmail, transferredAt: nowIso
      });

      const prevVerNo = existing.currentVersionNo || 0;
      let nextVerNo = prevVerNo;
      if (!isDraftTarget) {
        const ver = await createImmutableSurveyVersion({
          surveyId: updatedTicket.id, ticket: updatedTicket, submittedBy: input.actorEmail, submittedAt: nowIso,
          changeSummary: updatedTicket.lastChangeSummary
        });
        nextVerNo = ver.versionNo;
        if (crossUnitCoords.length > 0) await syncSubmittedCoordinationProjection(updatedTicket, ver).catch(() => {});
      }
      invalidateWorkRelationshipsCache();

      recordReplacedWorkCode({
        surveyId: updatedTicket.id, unitCode: toUnit.code, oldMissionCode: eff.maNhiemVu, newMissionCode: newMission,
        oldWorkCode: existing.maCongViec, newWorkCode, status: 'replaced', ticketStatusAtChange: toCanonicalStatus(existing.status),
        previousVersionNo: prevVerNo, currentVersionNo: nextVerNo,
        actorEmail: input.actorEmail, actorRole: 'admin', replacedAt: nowIso
      });

      await appendTicketStatusHistory(updatedTicket, {
        surveyId: updatedTicket.id, fromStatus: toCanonicalStatus(existing.status), toStatus: nextCanonStatus,
        action: 'TRANSFER_UNIT', reason: `[${fromUnit.code} → ${toUnit.code}] ${reason}`,
        actorId: input.actorEmail, actorRole: 'admin', unitId: toUnit.code,
        oldMissionCode: eff.maNhiemVu, newMissionCode: newMission, oldWorkCode: existing.maCongViec, newWorkCode,
        previousVersionNo: prevVerNo, currentVersionNo: nextVerNo
      });

      // 5. Tiếp tục theo đúng quy trình Phiếu -> Biểu hiện có: nếu chuyển vào Phiếu Đã duyệt thì chạy luồng gộp Phiếu -> Biểu chuẩn
      let targetRev: number | undefined;
      let finalTicket = enrichTicket(store.get(updatedTicket.id) || updatedTicket);
      if (isApprovedTarget && !updatedTicket.isTestData) {
        const merged = await mergeApprovedTicketToUnitWorkbook(updatedTicket.id, input.actorEmail);
        finalTicket = merged.ticket;
        targetRev = merged.unitWorkbookRevision;
      }

      invalidateUnitMutationCache(fromUnit.code);
      invalidateUnitMutationCache(toUnit.code);
      invalidateCacheTags(['tickets', 'workbooks', 'overview-stats', 'unit-monitor', 'coordination', 'accounts']);

      for (const uc of [fromUnit.code, toUnit.code]) {
        const uInfo = findHcmuteUnit(uc);
        const log = appendAuditLog({
          unitCode: uc, unitName: uInfo.nameVi, action: 'ĐIỀU_CHUYỂN_PHIẾU_ĐƠN_VỊ',
          targetId: updatedTicket.id, targetEntity: 'staff_work_tickets',
          details: `Điều chuyển phiếu ${existing.maCongViec} (${fromUnit.code}) → ${newWorkCode} (${toUnit.code}, trạng thái phiếu: ${nextDisplayStatus}), người phụ trách: ${newOwnerEmail}. Lý do: ${reason}`,
          actorEmail: input.actorEmail, actorRole: 'admin'
        });
        void persistAuditLogToSupabase(log).catch(() => {});
      }

      return {
        ticket: finalTicket,
        transfer: transferRec,
        sourceWorkbookRemovedRows: stripped.removedRows,
        sourceWorkbookRevision: stripped.revision,
        targetWorkbookRevision: targetRev
      };
    })
  );
}
