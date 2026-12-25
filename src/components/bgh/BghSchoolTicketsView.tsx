'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Lock, RefreshCw, Search } from 'lucide-react';
import { findHcmuteUnit, getFlatHcmuteUnitOptions } from '@/configs/hcmute-units';
import { findPl1Item } from '@/configs/hcmute-pl1-builder';
import { useActiveHcmuteUnits } from '@/services/units/use-active-units';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { buildWorkbookAuthHeaders } from '@/components/excel-grid/workbook-sync-queue';
import { useSetPageBreadcrumbs } from '@/components/layout/PageHeaderContext';
import { ShadcnSelect } from '@/components/ui/ShadcnSelect';
import { TicketListSkeleton } from '@/components/ui/Skeleton';
import { StaffTicketDetailModal } from '@/components/staff-portal/StaffTicketDetailModal';
import { StaffTicketPrintModal } from '@/components/staff-portal/StaffTicketPrintModal';
import { StaffWorkTicket } from '@/types/staff-ticket';
import { getEffectiveTicketValues } from '@/services/tickets/leader-adjustment-helpers';
import { normalizeSearchText } from '@/components/analytics/analytics-aggregate';
import { BghMissionGroupItem, BghMissionTicketsAccordion, computeBghTicketHours } from './BghMissionTicketsAccordion';
import { getCachedBghUnitTickets, setCachedBghUnitTickets } from '@/services/bgh/bgh-client-cache';

interface RawMissionRow { maNhiemVu?: string; tenNhiemVu?: string; }
interface RawC1Row { maVtvl?: string; tenVtvl?: string; }

