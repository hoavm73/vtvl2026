import { GenericGridRow } from './excel-grid-types';

const SO_HOA_TYPES = new Set(['Số hóa', 'Cải tiến quy trình', '']);
const isBlank = (v: unknown): boolean => v === '' || v === null || v === undefined;
const toOptNum = (v: unknown): number | '' => {
  if (isBlank(v)) return '';
  const n = Number(v);
  return Number.isNaN(n) ? '' : n;
};
const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * Chuẩn hóa Biểu 5. B2_CT_TacDong theo đủ 19 cột A–S chuẩn HD07.
 * Tương thích ngược 100% với dữ liệu cũ chỉ có `gioBienDong` (không làm mất giờ,
 * gắn nhãn nhẹ "Cần bổ sung SP/Phút" theo Cách 1 để đơn vị/TCNS dễ rà soát).
 */
export function normalizeB2CtRows(
  b2CtRows: GenericGridRow[] | undefined,
  existingA2: GenericGridRow[],
  updatedB1: GenericGridRow[]
): GenericGridRow[] {
  const a2VtvlLookup = new Map(existingA2.map((t) => [String(t.maCongViec || '').trim(), String(t.maVtvl || '')]));
  const b1HoursByTask = new Map<string, number>();
  for (const b of updatedB1) {
    const code = String(b.maCongViec || '').trim();
    if (!code) continue;
    b1HoursByTask.set(code, round2((b1HoursByTask.get(code) || 0) + (Number(b.gioTong) || 0)));
  }

  return (Array.isArray(b2CtRows) ? b2CtRows : []).map((r) => {
    const taskCode = String(r.maCongViec || '').trim();
    const maVtvl = a2VtvlLookup.get(taskCode) || String(r.maVtvl || '');
    const loaiTacDong = String(r.loaiTacDong || '').trim();
    const spApDung = toOptNum(r.spApDung);
    const phutTruoc = toOptNum(r.phutTruoc);
    const phutSau = toOptNum(r.phutSau);
    const rawDirectReduce = toOptNum(r.gioGiamTrucTiep);
    const rawNewWork = toOptNum(r.gioViecMoi);
    const legacyDiff = !isBlank(r.gioBienDong) && !Number.isNaN(Number(r.gioBienDong)) ? Number(r.gioBienDong) : 0;

    const hasQuantified =
      typeof spApDung === 'number' &&
      typeof phutTruoc === 'number' &&
      typeof phutSau === 'number' &&
      spApDung > 0;

    let gioGiamTrucTiep: number | '' = rawDirectReduce;
    let gioViecMoi: number | '' = rawNewWork;
    let calcReduce = 0;
    let calcIncrease = 0;

    if (hasQuantified) {
      const deltaHours = round2((spApDung * (phutTruoc - phutSau)) / 60);
      if (deltaHours >= 0) {
        calcReduce = deltaHours;
        gioGiamTrucTiep = deltaHours;
      } else {
        calcIncrease = Math.abs(deltaHours);
      }
      if (typeof rawNewWork === 'number' && rawNewWork > 0) {
        calcIncrease = round2(calcIncrease + rawNewWork);
      }
    } else {
      if (typeof rawDirectReduce === 'number') {
        calcReduce = Math.max(0, round2(rawDirectReduce));
      } else if (legacyDiff < 0) {
        calcReduce = round2(Math.abs(legacyDiff));
        gioGiamTrucTiep = calcReduce;
      }
      if (typeof rawNewWork === 'number') {
        calcIncrease = Math.max(0, round2(rawNewWork));
      } else if (legacyDiff > 0) {
        calcIncrease = round2(legacyDiff);
        gioViecMoi = calcIncrease;
      }
    }

    const ky = String(r.ky || '').trim() || '01/10/2025–30/9/2026';
    const coSoB1 = String(r.coSoB1 || '').trim() || 'Trước thực hiện';
    const trangThai = String(r.trangThai || '').trim() || 'Đã kiểm chứng';
    const doiChieuTrung = String(r.doiChieuTrung || '').trim() || 'Đã đối chiếu';
    const isReferenceOnly = trangThai === 'Ước lượng tham khảo';

    const gioGiamHopLe = isReferenceOnly ? 0 : calcReduce;
    const gioTangHopLe = isReferenceOnly ? 0 : calcIncrease;
    const gioBienDong = round2(gioTangHopLe - gioGiamHopLe);

    const b1Hours = b1HoursByTask.get(taskCode) || 0;
    let kiemTra = 'ĐẠT';
    if (!taskCode) kiemTra = 'THIẾU MÃ CÔNG VIỆC';
    else if (b1Hours > 0 && gioGiamHopLe > b1Hours) kiemTra = 'GIỜ GIẢM VƯỢT GIỜ B1';
    else if (isReferenceOnly) kiemTra = 'THAM KHẢO – KHÔNG TÍNH';
    else if (doiChieuTrung === 'Chờ đối chiếu') kiemTra = 'CHỜ SOÁT TRÙNG';
    else if (!hasQuantified && gioGiamHopLe > 0 && loaiTacDong !== 'Công việc mới phát sinh') {
      kiemTra = 'Cần bổ sung SP/Phút';
    }

    return {
      ...r,
      maCongViec: taskCode,
      maVtvl,
      spApDung,
      phutTruoc,
      phutSau,
      gioGiamTrucTiep,
      gioViecMoi,
      ky,
      coSoB1,
      trangThai,
      gioGiamHopLe,
      gioTangHopLe,
      gioBienDong,
      kiemTra,
      kinhPhiTruoc: toOptNum(r.kinhPhiTruoc),
      kinhPhiSau: toOptNum(r.kinhPhiSau),
      doiChieuTrung
    };
  });
}

