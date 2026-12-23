'use client';

import React, { useId, useMemo, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import type { AnalyticsUnitRow } from '@/types/bgh-analytics';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';

function normVi(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .trim();
}

function countUnitPositions(u: AnalyticsUnitRow): number {
  const codes = new Set<string>();
  for (const v of u.vtvlRows || []) {
    if (v.code && (v.inC1 || v.current > 0 || v.needed > 0)) {
      codes.add(v.code.trim().toUpperCase());
    }
  }
  for (const d of u.d2Rows || []) {
    if (d.maVtvl) codes.add(d.maVtvl.trim().toUpperCase());
  }
  return codes.size;
}

/**
 * Nút xổ xuống cho phép tick chọn nhiều đơn vị thuộc khối đang lọc để đặt cạnh nhau so sánh.
 * Giữ gọn toàn bộ thao tác bên trong Popover, không sinh thêm hàng chip ngoài bảng.
 */
export function UnitMultiSelectPopover({
  units,
  selectedCodes,
  onChange
}: {
  units: AnalyticsUnitRow[];
  selectedCodes: string[];
  onChange: (codes: string[]) => void;
}) {
  const searchId = useId();
  const [query, setQuery] = useState('');

  const selectedSet = useMemo(() => new Set(selectedCodes), [selectedCodes]);

  const unitCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const u of units) map.set(u.unitCode, countUnitPositions(u));
    return map;
  }, [units]);

  const filteredUnits = useMemo(() => {
    const q = normVi(query);
    if (!q) return units;
    return units.filter(
      (u) => normVi(u.unitCode).includes(q) || normVi(u.unitNameVi).includes(q)
    );
  }, [units, query]);

  const toggleCode = (code: string) => {
    const next = new Set(selectedSet);
    if (next.has(code)) next.delete(code);
    else next.add(code);
    onChange(units.filter((u) => next.has(u.unitCode)).map((u) => u.unitCode));
  };

  const selectAllFiltered = () => {
    const next = new Set(selectedSet);
    for (const u of filteredUnits) next.add(u.unitCode);
    onChange(units.filter((u) => next.has(u.unitCode)).map((u) => u.unitCode));
  };

  const buttonLabel = useMemo(() => {
    const count = selectedCodes.length;
    if (count === 0 || count === units.length) return `Đơn vị thuộc khối (${units.length})`;
    if (count === 1) return `Đơn vị: ${selectedCodes[0]} (1/${units.length})`;
    if (count === 2) return `So sánh: ${selectedCodes.join(', ')} (2)`;
    return `So sánh: ${count}/${units.length} đơn vị`;
  }, [selectedCodes, units.length]);

  const isFiltered = selectedCodes.length > 0 && selectedCodes.length < units.length;

  return (
    <div data-no-expand onClick={(e) => e.stopPropagation()}>
      <Popover>
      <PopoverTrigger ariaLabel="Tick chọn đơn vị thuộc khối để so sánh">
        <span
          className={`h-7 px-2.5 rounded-md border text-xs inline-flex items-center gap-1.5 select-none transition-colors max-w-[235px] ${
            isFiltered
              ? 'border-[#006cee] bg-[#eef6ff] hover:bg-[#e3efff] font-semibold text-[#004776]'
              : 'border-[#e2e8f0] bg-[#f8fafc] hover:bg-white font-medium text-[#004776]'
          }`}
        >
          <span className="truncate">{buttonLabel}</span>
          <ChevronDown className="w-3.5 h-3.5 text-[#476885] shrink-0" />
        </span>
      </PopoverTrigger>

      <PopoverContent align="end" sideOffset={6} className="w-[320px] sm:w-[355px] !p-0 overflow-hidden">
        <div className="p-2 border-b border-[#eef2f7] bg-[#f8fafc] space-y-1.5">
          <div className="relative">
            <label htmlFor={searchId} className="sr-only">Tìm mã hoặc tên đơn vị thuộc khối</label>
            <Search className="w-3.5 h-3.5 text-[#476885] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id={searchId}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm mã hoặc tên đơn vị..."
              className="w-full h-7 pl-7 pr-6 rounded-md border border-[#cbd5e1] bg-white !text-xs text-[#004776] focus:outline-none focus:border-[#006cee]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Xóa từ khóa tìm đơn vị"
                className="p-0.5 rounded text-[#476885] hover:text-[#004776] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px] px-0.5">
            <span className="text-[#476885] tabular-nums">
              {selectedCodes.length > 0
                ? `Đã tick ${selectedCodes.length}/${units.length} đơn vị`
                : `Hiển thị cả ${units.length} đơn vị`}
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={selectAllFiltered}
                disabled={filteredUnits.length === 0}
                className="font-semibold text-[#006cee] hover:underline cursor-pointer disabled:opacity-40 disabled:no-underline"
              >
                Chọn hết{query ? ` (${filteredUnits.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => onChange([])}
                disabled={selectedCodes.length === 0}
                className="font-semibold text-[#476885] hover:text-[#004776] hover:underline cursor-pointer disabled:opacity-40 disabled:no-underline"
              >
                Bỏ chọn
              </button>
            </div>
          </div>
        </div>

        <div className="max-h-[280px] overflow-y-auto divide-y divide-[#f3f6fa] bg-white">
          {filteredUnits.length === 0 ? (
            <div className="py-6 px-3 text-center text-xs text-[#476885]">
              Không tìm thấy đơn vị phù hợp
            </div>
          ) : (
            filteredUnits.map((u) => {
              const checked = selectedSet.has(u.unitCode);
              const vCount = unitCounts.get(u.unitCode) || 0;
              return (
                <label
                  key={u.unitCode}
                  className={`flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs cursor-pointer select-none transition-colors ${
                    checked ? 'bg-[#eef6ff]/80 hover:bg-[#e5f1ff]' : 'hover:bg-[#f8fbff]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCode(u.unitCode)}
                      className="w-3.5 h-3.5 accent-[#006cee] shrink-0 cursor-pointer"
                    />
                    <span className="truncate">
                      <strong className="text-[#004776]">{u.unitCode}</strong>
                      <span className="text-[#476885] ml-1.5">{u.unitNameVi}</span>
                    </span>
                  </span>
                  <span
                    className={`text-[11px] shrink-0 tabular-nums ${
                      vCount > 0 ? 'text-[#476885] font-medium' : 'text-[#94a3b8]'
                    }`}
                  >
                    {vCount > 0 ? `${vCount} VTVL` : 'Chưa kê khai'}
                  </span>
                </label>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
    </div>
  );
}
