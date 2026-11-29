'use client';

import React, { useState, useMemo } from 'react';
import { ExcelSheetMeta, GenericGridRow } from './excel-grid-types';
import { ExcelDataCell } from './ExcelDataCell';
import { ExcelRowCardEditor } from './ExcelRowCardEditor';
import { TableDeleteConfirmModal } from './TableDeleteConfirmModal';
import { TableControlBar } from './TableControlBar';
import { resolveDeleteTargetLabel } from './excel-grid-delete-guards';
import { ArrowUpDown, Plus, Trash2, Copy, ChevronUp, ChevronDown, Info } from 'lucide-react';
import { useQueryFilter } from '@/services/query/use-query-filter';
import { ShadcnSelectOption } from '@/components/ui/ShadcnSelect';
import { useTargetCellScroll } from './useTargetCellScroll';

interface ExcelTableRendererProps {
  meta: ExcelSheetMeta;
  rows: GenericGridRow[];
  dynamicOptionsMap?: Record<string, (string | ShadcnSelectOption)[]>;
  lastSaved?: string;
  lastSavedSheet?: string;
  isC1Unlocked?: boolean;
  isReadOnly?: boolean;
  touchedCells?: Set<string>;
  cellErrors?: Record<string, string>;
  targetRowId?: string;
  targetField?: string;
  a1Actions?: React.ReactNode;
  onCellTouch?: (cellKey: string) => void;
  onCellChange: (rowId: string, field: string, value: string | number) => void;
  onAddRow?: () => void;
  onSplitRow?: (rowId: string) => void;
  onMoveRow?: (rowId: string, direction: 'up' | 'down') => void;
  onRestoreRow?: (row: GenericGridRow, index: number) => void;
  onDeleteRow: (rowId: string | string[]) => boolean | void;
  onSaveSheet?: () => void;
  onSaveAndNext?: () => void;
  canNext?: boolean;
}

type TableQueryFilterParams = {
  q: string;
  filter: 'all' | 'touched' | 'incomplete';
  sort: string;
  order: 'asc' | 'desc';
};

