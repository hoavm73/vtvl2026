'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BarChart3, Handshake, Network, Package, PlusCircle, ShieldCheck
} from 'lucide-react';
import { OverviewModeTabs } from '@/components/overview/OverviewModeTabs';
import { OverviewWelcomeBanner } from '@/components/overview/OverviewWelcomeBanner';
import { BghSchoolOverviewHome } from '@/components/bgh/BghSchoolOverviewHome';
import { UnitOverviewDashboard } from '@/components/overview/UnitOverviewDashboard';
import { UnitMonitoringDashboard } from '@/components/overview/UnitMonitoringDashboard';
import { UnitReviewStatusWidget } from '@/components/workbooks/UnitReviewStatusWidget';
import { PageWorkspaceSkeleton } from '@/components/ui/Skeleton';
import { getActiveUnitDefinition, getActiveUnitSession } from '@/services/telemetry/activity-log';
import { OperatorSession, getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { consumeGoogleOAuthCallback } from '@/services/auth/google-auth';
import { syncContextQueryParams } from '@/services/context/workbook-context';

export default function HomePage() {
  const router = useRouter();
  const [operator, setOperator] = useState<OperatorSession | null>(null);
  const [fallbackUnitCode, setFallbackUnitCode] = useState<string>('CK');
  const [activeTab, setActiveTab] = useState<'overview' | 'unit-monitor'>('overview');

  const syncState = () => {
    const oauth = consumeGoogleOAuthCallback();
    const cur = oauth || getCurrentOperatorSession();
    setOperator(cur);
    setFallbackUnitCode(getActiveUnitSession().unitCode || 'CK');
    return cur;
  };

  useEffect(() => {
    const cur = syncState();
    const hasHash = typeof window !== 'undefined' && window.location.hash.includes('access_token=');
    if (!cur && !hasHash) {
      router.replace('/login');
    }
    const syncTabFromLocation = (ev?: Event) => {
      const custom = ev as CustomEvent<{ tab?: string }> | undefined;
      if (custom?.detail?.tab === 'unit-monitor' || custom?.detail?.tab === 'overview') {
        setActiveTab(custom.detail.tab);
        return;
      }
      if (typeof window !== 'undefined') {
        const tabParam = new URLSearchParams(window.location.search).get('tab');
        setActiveTab(tabParam === 'unit-monitor' ? 'unit-monitor' : 'overview');
      }
    };
    syncTabFromLocation();
    window.addEventListener('popstate', syncTabFromLocation);
    window.addEventListener('vtvl-home-tab-changed', syncTabFromLocation);
    window.addEventListener('vtvl-operator-changed', syncState);
    window.addEventListener('vtvl-unit-session-updated', syncState);
    window.addEventListener('storage', syncState);

    let bc: BroadcastChannel | null = null;
    if ('BroadcastChannel' in window) {
      bc = new BroadcastChannel('hcmute_vtvl_realtime');
      bc.onmessage = syncState;
    }
    return () => {
      window.removeEventListener('popstate', syncTabFromLocation);
      window.removeEventListener('vtvl-home-tab-changed', syncTabFromLocation);
      window.removeEventListener('vtvl-operator-changed', syncState);
      window.removeEventListener('vtvl-unit-session-updated', syncState);
      window.removeEventListener('storage', syncState);
      bc?.close();
    };
  }, [router]);

  const handleSwitchTab = (nextTab: 'overview' | 'unit-monitor') => {
    setActiveTab(nextTab);
    syncContextQueryParams({ tab: nextTab === 'unit-monitor' ? 'unit-monitor' : null }, 'push');
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('vtvl-home-tab-changed', { detail: { tab: nextTab } }));
    }
  };

  if (!operator) {
    return (
      <div className="w-full min-h-[60vh]">
        <PageWorkspaceSkeleton statusText="Đang chuyển hướng tới cổng đăng nhập HCM-UTE…" />
      </div>
    );
  }

  if (operator.role === 'bgh') {
    return (
      <div className="w-full px-3.5 sm:px-5 lg:px-6 py-5 space-y-5">
        <OverviewWelcomeBanner session={operator} />
        <BghSchoolOverviewHome />
      </div>
    );
  }

  const isTcnsOrAdmin = operator.role === 'admin';

  if (isTcnsOrAdmin) {
    return (
      <div className="w-full px-3.5 sm:px-5 lg:px-6 py-5 space-y-5">
        <OverviewWelcomeBanner session={operator} />
        <OverviewModeTabs activeTab={activeTab} onSwitch={handleSwitchTab} />
        {activeTab === 'unit-monitor' ? (
          <UnitMonitoringDashboard />
        ) : (
          <BghSchoolOverviewHome isAdminMode={true} />
        )}
      </div>
    );
  }

  const activeUnit = getActiveUnitDefinition(operator.unitCode || fallbackUnitCode);
  const uc = encodeURIComponent(activeUnit.code);
  const isLeader = operator.role === 'unit_leader';

  return (
    <div className="w-full px-3.5 sm:px-5 lg:px-6 py-5 space-y-5">
      <OverviewWelcomeBanner session={operator} />

      <UnitOverviewDashboard unitCode={activeUnit.code} role={operator.role || 'staff'} />

      <section className="bg-white rounded-[16px] border border-[#e2e8f0] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#eef2f7] pb-3.5">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0072BC]">
              Tiến độ thẩm định hồ sơ đơn vị — [{activeUnit.code}] {activeUnit.nameVi}
            </h2>
            <p className="text-xs text-[#476885]">
              {isLeader
                ? 'Theo dõi trạng thái gửi thẩm định Đề án Vị trí việc làm và truy cập nhanh các công cụ rà soát cấp đơn vị'
                : 'Theo dõi trạng thái hồ sơ của đơn vị và truy cập nhanh các phân hệ kê khai phiếu công việc cá nhân'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isLeader ? (
              <>
                <Link href={`/nghiep-vu-don-vi?tab=check&unitCode=${uc}`} className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[9px] bg-[#006cee] hover:bg-[#005ecc] text-white text-xs font-semibold transition-colors">
                  <ShieldCheck className="w-3.5 h-3.5" /><span>Kiểm tra &amp; gửi TCNS</span>
                </Link>
                <Link href={`/nghiep-vu-don-vi?tab=org-tree&unitCode=${uc}`} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[9px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[#004776] text-xs font-semibold transition-colors">
                  <Network className="w-3.5 h-3.5 text-[#0072BC]" /><span>Sơ đồ VTVL</span>
                </Link>
                <Link href={`/nghiep-vu-don-vi?tab=workforce-chart&unitCode=${uc}`} className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[9px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[#004776] text-xs font-semibold transition-colors">
                  <BarChart3 className="w-3.5 h-3.5 text-[#0072BC]" /><span>Biểu đồ nhân lực</span>
                </Link>
                <Link href="/danh-muc-san-pham" className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[9px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[#004776] text-xs font-semibold transition-colors">
                  <Package className="w-3.5 h-3.5 text-[#0072BC]" /><span>Danh mục sản phẩm</span>
                </Link>
              </>
            ) : (
              <>
                <Link href="/phieu-cong-viec?tab=create" className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[9px] bg-[#006cee] hover:bg-[#005ecc] text-white text-xs font-semibold transition-colors">
                  <PlusCircle className="w-3.5 h-3.5" /><span>Tạo phiếu công việc</span>
                </Link>
                <Link href="/phieu-cong-viec?tab=coordination" className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[9px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[#004776] text-xs font-semibold transition-colors">
                  <Handshake className="w-3.5 h-3.5 text-[#0072BC]" /><span>Công việc phối hợp</span>
                </Link>
                <Link href="/phieu-cong-viec?tab=relationships" className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[9px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[#004776] text-xs font-semibold transition-colors">
                  <Network className="w-3.5 h-3.5 text-[#0072BC]" /><span>Mối quan hệ công việc</span>
                </Link>
                <Link href="/danh-muc-san-pham" className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[9px] border border-[#cbd5e1] bg-white hover:bg-[#eef5ff] text-[#004776] text-xs font-semibold transition-colors">
                  <Package className="w-3.5 h-3.5 text-[#0072BC]" /><span>Danh mục sản phẩm</span>
                </Link>
              </>
            )}
          </div>
        </div>

        <UnitReviewStatusWidget unitCode={activeUnit.code} />
      </section>
    </div>
  );
}