/**
 * Tổng hợp Biểu 6. B2_ThayDoi theo đúng 9 cột A–I chuẩn HD07 từ Biểu 5. B2_CT_TacDong,
 * đồng thời giữ tương thích ngược các trường `gioGiam`, `gioMoi`, `gioB1`, `gioSauTacDong`.
 */
export function computeB2SummaryRows(
  updatedB2Ct: GenericGridRow[],
  existingA2: GenericGridRow[],
  updatedB1: GenericGridRow[],
  prevB2: GenericGridRow[] | undefined
): GenericGridRow[] {
  const b2Map = new Map((prevB2 || []).map((r) => [String(r.maCongViec || '').trim(), r]));
  const activeTaskCodes = Array.from(new Set([
    ...updatedB2Ct.map((c) => String(c.maCongViec || '').trim()).filter(Boolean),
    ...(prevB2 || []).filter((b) => (Number(b.gioMoi ?? b.gioViecMoi) || 0) > 0).map((b) => String(b.maCongViec || '').trim()).filter(Boolean)
  ]));

  return activeTaskCodes.map((taskCode, idx) => {
    const existing = b2Map.get(taskCode);
    const b1Matches = updatedB1.filter((b) => String(b.maCongViec || '').trim() === taskCode);
    const a2Item = existingA2.find((a) => String(a.maCongViec || '').trim() === taskCode);
    const b1Hours = round2(b1Matches.reduce((acc, b) => acc + (Number(b.gioTong) || 0), 0));
    const ctMatches = updatedB2Ct.filter((c) => String(c.maCongViec || '').trim() === taskCode);

    let gioGiamSoHoa = 0;
    let gioGiamThue = 0;
    let gioViecMoi = 0;
    for (const c of ctMatches) {
      const red = Number(c.gioGiamHopLe) || 0;
      const inc = Number(c.gioTangHopLe) || 0;
      if (SO_HOA_TYPES.has(String(c.loaiTacDong || '').trim())) gioGiamSoHoa += red;
      else gioGiamThue += red;
      gioViecMoi += inc;
    }
    if (ctMatches.length === 0 && existing) {
      gioViecMoi = Math.max(0, Number(existing.gioMoi ?? existing.gioViecMoi) || 0);
    }

    gioGiamSoHoa = round2(gioGiamSoHoa);
    gioGiamThue = round2(gioGiamThue);
    gioViecMoi = round2(gioViecMoi);
    const gioTacDongRong = round2(gioViecMoi - gioGiamSoHoa - gioGiamThue);
    const gioSauTacDong = Math.max(0, round2(b1Hours + gioTacDongRong));

    const trangThai = ctMatches.some((c) => String(c.trangThai || '') !== 'Đã kiểm chứng')
      ? 'Chưa kiểm chứng'
      : (existing?.trangThai || 'Đã kiểm chứng');
    const canhBao = ctMatches.some((c) => c.kiemTra === 'GIỜ GIẢM VƯỢT GIỜ B1')
      ? 'GIỜ GIẢM VƯỢT GIỜ B1'
      : ctMatches.some((c) => c.kiemTra === 'Cần bổ sung SP/Phút')
      ? 'Cần bổ sung SP/Phút'
      : 'ĐẠT';

    return {
      id: existing?.id || `b2-${taskCode}-${idx + 1}`,
      maCongViec: taskCode,
      maVtvl: a2Item?.maVtvl || b1Matches[0]?.maVtvl || existing?.maVtvl || '',
      gioGiamSoHoa,
      gioGiamThue,
      gioViecMoi,
      gioTacDongRong,
      trangThai,
      soDongChiTiet: ctMatches.length,
      canhBao,
      // Tương thích ngược trường cũ
      gioB1: b1Hours,
      gioGiam: gioTacDongRong,
      gioMoi: gioViecMoi,
      gioSauTacDong,
      tyLeThayDoi: b1Hours > 0 ? `${Math.round((gioTacDongRong / b1Hours) * 100)}%` : '0%',
      doiChieuTrung: existing?.doiChieuTrung || 'Đã đối chiếu'
    };
  });
}
