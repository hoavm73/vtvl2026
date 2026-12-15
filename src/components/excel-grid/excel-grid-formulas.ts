import { ExcelSheetKey, GenericGridRow } from './excel-grid-types';
import { findPl1Item } from '@/configs/hcmute-pl1-builder';
import { normalizeC2Rows, normalizeD1Rows } from './excel-c2-d1-helpers';

export function recalculateGridFormulas(
  prev: Record<ExcelSheetKey, GenericGridRow[]>,
  unitCode: string,
  unitNameVi: string
): Record<ExcelSheetKey, GenericGridRow[]> {
  const numOr = (v: unknown, fb: number): number => (v !== undefined && v !== null && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : fb);
  const next = { ...prev };

  // 0. Khi A1 trống: chỉ xóa dòng A2/B1 nhập tay mồ côi, bảo toàn dòng đã gộp từ phiếu duyệt (sourceTicketId)
  if ((next.A1 || []).length === 0) {
    const keep = (r: GenericGridRow) => Boolean(r.sourceTicketId) || /^(a2|b1)-/.test(String(r.id || ''));
    next.A2 = (next.A2 || []).filter(keep); next.B1 = (next.B1 || []).filter(keep);
    if (next.A2.length === 0) { next.B2_CT = []; next.B2 = []; }
  }
  if ((next.C1 || []).length === 0) { next.C2 = []; next.C3 = []; next.D1 = []; next.DU_BAO = []; next.D2 = []; }

  // 1. Sync tasks from A2 to B1 & B2 if missing, and sync maVtvl
  const existingA2 = next.A2 || [];
  const b1ByTicket = new Map((next.B1 || []).filter((r) => r.sourceTicketId).map((r) => [String(r.sourceTicketId), r]));
  const b1ById = new Map((next.B1 || []).filter((r) => r.id).map((r) => [String(r.id), r]));
  const b1ByTask = new Map((next.B1 || []).filter((r) => !r.sourceTicketId).map((r) => [String(r.maCongViec), r]));
  const updatedB1: GenericGridRow[] = existingA2.map((t, idx) => {
    const mappedB1Id = t.id && String(t.id).startsWith('a2-') ? `b1-${String(t.id).slice(3)}` : undefined;
    const existing = (t.sourceTicketId ? b1ByTicket.get(String(t.sourceTicketId)) : undefined) || (mappedB1Id ? b1ById.get(mappedB1Id) : undefined) || (!t.sourceTicketId ? b1ByTask.get(String(t.maCongViec)) : undefined);
    const qty = existing?.soSpNam !== undefined && existing?.soSpNam !== null && existing?.soSpNam !== '' ? Number(existing.soSpNam) : '';
    const mins = existing?.phutThucTe !== undefined && existing?.phutThucTe !== null && existing?.phutThucTe !== '' ? Number(existing.phutThucTe) : '';
    const extraVal = existing?.gioBoSung === '' || existing?.gioBoSung === null || existing?.gioBoSung === undefined ? '' : (Number(existing.gioBoSung) || 0);
    const extra = typeof extraVal === 'number' ? extraVal : 0;
    const hours = (typeof qty === 'number' && typeof mins === 'number' && qty > 0 && mins > 0) ? Math.round((qty * mins / 60) * 10) / 10 : 0;
    const total = Math.round((hours + extra) * 10) / 10;
    const rawGiaiTrinh = String(existing?.giaiTrinhKhacChuan || '');
    let b1Alert = total > 0 ? 'ĐẠT' : 'CHƯA ĐẠT';
    if (rawGiaiTrinh.trim() !== '' && !rawGiaiTrinh.trim().startsWith('Đã xác nhận:')) {
      b1Alert = 'CHỜ XÁC NHẬN KHÁC CHUẨN';
    }
    return {
      id: existing?.id || `b1-sync-${idx + 1}`,
      ...(existing?.sourceTicketId || t.sourceTicketId ? { sourceTicketId: existing?.sourceTicketId || t.sourceTicketId } : {}),
      ...(existing?.sourceVersion || t.sourceVersion ? { sourceVersion: existing?.sourceVersion || t.sourceVersion } : {}),
      maCongViec: t.maCongViec,
      maVtvl: t.maVtvl,
      soSpNam: qty,
      phutThucTe: mins,
      gioBoSung: extraVal,
      gioSp: hours,
      gioTong: total,
      nguon: existing?.nguon ?? '',
      ppThucTe: existing?.ppThucTe ?? '',
      phutApDung: mins !== '' ? mins : 0,
      canhBao: b1Alert,
      giaiTrinhKhacChuan: rawGiaiTrinh,
      trangThaiPhieu: t.trangThaiPhieu || existing?.trangThaiPhieu || 'Đã nộp'
    };
  });
  next.B1 = updatedB1;

  // 2. Sync B2_CT (maVtvl tra cứu từ A2) & B2 (tổng hợp động theo danh mục công việc biến động)
  const a2VtvlLookup = new Map(existingA2.map((t) => [String(t.maCongViec), String(t.maVtvl || '')]));
  const updatedB2Ct: GenericGridRow[] = (next.B2_CT || []).map((c) => ({
    ...c,
    maVtvl: a2VtvlLookup.get(String(c.maCongViec)) || (c.maVtvl as string) || ''
  }));
  next.B2_CT = updatedB2Ct;

  const b2Map = new Map((next.B2 || []).map((r) => [String(r.maCongViec), r]));
  const activeTaskCodes = Array.from(new Set([
    ...updatedB2Ct.map((c) => String(c.maCongViec || '').trim()).filter(Boolean),
    ...(next.B2 || []).filter((b) => (Number(b.gioMoi) || 0) > 0).map((b) => String(b.maCongViec || '').trim()).filter(Boolean)
  ]));

  const updatedB2: GenericGridRow[] = activeTaskCodes.map((taskCode, idx) => {
    const existing = b2Map.get(taskCode);
    const b1Matches = updatedB1.filter((b) => b.maCongViec === taskCode);
    const b1Item = b1Matches[0];
    const a2Item = existingA2.find((a) => a.maCongViec === taskCode);
    const b1Hours = Math.round(b1Matches.reduce((acc, b) => acc + (Number(b.gioTong) || 0), 0) * 10) / 10;
    const ctMatches = updatedB2Ct.filter((c) => c.maCongViec === taskCode);
    const sumVar = ctMatches.reduce((acc, c) => acc + (Number(c.gioBienDong) || 0), 0);
    const newHoursVal = existing?.gioMoi === '' || existing?.gioMoi === null || existing?.gioMoi === undefined ? '' : (Number(existing.gioMoi) || 0);
    const newHours = typeof newHoursVal === 'number' ? newHoursVal : 0;
    const finalHours = Math.max(0, Math.round((b1Hours + sumVar + newHours) * 10) / 10);
    return {
      id: existing?.id || `b2-${taskCode}-${idx + 1}`,
      maCongViec: taskCode,
      maVtvl: a2Item?.maVtvl || b1Item?.maVtvl || existing?.maVtvl || '',
      gioB1: b1Hours,
      gioGiam: sumVar,
      gioMoi: newHoursVal,
      gioSauTacDong: finalHours,
      tyLeThayDoi: b1Hours > 0 ? `${Math.round((sumVar / b1Hours) * 100)}%` : '0%',
      trangThai: existing?.trangThai || 'Đã kiểm chứng',
      doiChieuTrung: existing?.doiChieuTrung || 'Đã đối chiếu'
    };
  });
  next.B2 = updatedB2;

  // 3. Sync positions from C1 into C3, DU_BAO, D2
  const c1Positions: GenericGridRow[] = (next.C1 || []).map((c): GenericGridRow => {
    const mode = String(c.cheDoLamViec || '').trim();
    const resolvedStd = mode === 'Đặc thù' ? 1760 : mode.startsWith('Phổ biến') ? 1904 : (Number(c.gioChuanPp2) || 1904);
    const pl1 = findPl1Item(String(c.maVtvl || ''));
    const rawName = String(c.tenVtvl || '').trim();
    const resolvedName = pl1 && (!rawName || rawName === pl1.titleOrRole) ? pl1.positionName : c.tenVtvl;
    return {
      ...c, tenVtvl: resolvedName, nhomVtvl4: c.nhomVtvl4 || pl1?.vtvlGroup4 || '', maNgach: c.maNgach || pl1?.tt31OrNgachCode || '',
      gioChuanPp2: resolvedStd, kiemTra: resolvedStd > 0 ? 'ĐẠT' : 'LỖI'
    };
  });
  next.C1 = c1Positions;
  next.C2 = normalizeC2Rows(next.C2, c1Positions);
  const c3Map = new Map((next.C3 || []).map((r) => [String(r.maVtvl), r]));
  const updatedC3: GenericGridRow[] = c1Positions.map((c, idx) => {
    const vCode = String(c.maVtvl);
    const existing = c3Map.get(vCode);
    const stdHours = Number(c.gioChuanPp2) || 1904;
    const sumB1 = updatedB1.filter((b) => b.maVtvl === vCode).reduce((acc, b) => acc + (Number(b.gioTong) || 0), 0);
    const sumB2 = updatedB2.filter((b) => b.maVtvl === vCode).reduce((acc, b) => acc + (Number(b.gioGiam) || 0), 0);
    const netHours = Math.max(0, Math.round(sumB1 + sumB2));
    const isQl = vCode.includes('QL') || vCode.includes('LD') || String(c.canCuQuyGio).includes('PP1') || String(existing?.phuongPhap || '').includes('PP1');
    const fteCalc = Math.round((netHours / stdHours) * 100) / 100;
    const qlPeople = numOr(existing?.nguoiPp1, vCode.includes('QL43') || vCode.includes('PTP') || vCode.includes('PTK') ? 2 : 1);
    const people = numOr(existing?.nguoiCanBoTri, isQl ? qlPeople : Math.max(1, Math.ceil(fteCalc)));
    return {
      id: existing?.id || `c3-sync-${idx + 1}`,
      maVtvl: vCode,
      phuongPhap: existing?.phuongPhap || (isQl ? 'PP1' : 'PP2'),
      gioB1: Math.round(sumB1),
      gioB2: Math.round(sumB2),
      gioRong: netHours,
      gioPp2: stdHours,
      nguoiQuyDoi: fteCalc,
      nguoiPp1: isQl ? qlPeople : 0,
      nguoiCanBoTri: people,
      nguonGiaiTrinh: ['Theo QĐ 2266/QĐ-ĐHCNKT', 'Số VTVL áp dụng theo PP1; QĐ 2266, PL18 và BMTCV&KNL'].includes(String(existing?.nguonGiaiTrinh || '').trim()) || String(existing?.nguonGiaiTrinh || '').startsWith('Kết quả đo lường khối lượng công việc tại Biểu B1 kỳ') ? '' : (existing?.nguonGiaiTrinh ?? ''),
      canhBao: 'ĐẠT',
      trangThai: existing?.trangThai || 'Đã kiểm chứng'
    };
  });
  next.C3 = updatedC3;

  // 4. DU_BAO_5_NAM (Đồng bộ động nhu cầu năm cơ sở từ C3 & tự sinh đủ 5 năm 2027-2031 khi đơn vị nhập mới C1)
  const FORECAST_YEARS = ['2027', '2028', '2029', '2030', '2031'];
  const existingDuBaoMap = new Map((next.DU_BAO || []).map((r) => [`${String(r.maVtvl || '')}_${String(r.nam || '')}`, r]));
  const duBaoSourceRows: GenericGridRow[] = [];
  const seenDuBaoKeys = new Set<string>();
  for (const r of next.DU_BAO || []) {
    const key = `${String(r.maVtvl || '')}_${String(r.nam || '')}`;
    seenDuBaoKeys.add(key);
    duBaoSourceRows.push(r);
  }
  c1Positions.forEach((c, idx) => {
    const vCode = String(c.maVtvl || '').trim();
    if (!vCode) return;
    for (const yr of FORECAST_YEARS) {
      const key = `${vCode}_${yr}`;
      if (!seenDuBaoKeys.has(key) && !existingDuBaoMap.has(key)) {
        seenDuBaoKeys.add(key);
        duBaoSourceRows.push({ id: `dubao-${vCode}-${yr}-${idx + 1}`, maVtvl: vCode, nam: yr, bienDong: '', noiDungThayDoi: '', canCuNguon: '' });
      }
    }
  });
  const duBaoLookupRaw = new Map(duBaoSourceRows.map((r) => [`${String(r.maVtvl || '')}_${String(r.nam || '')}`, r]));
  const cumNeedMap = new Map<string, number>();
  c1Positions.forEach((c) => {
    const vCode = String(c.maVtvl || '').trim();
    const c3Match = updatedC3.find((row) => row.maVtvl === vCode);
    let run = numOr(c3Match?.nguoiCanBoTri, 1);
    for (const yr of FORECAST_YEARS) {
      const r = duBaoLookupRaw.get(`${vCode}_${yr}`);
      const raw = r?.bienDong;
      run = Math.max(0, Math.round((run + (raw !== '' && raw !== null && raw !== undefined ? Number(raw) : 0)) * 100) / 100);
      cumNeedMap.set(`${vCode}_${yr}`, run);
    }
  });
  const updatedDuBao: GenericGridRow[] = duBaoSourceRows.map((r) => {
    const vCode = String(r.maVtvl || ''), yr = String(r.nam || '');
    const c3Match = updatedC3.find((c) => c.maVtvl === vCode);
    const basePeople = numOr(c3Match?.nguoiCanBoTri, numOr(r.nguoiC3, 1));
    const isMissing = r.bienDong === '' || r.bienDong === null || r.bienDong === undefined;
    const need = cumNeedMap.get(`${vCode}_${yr}`) ?? Math.max(0, basePeople + (Number(r.bienDong) || 0));
    return {
      ...r,
      noiDungThayDoi: String(r.noiDungThayDoi || '').trim() === 'Duy trì ổn định quy mô nhiệm vụ năm cơ sở' ? '' : (r.noiDungThayDoi ?? ''),
      canCuNguon: String(r.canCuNguon || '').trim() === 'Chiến lược phát triển HCM-UTE 2026–2030' ? '' : (r.canCuNguon ?? ''),
      nguoiC3: basePeople,
      nguoiCanBoTriNam: need,
      kiemTra: isMissing ? 'THIẾU BIẾN ĐỘNG (NHẬP 0 NẾU KHÔNG ĐỔI)' : 'ĐẠT'
    };
  });
  next.DU_BAO = updatedDuBao;

  // 5. D2_PhuongAn (Tự động đồng bộ số người cần bố trí từ 10. DU_BAO_5_NAM & tự sinh đủ 5 năm khi nhập mới C1)
  const duBaoLookup = new Map(updatedDuBao.map((d) => [`${d.maVtvl}_${d.nam}`, d]));
  const d1Staff = normalizeD1Rows(next.D1, c1Positions, unitNameVi);
  next.D1 = d1Staff;
  const d2SourceRows: GenericGridRow[] = [];
  const seenD2Keys = new Set<string>();
  for (const r of next.D2 || []) {
    const key = `${String(r.maVtvl || '')}_${String(r.nam || '')}`;
    seenD2Keys.add(key);
    d2SourceRows.push(r);
  }
  c1Positions.forEach((c, idx) => {
    const vCode = String(c.maVtvl || '').trim();
    if (!vCode) return;
    for (const yr of FORECAST_YEARS) {
      const key = `${vCode}_${yr}`;
      if (!seenD2Keys.has(key)) {
        seenD2Keys.add(key);
        d2SourceRows.push({ id: `d2-${vCode}-${yr}-${idx + 1}`, maVtvl: vCode, nam: yr });
      }
    }
  });

  const updatedD2: GenericGridRow[] = d2SourceRows.map((r) => {
    const vCode = String(r.maVtvl || '');
    const yr = String(r.nam || '');
    const key = `${vCode}_${yr}`;
    const duBaoItem = duBaoLookup.get(key);
    const countD1 = d1Staff.filter((d) => String(d.maVtvl || '').trim().toUpperCase() === vCode.trim().toUpperCase()).length;
    const need = duBaoItem ? numOr(duBaoItem.nguoiCanBoTriNam, 0) : numOr(r.soNguoiCanBoTri, 1);
    const rawAdjust = r.deNghiDieuChinh;
    const isMissingAdjust = rawAdjust === '' || rawAdjust === null || rawAdjust === undefined;
    const isMissingBienChe = r.bienCheGiao === '' || r.bienCheGiao === null || r.bienCheGiao === undefined;
    const d2Alert = isMissingAdjust || isMissingBienChe ? 'THIẾU BIẾN ĐỘNG (NHẬP 0 NẾU KHÔNG ĐỔI)' : 'ĐẠT';

    return {
      ...r,
      soNguoiCanBoTri: need,
      soNguoiCoTheBoTri: countD1,
      bienCheGiao: isMissingBienChe ? '' : Number(r.bienCheGiao),
      deNghiDieuChinh: isMissingAdjust ? '' : Number(rawAdjust),
      nguonGiaiTrinh: String(r.nguonGiaiTrinh || '').trim() === 'Phương án cân đối biên chế đơn vị giai đoạn 2027–2031' ? '' : (r.nguonGiaiTrinh ?? ''),
      canhBao: d2Alert,
      trangThai: r.trangThai || 'Đã hoàn thành ở đơn vị'
    };
  });
  next.D2 = updatedD2;

  // 6. Dynamic Evaluation of K_KiemTra (6 checks)
  const validMissions = new Set((next.A1 || []).map((m) => String(m.maNhiemVu)));
  const validVtvl = new Set(c1Positions.map((c) => String(c.maVtvl)));
  const validTasks = new Set(existingA2.map((t) => String(t.maCongViec)));

  const k1Errors = existingA2.filter((t) => !validMissions.has(String(t.maNhiemVu)) || !String(t.maCongViec).startsWith(String(t.maNhiemVu))).length;
  const k2Errors = updatedB1.filter((b) => !validVtvl.has(String(b.maVtvl))).length;
  const k3Errors = updatedB1.filter((b) => Number(b.gioTong) <= 0).length;
  const k4Errors = (next.B2_CT || []).filter((c) => !validTasks.has(String(c.maCongViec))).length;
  const k5Errors = d1Staff.filter((d) => !validVtvl.has(String(d.maVtvl))).length;
  const k6Errors = updatedD2.filter((d) => {
    const c3 = updatedC3.find((c) => c.maVtvl === d.maVtvl);
    return Number(d.soNguoiCanBoTri) !== Number(c3?.nguoiCanBoTri);
  }).length;

  next.K = [
    { id: 'k-1', stt: 1, nhomBieu: 'A2 ↔ A1', chiTieu: 'Mã công việc A2 phải kế thừa đúng Mã nhiệm vụ A1 ([Mã NV].CVxx)', bangNguon: '2. A2_CongViec', bangDich: '1. A1_NhiemVu', soDongLoi: k1Errors, nguongChoPhep: '0', ketLuan: k1Errors === 0 ? 'ĐẠT' : 'LỖI' },
    { id: 'k-2', stt: 2, nhomBieu: 'B1 ↔ C1', chiTieu: 'Mã VTVL tại B1 phải tồn tại và kích hoạt tại C1', bangNguon: '4. B1_KhoiLuong', bangDich: '3. C1_VTVL', soDongLoi: k2Errors, nguongChoPhep: '0', ketLuan: k2Errors === 0 ? 'ĐẠT' : 'LỖI' },
    { id: 'k-3', stt: 3, nhomBieu: 'B1 Cảnh báo', chiTieu: 'Khối lượng và thời gian làm việc phải lớn hơn 0', bangNguon: '4. B1_KhoiLuong', bangDich: 'Nội bộ B1', soDongLoi: k3Errors, nguongChoPhep: '0', ketLuan: k3Errors === 0 ? 'ĐẠT' : 'LỖI' },
    { id: 'k-4', stt: 4, nhomBieu: 'B2_CT ↔ B1', chiTieu: 'Mã công việc tác động phải khớp công việc đã khai tại B1', bangNguon: '5. B2_CT_TacDong', bangDich: '4. B1_KhoiLuong', soDongLoi: k4Errors, nguongChoPhep: '0', ketLuan: k4Errors === 0 ? 'ĐẠT' : 'LỖI' },
    { id: 'k-5', stt: 5, nhomBieu: 'D1 ↔ C1', chiTieu: 'Mã VTVL nhân sự đảm nhận phải khớp danh mục VTVL tại C1', bangNguon: '9. D1_NhanLuc', bangDich: '3. C1_VTVL', soDongLoi: k5Errors, nguongChoPhep: '0', ketLuan: k5Errors === 0 ? 'ĐẠT' : 'LỖI' },
    { id: 'k-6', stt: 6, nhomBieu: 'C3 ↔ D2', chiTieu: 'Nhu cầu nhân sự năm cơ sở phải liên thông với phương án D2', bangNguon: '8. C3_NhuCau', bangDich: '11. D2_PhuongAn', soDongLoi: k6Errors, nguongChoPhep: '0', ketLuan: k6Errors === 0 ? 'ĐẠT' : 'LỖI' }
  ];

  // 7. Update T_TienDo
  const totalErrors = k1Errors + k2Errors + k3Errors + k4Errors + k5Errors + k6Errors;
  next.T = [{
    id: 't-1',
    maDonVi: unitCode,
    tenDonVi: unitNameVi,
    soNhiemVu: (next.A1 || []).length,
    soCongViec: existingA2.length,
    soVtvl: c1Positions.length,
    tongFte: updatedC3.reduce((acc, c) => acc + (Number(c.nguoiCanBoTri) || 0), 0),
    trangThai: totalErrors === 0 ? 'Đạt 6/6 chỉ tiêu kiểm tra' : `Phát hiện ${totalErrors} chỉ tiêu cần điều chỉnh`
  }];

  const dedupeIds = (rows: GenericGridRow[], prefix: string): GenericGridRow[] => {
    const seen = new Set<string>();
    return rows.map((r, i) => {
      const base = String(r.id || `${prefix}-${i + 1}`);
      if (!seen.has(base)) { seen.add(base); return r; }
      let n = 2; while (seen.has(`${base}-d${n}`)) n += 1;
      const uid = `${base}-d${n}`; seen.add(uid);
      return { ...r, id: uid };
    });
  };
  next.B1 = dedupeIds(next.B1 || [], 'b1'); next.C3 = dedupeIds(next.C3 || [], 'c3');
  next.DU_BAO = dedupeIds(next.DU_BAO || [], 'dubao'); next.D2 = dedupeIds(next.D2 || [], 'd2');
  return next;
}

