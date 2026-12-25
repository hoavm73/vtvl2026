'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Network } from 'lucide-react';
import { getFlatHcmuteUnitOptions } from '@/configs/hcmute-units';
import { useActiveHcmuteUnits } from '@/services/units/use-active-units';
import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { useSetPageBreadcrumbs } from '@/components/layout/PageHeaderContext';
import { ShadcnSelect } from '@/components/ui/ShadcnSelect';
import { PageWorkspaceSkeleton } from '@/components/ui/Skeleton';
import { UnitOrgTreeModal } from '@/components/admin/UnitOrgTreeModal';

export default function BghOrgTreePage() {
  const router = useRouter();
  useActiveHcmuteUnits();
  useSetPageBreadcrumbs([
    { label: 'Tổng quan toàn trường', href: '/' },
    { label: 'Sơ đồ VTVL toàn trường', icon: 'org' }
  ]);

  const [allowed, setAllowed] = useState(false);
  const [selectedUnit, setSelectedUnit] = useState<string>('');
  const unitOptions = useMemo(() => getFlatHcmuteUnitOptions(), []);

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
        <PageWorkspaceSkeleton statusText="Đang mở sơ đồ vị trí việc làm toàn trường…" />
      </div>
    );
  }

  return (
    <div className="w-full px-3 sm:px-5 lg:px-6 py-4 sm:py-5 space-y-4 text-[#004776]">
      <section className="bg-white rounded-[16px] border border-[#e2e8f0] p-3.5 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="text-base sm:text-lg font-bold text-[#0072BC]">Sơ đồ vị trí việc làm toàn trường</h1>
          <p className="text-xs text-[#476885]">Chọn đơn vị để hiển thị sơ đồ phân cấp vị trí việc làm và danh sách công việc dự kiến</p>
        </div>

        <div className="w-full md:w-80 shrink-0">
          <ShadcnSelect
            ariaLabel="Chọn đơn vị để xem sơ đồ vị trí việc làm"
            value={selectedUnit}
            onValueChange={setSelectedUnit}
            options={unitOptions}
            searchable={true}
            placeholder="-- Chọn đơn vị để hiển thị sơ đồ --"
            size="md"
          />
        </div>
      </section>

      {!selectedUnit ? (
        <section className="bg-white rounded-[16px] border border-dashed border-[#cbd5e1] py-14 px-6 text-center space-y-2.5">
          <div className="w-11 h-11 rounded-full bg-[#eef5ff] text-[#006cee] flex items-center justify-center mx-auto">
            <Network className="w-5 h-5" />
          </div>
          <h2 className="text-sm sm:text-base font-bold text-[#0072BC]">Chưa chọn đơn vị hiển thị sơ đồ</h2>
          <p className="text-xs text-[#476885] max-w-md mx-auto leading-relaxed">
            Vui lòng chọn một đơn vị trong danh sách phía trên để hệ thống vẽ sơ đồ phân cấp vị trí việc làm và thông tin công việc chi tiết.
          </p>
        </section>
      ) : (
        <UnitOrgTreeModal
          isOpen={true}
          onClose={() => setSelectedUnit('')}
          defaultUnitCode={selectedUnit}
          inline={true}
          hideUnitSelector={true}
        />
      )}
    </div>
  );
}
