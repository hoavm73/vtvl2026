import { NextRequest, NextResponse } from 'next/server';
import { getServerAdminAuth } from '@/services/storage/server-admin-auth';
import { getCallerSession } from '@/services/storage/server-auth-guard';
import {
  getAllActiveServerWorkbooks,
  deleteServerWorkbook,
  syncServerWorkbooksFromSupabase
} from '@/services/storage/server-workbook-store';
import { syncUnitsFromSupabase } from '@/services/storage/server-unit-store';
import { getActiveHcmuteUnits } from '@/configs/hcmute-units';

export async function GET(req: NextRequest) {
  const caller = await getCallerSession(req);
  const isAuth = caller.isAdmin || (await getServerAdminAuth());
  if (!isAuth) {
    return NextResponse.json(
      { error: 'Yêu cầu quyền Quản trị viên để truy cập dữ liệu này.', code: 'UNAUTHORIZED_ADMIN' },
      { status: 401 }
    );
  }

  const [syncedUnits] = await Promise.all([
    syncUnitsFromSupabase().catch(() => null),
    syncServerWorkbooksFromSupabase()
  ]);
  const activeList = syncedUnits && syncedUnits.length > 0 ? syncedUnits : getActiveHcmuteUnits();
  const activeCodes = new Set(activeList.map((u) => u.code.toUpperCase()));
  const workbooks = getAllActiveServerWorkbooks().filter((w) => activeCodes.has(w.unitId.toUpperCase()));
  const summary = workbooks.map((w) => {
    const parts = Array.isArray(w.participants) ? w.participants : [];
    const latestParticipant = parts[parts.length - 1] || {
      email: 'tcns@hcmute.edu.vn',
      roleLabel: 'Chuyên viên'
    };

    let totalRows = 0;
    let populatedSheetsCount = 0;
    if (w.data) {
      for (const sheetKey of Object.keys(w.data)) {
        const rows = (w.data as Record<string, any[]>)[sheetKey];
        if (Array.isArray(rows) && rows.length > 0) {
          totalRows += rows.length;
          populatedSheetsCount++;
        }
      }
    }

    const revs = Array.isArray(w.revisions) ? w.revisions : [];

    return {
      id: w.id,
      unitCode: w.unitId,
      unitNameVi: w.unitNameVi,
      reportingPeriod: w.reportingPeriod,
      email: latestParticipant.email,
      title: latestParticipant.roleLabel,
      lastSavedAt: w.updatedAt,
      currentRevision: w.currentRevision,
      touchedCells: Array.isArray(w.touchedCells) ? w.touchedCells : [],
      revisionCount: revs.length || 1,
      revisions: revs.map((r) => ({
        revision: r.revision,
        actorEmail: r.actorEmail,
        actorTitle: r.actorTitle,
        changeSummary: r.changeSummary,
        createdAt: r.createdAt
      })),
      totalRows,
      populatedSheetsCount,
      status: w.status
    };
  });

  return NextResponse.json({ workbooks: summary, total: summary.length });
}

export async function DELETE(req: Request) {
  const caller = await getCallerSession(req);
  const isAuth = caller.isAdmin || (await getServerAdminAuth());
  if (!isAuth) {
    return NextResponse.json(
      { error: 'Yêu cầu quyền Quản trị viên để xóa hồ sơ.', code: 'UNAUTHORIZED_ADMIN' },
      { status: 401 }
    );
  }

  try {
    const url = new URL(req.url);
    const workbookId = url.searchParams.get('id');
    if (!workbookId) {
      return NextResponse.json({ error: 'Thiếu mã workbook.' }, { status: 400 });
    }
    const ok = await deleteServerWorkbook(workbookId);
    return NextResponse.json({ success: ok });
  } catch {
    return NextResponse.json({ error: 'Lỗi khi xóa hồ sơ.' }, { status: 500 });
  }
}
