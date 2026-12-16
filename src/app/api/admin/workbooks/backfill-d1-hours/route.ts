import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import {
  getWorkbookById,
  getWorkbookForUnitReadOnly,
  saveServerWorkbookAndPersist,
  syncServerWorkbooksFromSupabase,
  withUnitWorkbookLock
} from '@/services/storage/server-workbook-store';
import { appendAuditLog, persistAuditLogToSupabase } from '@/services/storage/server-audit-store';
import { invalidateUnitMutationCache } from '@/services/storage/runtime-cache';
import { getCanonicalWorkbookId } from '@/services/context/workbook-context';
import { HCMUTE_UNITS } from '@/configs/hcmute-units';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';

export interface BackfillD1UnitSummary {
  unitCode: string;
  unitNameVi: string;
  totalD1: number;
  updatedRows: number;
  updated1904: number;
  updated1760: number;
  preservedRows: number;
  newRevision?: number;
}

const isBlank = (v: unknown): boolean => v === '' || v === null || v === undefined;

export async function POST(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (!caller.isAdmin) {
    return NextResponse.json(
      { error: 'Chỉ Quản trị viên / Phòng TCNS mới có quyền điền giờ D1 hàng loạt toàn Trường.', code: 'FORBIDDEN_ADMIN_ONLY' },
      { status: 403 }
    );
  }

  let dryRun = true;
  try {
    const body = (await req.json().catch(() => ({}))) as { dryRun?: boolean };
    dryRun = body.dryRun !== false;
  } catch {
    dryRun = true;
  }

  await syncServerWorkbooksFromSupabase(true).catch(() => {});

  let totalD1Rows = 0;
  let totalUpdatedRows = 0;
  let updated1904Rows = 0;
  let updated1760Rows = 0;
  let preservedRows = 0;
  const unitDetails: BackfillD1UnitSummary[] = [];

  for (const unit of HCMUTE_UNITS) {
    const runForUnit = async () => {
      const wb = getWorkbookById(getCanonicalWorkbookId(unit.code)) || getWorkbookForUnitReadOnly(unit.code);
      if (!wb || !wb.data || !Array.isArray(wb.data.D1) || wb.data.D1.length === 0) return;

      const preCalc = recalculateGridFormulas(wb.data as Record<ExcelSheetKey, GenericGridRow[]>, unit.code, unit.nameVi);
      const c1HoursMap = new Map<string, number>();
      for (const c of preCalc.C1 || []) {
        const code = String(c.maVtvl || '').trim().toUpperCase();
        if (!code) continue;
        const std = Number(c.gioChuanPp2) > 0 ? Number(c.gioChuanPp2) : String(c.cheDoLamViec || '').trim() === 'Đặc thù' ? 1760 : 1904;
        c1HoursMap.set(code, std);
      }

      let uUpdated = 0;
      let u1904 = 0;
      let u1760 = 0;
      let uPreserved = 0;

      const nextD1 = wb.data.D1.map((r) => {
        const fBlank = isBlank(r.gioChoVtvl);
        const gBlank = isBlank(r.gioViecKhac);
        if (!fBlank && !gBlank) {
          uPreserved += 1;
          return r;
        }
        const codeUpper = String(r.maVtvl || '').trim().toUpperCase();
        const hasGioRieng = !isBlank(r.gioRieng) && !Number.isNaN(Number(r.gioRieng)) && Number(r.gioRieng) > 0;
        const c1Std = codeUpper ? (c1HoursMap.get(codeUpper) || 1904) : 1904;
        const stdHours = hasGioRieng ? Number(r.gioRieng) : Number(r.gioQuyDoiNam) > 0 ? Number(r.gioQuyDoiNam) : c1Std;

        const nextChoVtvl = fBlank ? stdHours : Number(r.gioChoVtvl);
        const nextViecKhac = gBlank ? 0 : Number(r.gioViecKhac);

        uUpdated += 1;
        if (nextChoVtvl === 1760) u1760 += 1;
        else u1904 += 1;

        return {
          ...r,
          gioChoVtvl: nextChoVtvl,
          gioViecKhac: nextViecKhac
        };
      });

      totalD1Rows += wb.data.D1.length;
      totalUpdatedRows += uUpdated;
      updated1904Rows += u1904;
      updated1760Rows += u1760;
      preservedRows += uPreserved;

      if (uUpdated === 0) return;

      let newRev = wb.currentRevision;
      if (!dryRun) {
        const nextS = [
          {
            id: `s-d1-backfill-${Date.now()}`,
            ky: '01/10/2025–30/9/2026',
            ma: unit.code,
            bieu: '9. D1_NhanLuc',
            ngay: new Date().toLocaleDateString('vi-VN'),
            nguon: 'Danh sách nhân sự chốt 30/9/2026',
            truong: 'Giờ dành cho VTVL & Giờ việc khác',
            giaTriCu: `Đang để trống (${uUpdated} dòng)`,
            giaTriMoi: `Điền tự động theo Giờ quy đổi/năm (${u1904} dòng 1904h, ${u1760} dòng 1760h) và Giờ việc khác = 0`,
            nguoiXacNhan: `Phòng TCNS (${caller.email})`,
            phienBan: `v${(wb.currentRevision || 1) + 1}`
          },
          ...(wb.data.S || []).slice(0, 49)
        ];
        const recalced = recalculateGridFormulas(
          { ...(wb.data as Record<ExcelSheetKey, GenericGridRow[]>), D1: nextD1, S: nextS },
          unit.code,
          unit.nameVi
        );
        const summaryMsg = `Điền mặc định Giờ dành cho VTVL (${u1904} dòng 1904h, ${u1760} dòng 1760h) và Giờ việc khác = 0 cho ${uUpdated} dòng D1 đang trống`;
        const saved = await saveServerWorkbookAndPersist({
          workbookId: wb.id,
          baseRevision: wb.currentRevision,
          data: recalced,
          actorEmail: caller.email,
          actorTitle: 'Phòng TCNS',
          changeSummary: summaryMsg,
          unitCode: unit.code
        });
        if (saved.success) {
          newRev = saved.currentRevision ?? newRev;
          const audit = appendAuditLog({
            workbookId: wb.id,
            unitCode: unit.code,
            unitName: unit.nameVi,
            action: 'DIEN_GIO_D1_MAC_DINH',
            details: summaryMsg,
            actorEmail: caller.email,
            actorRole: caller.role,
            targetEntity: 'workbook',
            targetId: wb.id,
            newValues: { updatedRows: uUpdated, updated1904: u1904, updated1760: u1760, preservedRows: uPreserved, revision: newRev }
          });
          void persistAuditLogToSupabase(audit).catch(() => {});
          invalidateUnitMutationCache(unit.code, wb.id);
        }
      }

      unitDetails.push({
        unitCode: unit.code,
        unitNameVi: unit.nameVi,
        totalD1: wb.data.D1.length,
        updatedRows: uUpdated,
        updated1904: u1904,
        updated1760: u1760,
        preservedRows: uPreserved,
        newRevision: newRev
      });
    };

    if (dryRun) {
      await runForUnit();
    } else {
      await withUnitWorkbookLock(unit.code, runForUnit);
    }
  }

  return NextResponse.json(
    {
      ok: true,
      dryRun,
      unitsAffected: unitDetails.length,
      totalD1Rows,
      totalUpdatedRows,
      updated1904Rows,
      updated1760Rows,
      preservedRows,
      unitDetails
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
