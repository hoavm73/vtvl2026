'use client';

import React, { useState } from 'react';
import { Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import {
  exportSchoolMasterConciseExcel,
  exportSchoolMasterHd07Excel
} from '@/services/excel-export/school-master-exporter';
import type { SchoolExportUnitWorkbook } from '@/app/api/admin/workbooks/export-all/route';

function buildAdminHeaders(): Record<string, string> {
  const cur = getCurrentOperatorSession();
  const headers: Record<string, string> = {};
  if (typeof window !== 'undefined') {
    try {
      const tok = sessionStorage.getItem('hcmute_vtvl_admin_token') || '';
      if (tok) headers.Authorization = `Bearer ${tok}`;
    } catch { /* ignore */ }
  }
  if (!headers.Authorization && cur?.accessToken) headers.Authorization = `Bearer ${cur.accessToken}`;
  if (cur?.email) headers['x-actor-email'] = cur.email;
  return headers;
}

export function SchoolMasterExportBar() {
  const [scope, setScope] = useState<'all' | 'submitted' | 'approved'>('all');
  const [busyMode, setBusyMode] = useState<'none' | 'concise' | 'hd07'>('none');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const runExport = async (mode: 'concise' | 'hd07') => {
    setBusyMode(mode);
    setStatusMsg(null);
    try {
      const res = await fetch(`/api/admin/workbooks/export-all?scope=${encodeURIComponent(scope)}`, {
        headers: buildAdminHeaders(),
        cache: 'no-store'
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        units?: SchoolExportUnitWorkbook[];
      } | null;
      if (!res.ok || !json?.ok || !Array.isArray(json.units)) {
        setStatusMsg({ kind: 'err', text: json?.error || `Không thể tải dữ liệu toàn Trường (HTTP ${res.status}).` });
        return;
      }
      if (json.units.length === 0) {
        setStatusMsg({ kind: 'err', text: 'Không có đơn vị nào có dữ liệu phù hợp bộ lọc để xuất.' });
        return;
      }
      const fileName = mode === 'concise'
        ? await exportSchoolMasterConciseExcel(json.units)
        : await exportSchoolMasterHd07Excel(json.units);
      setStatusMsg({ kind: 'ok', text: `Đã xuất ${fileName} (${json.units.length} đơn vị).` });
    } catch (err) {
      setStatusMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Lỗi khi xuất tệp tổng hợp toàn Trường.' });
    } finally {
      setBusyMode('none');
    }
  };

  return (
    <div className="rounded-[12px] border border-[#cbd5e1] bg-[#f8fbff] px-3.5 py-2.5 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#004776]">
          <FileSpreadsheet className="w-4 h-4 text-[#0072BC] shrink-0" />
          <span>Xuất tổng hợp toàn Trường (gộp tất cả đơn vị)</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Phạm vi đơn vị xuất tổng hợp toàn Trường"
            value={scope}
            onChange={(e) => setScope(e.target.value as 'all' | 'submitted' | 'approved')}
            disabled={busyMode !== 'none'}
            className="h-8 px-2.5 rounded-[8px] border border-[#cbd5e1] bg-white text-xs font-medium text-[#004776]"
          >
            <option value="all">Tất cả đơn vị có dữ liệu</option>
            <option value="submitted">Chỉ đơn vị đã gửi TCNS</option>
            <option value="approved">Chỉ đơn vị đã đạt &amp; khóa</option>
          </select>
          <button
            type="button"
            onClick={() => void runExport('concise')}
            disabled={busyMode !== 'none'}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] cursor-pointer disabled:opacity-50"
          >
            {busyMode === 'concise' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5 text-[#006cee]" />}
            <span>Xuất Excel tổng hợp (gọn)</span>
          </button>
          <button
            type="button"
            onClick={() => void runExport('hd07')}
            disabled={busyMode !== 'none'}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] bg-[#006cee] hover:bg-[#0058c4] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {busyMode === 'hd07' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>Xuất tổng hợp HD07 (30 sheet)</span>
          </button>
        </div>
      </div>
      {statusMsg && (
        <div className={`text-xs font-medium ${statusMsg.kind === 'ok' ? 'text-[#13653f]' : 'text-[#b42318]'}`}>
          {statusMsg.text}
        </div>
      )}
    </div>
  );
}
