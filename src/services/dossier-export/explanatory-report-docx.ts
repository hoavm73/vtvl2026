import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { buildStaffPresenceRows } from './staff-list-excel-exporter';
import { packDocxFromBodyXml, triggerBrowserDownload, wAdminHeader, wCell, wPara, wRun, wTable } from './ooxml-docx-primitives';

export interface ExplanatoryReportNarratives {
  mainFunction: string;
  keyChanges: string;
  needBasis: string;
  gapExplanation: string;
  forecastPlan: string;
  recommendations: string;
}

export interface ExplanatoryReportMetrics {
  missionCount: number;
  taskCount: number;
  vtvlCount: number;
  currentStaffCount: number;
  neededStaffCount: number;
  gapText: string;
  yearly: Array<{ year: string; need: number; available: number; diff: number }>;
}

const FORECAST_YEARS = ['2027', '2028', '2029', '2030', '2031'];
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
};

export function computeExplanatoryMetrics(data: Partial<Record<ExcelSheetKey, GenericGridRow[]>>): ExplanatoryReportMetrics {
  const missionCount = (data.A1 || []).length;
  const taskCount = (data.A2 || []).length;
  const vtvlCount = (data.C1 || []).length;
  const currentStaffCount = buildStaffPresenceRows(data).length;
  const neededStaffCount = Math.round((data.C3 || []).reduce((s, r) => s + num(r.nguoiCanBoTri), 0) * 100) / 100;
  const delta = Math.round((currentStaffCount - neededStaffCount) * 100) / 100;
  const gapText = delta > 0 ? `Thừa ${delta} người` : delta < 0 ? `Thiếu ${Math.abs(delta)} người` : 'Cân bằng (0 người)';

  const d2Rows = data.D2 || [];
  const dbRows = data.DU_BAO || [];
  const yearly = FORECAST_YEARS.map((year) => {
    const d2Yr = d2Rows.filter((r) => String(r.nam || '').trim() === year);
    const dbYr = dbRows.filter((r) => String(r.nam || '').trim() === year);
    const need = d2Yr.length > 0
      ? d2Yr.reduce((s, r) => s + num(r.soNguoiCanBoTri), 0)
      : dbYr.reduce((s, r) => s + num(r.nguoiCanBoTriNam), 0);
    const available = d2Yr.length > 0
      ? d2Yr.reduce((s, r) => s + num(r.soNguoiCoTheBoTri), 0)
      : currentStaffCount;
    const nRound = Math.round(need * 100) / 100;
    const aRound = Math.round(available * 100) / 100;
    return { year, need: nRound, available: aRound, diff: Math.round((aRound - nRound) * 100) / 100 };
  });

  return { missionCount, taskCount, vtvlCount, currentStaffCount, neededStaffCount, gapText, yearly };
}

export function buildExplanatoryReportDefaults(
  unitNameVi: string,
  data: Partial<Record<ExcelSheetKey, GenericGridRow[]>>
): ExplanatoryReportNarratives {
  const b2Count = (data.B2_CT || []).length;
  const c3Notes = (data.C3 || [])
    .map((r) => {
      const gt = String(r.nguonGiaiTrinh || '').trim();
      return gt ? `${String(r.maVtvl || '')}: ${gt}` : '';
    })
    .filter(Boolean)
    .slice(0, 6);
  const forecastNotes = Array.from(
    new Set((data.DU_BAO || []).map((r) => String(r.noiDungThayDoi || '').trim()).filter((s) => s && s.toLowerCase() !== 'không thay đổi'))
  ).slice(0, 5);

  return {
    mainFunction: `Thực hiện chức năng, nhiệm vụ theo Quyết định số 2266/QĐ-ĐHCNKT của Hiệu trưởng đối với ${unitNameVi}.`,
    keyChanges: b2Count > 0
      ? `Đơn vị đã rà soát ${b2Count} hạng mục tác động thay đổi khối lượng công việc (chuyển đổi số, cải tiến quy trình, thuê dịch vụ/tự chủ) tại Biểu 5. B2_CT_TacDong.`
      : 'Không có nội dung đề xuất thay đổi.',
    needBasis: 'Áp dụng kết hợp phương pháp theo cơ cấu chức danh quản lý (PP1) và phương pháp đo lường khối lượng công việc, sản phẩm đầu ra thực tế kỳ 01/10/2025–30/9/2026 (PP2).',
    gapExplanation: c3Notes.length > 0
      ? c3Notes.join('\n')
      : 'Nhu cầu nhân lực từng VTVL được xác định trên cơ sở khối lượng công việc thực tế tại Biểu B1, B2 và tổng hợp tại Biểu C3.',
    forecastPlan: forecastNotes.length > 0
      ? `Các yếu tố biến động giai đoạn 2027–2031: ${forecastNotes.join('; ')}. Đề xuất bố trí, tuyển dụng và đào tạo bồi dưỡng phù hợp từng năm theo Biểu D2.`
      : 'Duy trì ổn định cơ cấu nhân sự theo phương án cân đối biên chế giai đoạn 2027–2031 tại Biểu D2.',
    recommendations: 'Đề nghị Nhà trường xem xét phê duyệt danh mục VTVL và phương án bố trí, sử dụng nhân lực của đơn vị.'
  };
}

