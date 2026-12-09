import { GenericGridRow } from '@/components/excel-grid/excel-grid-types';

export interface UnitDashboardMetrics {
  missionCount: number;
  taskCount: number;
  vtvlCount: number;
  totalHours: number;
  convertedWorkDays: number;
  projectedStaff: number;
  currentStaffD1: number;
  totalFte: number;
}

const norm = (v: unknown) => String(v ?? '').trim();

export function computeUnitDashboardMetrics(
  data?: Record<string, GenericGridRow[]> | null
): UnitDashboardMetrics {
  const a1 = Array.isArray(data?.A1) ? data!.A1 : [];
  const a2 = Array.isArray(data?.A2) ? data!.A2 : [];
  const b1 = Array.isArray(data?.B1) ? data!.B1 : [];
  const c1 = Array.isArray(data?.C1) ? data!.C1 : [];
  const c3 = Array.isArray(data?.C3) ? data!.C3 : [];
  const d1 = Array.isArray(data?.D1) ? data!.D1 : [];

  const missionSet = new Set(a1.map((r) => norm(r.maNhiemVu).toUpperCase()).filter(Boolean));
  const missionCount = missionSet.size || a1.filter((r) => norm(r.tenNhiemVu)).length;

  const taskCount = a2.filter((r) => norm(r.maCongViec) || norm(r.tenCongViec)).length;

  const vtvlSet = new Set(c1.map((r) => norm(r.maVtvl).toUpperCase()).filter(Boolean));
  const vtvlCount = vtvlSet.size || c1.filter((r) => norm(r.tenVtvl)).length;

  const b1Hours = b1.reduce((sum, r) => {
    const gt = Number(r.gioTong);
    if (Number.isFinite(gt) && gt > 0) return sum + gt;
    const sp = Number(r.soSpNam) || 0;
    const ph = Number(r.phutSpThucTe ?? r.phutThucTe) || 0;
    const bs = Number(r.gioBoSung) || 0;
    return sum + Math.max(0, (sp * ph) / 60 + bs);
  }, 0);

  const c3Hours = c3.reduce((sum, r) => sum + (Number(r.gioRong) || Number(r.gioB1) || 0), 0);
  const totalHours = Math.round((c3Hours > 0 ? c3Hours : b1Hours) * 10) / 10;
  const convertedWorkDays = Math.round((totalHours / 8) * 10) / 10;

  const projectedStaff = c3.reduce((sum, r) => sum + (Number(r.nguoiCanBoTri) || 0), 0);
  const totalFte = Math.round(c3.reduce((sum, r) => sum + (Number(r.nguoiQuyDoi) || 0), 0) * 100) / 100;
  const currentStaffD1 = d1.filter((r) => norm(r.hoTen) || norm(r.maVtvl)).length;

  return {
    missionCount,
    taskCount,
    vtvlCount,
    totalHours,
    convertedWorkDays,
    projectedStaff,
    currentStaffD1,
    totalFte
  };
}
