import { useEffect, useState } from 'react';
import { ExcelColumnDef, GenericGridRow } from './excel-grid-types';

export function useTargetCellScroll(opts: {
  targetRowId?: string;
  targetField?: string;
  rows: GenericGridRow[];
  processedRows: GenericGridRow[];
  columns: ExcelColumnDef[];
  pageSize: number;
  isLocked: boolean;
  setPage: (p: number) => void;
}): string | null {
  const { targetRowId, targetField, rows, processedRows, columns, pageSize, isLocked, setPage } = opts;
  const [missingNotice, setMissingNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!targetRowId) {
      setMissingNotice(null);
      return;
    }
    if (rows.length === 0) return;

    const idx = processedRows.findIndex((r) => r.id === targetRowId);
    if (idx === -1) {
      setMissingNotice('Bản ghi cần sửa đã bị xóa hoặc thay đổi so với lần kiểm tra trước. Vui lòng kiểm tra lại.');
      return;
    }
    setMissingNotice(null);
    const targetPage = Math.floor(idx / pageSize) + 1;
    setPage(targetPage);

    const timer = setTimeout(() => {
      const tr = document.querySelector(`tr[data-row-id="${CSS.escape(targetRowId)}"]`);
      if (!tr) return;
      tr.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });

      const colIdx = targetField ? columns.findIndex((c) => c.field === targetField) : -1;
      const cell = colIdx >= 0 ? (tr.children[colIdx + 2] as HTMLElement | undefined) : undefined;
      if (cell) {
        cell.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'center' });
        cell.classList.add('ring-2', 'ring-[#006cee]', 'bg-[#eef5ff]');
        if (!isLocked) {
          const input = cell.querySelector('input, select, textarea, button') as HTMLElement | null;
          input?.focus();
        }
      }
    }, 100);

    return () => clearTimeout(timer);
  }, [targetRowId, targetField, rows.length, processedRows, columns, pageSize, isLocked, setPage]);

  return missingNotice;
}
