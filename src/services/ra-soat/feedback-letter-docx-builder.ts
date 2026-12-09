import JSZip from 'jszip';
import { FeedbackLetterDocument } from './feedback-letter-content';

function esc(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function runXml(text: string, opts?: { bold?: boolean; italic?: boolean; underline?: boolean; sizeHalfPt?: number; color?: string }): string {
  const sz = opts?.sizeHalfPt ?? 26; // 13pt = 26 half-points
  const b = opts?.bold ? '<w:b/>' : '';
  const i = opts?.italic ? '<w:i/>' : '';
  const u = opts?.underline ? '<w:u w:val="single"/>' : '';
  const col = opts?.color ? `<w:color w:val="${opts.color}"/>` : '';
  const parts = String(text ?? '').split('\n');
  const inner = parts.map((p, idx) => `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${esc(p)}</w:t>`).join('');
  return `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${b}${i}${u}${col}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr>${inner}</w:r>`;
}

function paraXml(runs: string, opts?: { align?: 'left' | 'center' | 'right' | 'both'; before?: number; after?: number; firstLine?: number; line?: number }): string {
  const jc = opts?.align ? `<w:jc w:val="${opts.align}"/>` : '';
  const sp = `<w:spacing w:before="${opts?.before ?? 40}" w:after="${opts?.after ?? 80}" w:line="${opts?.line ?? 276}" w:lineRule="auto"/>`;
  const ind = opts?.firstLine ? `<w:ind w:firstLine="${opts.firstLine}"/>` : '';
  return `<w:p><w:pPr>${jc}${sp}${ind}</w:pPr>${runs}</w:p>`;
}

function cellXml(paragraphs: string, widthTwips: number, opts?: { shade?: string; noBorders?: boolean; vAlign?: string }): string {
  const shd = opts?.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.shade}"/>` : '';
  const borders = opts?.noBorders
    ? '<w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>'
    : '';
  const vAlign = opts?.vAlign ? `<w:vAlign w:val="${opts.vAlign}"/>` : '<w:vAlign w:val="center"/>';
  return `<w:tc><w:tcPr><w:tcW w:w="${widthTwips}" w:type="dxa"/>${borders}${shd}${vAlign}<w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>${paragraphs}</w:tc>`;
}

function buildTableXml(rowsXml: string[], colWidths: number[], bordered: boolean): string {
  const grid = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
  const borders = bordered
    ? '<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/></w:tblBorders>'
    : '<w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>';
  const totalW = colWidths.reduce((a, b) => a + b, 0);
  return `<w:tbl><w:tblPr><w:tblW w:w="${totalW}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${borders}</w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rowsXml.join('')}</w:tbl>`;
}