export function ExcelTableRenderer({
  meta, rows, dynamicOptionsMap,
  isC1Unlocked = false, isReadOnly = false, touchedCells, cellErrors, targetRowId, targetField, a1Actions, onCellTouch, onCellChange,
  onAddRow, onSplitRow, onMoveRow, onRestoreRow, onDeleteRow
}: ExcelTableRendererProps) {
  const [density, setDensity] = useState<'compact' | 'comfortable'>('comfortable');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [selectedRowIds, setSelectedRowIds] = useState<Set<string>>(new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lastDeletedCount, setLastDeletedCount] = useState<number>(0);
  const [deletedRowBackup, setDeletedRowBackup] = useState<{ row: GenericGridRow; index: number } | null>(null);
  const [mobileViewMode, setMobileViewMode] = useState<'table' | 'cards'>('cards');
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const isLocked = isReadOnly || (meta.key === 'C1' && !isC1Unlocked);
  const missingTargetNotice = useTargetCellScroll({ targetRowId, targetField, rows, processedRows: rows, columns: meta.columns, pageSize, isLocked, setPage });

  const { params, setParam, setParams, data: processedRows } = useQueryFilter<GenericGridRow, TableQueryFilterParams>({
    queryKey: ['excel-sheet-rows', meta.key],
    initialParams: { q: '', filter: 'all', sort: '', order: 'asc' },
    data: rows,
    syncUrl: true,
    queryFn: ({ params: p, data }) => {
      let res = [...data];
      if (p.filter === 'touched') {
        res = res.filter((r) => meta.columns.some((c) => touchedCells?.has(`${r.id}_${c.field}`)));
      } else if (p.filter === 'incomplete') {
        res = res.filter((r) => meta.columns.some((c) => c.required && !String(r[c.field] ?? '').trim()));
      }
      if (p.q.trim()) {
        const term = p.q.trim().toLowerCase();
        res = res.filter((r) => Object.values(r).some((v) => String(v ?? '').toLowerCase().includes(term)));
      }
      if (p.sort) {
        res.sort((a, b) => {
          const valA = a[p.sort] ?? '';
          const valB = b[p.sort] ?? '';
          if (typeof valA === 'number' && typeof valB === 'number') {
            return p.order === 'asc' ? valA - valB : valB - valA;
          }
          return p.order === 'asc'
            ? String(valA).localeCompare(String(valB), 'vi', { numeric: true })
            : String(valB).localeCompare(String(valA), 'vi', { numeric: true });
        });
      }
      return res;
    }
  });

  const handleSort = (field: string) => {
    if (params.sort === field) setParams(params.order === 'asc' ? { order: 'desc' } : { sort: '', order: 'asc' });
    else setParams({ sort: field, order: 'asc' });
  };

  const totalPages = Math.max(1, Math.ceil(processedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startRowOffset = (safePage - 1) * pageSize;
  const pagedRows = useMemo(
    () => (processedRows.length > pageSize ? processedRows.slice(startRowOffset, startRowOffset + pageSize) : processedRows),
    [processedRows, startRowOffset]
  );

  const allSelected = processedRows.length > 0 && processedRows.every((r) => selectedRowIds.has(r.id));
  const toggleSelectAll = () => setSelectedRowIds(allSelected ? new Set() : new Set(processedRows.map((r) => r.id)));
  const toggleSelectRow = (id: string) => {
    const next = new Set(selectedRowIds);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelectedRowIds(next);
  };

  const handleDeleteRow = (rowId: string) => {
    setConfirmDeleteId(selectedRowIds.size > 1 && selectedRowIds.has(rowId) ? 'selected' : rowId);
  };

  const targetRecordLabel = useMemo(
    () => resolveDeleteTargetLabel(confirmDeleteId, rows, selectedRowIds),
    [confirmDeleteId, rows, selectedRowIds]
  );

  const handleConfirmDelete = () => {
    if (!confirmDeleteId) return;
    if (confirmDeleteId === 'selected') {
      const ids = Array.from(selectedRowIds);
      if (ids.length > 0 && onDeleteRow(ids) !== false) { setLastDeletedCount(ids.length); setDeletedRowBackup(null); setSelectedRowIds(new Set()); }
    } else {
      const idx = rows.findIndex((r) => r.id === confirmDeleteId);
      if (onDeleteRow(confirmDeleteId) !== false) {
        if (idx >= 0) setDeletedRowBackup({ row: rows[idx], index: idx });
        setLastDeletedCount(1);
        setSelectedRowIds((prev) => { const n = new Set(prev); n.delete(confirmDeleteId); return n; });
      }
    }
    setConfirmDeleteId(null);
  };

  return (
    <div className={`flex flex-col bg-white overflow-x-clip w-full max-w-full min-w-0 pb-20 md:pb-0 transition-all ${isFullscreen ? 'fixed inset-2 z-50 rounded-xl border border-[#cbd5e1] shadow-xl' : 'h-full'}`}>
      <TableDeleteConfirmModal
        confirmDeleteId={confirmDeleteId} selectedCount={selectedRowIds.size}
        lastDeletedCount={lastDeletedCount} targetRecordLabel={targetRecordLabel}
        sheetLabel={meta.title || meta.sheetName} deletedRowBackup={deletedRowBackup}
        onCancel={() => setConfirmDeleteId(null)} onConfirm={handleConfirmDelete}
        onRestoreBackup={() => { if (deletedRowBackup) { if (onRestoreRow) onRestoreRow(deletedRowBackup.row, deletedRowBackup.index); else if (onAddRow) onAddRow(); } setDeletedRowBackup(null); }}
      />

      <TableControlBar
        meta={meta} rowsCount={processedRows.length} selectedCount={selectedRowIds.size}
        isC1Locked={isLocked} searchTerm={params.q} filterMode={params.filter}
        density={density} isFullscreen={isFullscreen} mobileViewMode={mobileViewMode}
        onMobileViewModeChange={setMobileViewMode} onAddRow={isLocked ? undefined : onAddRow}
        onDeleteSelected={isLocked ? undefined : () => setConfirmDeleteId('selected')}
        onSearchChange={(val) => setParam('q', val)} onFilterModeChange={(mode) => setParam('filter', mode)}
        onDensityChange={setDensity} onToggleFullscreen={() => setIsFullscreen(!isFullscreen)}
        a1Actions={a1Actions}
      />

      {meta.key === 'A2' && (
        <div className="px-3.5 sm:px-5 py-2.5 bg-[#eef5ff] border-b border-[#bfe0fa] flex items-center gap-2 text-xs text-[#004776]">
          <Info className="w-4 h-4 text-[#0072BC] shrink-0" />
          <span>
            <strong>Lưu ý:</strong> Dữ liệu Biểu <strong>2. A2_CongViec</strong> được nhận tự động từ Phiếu kê khai công việc cá nhân của đơn vị (hoặc chức năng Nhập Excel A2). Đơn vị không thêm dòng thủ công tại biểu này.
          </span>
        </div>
      )}

      {/* MOBILE CARD MODE (< 768px default) */}
      {mobileViewMode === 'cards' && (
        <div className="block md:hidden p-2.5 bg-[#f8fafc]/60">
          <ExcelRowCardEditor
            meta={meta} rows={processedRows} dynamicOptionsMap={dynamicOptionsMap}
            isC1Locked={isLocked} touchedCells={touchedCells} onCellTouch={onCellTouch}
            onCellChange={onCellChange} onAddRow={onAddRow} onSplitRow={onSplitRow}
            onDeleteRow={(id) => handleDeleteRow(id)}
          />
        </div>
      )}

      {/* BẢNG DỮ LIỆU CHÍNH (Cuộn ngang trên mobile/tablet/desktop, giữ khả năng đối chiếu dòng/cột) */}
      {missingTargetNotice && <div role="alert" className="mx-3 my-2 px-3 py-2 rounded-lg bg-[#fdeceb] border border-[#f8b4af] text-xs font-medium text-[#b42318]">{missingTargetNotice}</div>}
      <div className={`${mobileViewMode === 'cards' ? 'hidden md:block' : 'block'} flex-1 overflow-x-auto overflow-y-auto max-h-[650px] select-text w-full max-w-full`}>
        <table className="w-full text-[13.5px] border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="bg-[#f8fafc] text-[#004776] border-b border-[#cbd5e1]">
              <th className="w-10 min-w-[40px] py-2.5 px-2 text-center border-r border-[#e2e8f0] sticky left-0 z-11 bg-[#f8fafc]">
                <input type="checkbox" checked={allSelected} onChange={toggleSelectAll} aria-label="Chọn tất cả dòng" className="rounded border-[#cbd5e1] text-[#004776] focus:ring-[#004776] cursor-pointer" />
              </th>
              <th onClick={() => setParams({ sort: '', order: 'asc' })} title="Khôi phục thứ tự dòng gốc" className="w-12 min-w-[48px] py-2.5 px-1 text-center font-semibold border-r border-[#e2e8f0] cursor-pointer hover:bg-[#f1f5f9] select-none">
                <div className="inline-flex items-center gap-1 justify-center"><span>STT</span></div>
              </th>
              {meta.columns.map((c) => (
                <th key={c.field} style={{ width: c.width || '150px', minWidth: c.width || '140px' }} onClick={() => handleSort(c.field)} className="py-2.5 px-2.5 text-left font-semibold border-r border-[#e2e8f0] align-middle cursor-pointer hover:bg-[#f1f5f9] select-none">
                  <div className="flex items-center justify-between gap-1">
                    <span className="leading-snug">{c.headerName}{c.required && <span className="text-[var(--fix)] ml-0.5">*</span>}</span>
                    <ArrowUpDown className="w-3 h-3 text-[#94a3b8] shrink-0" />
                  </div>
                </th>
              ))}
              <th className="w-16 min-w-[64px] py-2.5 px-2 text-center font-semibold sticky right-0 z-11 bg-[#f8fafc] border-l border-[#e2e8f0] select-none text-[#476885]">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f1f5f9]">
            {processedRows.length === 0 ? (
              <tr><td colSpan={meta.columns.length + 3} className="py-12 text-center text-[#476885] bg-[#fafafa]">Không có dữ liệu phù hợp.</td></tr>
            ) : (
              pagedRows.map((row, idxInPage) => {
                const rIdx = startRowOffset + idxInPage;
                return (
                <tr key={`${meta.key}-${row.id || 'row'}-${rIdx}`} data-row-id={row.id} className={`odd:bg-white even:bg-[#fafcff] hover:bg-[#f0f7ff] transition-colors group ${targetRowId === row.id ? 'bg-[#eef5ff]/80 ring-1 ring-[#006cee]/40' : ''}`}>
                  <td className="w-10 py-1.5 px-2 text-center border-r border-[#f1f5f9] sticky left-0 z-2 bg-inherit">
                    <input type="checkbox" checked={selectedRowIds.has(row.id)} onChange={() => toggleSelectRow(row.id)} aria-label={`Chọn dòng ${rIdx + 1}`} className="rounded border-[#cbd5e1] text-[#004776] focus:ring-[#004776] cursor-pointer" />
                  </td>
                  <td className="w-12 py-1.5 text-center font-normal tabular-nums text-[#476885] border-r border-[#f1f5f9] select-none">{rIdx + 1}</td>
                  {meta.columns.map((col) => (
                    <ExcelDataCell
                      key={col.field} col={col} val={row[col.field]} rowId={row.id}
                      isComputed={col.isFormula || col.readOnly || isLocked}
                      isTouched={touchedCells?.has(`${row.id}_${col.field}`) ?? false}
                      cellKey={`${row.id}_${col.field}`}
                      errorMessage={cellErrors?.[`${row.id}_${col.field}`]}
                      dynamicOptions={col.dynamicOptionsKey ? (meta.key === 'C1' && col.field === 'maVtvl'
                        ? (dynamicOptionsMap?.[col.dynamicOptionsKey] || []).map((opt) => {
                            const o = typeof opt === 'string' ? { value: opt, label: opt } : opt;
                            const base = o.value.trim().toUpperCase();
                            const used = rows.some((other) => other.id !== row.id && (String(other.maVtvl || '').trim().toUpperCase().split('.').pop() || '').replace(/-\d+$/, '') === base);
                            return used ? { ...o, disabled: true, label: `${o.label} (Đã dùng)` } : o;
                          })
                        : dynamicOptionsMap?.[col.dynamicOptionsKey]) : undefined}
                      density={density} onCellTouch={onCellTouch} onCellChange={onCellChange}
                    />
                  ))}
                  <td className="w-16 py-1 px-1.5 text-center sticky right-0 z-2 bg-inherit border-l border-[#f1f5f9]">
                    {isReadOnly ? (
                      <span className="text-[#94a3b8] text-[11px] select-none">—</span>
                    ) : (
                      <div className="flex items-center justify-center gap-0.5 opacity-90 group-hover:opacity-100 transition-opacity">
                        {meta.key === 'A1' && !isLocked && onMoveRow && !params.sort && !params.q.trim() && (
                          <>
                            <button type="button" disabled={rIdx === 0} onClick={() => onMoveRow(row.id, 'up')} aria-label={`Di chuyển dòng ${rIdx + 1} lên`} title="Di chuyển lên" className="w-7 h-7 inline-flex items-center justify-center text-[#004776] hover:bg-[#e6f0f8] rounded-md cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"><ChevronUp className="w-3.5 h-3.5" /></button>
                            <button type="button" disabled={rIdx === rows.length - 1} onClick={() => onMoveRow(row.id, 'down')} aria-label={`Di chuyển dòng ${rIdx + 1} xuống`} title="Di chuyển xuống" className="w-7 h-7 inline-flex items-center justify-center text-[#004776] hover:bg-[#e6f0f8] rounded-md cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"><ChevronDown className="w-3.5 h-3.5" /></button>
                          </>
                        )}
                        {meta.key === 'A1' && (
                          <button type="button" onClick={() => onSplitRow?.(row.id)} aria-label={`Tách nhiệm vụ dòng ${rIdx + 1}`} title="Tách nhiệm vụ" className="w-8 h-8 inline-flex items-center justify-center text-[#004776] hover:bg-[#e6f0f8] rounded-md cursor-pointer">
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!isLocked && (
                          <button type="button" onClick={() => handleDeleteRow(row.id)} aria-label={`Xóa dòng ${rIdx + 1}`} title="Xóa dòng" className="w-8 h-8 inline-flex items-center justify-center text-[var(--fix)] hover:bg-[var(--fix-soft)] rounded-md cursor-pointer">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* FOOTER BẢNG */}
      <div className="px-4 py-2 bg-[#f8fafc] border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs text-[#476885]">
        {!isLocked && onAddRow ? (
          <button
            type="button"
            onClick={onAddRow}
            className="inline-flex items-center gap-1.5 h-8 px-3 font-medium text-[#004776] bg-white hover:bg-[#f1f5f9] border border-[#cbd5e1] rounded-lg cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{meta.key === 'A1' ? 'Thêm nhiệm vụ' : 'Thêm dòng mới'}</span>
          </button>
        ) : <div />}

        <div className="flex items-center gap-3 tabular-nums">
          {totalPages > 1 && (
            <div className="inline-flex items-center gap-1.5">
              <button type="button" disabled={safePage <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="h-7 px-2 rounded border border-[#cbd5e1] bg-white text-[#004776] disabled:opacity-40 cursor-pointer">Trước</button>
              <span className="font-semibold text-[#004776]">Trang {safePage}/{totalPages}</span>
              <button type="button" disabled={safePage >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="h-7 px-2 rounded border border-[#cbd5e1] bg-white text-[#004776] disabled:opacity-40 cursor-pointer">Sau</button>
            </div>
          )}
          <span>Hiển thị <strong className="font-semibold text-[#004776]">{pagedRows.length}</strong> / {processedRows.length} dòng</span>
        </div>
      </div>
    </div>
  );
}
