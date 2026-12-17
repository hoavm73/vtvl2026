import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { findPl1Item } from '@/configs/hcmute-pl1-builder';
import { packDocxFromBodyXml, triggerBrowserDownload, wAdminHeader, wCell, wPageBreak, wPara, wRun, wTable } from './ooxml-docx-primitives';

interface CategorizedVtvl {
  code: string;
  name: string;
  titleOrLevel: string;
  note: string;
}

function splitVtvlByThreeGroups(c1Rows: GenericGridRow[]) {
  const ql: CategorizedVtvl[] = [];
  const cm: CategorizedVtvl[] = [];
  const ht: CategorizedVtvl[] = [];

  for (const r of c1Rows) {
    const code = String(r.maVtvl || '').trim();
    if (!code) continue;
    const pl1 = findPl1Item(code);
    const name = String(r.tenVtvl || pl1?.positionName || code).trim();
    const g4 = String(r.nhomVtvl4 || pl1?.vtvlGroup4 || '').toLowerCase();
    const upper = code.toUpperCase();
    const level = pl1?.careerLevel || String(r.bacNgheNghiep || '');
    const note = String(r.trangThai || '').trim();

    if (upper.includes('.QL') || g4.includes('quản lý')) {
      ql.push({ code, name, titleOrLevel: pl1?.titleOrRole || name, note });
    } else if (upper.includes('.CM') || g4.includes('chuyên môn')) {
      cm.push({ code, name, titleOrLevel: level || 'Bậc 3', note });
    } else {
      ht.push({ code, name, titleOrLevel: level || 'Bậc 2–3', note });
    }
  }
  return { ql, cm, ht };
}

