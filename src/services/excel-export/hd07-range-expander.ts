import { GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { SheetCellMapping } from './hd07-template-injector';
import { extractRow3Formulas, shiftRow3Formula } from './hd07-formula-cloner';

function escapeXml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildCellXml(ref: string, styleAttr: string, rawVal: unknown, isNumber?: boolean): string {
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') return `<c r="${ref}"${styleAttr}/>`;
  if (isNumber) {
    const num = Number(rawVal);
    if (!Number.isNaN(num) && Number.isFinite(num)) return `<c r="${ref}"${styleAttr}><v>${num}</v></c>`;
  }
  return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t>${escapeXml(String(rawVal))}</t></is></c>`;
}

/**
 * Khi gộp nhiều đơn vị khiến số dòng vượt quá `mapping.maxTemplateRow` của mẫu HD07 gốc,
 * tự động nhân bản dòng 3 (giữ nguyên style và dịch chuyển công thức động) nối tiếp vào `<sheetData>`.
 */
export function appendOverflowHd07RowsXml(
  xml: string,
  mapping: SheetCellMapping,
  rows: GenericGridRow[]
): { xml: string; effectiveMaxRow: number } {
  const neededMaxRow = rows.length + 2;
  if (neededMaxRow <= mapping.maxTemplateRow) {
    return { xml, effectiveMaxRow: mapping.maxTemplateRow };
  }

  const row3Match = xml.match(/<row r="3"([^>]*)>([\s\S]*?)<\/row>/);
  if (!row3Match) return { xml, effectiveMaxRow: mapping.maxTemplateRow };
  const row3Attrs = row3Match[1];
  const row3Body = row3Match[2];
  const row3Formulas = extractRow3Formulas(xml);
  const colLookup = new Map(mapping.columns.map((c) => [c.col, c]));
  const clearSet = new Set(mapping.clearCols);

  const extraRows: string[] = [];
  for (let rowNum = mapping.maxTemplateRow + 1; rowNum <= neededMaxRow; rowNum += 1) {
    const dataRow = rows[rowNum - 3];
    const clonedBody = row3Body.replace(
      /<c r="([A-Z]+)3"((?:[^>"/]|"[^"]*")*)(?:\/>|>([\s\S]*?)<\/c>)/g,
      (_full, colLetter: string, attrs: string) => {
        const cleanAttrs = attrs.replace(/\s*t="[^"]*"/g, '');
        const tmpl = row3Formulas.get(colLetter);
        if (tmpl) {
          const shifted = shiftRow3Formula(tmpl.formula, rowNum);
          const typeAttr = tmpl.hasTypeStr ? ' t="str"' : '';
          return `<c r="${colLetter}${rowNum}"${cleanAttrs}${typeAttr}><f>${shifted}</f><v></v></c>`;
        }
        if (clearSet.has(colLetter)) {
          const colDef = colLookup.get(colLetter);
          const val = dataRow && colDef ? dataRow[colDef.field] : '';
          return buildCellXml(`${colLetter}${rowNum}`, cleanAttrs, val, colDef?.isNumber);
        }
        return `<c r="${colLetter}${rowNum}"${cleanAttrs}/>`;
      }
    );
    extraRows.push(`<row r="${rowNum}"${row3Attrs}>${clonedBody}</row>`);
  }

  let nextXml = xml.replace('</sheetData>', `${extraRows.join('')}</sheetData>`);
  nextXml = nextXml.replace(
    /(<dimension ref="[A-Z]+\d+:[A-Z]+)(\d+)("\/>)/,
    (_, prefix: string, oldEnd: string, suffix: string) =>
      `${prefix}${Math.max(Number(oldEnd), neededMaxRow)}${suffix}`
  );
  return { xml: nextXml, effectiveMaxRow: neededMaxRow };
}

/**
 * Mở rộng dải tham chiếu công thức liên sheet (VD: `'2. A2_CongViec'!$A$3:$A$1129` -> `$A$3:$A$3500`)
 * khi tổng số dòng toàn Trường vượt quá số dòng mẫu mặc định.
 */
export function expandFormulaRangeBoundsXml(
  xml: string,
  expansions: Array<{ sheetName: string; oldMax: number; newMax: number }>
): string {
  const active = expansions.filter((e) => e.newMax > e.oldMax);
  if (active.length === 0) return xml;
  return xml.replace(/(<f(?:\s[^>]*)?>)([\s\S]*?)(<\/f>)/g, (full, open: string, formula: string, close: string) => {
    let next = formula;
    for (const exp of active) {
      const escapedName = exp.sheetName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(`('${escapedName}'!\\$?[A-Z]+\\$?3:\\$?[A-Z]+\\$?)${exp.oldMax}\\b`, 'g');
      next = next.replace(pattern, `$1${exp.newMax}`);
    }
    return next === formula ? full : `${open}${next}${close}`;
  });
}
