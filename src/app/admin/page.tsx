'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  FileSpreadsheet, UserCheck, Building2, AlertCircle, Users, BarChart3, History, Package, GitCompareArrows
} from 'lucide-react';
import { AdminAuthGate } from '@/components/admin/AdminAuthGate';
import { AdminHeader } from '@/components/admin/AdminHeader';
import { AdminSessionsTab } from '@/components/admin/AdminSessionsTab';
import { AdminAccountsTab } from '@/components/admin/AdminAccountsTab';
import { AdminSessionControlTab } from '@/components/admin/AdminSessionControlTab';
import { AdminUnitsTab } from '@/components/admin/AdminUnitsTab';
import { AdminSystemLogsTab } from '@/components/admin/AdminSystemLogsTab';
import { AdminProductCatalogTab } from '@/components/admin/AdminProductCatalogTab';
import { AdminSyncDriftTab } from '@/components/admin/AdminSyncDriftTab';
import { UnitMonitoringDashboard } from '@/components/overview/UnitMonitoringDashboard';
import { UnitOrgTreeModal } from '@/components/admin/UnitOrgTreeModal';
import { AdminSkeletonLoading } from '@/components/admin/AdminSkeletonLoading';
import { useSetPageBreadcrumbs } from '@/components/layout/PageHeaderContext';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { loginAsAdminSession } from '@/services/auth/admin-auth-client';
import { getAdminUnits } from '@/services/units/unit-management';
import { syncContextQueryParams } from '@/services/context/workbook-context';

type AdminTabKey = 'overview' | 'sessions' | 'accounts' | 'units' | 'session-control' | 'system-logs' | 'products' | 'sync-drift';

function parseAdminTab(raw: string | null): AdminTabKey {
  if (raw === 'unit-monitor' || raw === 'overview') return 'overview';
  if (raw === 'sessions' || raw === 'accounts' || raw === 'units' || raw === 'session-control' || raw === 'system-logs' || raw === 'products' || raw === 'sync-drift') return raw;
  return 'overview';
}

const TAB_TITLES: Record<AdminTabKey, string> = {
  overview: 'Theo dõi đơn vị',
  sessions: 'Phiên & bảng biểu',
  accounts: 'Tài khoản & phân quyền',
  units: 'Đơn vị',
  'session-control': 'Khóa & phân quyền phiên',
  products: 'Danh mục sản phẩm',
  'sync-drift': 'Đối soát A2/B1',
  'system-logs': 'Nhật ký hệ thống'
};

