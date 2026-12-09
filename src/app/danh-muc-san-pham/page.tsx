'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AdminProductCatalogTab } from '@/components/admin/AdminProductCatalogTab';
import { useSetPageBreadcrumbs } from '@/components/layout/PageHeaderContext';
import { PageWorkspaceSkeleton } from '@/components/ui/Skeleton';
import { getCurrentOperatorSession, OperatorSession } from '@/services/telemetry/operator-session';

/** Danh mục sản phẩm đầu ra chuẩn toàn Trường: mọi tài khoản xem được, chỉ Quản trị viên cập nhật. */
export default function DanhMucSanPhamPage() {
  const router = useRouter();
  const [session, setSession] = useState<OperatorSession | null>(null);
  useSetPageBreadcrumbs([{ label: 'Tổng quan', href: '/' }, { label: 'Danh mục sản phẩm chuẩn' }]);

  useEffect(() => {
    const cur = getCurrentOperatorSession();
    if (!cur) { router.replace('/login?redirect=/danh-muc-san-pham'); return; }
    setSession(cur);
    const onChanged = () => setSession(getCurrentOperatorSession());
    window.addEventListener('vtvl-operator-changed', onChanged);
    return () => window.removeEventListener('vtvl-operator-changed', onChanged);
  }, [router]);

  if (!session) {
    return (
      <div className="min-h-screen bg-[#f8fbff] p-3 sm:p-6">
        <PageWorkspaceSkeleton statusText="Đang tải danh mục sản phẩm đầu ra chuẩn..." />
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1360px] mx-auto px-3.5 sm:px-5 lg:px-6 py-4 sm:py-5 min-w-0">
      <AdminProductCatalogTab canManage={session.role === 'admin'} />
    </div>
  );
}