export function BghSchoolTicketsView() {
  useActiveHcmuteUnits();
  useSetPageBreadcrumbs([
    { label: 'Tổng quan toàn trường', href: '/' },
    { label: 'Quản lý phiếu công việc toàn trường', icon: 'tickets' }
  ]);

  const [selectedUnit, setSelectedUnit] = useState<string>('');
  const [vtvlFilter, setVtvlFilter] = useState<string>('ALL');
  const [nameQuery, setNameQuery] = useState<string>('');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [tickets, setTickets] = useState<StaffWorkTicket[]>([]);
  const [missions, setMissions] = useState<Array<{ code: string; name: string }>>([]);
  const [vtvlMap, setVtvlMap] = useState<Record<string, string>>({});
  const [expandedMissions, setExpandedMissions] = useState<Set<string>>(new Set());
  const [detailTicket, setDetailTicket] = useState<StaffWorkTicket | null>(null);
  const [printTicket, setPrintTicket] = useState<StaffWorkTicket | null>(null);

  const unitOptions = useMemo(() => getFlatHcmuteUnitOptions(), []);
  const session = typeof window !== 'undefined' ? getCurrentOperatorSession() : null;

  const loadUnitTickets = useCallback(async (unitCode: string, forceRefresh = false) => {
    if (!unitCode) return;
    if (!forceRefresh) {
      const cached = getCachedBghUnitTickets(unitCode);
      if (cached) {
        setTickets(cached.tickets);
        setMissions(cached.missions);
        setVtvlMap(cached.vtvlMap);
        setExpandedMissions(new Set());
        setLoading(false);
        return;
      }
    }
    setLoading(true); setError('');
    try {
      const res = await fetch(`/api/tickets?unitCode=${encodeURIComponent(unitCode)}`, {
        headers: buildWorkbookAuthHeaders(getCurrentOperatorSession()),
        cache: 'no-store'
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `Không tải được dữ liệu phiếu của đơn vị [${unitCode}].`);

      const loadedTickets: StaffWorkTicket[] = Array.isArray(json.unitTickets) ? json.unitTickets : [];
      const rawA1: RawMissionRow[] = Array.isArray(json.a1Missions) ? json.a1Missions : [];
      const rawC1: RawC1Row[] = Array.isArray(json.c1Vtvls) ? json.c1Vtvls : [];

      const parsedMissions = rawA1
        .map((r) => ({ code: String(r.maNhiemVu || '').trim(), name: String(r.tenNhiemVu || '').trim() }))
        .filter((m) => m.code);

      const nextVtvlMap: Record<string, string> = {};
      for (const c of rawC1) {
        const code = String(c.maVtvl || '').trim();
        if (!code) continue;
        const rawTitle = String(c.tenVtvl || '').trim();
        nextVtvlMap[code] = (rawTitle && rawTitle.toUpperCase() !== code.toUpperCase() ? rawTitle : findPl1Item(code)?.positionName) || code;
      }
      for (const t of loadedTickets) {
        const code = String(getEffectiveTicketValues(t).maVtvl || '').trim();
        if (code && (!nextVtvlMap[code] || nextVtvlMap[code].toUpperCase() === code.toUpperCase())) {
          nextVtvlMap[code] = findPl1Item(code)?.positionName || code;
        }
      }

      setCachedBghUnitTickets(unitCode, { tickets: loadedTickets, missions: parsedMissions, vtvlMap: nextVtvlMap });
      setTickets(loadedTickets);
      setMissions(parsedMissions);
      setVtvlMap(nextVtvlMap);
      setExpandedMissions(new Set());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Lỗi kết nối máy chủ.');
      setTickets([]); setMissions([]);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    setVtvlFilter('ALL');
    if (!selectedUnit) { setTickets([]); setMissions([]); setVtvlMap({}); return; }
    void loadUnitTickets(selectedUnit);
  }, [selectedUnit, loadUnitTickets]);

  const vtvlOptions = useMemo(() => {
    const entries = Object.entries(vtvlMap).sort(([a], [b]) => a.localeCompare(b, 'vi'));
    return [
      { value: 'ALL', label: `Tất cả vị trí việc làm (${entries.length})` },
      ...entries.map(([code, name]) => ({ value: code, label: name && name !== code ? `[${code}] ${name}` : code }))
    ];
  }, [vtvlMap]);

  const filteredTickets = useMemo(() => {
    const q = normalizeSearchText(nameQuery);
    return tickets.filter((t) => {
      const eff = getEffectiveTicketValues(t);
      const code = String(eff.maVtvl || '').trim();
      if (vtvlFilter !== 'ALL' && code.toUpperCase() !== vtvlFilter.toUpperCase()) return false;
      const vtvlTitle = vtvlMap[code] || findPl1Item(code)?.positionName || '';
      return !q || normalizeSearchText(`${eff.tenCongViec} ${t.maCongViec} ${eff.sanPham || ''} ${code} ${vtvlTitle}`).includes(q);
    });
  }, [tickets, vtvlFilter, nameQuery, vtvlMap]);

  const missionGroups = useMemo<BghMissionGroupItem[]>(() => {
    const byMission = new Map<string, StaffWorkTicket[]>();
    for (const m of missions) byMission.set(m.code, []);
    const unassigned: StaffWorkTicket[] = [];
    for (const t of filteredTickets) {
      const mc = String(getEffectiveTicketValues(t).maNhiemVu || '').trim();
      if (mc) {
        if (!byMission.has(mc)) byMission.set(mc, []);
        byMission.get(mc)!.push(t);
      } else unassigned.push(t);
    }
    const nameLookup = new Map(missions.map((m) => [m.code, m.name]));
    const list = Array.from(byMission.entries()).map(([code, items]) => ({
      code, name: nameLookup.get(code) || 'Nhiệm vụ bổ sung từ phiếu khảo sát', items,
      totalHours: Math.round(items.reduce((s, t) => s + computeBghTicketHours(t), 0) * 10) / 10
    }));
    if (unassigned.length > 0) {
      list.push({
        code: 'KHAC', name: 'Công việc chưa gắn mã nhiệm vụ A1', items: unassigned,
        totalHours: Math.round(unassigned.reduce((s, t) => s + computeBghTicketHours(t), 0) * 10) / 10
      });
    }
    const hasFilter = vtvlFilter !== 'ALL' || Boolean(nameQuery.trim());
    return hasFilter ? list.filter((g) => g.items.length > 0) : list;
  }, [missions, filteredTickets, vtvlFilter, nameQuery]);

  const toggleMission = (code: string) => {
    setExpandedMissions((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code); else next.add(code);
      return next;
    });
  };

  const selectedUnitInfo = selectedUnit ? findHcmuteUnit(selectedUnit) : null;

  return (
    <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5 space-y-4 text-[#004776]">
      <section className="bg-white rounded-[16px] border border-[#e2e8f0] p-3.5 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h1 className="text-base sm:text-lg font-bold text-[#0072BC]">Quản lý phiếu công việc toàn trường</h1>
            <p className="text-xs text-[#476885]">Tra cứu danh sách nhiệm vụ và phiếu khảo sát khối lượng công việc của các đơn vị</p>
          </div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#eef5ff] border border-[#bfdbfe] text-[11px] sm:text-xs font-semibold text-[#004776] shrink-0">
            <Lock className="w-3.5 h-3.5 text-[#006cee]" /><span>Chế độ chỉ xem (Ban Giám hiệu)</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-12 gap-2.5 pt-1">
          <div className="sm:col-span-1 xl:col-span-4">
            <ShadcnSelect ariaLabel="Chọn đơn vị cần tra cứu" value={selectedUnit} onValueChange={setSelectedUnit} options={unitOptions} searchable={true} placeholder="-- Chọn đơn vị để hiển thị nhiệm vụ & phiếu --" size="md" />
          </div>
          <div className="sm:col-span-1 xl:col-span-4">
            <ShadcnSelect ariaLabel="Lọc theo vị trí việc làm" value={vtvlFilter} onValueChange={setVtvlFilter} options={vtvlOptions} searchable={true} disabled={!selectedUnit} placeholder="Chọn vị trí việc làm" size="md" />
          </div>
          <div className="sm:col-span-2 xl:col-span-4 flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#476885] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input type="text" role="searchbox" aria-label="Tìm theo tên công việc, sản phẩm đầu ra hoặc vị trí việc làm" disabled={!selectedUnit} value={nameQuery} onChange={(e) => setNameQuery(e.target.value)} placeholder="Tìm tên công việc, sản phẩm đầu ra, mã/tên VTVL…" className="w-full min-h-[40px] pl-9 pr-3 rounded-[10px] border border-[#cbd5e1] bg-white text-xs font-medium text-[#004776] disabled:bg-[#f8fafc] disabled:text-[#94a3b8] outline-none focus:border-[#006cee]" />
            </div>
            {selectedUnit && (
              <button type="button" onClick={() => void loadUnitTickets(selectedUnit, true)} disabled={loading} aria-label="Làm mới dữ liệu đơn vị" title="Làm mới dữ liệu đơn vị" className="min-h-[40px] px-3 rounded-[10px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-xs font-semibold text-[#004776] inline-flex items-center gap-1.5 cursor-pointer shrink-0">
                <RefreshCw className={`w-3.5 h-3.5 text-[#006cee] ${loading ? 'animate-spin' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </section>

      {error && <div role="alert" className="px-4 py-3 rounded-[12px] border border-[#f8b4af] bg-[#fdeceb] text-xs font-semibold text-[#b42318]">{error}</div>}

      {!selectedUnit ? (
        <section className="bg-white rounded-[16px] border border-dashed border-[#cbd5e1] py-14 px-6 text-center space-y-2.5">
          <div className="w-11 h-11 rounded-full bg-[#eef5ff] text-[#006cee] flex items-center justify-center mx-auto"><Building2 className="w-5 h-5" /></div>
          <h2 className="text-sm sm:text-base font-bold text-[#0072BC]">Chưa chọn đơn vị tra cứu</h2>
          <p className="text-xs text-[#476885] max-w-md mx-auto leading-relaxed">Vui lòng chọn một đơn vị tại bộ lọc phía trên để xem danh sách các nhiệm vụ và phiếu khảo sát công việc của đơn vị đó.</p>
        </section>
      ) : loading ? (
        <TicketListSkeleton rows={5} />
      ) : (
        <BghMissionTicketsAccordion
          unitCode={selectedUnitInfo?.code || selectedUnit}
          unitNameVi={selectedUnitInfo?.nameVi || selectedUnit}
          missionGroups={missionGroups}
          vtvlMap={vtvlMap}
          totalTickets={filteredTickets.length}
          expandedMissions={expandedMissions}
          onToggleMission={toggleMission}
          onExpandAll={() => setExpandedMissions(new Set(missionGroups.map((g) => g.code)))}
          onCollapseAll={() => setExpandedMissions(new Set())}
          onViewTicket={setDetailTicket}
          onPrintTicket={setPrintTicket}
        />
      )}

      <StaffTicketDetailModal
        ticket={detailTicket}
        unitNameVi={detailTicket ? findHcmuteUnit(detailTicket.unitCode).nameVi : selectedUnitInfo?.nameVi}
        currentUserRole={session?.role}
        currentUserEmail={session?.email}
        onClose={() => setDetailTicket(null)}
        onPrint={(t) => { setDetailTicket(null); setPrintTicket(t); }}
      />
      <StaffTicketPrintModal
        ticket={printTicket}
        unitNameVi={printTicket ? findHcmuteUnit(printTicket.unitCode).nameVi : (selectedUnitInfo?.nameVi || '')}
        onClose={() => setPrintTicket(null)}
      />
    </div>
  );
}
