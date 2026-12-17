import JSZip from 'jszip';

export function xmlEsc(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function wRun(
  text: string,
  opts?: { bold?: boolean; italic?: boolean; underline?: boolean; size?: number; color?: string }
): string {
  const sz = opts?.size ?? 26;
  const b = opts?.bold ? '<w:b/>' : '';
  const i = opts?.italic ? '<w:i/>' : '';
  const u = opts?.underline ? '<w:u w:val="single"/>' : '';
  const col = opts?.color ? `<w:color w:val="${opts.color}"/>` : '';
  const parts = String(text ?? '').split('\n');
  const inner = parts
    .map((p, idx) => `${idx > 0 ? '<w:br/>' : ''}<w:t xml:space="preserve">${xmlEsc(p)}</w:t>`)
    .join('');
  return `<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/>${b}${i}${u}${col}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr>${inner}</w:r>`;
}

export function wPara(
  runs: string,
  opts?: { align?: 'left' | 'center' | 'right' | 'both'; before?: number; after?: number; firstLine?: number; line?: number }
): string {
  const jc = opts?.align ? `<w:jc w:val="${opts.align}"/>` : '';
  const sp = `<w:spacing w:before="${opts?.before ?? 40}" w:after="${opts?.after ?? 80}" w:line="${opts?.line ?? 276}" w:lineRule="auto"/>`;
  const ind = opts?.firstLine ? `<w:ind w:firstLine="${opts.firstLine}"/>` : '';
  return `<w:p><w:pPr>${jc}${sp}${ind}</w:pPr>${runs}</w:p>`;
}

export function wPageBreak(): string {
  return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
}

export function wCell(
  paragraphs: string,
  widthTwips: number,
  opts?: { shade?: string; noBorders?: boolean; vAlign?: 'top' | 'center' | 'bottom' }
): string {
  const shd = opts?.shade ? `<w:shd w:val="clear" w:color="auto" w:fill="${opts.shade}"/>` : '';
  const borders = opts?.noBorders
    ? '<w:tcBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>'
    : '';
  const vAlign = `<w:vAlign w:val="${opts?.vAlign ?? 'top'}"/>`;
  return `<w:tc><w:tcPr><w:tcW w:w="${widthTwips}" w:type="dxa"/>${borders}${shd}${vAlign}<w:tcMar><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar></w:tcPr>${paragraphs}</w:tc>`;
}

export function wTable(rowsXml: string[], colWidths: number[], bordered = true): string {
  const grid = colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('');
  const borders = bordered
    ? '<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/></w:tblBorders>'
    : '<w:tblBorders><w:top w:val="none"/><w:left w:val="none"/><w:bottom w:val="none"/><w:right w:val="none"/><w:insideH w:val="none"/><w:insideV w:val="none"/></w:tblBorders>';
  const totalW = colWidths.reduce((a, b) => a + b, 0);
  return `<w:tbl><w:tblPr><w:tblW w:w="${totalW}" w:type="dxa"/><w:tblLayout w:type="fixed"/>${borders}</w:tblPr><w:tblGrid>${grid}</w:tblGrid>${rowsXml.join('')}</w:tbl>`;
}

export function wAdminHeader(unitNameVi: string, docNoLabel: string, dateText: string): string {
  const left = [
    wPara(wRun('TRƯỜNG ĐẠI HỌC CÔNG NGHỆ KỸ THUẬT\nTHÀNH PHỐ HỒ CHÍ MINH', { size: 22 }), { align: 'center', before: 0, after: 20, line: 240 }),
    wPara(wRun(unitNameVi.toUpperCase(), { bold: true, size: 22 }), { align: 'center', before: 0, after: 20, line: 240 }),
    wPara(wRun('____________', { bold: true, size: 22 }), { align: 'center', before: 0, after: 60, line: 220 }),
    wPara(wRun(docNoLabel, { size: 24 }), { align: 'center', before: 0, after: 0, line: 240 })
  ].join('');
  const right = [
    wPara(wRun('CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM', { bold: true, size: 22 }), { align: 'center', before: 0, after: 20, line: 240 }),
    wPara(wRun('Độc lập - Tự do - Hạnh phúc', { bold: true, size: 26 }), { align: 'center', before: 0, after: 20, line: 240 }),
    wPara(wRun('________________', { bold: true, size: 22 }), { align: 'center', before: 0, after: 80, line: 220 }),
    wPara(wRun(dateText, { italic: true, size: 24 }), { align: 'center', before: 20, after: 0, line: 240 })
  ].join('');
  return wTable([`<w:tr>${wCell(left, 4555, { noBorders: true })}${wCell(right, 4800, { noBorders: true })}</w:tr>`], [4555, 4800], false);
}

export async function packDocxFromBodyXml(bodyXml: string): Promise<Blob> {
  const docXml =
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    bodyXml +
    '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="850" w:bottom="1134" w:left="1701" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>' +
    '</w:body></w:document>';

  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
      '<Default Extension="xml" ContentType="application/xml"/>' +
      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
      '</Types>'
  );
  zip.file(
    '_rels/.rels',
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
      '</Relationships>'
  );
  zip.file('word/document.xml', docXml);
  return zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
}

export function triggerBrowserDownload(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
