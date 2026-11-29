/**
 * Bộ sao chép & kiểm tra tính liên tục công thức Excel theo mẫu dòng 3 (OOXML).
 */

export interface Row3FormulaTemplate {
  formula: string;
  hasTypeStr: boolean;
}

/**
 * Dịch chuyển tham chiếu dòng tương đối từ dòng 3 sang targetRow
 * (giữ nguyên tuyệt đối $A$3, chuỗi trong nháy kép "..." và tên sheet).
 */
export function shiftRow3Formula(formulaXml: string, targetRow: number): string {
  if (targetRow === 3) return formulaXml;
  return formulaXml
    .split(/("[^"]*")/g)
    .map((part, idx) => {
      if (idx % 2 === 1) return part;
      return part.replace(/(?<![A-Za-z0-9_])(\$?[A-Z]{1,3})3(?![0-9A-Za-z_])/g, `$1${targetRow}`);
    })
    .join('');
}

/**
 * Trích xuất toàn bộ công thức mẫu ở dòng 3 của một sheet XML.
 */
export function extractRow3Formulas(xml: string): Map<string, Row3FormulaTemplate> {
  const map = new Map<string, Row3FormulaTemplate>();
  const row3Match = xml.match(/<row r="3"[^>]*>([\s\S]*?)<\/row>/);
  if (!row3Match) return map;

  const cellRegex = /<c r="([A-Z]+)3"((?:[^>"/]|"[^"]*")*)>([\s\S]*?)<\/c>/g;
  for (const m of row3Match[1].matchAll(cellRegex)) {
    const col = m[1];
    const attrs = m[2];
    const inner = m[3];
    const fMatch = inner.match(/<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/);
    if (fMatch && fMatch[1].trim()) {
      map.set(col, {
        formula: fMatch[1],
        hasTypeStr: /\bt="str"/.test(attrs)
      });
    }
  }
  return map;
}

/**
 * Kiểm tra tính liên tục của công thức trong vùng 3..maxRow cho các cột có công thức ở dòng 3.
 * Trả về danh sách lỗi nếu phát hiện ô bị bỏ sót công thức hoặc tham chiếu hỏng (#REF!).
 */
export function verifySheetFormulaContinuity(
  xml: string,
  sheetName: string,
  maxRow: number,
  requiredFormulaCols: string[]
): string[] {
  const errors: string[] = [];
  if (requiredFormulaCols.length === 0) return errors;

  const rowMap = new Map<number, string>();
  for (const m of xml.matchAll(/<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const rNum = Number(m[1]);
    if (rNum >= 3 && rNum <= maxRow) rowMap.set(rNum, m[2]);
  }

  for (let r = 3; r <= maxRow; r += 1) {
    const body = rowMap.get(r) || '';
    for (const col of requiredFormulaCols) {
      const cellMatch = body.match(new RegExp(`<c r="${col}${r}"(?:[^>"/]|"[^"]*")*>([\\s\\S]*?)<\\/c>`));
      const inner = cellMatch?.[1] || '';
      const hasShared = /<f\b[^>]*\/>/.test(inner);
      const fMatch = inner.match(/<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/);
      if (!hasShared && (!fMatch || !fMatch[1].trim())) {
        errors.push(`${sheetName}!${col}${r}: Thiếu công thức`);
      } else if (fMatch && fMatch[1].includes('#REF!')) {
        errors.push(`${sheetName}!${col}${r}: Tham chiếu hỏng (#REF!)`);
      }
    }
  }
  return errors;
}

export function sanitizeKiemTraBrokenRefsXml(xml: string): string {
  return xml.replace(
    /<c r="([A-Z]+\d+)"([^>]*)>([\s\S]*?)<\/c>/g,
    (full, ref: string, attrs: string, inner: string) => {
      if (!inner.includes('#REF!')) return full;
      const cleanAttrs = attrs.replace(/\s*t="[^"]*"/g, '');
      return `<c r="${ref}"${cleanAttrs} t="inlineStr"><is><t>Không áp dụng</t></is></c>`;
    }
  );
}

export function sanitizeC1ZeroCustomHoursFormulaXml(xml: string): string {
  return xml.replace(/(<f(?:\s[^>]*)?>)([\s\S]*?)(<\/f>)/g, (full, open: string, formula: string, close: string) => {
    if (!/H\d+&lt;&gt;""/.test(formula)) return full;
    const updated = formula.replace(/H(\d+)&lt;&gt;""/g, 'AND(ISNUMBER(H$1),H$1&gt;0)');
    return `${open}${updated}${close}`;
  });
}

export function verifySheetXmlNoExcelErrors(sheetName: string, xml: string): string[] {
  const errors: string[] = [];
  const errTokens = ['#REF!', '#DIV/0!', '#VALUE!', '#NAME?'];
  for (const m of xml.matchAll(/<c r="([A-Z]+\d+)"([^>]*)>([\s\S]*?)<\/c>/g)) {
    const ref = m[1];
    const attrs = m[2];
    const inner = m[3];
    const fMatch = inner.match(/<f(?:\s[^>]*)?>([\s\S]*?)<\/f>/);
    const vMatch = inner.match(/<v>([\s\S]*?)<\/v>/);
    const isErrorType = /\bt="e"/.test(attrs);
    for (const token of errTokens) {
      if ((fMatch && fMatch[1].includes(token)) || (isErrorType && vMatch && vMatch[1].includes(token))) {
        errors.push(`${sheetName}!${ref}: Chứa lỗi Excel ${token}`);
      }
    }
  }
  return errors;
}
