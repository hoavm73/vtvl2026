'use client';

import React, { useState } from 'react';
import { Download, FileSpreadsheet, Loader2, Clock, CheckCircle2, X } from 'lucide-react';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import {
  exportSchoolMasterConciseExcel,
  exportSchoolMasterHd07Excel
} from '@/services/excel-export/school-master-exporter';
import type { SchoolExportUnitWorkbook } from '@/app/api/admin/workbooks/export-all/route';
import type { BackfillD1UnitSummary } from '@/app/api/admin/workbooks/backfill-d1-hours/route';

interface BackfillD1Response {
  ok?: boolean;
  error?: string;
  dryRun?: boolean;
  unitsAffected?: number;
  totalD1Rows?: number;
  totalUpdatedRows?: number;
  updated1904Rows?: number;
  updated1760Rows?: number;
  preservedRows?: number;
  unitDetails?: BackfillD1UnitSummary[];
}

function buildAdminHeaders(includeJson = false): Record<string, string> {
  const cur = getCurrentOperatorSession();
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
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
  const [busyMode, setBusyMode] = useState<'none' | 'concise' | 'hd07' | 'd1-preview' | 'd1-apply'>('none');
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [d1Preview, setD1Preview] = useState<BackfillD1Response | null>(null);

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

  const runD1Backfill = async (dryRun: boolean) => {
    setBusyMode(dryRun ? 'd1-preview' : 'd1-apply');
    setStatusMsg(null);
    try {
      const res = await fetch('/api/admin/workbooks/backfill-d1-hours', {
        method: 'POST',
        headers: buildAdminHeaders(true),
        body: JSON.stringify({ dryRun })
      });
      const json = (await res.json().catch(() => null)) as BackfillD1Response | null;
      if (!res.ok || !json?.ok) {
        setStatusMsg({ kind: 'err', text: json?.error || `Không thể xử lý dữ liệu D1 (HTTP ${res.status}).` });
        return;
      }
      if (dryRun) {
        if ((json.totalUpdatedRows || 0) === 0) {
          setD1Preview(null);
          setStatusMsg({ kind: 'ok', text: `Toàn bộ ${json.totalD1Rows || 0} dòng D1 của các đơn vị đều đã có đủ Giờ dành cho VTVL & Giờ việc khác (0 dòng trống).` });
        } else {
          setD1Preview(json);
        }
      } else {
        setD1Preview(null);
        window.dispatchEvent(new Event('vtvl-unit-session-updated'));
        setStatusMsg({
          kind: 'ok',
          text: `Đã điền thành công ${json.totalUpdatedRows} dòng D1 đang trống tại ${json.unitsAffected} đơn vị (${json.updated1904Rows} dòng 1904h & 0; ${json.updated1760Rows} dòng 1760h & 0; giữ nguyên ${json.preservedRows} dòng đã có dữ liệu).`
        });
      }
    } catch (err) {
      setStatusMsg({ kind: 'err', text: err instanceof Error ? err.message : 'Lỗi kết nối khi điền giờ D1.' });
    } finally {
      setBusyMode('none');
    }
  };

  return (
    <div className="rounded-[12px] border border-[#cbd5e1] bg-[#f8fbff] px-3.5 py-2.5 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#004776]">
          <FileSpreadsheet className="w-4 h-4 text-[#0072BC] shrink-0" />
          <span>Công cụ dữ liệu &amp; Xuất tổng hợp toàn Trường</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void runD1Backfill(true)}
            disabled={busyMode !== 'none'}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] border border-[#13653f]/35 bg-[#ecfdf5] hover:bg-[#d1fae5] text-xs font-semibold text-[#13653f] cursor-pointer disabled:opacity-50"
            title="Chỉ điền cho các dòng D1 đang trống (1904/1760 & 0), giữ nguyên dòng đã nhập"
          >
            {busyMode === 'd1-preview' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
            <span>Điền giờ D1 trống (1904/1760 &amp; 0)</span>
          </button>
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

      {d1Preview && (
        <div className="rounded-[10px] border border-[#93c5fd] bg-white p-3 space-y-2 text-xs text-[#004776]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-bold">
              Xem trước điền giờ Biểu 9. D1_NhanLuc cho {d1Preview.unitsAffected} đơn vị ({d1Preview.totalUpdatedRows} dòng đang trống · giữ nguyên {d1Preview.preservedRows} dòng đã nhập):
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setD1Preview(null)} disabled={busyMode !== 'none'} className="inline-flex items-center gap-1 h-7 px-2.5 rounded-[7px] border border-[#cbd5e1] bg-white hover:bg-[#f1f5f9] font-semibold cursor-pointer">
                <X className="w-3.5 h-3.5" /><span>Hủy</span>
              </button>
              <button type="button" onClick={() => void runD1Backfill(false)} disabled={busyMode !== 'none'} className="inline-flex items-center gap-1 h-7 px-3 rounded-[7px] bg-[#13653f] hover:bg-[#0e4f31] text-white font-bold cursor-pointer disabled:opacity-50">
                {busyMode === 'd1-apply' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                <span>Xác nhận điền {d1Preview.totalUpdatedRows} dòng</span>
              </button>
            </div>
          </div>
          <div className="text-[#476885]">
            Phân bổ tự động theo Giờ quy đổi/năm từ C1: <strong className="text-[#004776]">{d1Preview.updated1904Rows} dòng</strong> điền <strong>1904 &amp; 0</strong> · <strong className="text-[#004776]">{d1Preview.updated1760Rows} dòng</strong> chế độ đặc thù điền <strong>1760 &amp; 0</strong>.
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pt-0.5">
            {(d1Preview.unitDetails || []).map((u) => (
              <span key={u.unitCode} className="px-2 py-0.5 rounded-md bg-[#f1f6fc] border border-[#dbe8f5] text-[11px] font-medium">
                <strong>{u.unitCode}</strong>: +{u.updatedRows} dòng{u.updated1760 > 0 ? ` (${u.updated1760}×1760h)` : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      {statusMsg && (
        <div className={`text-xs font-medium ${statusMsg.kind === 'ok' ? 'text-[#13653f]' : 'text-[#b42318]'}`}>
          {statusMsg.text}
        </div>
      )}
    </div>
  );
}
