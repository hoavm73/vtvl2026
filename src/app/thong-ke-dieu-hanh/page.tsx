'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { BghAnalyticsDashboard } from '@/components/analytics/BghAnalyticsDashboard';
import { PageWorkspaceSkeleton } from '@/components/ui/Skeleton';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';

export default function ThongKeDieuHanhPage() {
  const router = useRouter();
  const [allowed, setAllowed] = useState<boolean | null>(null);

  useEffect(() => {
    const op = getCurrentOperatorSession();
    if (!op) { router.replace('/login'); return; }
    const ok = op.role === 'admin' || op.role === 'bgh' || op.email?.toLowerCase() === 'tcns@hcmute.edu.vn';
    if (!ok) { router.replace('/'); return; }
    setAllowed(true);
  }, [router]);

  if (!allowed) {
    return (
      <div className="w-full min-h-[60vh]">
        <PageWorkspaceSkeleton statusText="Đang mở thống kê điều hành…" />
      </div>
    );
  }
  return <BghAnalyticsDashboard />;
}