function buildAppendixITable(rows: CategorizedVtvl[], col4Header: string): string {
  const widths = [650, 1700, 3200, 2100, 1705];
  const header = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${[
    wCell(wPara(wRun('STT', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), widths[0], { shade: 'E8F1FA', vAlign: 'center' }),
    wCell(wPara(wRun('Mã VTVL', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), widths[1], { shade: 'E8F1FA', vAlign: 'center' }),
    wCell(wPara(wRun('Tên VTVL', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), widths[2], { shade: 'E8F1FA', vAlign: 'center' }),
    wCell(wPara(wRun(col4Header, { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), widths[3], { shade: 'E8F1FA', vAlign: 'center' }),
    wCell(wPara(wRun('Ghi chú', { bold: true, size: 22 }), { align: 'center', before: 20, after: 20 }), widths[4], { shade: 'E8F1FA', vAlign: 'center' })
  ].join('')}</w:tr>`;

  const safeRows = rows.length > 0 ? rows : [{ code: '', name: '(Không đề xuất vị trí thuộc nhóm này)', titleOrLevel: '', note: '' }];
  const body = safeRows.map((item, idx) => `<w:tr>${[
    wCell(wPara(wRun(rows.length > 0 ? `${idx + 1}.` : '', { size: 22 }), { align: 'center', before: 20, after: 20 }), widths[0]),
    wCell(wPara(wRun(item.code, { bold: Boolean(item.code), size: 22 }), { align: 'left', before: 20, after: 20 }), widths[1]),
    wCell(wPara(wRun(item.name, { italic: !item.code, size: 22 }), { align: 'left', before: 20, after: 20 }), widths[2]),
    wCell(wPara(wRun(item.titleOrLevel, { size: 22 }), { align: 'center', before: 20, after: 20 }), widths[3]),
    wCell(wPara(wRun(item.note, { size: 22 }), { align: 'left', before: 20, after: 20 }), widths[4])
  ].join('')}</w:tr>`);

  return wTable([header, ...body], widths, true);
}

export async function exportSubmissionLetterDocx(params: {
  unitCode: string;
  unitNameVi: string;
  data: Partial<Record<ExcelSheetKey, GenericGridRow[]>>;
}): Promise<void> {
  const { unitCode, unitNameVi, data } = params;
  const uc = unitCode.trim().toUpperCase();
  const { ql, cm, ht } = splitVtvlByThreeGroups(data.C1 || []);
  const total = ql.length + cm.length + ht.length;
  const now = new Date();
  const dateLine = `TP. Hồ Chí Minh, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`;

  const recipLeft = [
    wPara(wRun('Nơi nhận:', { bold: true, italic: true, size: 22 }), { before: 120, after: 20 }),
    wPara(wRun('- Như trên;\n- Phòng Tổ chức – Nhân sự;\n- Lưu: Đơn vị.', { size: 20 }), { before: 0, after: 0, line: 240 })
  ].join('');
  const signRight = [
    wPara(wRun('TRƯỞNG ĐƠN VỊ', { bold: true, size: 24 }), { align: 'center', before: 120, after: 20 }),
    wPara(wRun('(Ký, ghi rõ họ tên)', { italic: true, size: 22 }), { align: 'center', before: 0, after: 600 })
  ].join('');

  const body = [
    wAdminHeader(unitNameVi, `Số: ....../TTr-${uc}`, dateLine),
    wPara(wRun('TỜ TRÌNH', { bold: true, size: 28 }), { align: 'center', before: 160, after: 40 }),
    wPara(wRun('Về việc đề nghị xem xét, chấp thuận danh mục vị trí việc làm áp dụng tại đơn vị kèm theo bản mô tả công việc và khung năng lực của từng vị trí', { bold: true, size: 26 }), { align: 'center', before: 0, after: 100 }),
    wPara(wRun('Kính gửi: Hiệu trưởng Trường Đại học Công nghệ Kỹ thuật TP.HCM.', { bold: true }), { align: 'center', before: 40, after: 120 }),
    wPara(wRun('Căn cứ Luật Viên chức số 129/2025/QH15 ngày 10 tháng 12 năm 2025;', { italic: true }), { align: 'both', firstLine: 567 }),
    wPara(wRun('Căn cứ Nghị định số 232/2026/NĐ-CP ngày 26 tháng 6 năm 2026 của Chính phủ quy định về vị trí việc làm viên chức;', { italic: true }), { align: 'both', firstLine: 567 }),
    wPara(wRun('Căn cứ Quyết định số 2266/QĐ-ĐHCNKT ngày 23 tháng 6 năm 2026 của Hiệu trưởng Trường Đại học Công nghệ Kỹ thuật TP.HCM ban hành Quy định chức năng, nhiệm vụ và quyền hạn của các đơn vị thuộc Trường;', { italic: true }), { align: 'both', firstLine: 567 }),
    wPara(wRun('Thực hiện Công văn số 4118/ĐHCNKT-TCNS ngày 25/11/2026 của Trường về việc rà soát, hoàn thiện vị trí việc làm, xác định nhu cầu nhân lực giai đoạn 2027–2031;', { italic: true }), { align: 'both', firstLine: 567 }),
    wPara(wRun(`Trên cơ sở rà soát chức năng, nhiệm vụ, công việc thực tế và đối chiếu với danh mục vị trí việc làm chung do Trường cung cấp, ${unitNameVi} kính trình Hiệu trưởng xem xét các nội dung sau:`), { align: 'both', firstLine: 567 }),

    wPara(wRun('1. Danh mục vị trí việc làm đề xuất áp dụng tại đơn vị', { bold: true }), { before: 80, after: 40, firstLine: 567 }),
    wPara(wRun(`Đơn vị đề xuất lựa chọn áp dụng ${total} vị trí việc làm thuộc danh mục VTVL chung của Trường, gồm:`), { align: 'both', firstLine: 567 }),
    wPara(wRun(`- Nhóm VTVL quản lý: ${ql.length} vị trí;`), { firstLine: 567 }),
    wPara(wRun(`- Nhóm VTVL chuyên môn, nghiệp vụ: ${cm.length} vị trí;`), { firstLine: 567 }),
    wPara(wRun(`- Nhóm VTVL hỗ trợ: ${ht.length} vị trí.`), { firstLine: 567 }),
    wPara(wRun('Danh mục chi tiết, mã VTVL, tên VTVL và bậc nghề nghiệp đề xuất sử dụng (nếu có) được thể hiện tại Phụ lục I kèm theo Tờ trình.'), { align: 'both', firstLine: 567 }),
    wPara(wRun('Các VTVL được lựa chọn trên cơ sở chức năng, nhiệm vụ và công việc thực tế của đơn vị; bảo đảm thống nhất mã, tên gọi với danh mục chung của Trường, không trùng lặp hoặc bỏ sót nhiệm vụ được giao.'), { align: 'both', firstLine: 567 }),

    wPara(wRun('2. Bản mô tả công việc và khung năng lực', { bold: true }), { before: 80, after: 40, firstLine: 567 }),
    wPara(wRun('Đơn vị đã rà soát, cụ thể hóa và hoàn thiện bản mô tả công việc, khung năng lực đối với các VTVL đề xuất áp dụng, trên cơ sở hồ sơ VTVL chung do Trường cung cấp. Toàn bộ bản mô tả công việc và khung năng lực chi tiết của từng VTVL được gửi kèm tại Phụ lục II.'), { align: 'both', firstLine: 567 }),

    wPara(wRun('3. Đề nghị', { bold: true }), { before: 80, after: 40, firstLine: 567 }),
    wPara(wRun(`${unitNameVi} kính đề nghị Hiệu trưởng xem xét, kiểm tra, thẩm định danh mục VTVL do đơn vị lựa chọn và nội dung bản mô tả công việc, khung năng lực chi tiết kèm theo để làm cơ sở hoàn thiện hồ sơ VTVL của Trường.`), { align: 'both', firstLine: 567 }),
    wPara(wRun('Đơn vị chịu trách nhiệm về tính chính xác, đầy đủ và sự phù hợp của nội dung đề xuất với chức năng, nhiệm vụ được giao và công việc thực tế. Kính trình Hiệu trưởng xem xét, quyết định./.'), { align: 'both', firstLine: 567 }),

    wTable([`<w:tr>${wCell(recipLeft, 4555, { noBorders: true })}${wCell(signRight, 4800, { noBorders: true })}</w:tr>`], [4555, 4800], false),

    // PHỤ LỤC I
    wPageBreak(),
    wPara(wRun('PHỤ LỤC I', { bold: true, size: 28 }), { align: 'center', before: 40, after: 40 }),
    wPara(wRun('DANH MỤC VỊ TRÍ VIỆC LÀM VÀ CÁC BẬC NGHỀ NGHIỆP ĐƯỢC SỬ DỤNG TRONG TỪNG VỊ TRÍ VIỆC LÀM', { bold: true, size: 26 }), { align: 'center', before: 0, after: 20 }),
    wPara(wRun(`(Kèm theo Tờ trình số ....../TTr-${uc} ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()} của ${unitNameVi})`, { italic: true, size: 24 }), { align: 'center', before: 0, after: 120 }),

    wPara(wRun(`I. VỊ TRÍ VIỆC LÀM QUẢN LÝ (Mã quản lý nội bộ: ${uc}.QLxx)`, { bold: true }), { before: 80, after: 40 }),
    wPara(wRun('Vị trí việc làm quản lý không quy định bậc nghề nghiệp riêng; mỗi VTVL quản lý gắn với một VTVL chuyên môn, nghiệp vụ hoặc VTVL hỗ trợ phù hợp.', { italic: true, size: 24 }), { align: 'both', before: 0, after: 60 }),
    buildAppendixITable(ql, 'Chức danh tại Trường'),

    wPara(wRun(`II. VỊ TRÍ VIỆC LÀM CHUYÊN MÔN, NGHIỆP VỤ (Mã quản lý nội bộ: ${uc}.CMxx)`, { bold: true }), { before: 140, after: 60 }),
    buildAppendixITable(cm, 'Bậc nghề nghiệp sử dụng'),

    wPara(wRun(`III. VỊ TRÍ VIỆC LÀM HỖ TRỢ (Mã quản lý nội bộ: ${uc}.HTxx)`, { bold: true }), { before: 140, after: 60 }),
    buildAppendixITable(ht, 'Bậc nghề nghiệp sử dụng')
  ].join('');

  const blob = await packDocxFromBodyXml(body);
  triggerBrowserDownload(blob, `ToTrinh_PhuLucI_DanhMuc_VTVL_${uc}.docx`);
}
