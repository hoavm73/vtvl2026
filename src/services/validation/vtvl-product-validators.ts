import { GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { ProductCatalogIndex, matchProductToCatalog } from '@/services/products/product-catalog-matcher';
import { ValidationIssue } from './vtvl-validation-types';

/**
 * 2.4 — Cảnh báo sản phẩm đầu ra tại Biểu A2 chưa thuộc danh mục sản phẩm chuẩn toàn Trường.
 * Gom theo từng tên sản phẩm khác nhau (không cảnh báo lặp từng dòng) và chỉ ở mức "Nên xem lại".
 */
export function validateA2ProductCatalog(rows: GenericGridRow[], index?: ProductCatalogIndex | null): ValidationIssue[] {
  if (!index || index.size === 0) return [];
  const groups = new Map<string, { name: string; rowNums: number[]; rowId?: string; suggestion: string }>();

  rows.forEach((r, idx) => {
    const name = String(r.sanPham || '').trim();
    const m = matchProductToCatalog(name, index);
    if (m.kind === 'standard' || m.kind === 'empty') return;
    const key = name.toLowerCase();
    let g = groups.get(key);
    if (!g) {
      const suggestion = m.kind === 'variant' || m.kind === 'suggest'
        ? `Đổi thành tên chuẩn: "${m.item.name}" (${m.item.code}).`
        : 'Chọn tên sản phẩm tương ứng trong danh mục sản phẩm chuẩn hoặc đề nghị Phòng TCNS bổ sung vào danh mục.';
      g = { name, rowNums: [], rowId: r.id, suggestion };
      groups.set(key, g);
    }
    g.rowNums.push(idx + 3);
  });

  return Array.from(groups.values()).map((g, i) => ({
    id: `a2-product-${i}`,
    ruleId: 'R-A2-SP',
    sheetKey: 'A2',
    sheetName: '2. A2_CongViec',
    cellRef: `2. A2_CongViec!E${g.rowNums[0]}${g.rowNums.length > 1 ? ` (+${g.rowNums.length - 1} dòng)` : ''}`,
    rowId: g.rowId,
    field: 'sanPham',
    severity: 'review' as const,
    title: `Sản phẩm "${g.name.length > 80 ? `${g.name.slice(0, 79)}…` : g.name}" chưa thuộc danh mục chuẩn (${g.rowNums.length} dòng)`,
    currentValue: g.name,
    suggestion: g.suggestion
  }));
}