export async function exportExplanatoryReportDocx(params: {
  unitCode: string;
  unitNameVi: string;
  data: Partial<Record<ExcelSheetKey, GenericGridRow[]>>;
  narratives: ExplanatoryReportNarratives;
}): Promise<void> {
  const { unitCode, unitNameVi, data, narratives } = params;
  const uc = unitCode.trim().toUpperCase();
  const m = computeExplanatoryMetrics(data);
  const now = new Date();
  const dateLine = `TP. Hồ Chí Minh, ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}`;

  const t1Widths = [700, 5800, 2855];
  const t1Header = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${[
    wCell(wPara(wRun('STT', { bold: true, size: 24 }), { align: 'center', before: 20, after: 20 }), t1Widths[0], { shade: 'E8F1FA', vAlign: 'center' }),
    wCell(wPara(wRun('Nội dung', { bold: true, size: 24 }), { align: 'center', before: 20, after: 20 }), t1Widths[1], { shade: 'E8F1FA', vAlign: 'center' }),
    wCell(wPara(wRun('Kết quả', { bold: true, size: 24 }), { align: 'center', before: 20, after: 20 }), t1Widths[2], { shade: 'E8F1FA', vAlign: 'center' })
  ].join('')}</w:tr>`;
  const t1Items: Array<[string, string, string]> = [
    ['1', 'Số nhiệm vụ được rà soát', `${m.missionCount} nhiệm vụ`],
    ['2', 'Số công việc gắn với sản phẩm đầu ra được xác định', `${m.taskCount} công việc`],
    ['3', 'Số VTVL đề xuất sử dụng tại đơn vị', `${m.vtvlCount} vị trí`],
    ['4', 'Số lượng nhân lực hiện có tại ngày 30/9/2026', `${m.currentStaffCount} người`],
    ['5', 'Nhu cầu nhân lực xác định tại 30/11/2026', `${m.neededStaffCount} người`],
    ['6', 'Chênh lệch nhu cầu', m.gapText]
  ];
  const t1Rows = t1Items.map(([stt, label, val]) => `<w:tr>${[
    wCell(wPara(wRun(stt, { size: 24 }), { align: 'center', before: 20, after: 20 }), t1Widths[0]),
    wCell(wPara(wRun(label, { size: 24 }), { align: 'left', before: 20, after: 20 }), t1Widths[1]),
    wCell(wPara(wRun(val, { bold: true, size: 24 }), { align: 'left', before: 20, after: 20 }), t1Widths[2])
  ].join('')}</w:tr>`);

  const t2Widths = [3605, 1150, 1150, 1150, 1150, 1150];
  const t2Header = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${[
    wCell(wPara(wRun('Nội dung', { bold: true, size: 24 }), { align: 'center', before: 20, after: 20 }), t2Widths[0], { shade: 'E8F1FA', vAlign: 'center' }),
    ...m.yearly.map((y, idx) => wCell(wPara(wRun(y.year, { bold: true, size: 24 }), { align: 'center', before: 20, after: 20 }), t2Widths[idx + 1], { shade: 'E8F1FA', vAlign: 'center' }))
  ].join('')}</w:tr>`;
  const makeT2Row = (label: string, vals: number[]) => `<w:tr>${[
    wCell(wPara(wRun(label, { size: 24 }), { align: 'left', before: 20, after: 20 }), t2Widths[0]),
    ...vals.map((v, idx) => wCell(wPara(wRun(String(v), { size: 24 }), { align: 'center', before: 20, after: 20 }), t2Widths[idx + 1]))
  ].join('')}</w:tr>`;

  const sigLeft = [
    wPara(wRun('NGƯỜI LẬP BÁO CÁO', { bold: true, size: 24 }), { align: 'center', before: 140, after: 20 }),
    wPara(wRun('(Ký, ghi rõ họ tên, số điện thoại)', { italic: true, size: 22 }), { align: 'center', before: 0, after: 600 })
  ].join('');
  const sigRight = [
    wPara(wRun('TRƯỞNG ĐƠN VỊ', { bold: true, size: 24 }), { align: 'center', before: 140, after: 20 }),
    wPara(wRun('(Ký, ghi rõ họ tên)', { italic: true, size: 22 }), { align: 'center', before: 0, after: 600 })
  ].join('');

  const body = [
    wAdminHeader(unitNameVi, `Số: ....../BC-${uc}`, dateLine),
    wPara(wRun('BÁO CÁO THUYẾT MINH', { bold: true, size: 28 }), { align: 'center', before: 160, after: 40 }),
    wPara(wRun('Kết quả rà soát, hoàn thiện vị trí việc làm, xác định nhu cầu nhân lực và phương án bố trí, sử dụng nhân lực giai đoạn 2027–2031', { bold: true, size: 26 }), { align: 'center', before: 0, after: 120 }),
    wPara(wRun('Kính gửi: ', { bold: true }) + wRun('Hiệu trưởng Trường Đại học Công nghệ Kỹ thuật TP.HCM (qua Phòng Tổ chức – Nhân sự).'), { align: 'center', before: 40, after: 120 }),
    wPara(wRun('Thực hiện Công văn số 4118/ĐHCNKT-TCNS ngày 25/11/2026 của Trường Đại học Công nghệ Kỹ thuật TP.HCM về việc rà soát, hoàn thiện vị trí việc làm, xác định nhu cầu nhân lực giai đoạn 2027–2031;'), { align: 'both', firstLine: 567 }),
    wPara(wRun('Căn cứ Quyết định số 2266/QĐ-ĐHCNKT ngày 23/6/2026 của Hiệu trưởng Trường Đại học Công nghệ Kỹ thuật TP.HCM ban hành Quy định chức năng, nhiệm vụ và quyền hạn của các đơn vị thuộc Trường và các văn bản liên quan;'), { align: 'both', firstLine: 567 }),
    wPara(wRun(`${unitNameVi} báo cáo thuyết minh kết quả rà soát như sau:`), { align: 'both', firstLine: 567 }),

    wPara(wRun('I. KHÁI QUÁT VỀ ĐƠN VỊ VÀ QUÁ TRÌNH RÀ SOÁT', { bold: true }), { before: 120, after: 60 }),
    wPara(wRun('1. Thông tin chung', { bold: true }), { before: 40, after: 40 }),
    wPara(wRun(`- Tên đơn vị: ${unitNameVi}          Mã đơn vị: ${uc}`), { firstLine: 280 }),
    wPara(wRun(`- Chức năng chính: ${narratives.mainFunction}`), { align: 'both', firstLine: 280 }),
    wPara(wRun('2. Phạm vi, thời gian và phương pháp rà soát', { bold: true }), { before: 60, after: 40 }),
    wPara(wRun('Đơn vị đã tổ chức rà soát chức năng, nhiệm vụ, công việc, sản phẩm đầu ra và VTVL theo quy trình 08 bước quy định tại Hướng dẫn của Trường.'), { align: 'both', firstLine: 567 }),
    wPara(wRun('- Kỳ thống kê khối lượng công việc: từ ngày 01/10/2025 đến hết ngày 30/9/2026.'), { firstLine: 280 }),
    wPara(wRun('- Thời điểm chốt số liệu nhân lực: ngày 30/9/2026.'), { firstLine: 280 }),
    wPara(wRun('- Thời kỳ dự báo nhu cầu nhân lực: từ năm 2027 đến năm 2031.'), { firstLine: 280 }),
    wPara(wRun('- Phạm vi rà soát: toàn bộ chức năng, nhiệm vụ, công việc và VTVL thuộc phạm vi quản lý, thực hiện của đơn vị.'), { firstLine: 280 }),

    wPara(wRun('II. KẾT QUẢ RÀ SOÁT, KÊ KHAI', { bold: true }), { before: 120, after: 60 }),
    wPara(wRun('1. Kết quả tổng hợp', { bold: true }), { before: 40, after: 60 }),
    wTable([t1Header, ...t1Rows], t1Widths, true),
    wPara(wRun('2. Những nội dung thay đổi chủ yếu', { bold: true }), { before: 100, after: 40 }),
    wPara(wRun(narratives.keyChanges), { align: 'both', firstLine: 567 }),

    wPara(wRun('III. THUYẾT MINH NHU CẦU NHÂN LỰC', { bold: true }), { before: 120, after: 60 }),
    wPara(wRun('1. Cơ sở xác định nhu cầu', { bold: true }), { before: 40, after: 40 }),
    wPara(wRun(narratives.needBasis), { align: 'both', firstLine: 567 }),
    wPara(wRun('2. Giải trình chênh lệch và các trường hợp đặc thù', { bold: true }), { before: 60, after: 40 }),
    wPara(wRun(narratives.gapExplanation), { align: 'both', firstLine: 567 }),

    wPara(wRun('IV. DỰ BÁO NHU CẦU NHÂN LỰC GIAI ĐOẠN 2027–2031', { bold: true }), { before: 120, after: 60 }),
    wPara(wRun('1. Tổng hợp nhu cầu nhân lực dự kiến', { bold: true }), { before: 40, after: 20 }),
    wPara(wRun('Đơn vị tính: người', { italic: true, size: 24 }), { align: 'right', before: 0, after: 40 }),
    wTable([
      t2Header,
      makeT2Row('Tổng nhu cầu nhân lực', m.yearly.map((y) => y.need)),
      makeT2Row('Số nhân lực dự kiến có thể bố trí', m.yearly.map((y) => y.available)),
      makeT2Row('Chênh lệch', m.yearly.map((y) => y.diff))
    ], t2Widths, true),
    wPara(wRun('2. Thuyết minh và đề xuất phương án', { bold: true }), { before: 100, after: 40 }),
    wPara(wRun(narratives.forecastPlan), { align: 'both', firstLine: 567 }),

    wPara(wRun('V. KIẾN NGHỊ VÀ XÁC NHẬN', { bold: true }), { before: 120, after: 60 }),
    wPara(wRun('1. Kiến nghị, đề xuất', { bold: true }), { before: 40, after: 40 }),
    wPara(wRun(narratives.recommendations), { align: 'both', firstLine: 567 }),
    wPara(wRun('2. Xác nhận kết quả rà soát', { bold: true }), { before: 60, after: 40 }),
    wPara(wRun(`${unitNameVi} xác nhận đã thực hiện rà soát, kê khai theo quy trình và biểu mẫu quy định tại Hướng dẫn của Trường; các số liệu và kết quả trình bày trong Báo cáo thống nhất với hồ sơ, biểu nghiệp vụ kèm theo.`), { align: 'both', firstLine: 567 }),
    wPara(wRun('Đơn vị chịu trách nhiệm về tính trung thực, chính xác của thông tin, số liệu đã xác nhận; Trưởng đơn vị hoàn toàn chịu trách nhiệm trước Hiệu trưởng về kết quả rà soát, kê khai và đề xuất nhu cầu nhân lực của đơn vị./.'), { align: 'both', firstLine: 567 }),

    wTable([`<w:tr>${wCell(sigLeft, 4675, { noBorders: true })}${wCell(sigRight, 4680, { noBorders: true })}</w:tr>`], [4675, 4680], false)
  ].join('');

  const blob = await packDocxFromBodyXml(body);
  triggerBrowserDownload(blob, `BaoCao_ThuyetMinh_VTVL_${uc}.docx`);
}
