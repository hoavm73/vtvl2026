'use client';

import React from 'react';
import { Send, Lock, Unlock, CheckCircle2, AlertTriangle, MessageSquare, History, Play } from 'lucide-react';
import { SubmissionHistoryEntry } from '@/services/workbooks/workbook-history-service';
import { formatCompactTime } from '@/components/overview/UnitMonitoringTypes';

interface WorkbookSubmissionHistoryCardProps {
  unitCode: string;
  unitNameVi: string;
  submissionLogs?: SubmissionHistoryEntry[];
  submissionCount?: number;
  onViewFullHistory?: () => void;
}

function formatActor(name?: string | null, email?: string | null): string {
  const cleanName = (name || '').trim();
  const cleanEmail = (email || '').trim();
  if (cleanName && cleanEmail && cleanName.toLowerCase() !== cleanEmail.toLowerCase()) {
    return `${cleanName} (${cleanEmail})`;
  }
  return cleanName || cleanEmail || 'Hệ thống';
}

function getActionMeta(action: string, unitNameVi: string, unitCode: string, timeText: string, actorText: string, rev?: number | null) {
  const revPart = rev ? ` · Phiên bản v${rev}` : '';
  if (action === 'GUI_TCNS' || action === 'GUI_LAI_TCNS') {
    const verb = action === 'GUI_LAI_TCNS' ? 'gửi lại hồ sơ thẩm định' : 'gửi hồ sơ thẩm định';
    return {
      icon: Send,
      badge: 'Đã khóa chờ thẩm định',
      badgeCls: 'bg-[#eef5ff] text-[#006cee] border-[#bfdbfe]',
      headline: `${unitNameVi} [${unitCode}] ${verb} lúc ${timeText} · Người gửi: ${actorText}${revPart}`
    };
  }
  if (action === 'BAT_DAU_THAM_DINH') {
    return {
      icon: Play,
      badge: 'Đang thẩm định (Đang khóa)',
      badgeCls: 'bg-[#fffbeb] text-[#a16207] border-[#fde68a]',
      headline: `Phòng TCNS tiếp nhận thẩm định hồ sơ [${unitCode}] lúc ${timeText} · Người thẩm định: ${actorText}${revPart}`
    };
  }
  if (action === 'THAM_DINH_YEU_CAU_BO_SUNG') {
    return {
      icon: AlertTriangle,
      badge: 'Mở khóa để bổ sung',
      badgeCls: 'bg-[#fdeceb] text-[#b42318] border-[#f8b4af]',
      headline: `Phòng TCNS yêu cầu [${unitCode}] bổ sung hồ sơ lúc ${timeText} · Người thẩm định: ${actorText}${revPart}`
    };
  }
  if (action === 'THAM_DINH_DAT') {
    return {
      icon: CheckCircle2,
      badge: 'Đạt & khóa chính thức',
      badgeCls: 'bg-[#ecfdf5] text-[#13653f] border-[#a7f3d0]',
      headline: `Phòng TCNS xác nhận hồ sơ [${unitCode}] đạt yêu cầu lúc ${timeText} · Người phê duyệt: ${actorText}${revPart}`
    };
  }
  if (action === 'MO_LAI_HO_SO') {
    return {
      icon: Unlock,
      badge: 'Đã mở khóa chỉnh sửa',
      badgeCls: 'bg-[#f1f5f9] text-[#004776] border-[#cbd5e1]',
      headline: `Phòng TCNS mở lại khóa hồ sơ [${unitCode}] lúc ${timeText} · Người mở khóa: ${actorText}${revPart}`
    };
  }
  return {
    icon: MessageSquare,
    badge: 'Nhận xét TCNS',
    badgeCls: 'bg-[#f8fafc] text-[#004776] border-[#cbd5e1]',
    headline: `Phòng TCNS ghi nhận xét cho [${unitCode}] lúc ${timeText} · Người ghi: ${actorText}${revPart}`
  };
}

export function WorkbookSubmissionHistoryCard({
  unitCode,
  unitNameVi,
  submissionLogs = [],
  submissionCount = 0,
  onViewFullHistory
}: WorkbookSubmissionHistoryCardProps) {
  return (
    <section aria-label="Lịch sử gửi và thẩm định hồ sơ" className="rounded-[12px] border border-[#dbe8f5] bg-white p-4 space-y-3 print:hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e2e8f0] pb-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <History className="w-4 h-4 text-[#0072BC] shrink-0" />
          <h3 className="text-xs sm:text-sm font-bold text-[#0072BC]">
            Lịch sử gửi thẩm định &amp; phản hồi Phòng Tổ chức – Nhân sự
          </h3>
          <span className="px-2 py-0.5 rounded-full bg-[#eef5ff] border border-[#bfdbfe] text-[11px] font-semibold text-[#004776]">
            {submissionCount > 0 ? `Đã gửi ${submissionCount} lần` : 'Chưa gửi lần nào'}
          </span>
        </div>
        {onViewFullHistory && (
          <button
            type="button"
            onClick={onViewFullHistory}
            className="text-xs font-semibold text-[#006cee] hover:underline cursor-pointer"
          >
            Xem toàn bộ nhật ký phiên bản →
          </button>
        )}
      </div>

      {submissionLogs.length === 0 ? (
        <div className="py-4 text-center text-xs text-[#476885] bg-[#f8fafc] rounded-[10px] border border-dashed border-[#cbd5e1]">
          Đơn vị <strong>[{unitCode}] {unitNameVi}</strong> chưa gửi hồ sơ thẩm định lên Phòng Tổ chức – Nhân sự.
        </div>
      ) : (
        <ol className="divide-y divide-[#eef2f6]">
          {submissionLogs.map((item, idx) => {
            const timeText = formatCompactTime(item.timestamp);
            const actorText = formatActor(item.actorName, item.actorEmail);
            const meta = getActionMeta(item.action, unitNameVi, unitCode, timeText, actorText, item.revision);
            const Icon = meta.icon;
            return (
              <li key={item.id || `${item.action}-${idx}`} className="py-2.5 first:pt-0.5 last:pb-0.5 flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                <div className="flex items-start gap-2.5 min-w-0">
                  <span className="mt-0.5 w-6 h-6 rounded-full bg-[#f1f6fc] border border-[#dbe8f5] flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5 text-[#0072BC]" />
                  </span>
                  <div className="space-y-0.5 min-w-0">
                    <div className="text-xs font-semibold text-[#004776] leading-relaxed">
                      {meta.headline}
                    </div>
                    {item.note && (
                      <div className="text-xs text-[#476885] bg-[#f8fafc] border border-[#e2e8f0] rounded-[8px] px-2.5 py-1.5 mt-1">
                        <strong className="text-[#004776]">Ghi chú / Nhận xét:</strong> {item.note}
                      </div>
                    )}
                  </div>
                </div>
                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap shrink-0 ${meta.badgeCls}`}>
                  {meta.badge.includes('khóa') && !meta.badge.includes('Mở') && !meta.badge.includes('mở') ? <Lock className="w-3 h-3" /> : null}
                  <span>{meta.badge}</span>
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
