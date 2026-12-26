'use client';

import React from 'react';
import Link from 'next/link';
import { AlertCircle, CheckCircle2, FileSpreadsheet, Network, RefreshCw, ShieldCheck } from 'lucide-react';
import { PageHeaderActions } from '@/components/layout/PageHeaderContext';
import { AdminReadOnlySwitch } from './AdminReadOnlySwitch';

interface AdminHeaderProps {
  isLeader?: boolean;
  migrationSummary?: string | null;
  statsError?: string | null;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  onOpenOrgTree?: () => void;
}

export function AdminHeader({
  isLeader = false,
  migrationSummary,
  statsError,
  isRefreshing = false,
  onRefresh,
  onOpenOrgTree
}: AdminHeaderProps) {
  const actionButtons = (
    <div className="flex flex-wrap items-center gap-2 min-w-0">
      {!isLeader && migrationSummary && (
        <span className="hidden xl:inline-flex items-center gap-1 h-8 px-2.5 rounded-[8px] bg-[#ecfdf5] border border-[#a7f3d0] text-[11px] font-semibold text-[#13653f] whitespace-nowrap">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span>{migrationSummary}</span>
        </span>
      )}
      {statsError && (
        <span title={statsError} className="inline-flex items-center gap-1 h-8 px-2.5 rounded-[8px] bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800 whitespace-nowrap">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Thiếu số liệu tổng hợp</span>
        </span>
      )}
      {!isLeader && <AdminReadOnlySwitch />}
      {onOpenOrgTree && (
        <button
          type="button"
          onClick={onOpenOrgTree}
          className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#006cee] hover:bg-[#005ecc] rounded-[9px] transition-colors cursor-pointer whitespace-nowrap"
          title="Xem sơ đồ cây vị trí việc làm và dự kiến công việc của đơn vị"
        >
          <Network className="w-4 h-4 text-white shrink-0" />
          <span>Sơ đồ VTVL</span>
        </button>
      )}
      <Link
        href="/bang-tinh"
        className="h-9 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-[#004776] bg-white hover:bg-[#eef5ff] border border-[#cbd5e1] rounded-[9px] transition-colors cursor-pointer whitespace-nowrap"
      >
        <FileSpreadsheet className="w-4 h-4 text-[#0072BC] shrink-0" />
        <span>Bảng tính 10 biểu</span>
      </Link>
      {onRefresh && (
        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Làm mới số liệu quản trị"
          title="Làm mới số liệu quản trị"
          className="h-9 inline-flex items-center justify-center gap-1.5 px-2.5 text-xs font-semibold text-[#004776] bg-white hover:bg-[#eef5ff] border border-[#cbd5e1] rounded-[9px] transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#006cee] ${isRefreshing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Làm mới</span>
        </button>
      )}
    </div>
  );

  return (
    <>
      <PageHeaderActions>{actionButtons}</PageHeaderActions>

      <div className="flex lg:hidden pb-3 border-b border-[#e2e8f0] flex-col md:flex-row md:items-center justify-between gap-2.5 min-w-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-[9px] bg-[#eef5ff] flex items-center justify-center text-[#0072BC] shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
            <h1 className="page-title font-bold text-[#0072BC] tracking-tight leading-snug">
              {isLeader ? 'Quản trị tài khoản đơn vị' : 'Quản trị hệ thống'}
            </h1>
            {!isLeader && migrationSummary && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#ecfdf5] text-[#13653f]">
                <CheckCircle2 className="w-3 h-3" /><span>{migrationSummary}</span>
              </span>
            )}
          </div>
        </div>
        {actionButtons}
      </div>
    </>
  );
}