export default function AdminPage() {
  const router = useRouter();
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [currentRole, setCurrentRole] = useState<'admin' | 'unit_leader' | 'staff'>('admin');
  const [activeTab, setActiveTab] = useState<AdminTabKey>('overview');
  const [sessionCount, setSessionCount] = useState<number | null>(null);
  const [accountCount, setAccountCount] = useState<number | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [unitCount, setUnitCount] = useState(38);
  const [migrationSummary, setMigrationSummary] = useState<string | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isOrgTreeModalOpen, setIsOrgTreeModalOpen] = useState(false);

  const isLeader = currentRole === 'unit_leader';
  const breadcrumbs = useMemo(
    () =>
      isAuthenticated
        ? [
            { label: 'Tổng quan', href: '/' },
            { label: isLeader ? 'Quản trị tài khoản đơn vị' : 'Quản trị hệ thống', href: isLeader ? undefined : '/admin' },
            ...(isLeader ? [] : [{ label: TAB_TITLES[activeTab], icon: 'settings' as const }])
          ]
        : null,
    [isAuthenticated, isLeader, activeTab]
  );
  useSetPageBreadcrumbs(breadcrumbs);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncFromUrl = () => {
      const rawTab = new URLSearchParams(window.location.search).get('tab');
      if (rawTab === 'review') {
        router.replace('/admin/tham-dinh');
        return;
      }
      setActiveTab(parseAdminTab(rawTab));
    };
    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    return () => window.removeEventListener('popstate', syncFromUrl);
  }, [router]);

  const checkAuthAndLoadStats = useCallback(async () => {
    try {
      const cur = getCurrentOperatorSession();
      if (cur?.role === 'staff') {
        router.replace('/?notice=forbidden_staff_admin');
        return;
      }
      const headers: Record<string, string> = {};
      let adminToken = '';
      if (typeof window !== 'undefined') {
        try { adminToken = sessionStorage.getItem('hcmute_vtvl_admin_token') || ''; } catch { /* ignore */ }
      }
      if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
      else if (cur?.accessToken) headers.Authorization = `Bearer ${cur.accessToken}`;
      if (cur?.email) headers['x-actor-email'] = cur.email;

      const authQuery = cur?.email ? `?email=${encodeURIComponent(cur.email)}` : '';
      const authRes = await fetch(`/api/admin/auth${authQuery}`, { headers, cache: 'no-store' });
      if (!authRes.ok) {
        setIsAuthenticated(false); setAuthError(null); return;
      }
      const authJson = await authRes.json();
      if (!authJson.authenticated) {
        setIsAuthenticated(false); setAuthError(null); return;
      }

      const leaderRole = authJson.role === 'unit_leader' || cur?.role === 'unit_leader';
      const role = leaderRole ? 'unit_leader' : 'admin';
      setCurrentRole(role);
      setIsAuthenticated(true);
      setAuthError(null);

      if (role === 'admin' && cur?.email !== 'tcns@hcmute.edu.vn' && cur?.role !== 'admin') {
        loginAsAdminSession();
      }
      setUnitCount(getAdminUnits().length);
      setStatsError(null);

      if (role === 'unit_leader') {
        setActiveTab('accounts');
        const accRes = await fetch('/api/admin/accounts', { headers });
        if (accRes.ok) {
          const accJson = await accRes.json();
          setAccountCount(accJson.total ?? (accJson.accounts?.length ?? 0));
        } else {
          setStatsError('Không thể tải số liệu tài khoản.');
        }
      } else {
        const [sessRes, accRes, migRes] = await Promise.all([
          fetch('/api/admin/sessions', { headers }),
          fetch('/api/admin/accounts', { headers }),
          fetch('/api/admin/migrations', { headers })
        ]);
        if (sessRes.ok) { const sessJson = await sessRes.json(); setSessionCount(sessJson.total ?? 0); }
        if (accRes.ok) { const accJson = await accRes.json(); setAccountCount(accJson.total ?? 0); }
        if (!sessRes.ok || !accRes.ok) setStatsError('Không thể tải đủ số liệu tổng hợp.');
        if (migRes.ok) {
          const migJson = await migRes.json();
          if (migJson?.ok) setMigrationSummary('Đã đồng bộ CSDL');
        }
      }
    } catch {
      setIsAuthenticated(false);
      setAuthError('Không thể xác minh quyền quản trị do lỗi kết nối mạng.');
    }
  }, [router]);

  useEffect(() => {
    void checkAuthAndLoadStats();
    const handleUpdate = () => void checkAuthAndLoadStats();
    window.addEventListener('vtvl-operator-changed', handleUpdate);
    window.addEventListener('vtvl-units-updated', handleUpdate);
    return () => {
      window.removeEventListener('vtvl-operator-changed', handleUpdate);
      window.removeEventListener('vtvl-units-updated', handleUpdate);
    };
  }, [checkAuthAndLoadStats]);

  useEffect(() => {
    if (isAuthenticated === false && currentRole !== 'staff') {
      router.replace('/login?redirect=/admin&admin=true');
    }
  }, [isAuthenticated, currentRole, router]);

  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await checkAuthAndLoadStats();
    setIsRefreshing(false);
  };

  if (isAuthenticated === null) return <AdminSkeletonLoading />;

  if (authError) {
    return (
      <main className="min-h-screen bg-[#f8fafc] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl p-6 border border-red-200 shadow-xl text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mx-auto border border-red-200">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-[#004776]">Không thể xác minh quyền quản trị</h3>
          <p className="text-xs text-[#476885] mt-1">{authError}</p>
          <button type="button" onClick={checkAuthAndLoadStats} className="w-full py-2.5 px-4 bg-[#006cee] hover:bg-[#005ecc] text-white text-xs font-bold rounded-xl transition-all cursor-pointer">
            Thử lại
          </button>
        </div>
      </main>
    );
  }

  if (!isAuthenticated) {
    return (
      <main className="min-h-screen bg-[#f8fafc] py-10 px-4">
        <AdminAuthGate />
      </main>
    );
  }

  const selectAdminTab = (tabKey: AdminTabKey) => {
    setActiveTab(tabKey);
    syncContextQueryParams({ tab: tabKey }, 'push');
  };

  const sessBadge = sessionCount === null ? '…' : sessionCount;
  const accBadge = accountCount === null ? '…' : accountCount;
  const tabs: { key: AdminTabKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = isLeader
    ? [{ key: 'accounts', label: `Tài khoản đơn vị (${accBadge})`, icon: Users }]
    : [
        { key: 'overview', label: 'Theo dõi đơn vị', icon: BarChart3 },
        { key: 'sessions', label: `Phiên & bảng biểu (${sessBadge})`, icon: FileSpreadsheet },
        { key: 'accounts', label: `Tài khoản & phân quyền (${accBadge})`, icon: Users },
        { key: 'units', label: `Đơn vị (${unitCount})`, icon: Building2 },
        { key: 'session-control', label: 'Khóa & phân quyền phiên', icon: UserCheck },
        { key: 'products', label: 'Danh mục sản phẩm', icon: Package },
        { key: 'sync-drift', label: 'Đối soát A2/B1', icon: GitCompareArrows },
        { key: 'system-logs', label: 'Nhật ký hệ thống', icon: History }
      ];

  return (
    <div className="w-full px-3.5 sm:px-5 lg:px-6 py-4 sm:py-5 space-y-4">
      <AdminHeader
        isLeader={isLeader}
        migrationSummary={migrationSummary}
        statsError={statsError}
        isRefreshing={isRefreshing}
        onRefresh={handleManualRefresh}
        onOpenOrgTree={isLeader ? undefined : () => setIsOrgTreeModalOpen(true)}
      />

      <div className="sm:hidden">
        <label htmlFor="admin-mobile-view-select" className="sr-only">Chế độ xem quản trị</label>
        <select
          id="admin-mobile-view-select"
          aria-label="Chế độ xem quản trị"
          value={activeTab}
          onChange={(e) => selectAdminTab(e.target.value as AdminTabKey)}
          className="w-full min-h-[42px] px-3 rounded-[10px] border border-[#cbd5e1] bg-white text-sm font-bold text-[#004776]"
        >
          {tabs.map((tab) => (<option key={tab.key} value={tab.key}>{tab.label}</option>))}
        </select>
      </div>

      <div role="tablist" aria-label="Phân hệ quản trị" className="hidden sm:flex md:sticky md:top-16 z-[18] bg-[#f8fbff]/95 backdrop-blur-xs w-full max-w-full min-w-0 border-b border-[#e2e8f0] items-center gap-1 overflow-x-auto no-scrollbar">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button key={tab.key} type="button" role="tab" aria-selected={isActive} onClick={() => selectAdminTab(tab.key)} className={`h-11 inline-flex items-center gap-1.5 text-[13px] font-bold transition-colors cursor-pointer border-b-[1.8px] px-3.5 whitespace-nowrap shrink-0 ${isActive ? 'text-[#004776] border-[#FD8C73]' : 'text-[#476885] border-transparent hover:text-[#004776]'}`}>
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div className="w-full max-w-full min-w-0">
        {activeTab === 'overview' && !isLeader && <UnitMonitoringDashboard />}
        {activeTab === 'sessions' && !isLeader && <AdminSessionsTab />}
        {activeTab === 'accounts' && <AdminAccountsTab />}
        {activeTab === 'units' && !isLeader && <AdminUnitsTab />}
        {activeTab === 'session-control' && !isLeader && <AdminSessionControlTab />}
        {activeTab === 'system-logs' && !isLeader && <AdminSystemLogsTab />}
        {activeTab === 'products' && !isLeader && <AdminProductCatalogTab />}
        {activeTab === 'sync-drift' && !isLeader && <AdminSyncDriftTab />}
      </div>

      {!isLeader && (
        <UnitOrgTreeModal
          isOpen={isOrgTreeModalOpen}
          onClose={() => setIsOrgTreeModalOpen(false)}
          defaultUnitCode={getCurrentOperatorSession()?.unitCode || 'CNTT'}
        />
      )}
    </div>
  );
}
