import { NextRequest, NextResponse } from 'next/server';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import { getWorkbookById, syncServerWorkbooksFromSupabase } from '@/services/storage/server-workbook-store';
import { getCanonicalWorkbookId } from '@/services/context/workbook-context';
import { getActiveHcmuteUnits } from '@/configs/hcmute-units';
import { syncUnitsFromSupabase } from '@/services/storage/server-unit-store';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { deriveReviewMetaFromWorkbook } from '@/services/workbooks/workbook-history-service';
import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';

export interface SchoolExportUnitWorkbook {
  unitCode: string;
  unitNameVi: string;
  group: string;
  revision: number;
  reviewStatus: string;
  data: Record<ExcelSheetKey, GenericGridRow[]>;
}

export async function GET(req: NextRequest) {
  const caller = await getCallerSession(req);
  if (!caller.isAuthenticated) {
    return NextResponse.json({ error: 'Yêu cầu đăng nhập.', code: 'UNAUTHORIZED' }, { status: 401 });
  }
  if (!caller.isAdmin) {
    return NextResponse.json(
      { error: 'Chỉ Quản trị viên / Phòng TCNS mới có quyền xuất tổng hợp toàn Trường.', code: 'FORBIDDEN_ADMIN_ONLY' },
      { status: 403 }
    );
  }

  const scope = (req.nextUrl.searchParams.get('scope') || 'all').trim().toLowerCase();
  await Promise.all([
    syncUnitsFromSupabase().catch(() => {}),
    syncServerWorkbooksFromSupabase(true).catch(() => {})
  ]);

  const units: SchoolExportUnitWorkbook[] = [];
  for (const unit of getActiveHcmuteUnits()) {
    const wb = getWorkbookById(getCanonicalWorkbookId(unit.code));
    if (!wb || !wb.data) continue;
    const reviewMeta = deriveReviewMetaFromWorkbook(wb, []);
    const st = reviewMeta.status;
    if (scope === 'submitted' && st === 'chua_gui') continue;
    if (scope === 'approved' && st !== 'dat_yeu_cau' && st !== 'da_khoa') continue;

    const normalized = recalculateGridFormulas(
      wb.data as Record<ExcelSheetKey, GenericGridRow[]>,
      unit.code,
      unit.nameVi
    );
    units.push({
      unitCode: unit.code,
      unitNameVi: unit.nameVi,
      group: unit.group,
      revision: wb.currentRevision || 1,
      reviewStatus: st,
      data: normalized
    });
  }

  return NextResponse.json(
    { ok: true, scope, totalUnits: units.length, exportedAt: new Date().toISOString(), units },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
