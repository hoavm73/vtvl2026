'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { PageWorkspaceSkeleton } from '@/components/ui/Skeleton';
import { BghSchoolTicketsView } from '@/components/bgh/BghSchoolTicketsView';

export default function BghSchoolTicketsPage() {
  const router = useRouter();
  const [allowed, setAllowed] = useState(false);

  useEffect(() => {
    const op = getCurrentOperatorSession();
    if (!op) {
      router.replace('/login');
      return;
    }
    if (op.role !== 'bgh' && op.role !== 'admin' && op.email?.toLowerCase() !== 'tcns@hcmute.edu.vn') {
      router.replace('/');
      return;
    }
    setAllowed(true);
  }, [router]);

  if (!allowed) {
    return (
      <div className="w-full min-h-[60vh]">
        <PageWorkspaceSkeleton statusText="Đang mở tra cứu phiếu công việc toàn trường…" />
      </div>
    );
  }

  return <BghSchoolTicketsView />;
}
