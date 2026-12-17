import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { findPl1Item } from '@/configs/hcmute-pl1-builder';
import { packDocxFromBodyXml, triggerBrowserDownload, wAdminHeader, wCell, wPara, wRun, wTable } from './ooxml-docx-primitives';

function buildTaskTableXml(tasks: GenericGridRow[]): string {
  const widths = [600, 3455, 2650, 2650];
  const header = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${[
    wCell(wPara(wRun('STT', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), widths[0], { shade: 'E8F1FA', vAlign: 'center' }),
    wCell(wPara(wRun('Nội dung công việc', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), widths[1], { shade: 'E8F1FA', vAlign: 'center' }),
    wCell(wPara(wRun('Sản phẩm, kết quả đầu ra', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), widths[2], { shade: 'E8F1FA', vAlign: 'center' }),
    wCell(wPara(wRun('Tiêu chí đánh giá', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), widths[3], { shade: 'E8F1FA', vAlign: 'center' })
  ].join('')}</w:tr>`;

  const safeTasks = tasks.length > 0 ? tasks : [{ id: 'empty', tenCongViec: '(Đơn vị bổ sung đầu việc theo Biểu A2)', sanPham: '', chatLuong: '' }];
  const rows = safeTasks.map((t, idx) => `<w:tr>${[
    wCell(wPara(wRun(tasks.length > 0 ? `${idx + 1}.` : '', { size: 22 }), { align: 'center', before: 20, after: 20 }), widths[0]),
    wCell(wPara(wRun(String(t.tenCongViec || ''), { italic: tasks.length === 0, size: 22 }), { align: 'left', before: 20, after: 20 }), widths[1]),
    wCell(wPara(wRun(String(t.sanPham || ''), { size: 22 }), { align: 'left', before: 20, after: 20 }), widths[2]),
    wCell(wPara(wRun(String(t.chatLuong || ''), { size: 22 }), { align: 'left', before: 20, after: 20 }), widths[3])
  ].join('')}</w:tr>`);
  return wTable([header, ...rows], widths, true);
}

export async function exportJobDescriptionDocx(params: {
  unitCode: string;
  unitNameVi: string;
  maVtvl: string;
  data: Partial<Record<ExcelSheetKey, GenericGridRow[]>>;
}): Promise<void> {
  const { unitCode, unitNameVi, maVtvl, data } = params;
  const uc = unitCode.trim().toUpperCase();
  const targetCode = maVtvl.trim();
  const targetUpper = targetCode.toUpperCase();
  const now = new Date();
  const dateLine = `TP. Hồ Chí Minh, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`;

  const c1 = (data.C1 || []).find((r) => String(r.maVtvl || '').trim().toUpperCase() === targetUpper);
  const c2 = (data.C2 || []).find((r) => String(r.maVtvl || '').trim().toUpperCase() === targetUpper);
  const c3 = (data.C3 || []).find((r) => String(r.maVtvl || '').trim().toUpperCase() === targetUpper);
  const tasks = (data.A2 || []).filter((r) => String(r.maVtvl || '').trim().toUpperCase() === targetUpper);

  const pl1 = findPl1Item(targetCode);
  const vtvlName = String(c1?.tenVtvl || pl1?.positionName || targetCode).trim();
  const g4 = String(c1?.nhomVtvl4 || pl1?.vtvlGroup4 || '').toLowerCase();
  const isQl = targetUpper.includes('.QL') || g4.includes('quản lý');
  const isCm = !isQl && (targetUpper.includes('.CM') || g4.includes('chuyên môn'));
  const isHt = !isQl && !isCm;
  const levelText = isQl ? 'Không áp dụng bậc riêng (theo VTVL chuyên môn gắn kèm)' : (pl1?.careerLevel || String(c1?.bacNgheNghiep || 'Bậc 3'));

  const relatedSet = new Set<string>();
  for (const t of tasks) {
    String(t.maVtvlPhoiHop || '')
      .split(/[,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .forEach((s) => relatedSet.add(s));
  }
  const relatedText = relatedSet.size > 0 ? Array.from(relatedSet).join(', ') : 'Các VTVL thuộc đơn vị và các đơn vị phối hợp liên quan';
  const neededCount = c3?.nguoiCanBoTri !== undefined && c3?.nguoiCanBoTri !== '' ? `${c3.nguoiCanBoTri} người` : '...... người';

  const groupCheck = `Quản lý ${isQl ? '☑' : '☐'}     Chuyên môn ${isCm ? '☑' : '☐'}     Hỗ trợ ${isHt ? '☑' : '☐'}`;
  const taskSectionTitle = isQl
    ? 'III. CÔNG VIỆC, KẾT QUẢ, SẢN PHẨM QUẢN LÝ'
    : isCm
    ? 'III. CÔNG VIỆC, KẾT QUẢ, SẢN PHẨM CHUYÊN MÔN'
    : 'III. CÔNG VIỆC, KẾT QUẢ, SẢN PHẨM HỖ TRỢ';

  const relWidths = [3200, 6155];
  const relRows = [
    ['Lãnh đạo trực tiếp:', 'Trưởng đơn vị / Ban Giám hiệu theo phân công.'],
    ['Đồng nghiệp, VTVL liên quan:', relatedText],
    ['Các đơn vị phối hợp:', 'Các Phòng, Khoa, Viện, Trung tâm thuộc Trường theo quy trình công tác.'],
    ['Viên chức, người lao động, người học trong Trường:', 'Phối hợp cung cấp thông tin, hướng dẫn và giải quyết công việc theo chức năng.']
  ].map(([k, v]) => `<w:tr>${wCell(wPara(wRun(k, { bold: true, size: 22 }), { before: 20, after: 20 }), relWidths[0])}${wCell(wPara(wRun(v, { size: 22 }), { before: 20, after: 20 }), relWidths[1])}</w:tr>`);

  const qualWidths = [2800, 6555];
  const qualRows = [
    ['Trình độ đào tạo', String(c2?.chuyenMon || 'Đáp ứng chuẩn trình độ đào tạo theo quy định của pháp luật và vị trí việc làm.')],
    ['Bồi dưỡng, chứng chỉ', 'Có chứng chỉ bồi dưỡng theo tiêu chuẩn chức danh nghề nghiệp / nghiệp vụ chuyên ngành (nếu pháp luật quy định).'],
    ['Kinh nghiệm chuyên môn', 'Đáp ứng kinh nghiệm thực tế phù hợp bậc nghề nghiệp và yêu cầu nhiệm vụ của đơn vị.'],
    ['Phẩm chất cá nhân', String(c2?.nangLucChung || 'Trung thực, trách nhiệm, tuân thủ kỷ luật công vụ, tinh thần phối hợp tốt.')],
    ['Các yêu cầu khác', 'Kỹ năng ứng dụng công nghệ thông tin và ngoại ngữ phục vụ công việc chuyên môn.']
  ].map(([k, v]) => `<w:tr>${wCell(wPara(wRun(k, { bold: true, size: 22 }), { before: 20, after: 20 }), qualWidths[0])}${wCell(wPara(wRun(v, { size: 22 }), { before: 20, after: 20 }), qualWidths[1])}</w:tr>`);

  const body = [
    wPara(wRun('PHỤ LỤC II', { bold: true, size: 28 }), { align: 'center', before: 0, after: 20 }),
    wPara(wRun('BẢN MÔ TẢ CÔNG VIỆC VÀ KHUNG NĂNG LỰC CỦA VỊ TRÍ VIỆC LÀM', { bold: true, size: 26 }), { align: 'center', before: 0, after: 20 }),
    wPara(wRun(`(Kèm theo Tờ trình số ....../TTr-${uc} ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()} của ${unitNameVi})`, { italic: true, size: 24 }), { align: 'center', before: 0, after: 100 }),
    wAdminHeader(unitNameVi, `Mã VTVL: ${targetCode}`, dateLine),
    wPara(wRun('BẢN MÔ TẢ CÔNG VIỆC VÀ KHUNG NĂNG LỰC VỊ TRÍ VIỆC LÀM', { bold: true, size: 28 }), { align: 'center', before: 140, after: 100 }),

    wPara(wRun('I. THÔNG TIN CHUNG', { bold: true }), { before: 80, after: 40 }),
    wPara(wRun(`1. Tên vị trí việc làm khung: ${vtvlName}`), { firstLine: 280 }),
    wPara(wRun(`2. Nhóm vị trí việc làm: ${groupCheck}`), { firstLine: 280 }),
    wPara(wRun(`3. Bậc nghề nghiệp được sử dụng trong VTVL: ${levelText}`), { firstLine: 280 }),
    wPara(wRun(`4. Lĩnh vực hoạt động: ${unitNameVi}`), { firstLine: 280 }),
    wPara(wRun(`5. Đơn vị: ${unitNameVi} (${uc})`), { firstLine: 280 }),
    wPara(wRun('6. Cấp quản lý: Cấp đơn vị thuộc Trường'), { firstLine: 280 }),
    wPara(wRun(`7. Vị trí việc làm liên quan: ${relatedText}`), { align: 'both', firstLine: 280 }),
    wPara(wRun(`8. Số lượng người đảm nhiệm vị trí việc làm: ${neededCount} (theo Biểu C3)`), { firstLine: 280 }),

    wPara(wRun('II. MỤC TIÊU VỊ TRÍ VIỆC LÀM', { bold: true }), { before: 100, after: 40 }),
    wPara(wRun(String(c2?.trachNhiem || `Thực hiện hiệu quả các nhiệm vụ, công việc thuộc vị trí ${vtvlName} gắn với chức năng, nhiệm vụ của ${unitNameVi}.`)), { align: 'both', firstLine: 567 }),

    wPara(wRun(taskSectionTitle, { bold: true }), { before: 100, after: 20 }),
    wPara(wRun(`(Tổng hợp tự động ${tasks.length} đầu việc được kê khai trong Biểu 2. A2_CongViec)`, { italic: true, size: 24 }), { before: 0, after: 60 }),
    buildTaskTableXml(tasks),

    wPara(wRun('IV. KHUNG NĂNG LỰC', { bold: true }), { before: 120, after: 40 }),
    wPara(wRun('1. Năng lực chung: ', { bold: true }) + wRun(String(c2?.nangLucChung || 'Đạo đức nghề nghiệp, tuân thủ quy định pháp luật, giao tiếp phối hợp, cải tiến công việc, ứng dụng CNTT và ngoại ngữ.')), { align: 'both', firstLine: 280 }),
    wPara(wRun('2. Năng lực chuyên môn: ', { bold: true }) + wRun(String(c2?.chuyenMon || `Đáp ứng năng lực chuyên môn vị trí ${vtvlName} theo ${levelText}.`)), { align: 'both', firstLine: 280 }),
    wPara(wRun('3. Năng lực quản lý (áp dụng cho VTVL quản lý): ', { bold: true }) + wRun(String(c2?.lanhDao || (isQl ? 'Điều hành, định hướng, phân công, kiểm tra và giải trình hoạt động đơn vị.' : 'Không áp dụng.'))), { align: 'both', firstLine: 280 }),

    wPara(wRun('V. MỐI QUAN HỆ CÔNG TÁC', { bold: true }), { before: 100, after: 60 }),
    wTable([
      `<w:tr><w:trPr><w:tblHeader/></w:trPr>${wCell(wPara(wRun('Đối tượng', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), relWidths[0], { shade: 'E8F1FA' })}${wCell(wPara(wRun('Quan hệ công tác', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), relWidths[1], { shade: 'E8F1FA' })}</w:tr>`,
      ...relRows
    ], relWidths, true),

    wPara(wRun('VI. PHẠM VI QUYỀN HẠN', { bold: true }), { before: 100, after: 40 }),
    wPara(wRun('- Về chuyên môn: Được chủ động thực hiện, đề xuất giải pháp và yêu cầu cung cấp thông tin phục vụ công việc được giao theo phân công.'), { align: 'both', firstLine: 280 }),
    wPara(wRun(`- Về quản lý (nếu có): ${isQl ? 'Được phân công, điều hành, kiểm tra, đánh giá kết quả thực hiện nhiệm vụ của nhân sự thuộc phạm vi phụ trách.' : 'Không áp dụng.'}`), { align: 'both', firstLine: 280 }),

    wPara(wRun('VII. YÊU CẦU VỀ TRÌNH ĐỘ, KINH NGHIỆM, PHẨM CHẤT', { bold: true }), { before: 100, after: 60 }),
    wTable([
      `<w:tr><w:trPr><w:tblHeader/></w:trPr>${wCell(wPara(wRun('Nhóm yêu cầu', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), qualWidths[0], { shade: 'E8F1FA' })}${wCell(wPara(wRun('Yêu cầu cụ thể', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), qualWidths[1], { shade: 'E8F1FA' })}</w:tr>`,
      ...qualRows
    ], qualWidths, true),

    wPara(wRun(dateLine, { italic: true, size: 24 }), { align: 'right', before: 160, after: 20 }),
    wPara(wRun('TRƯỞNG ĐƠN VỊ', { bold: true, size: 24 }), { align: 'right', before: 0, after: 600 })
  ].join('');

  const safeCode = targetCode.replace(/[^A-Za-z0-9._-]/g, '_');
  const blob = await packDocxFromBodyXml(body);
  triggerBrowserDownload(blob, `PhuLucII_BanMoTa_${safeCode}.docx`);
}