function buildDocumentXml(doc: FeedbackLetterDocument): string {
  // Printable width on A4 (11906 twips) with left 1701 (3cm) + right 850 (1.5cm) = 9355 twips
  const draftTag = paraXml(runXml('DỰ THẢO', { bold: true, italic: true, sizeHalfPt: 22, color: '595959' }), { align: 'right', before: 0, after: 40 });

  const headerLeft = [
    paraXml(runXml('BỘ GIÁO DỤC VÀ ĐÀO TẠO', { sizeHalfPt: 24 }), { align: 'center', before: 0, after: 20, line: 240 }),
    paraXml(runXml('TRƯỜNG ĐẠI HỌC\nCÔNG NGHỆ KỸ THUẬT\nTHÀNH PHỐ HỒ CHÍ MINH', { bold: true, sizeHalfPt: 24 }), { align: 'center', before: 0, after: 20, line: 240 }),
    paraXml(runXml('____________', { bold: true, sizeHalfPt: 22 }), { align: 'center', before: 0, after: 60, line: 220 }),
    paraXml(runXml(`Số: ${doc.docNumber}`, { sizeHalfPt: 24 }), { align: 'center', before: 0, after: 40, line: 240 }),
    paraXml(runXml('V/v chỉnh sửa, hoàn thiện\ncác biểu kê khai vị trí việc làm', { sizeHalfPt: 24 }), { align: 'center', before: 0, after: 0, line: 240 })
  ].join('');

  const headerRight = [
    paraXml(runXml('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { bold: true, sizeHalfPt: 24 }), { align: 'center', before: 0, after: 20, line: 240 }),
    paraXml(runXml('Độc lập - Tự do - Hạnh phúc', { bold: true, sizeHalfPt: 26 }), { align: 'center', before: 0, after: 20, line: 240 }),
    paraXml(runXml('________________', { bold: true, sizeHalfPt: 22 }), { align: 'center', before: 0, after: 100, line: 220 }),
    paraXml(runXml(doc.dateLine, { italic: true, sizeHalfPt: 24 }), { align: 'center', before: 40, after: 0, line: 240 })
  ].join('');

  const headerTbl = buildTableXml(
    [`<w:tr>${cellXml(headerLeft, 4155, { noBorders: true, vAlign: 'top' })}${cellXml(headerRight, 5200, { noBorders: true, vAlign: 'top' })}</w:tr>`],
    [4155, 5200],
    false
  );

  const kinhGui = paraXml(runXml(`Kính gửi: ${doc.recipientTitle}`, { bold: true, sizeHalfPt: 26 }), { align: 'center', before: 160, after: 120 });
  const opening = paraXml(runXml(doc.openingParagraph), { align: 'both', firstLine: 567, before: 40, after: 100 });

  // Mục I
  const sec1Title = paraXml(runXml('I. NHẬN XÉT TỔNG QUAN BIỂU', { bold: true, sizeHalfPt: 26 }), { align: 'left', before: 120, after: 80 });
  const sec1Paras = doc.overviewSections.map((s) =>
    paraXml(runXml(s.lead, { bold: true }) + runXml(s.body), { align: 'both', firstLine: 567, before: 30, after: 70 })
  ).join('');

  // Mục II: 15 tiêu chí nguyên văn
  const sec2Title = paraXml(runXml('II. ĐỐI CHIẾU 15 TIÊU CHÍ TỰ KIỂM TRA TRƯỚC KHI GỬI (MỤC 8.1)', { bold: true, sizeHalfPt: 26 }), { align: 'left', before: 140, after: 80 });
  const cWidths = [650, 3600, 1500, 3605];
  const cHeaderRow = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${[
    cellXml(paraXml(runXml('STT', { bold: true, sizeHalfPt: 22 }), { align: 'center', before: 20, after: 20 }), cWidths[0], { shade: 'E8F1FA' }),
    cellXml(paraXml(runXml('Tiêu chí kiểm tra trước khi gửi (nguyên văn)', { bold: true, sizeHalfPt: 22 }), { align: 'center', before: 20, after: 20 }), cWidths[1], { shade: 'E8F1FA' }),
    cellXml(paraXml(runXml('Kết quả', { bold: true, sizeHalfPt: 22 }), { align: 'center', before: 20, after: 20 }), cWidths[2], { shade: 'E8F1FA' }),
    cellXml(paraXml(runXml('Nhận xét tự động theo dữ liệu đơn vị', { bold: true, sizeHalfPt: 22 }), { align: 'center', before: 20, after: 20 }), cWidths[3], { shade: 'E8F1FA' })
  ].join('')}</w:tr>`;
  const cBodyRows = doc.criteriaRows.map((r) => {
    const colColor = r.status === 'pass' ? '13653F' : r.status === 'fail' ? 'B42318' : r.status === 'warning' ? '92400E' : '006CEE';
    return `<w:tr>${[
      cellXml(paraXml(runXml(String(r.stt), { sizeHalfPt: 22 }), { align: 'center', before: 20, after: 20 }), cWidths[0]),
      cellXml(paraXml(runXml(`${r.code}. `, { bold: true, sizeHalfPt: 22 }) + runXml(r.textVerbatim, { sizeHalfPt: 22 }), { align: 'left', before: 20, after: 20 }), cWidths[1]),
      cellXml(paraXml(runXml(r.statusLabel, { bold: true, sizeHalfPt: 22, color: colColor }), { align: 'center', before: 20, after: 20 }), cWidths[2]),
      cellXml(paraXml(runXml(r.remark, { sizeHalfPt: 22 }), { align: 'both', before: 20, after: 20 }), cWidths[3])
    ].join('')}</w:tr>`;
  });
  const criteriaTbl = buildTableXml([cHeaderRow, ...cBodyRows], cWidths, true);

  // Mục III: Nội dung cần điều chỉnh chi tiết (đúng 4 cột của 12 công văn mẫu)
  const sec3Title = paraXml(runXml('III. NỘI DUNG CẦN ĐIỀU CHỈNH CHI TIẾT', { bold: true, sizeHalfPt: 26 }), { align: 'left', before: 160, after: 60 });
  const sec3Lead = paraXml(runXml(`Các vị trí được dẫn theo biểu, mã và ô/dòng trên hồ sơ bảng tính trực tuyến của ${doc.unitNameVi} (phiên bản v${doc.revision}).`, { italic: true }), { align: 'both', before: 20, after: 80 });
  const aWidths = [650, 2250, 3100, 3355];
  const aHeaderRow = `<w:tr><w:trPr><w:tblHeader/></w:trPr>${[
    cellXml(paraXml(runXml('STT', { bold: true, sizeHalfPt: 22 }), { align: 'center', before: 20, after: 20 }), aWidths[0], { shade: 'E8F1FA' }),
    cellXml(paraXml(runXml('Vị trí cần sửa', { bold: true, sizeHalfPt: 22 }), { align: 'center', before: 20, after: 20 }), aWidths[1], { shade: 'E8F1FA' }),
    cellXml(paraXml(runXml('Nội dung cần sửa', { bold: true, sizeHalfPt: 22 }), { align: 'center', before: 20, after: 20 }), aWidths[2], { shade: 'E8F1FA' }),
    cellXml(paraXml(runXml('Đề xuất sửa', { bold: true, sizeHalfPt: 22 }), { align: 'center', before: 20, after: 20 }), aWidths[3], { shade: 'E8F1FA' })
  ].join('')}</w:tr>`;
  const aBodyRows = doc.adjustmentRows.map((r) => `<w:tr>${[
    cellXml(paraXml(runXml(String(r.stt), { sizeHalfPt: 22 }), { align: 'center', before: 20, after: 20 }), aWidths[0]),
    cellXml(paraXml(runXml(r.location, { bold: true, sizeHalfPt: 22 }), { align: 'left', before: 20, after: 20 }), aWidths[1]),
    cellXml(paraXml(runXml(r.issueText, { sizeHalfPt: 22 }), { align: 'both', before: 20, after: 20 }), aWidths[2]),
    cellXml(paraXml(runXml(r.suggestion, { sizeHalfPt: 22 }), { align: 'both', before: 20, after: 20 }), aWidths[3])
  ].join('')}</w:tr>`);
  const adjustTbl = buildTableXml([aHeaderRow, ...aBodyRows], aWidths, true);

  const closing = paraXml(runXml(doc.closingParagraph), { align: 'both', firstLine: 567, before: 140, after: 140 });

  const sigLeft = [
    paraXml(runXml('Nơi nhận:', { bold: true, italic: true, sizeHalfPt: 24 }), { align: 'left', before: 0, after: 20 }),
    paraXml(runXml('- Như trên (để thực hiện);', { sizeHalfPt: 22 }), { align: 'left', before: 0, after: 20 }),
    paraXml(runXml('- Lưu: VT, TCNS.', { sizeHalfPt: 22 }), { align: 'left', before: 0, after: 0 })
  ].join('');
  const sigRight = [
    paraXml(runXml('HIỆU TRƯỞNG', { bold: true, sizeHalfPt: 26 }), { align: 'center', before: 0, after: 680 }),
    paraXml(runXml(doc.signerName, { bold: true, sizeHalfPt: 26 }), { align: 'center', before: 0, after: 0 })
  ].join('');
  const sigTbl = buildTableXml(
    [`<w:tr>${cellXml(sigLeft, 4555, { noBorders: true, vAlign: 'top' })}${cellXml(sigRight, 4800, { noBorders: true, vAlign: 'top' })}</w:tr>`],
    [4555, 4800],
    false
  );

  const sectPr = '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>';
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${draftTag}${headerTbl}${kinhGui}${opening}${sec1Title}${sec1Paras}${sec2Title}${criteriaTbl}${sec3Title}${sec3Lead}${adjustTbl}${closing}${sigTbl}${sectPr}</w:body></w:document>`;
}

const CONTENT_TYPES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
const RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
const DOC_RELS_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`;

export async function buildFeedbackLetterDocxBuffer(doc: FeedbackLetterDocument): Promise<Uint8Array> {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', CONTENT_TYPES_XML);
  zip.file('_rels/.rels', RELS_XML);
  zip.file('word/_rels/document.xml.rels', DOC_RELS_XML);
  zip.file('word/document.xml', buildDocumentXml(doc));
  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
}

export async function downloadFeedbackLetterDocx(doc: FeedbackLetterDocument): Promise<string> {
  const bytes = await buildFeedbackLetterDocxBuffer(doc);
  const blob = new Blob([new Uint8Array(bytes)], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
  const fileName = `CV_${doc.unitCode}_De_nghi_chinh_sua_bieu_ke_khai_VTVL.docx`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return fileName;
}
