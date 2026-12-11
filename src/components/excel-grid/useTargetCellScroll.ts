import { useEffect, useRef, useState } from 'react';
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
  const handledKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!targetRowId) {
      handledKeyRef.current = null;
      setMissingNotice(null);
      return;
    }
    if (rows.length === 0) return;

    const targetKey = `${targetRowId}::${targetField || ''}`;
    if (handledKeyRef.current === targetKey) return;

    const idx = processedRows.findIndex((r) => r.id === targetRowId);
    if (idx === -1) {
      setMissingNotice('Bản ghi cần sửa đã bị xóa hoặc thay đổi so với lần kiểm tra trước. Vui lòng kiểm tra lại.');
      return;
    }
    setMissingNotice(null);
    const targetPage = Math.floor(idx / pageSize) + 1;
    setPage(targetPage);

    let clearRingTimer: ReturnType<typeof setTimeout> | undefined;
    const timer = setTimeout(() => {
      const tr = document.querySelector(`tr[data-row-id="${CSS.escape(targetRowId)}"]`);
      if (!tr) return;
      handledKeyRef.current = targetKey;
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
        clearRingTimer = setTimeout(() => {
          cell.classList.remove('ring-2', 'ring-[#006cee]', 'bg-[#eef5ff]');
        }, 2500);
      }
    }, 100);

    return () => {
      clearTimeout(timer);
      if (clearRingTimer) clearTimeout(clearRingTimer);
    };
  }, [targetRowId, targetField, rows.length, processedRows, columns, pageSize, isLocked, setPage]);

  return missingNotice;
}
