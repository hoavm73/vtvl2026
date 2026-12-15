'use client';

import React, { useState } from 'react';
import { Check, X, Clock, Lock, FileEdit, Send, RefreshCw, ShieldCheck, CheckCircle2, History, ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { REVIEW_STATUS_LABELS, SubmissionHistoryEntry, WorkbookReviewStatus } from '@/services/workbooks/workbook-history-service';
import { formatCompactTime } from '@/components/overview/UnitMonitoringTypes';

export interface WorkbookReviewProgressStepperProps {
  unitCode?: string | null; unitNameVi?: string | null; status?: string | null; statusLabel?: string | null;
  submittedBy?: string | null; submittedByName?: string | null; submittedAt?: string | null;
  submittedRevision?: number | null; submissionCount?: number | null; reviewerEmail?: string | null;
  reviewerName?: string | null; reviewedAt?: string | null; reviewNote?: string | null;
  submissionLogs?: SubmissionHistoryEntry[]; loading?: boolean; onOpenHistory?: () => void;
}

type NodeState = 'done' | 'active' | 'rejected' | 'upcoming';

interface MilestoneStep {
  key: string; num: number; label: string; sub: string; state: NodeState;
  Icon: React.ComponentType<{ className?: string }>;
}

const NODE_STYLE: Record<NodeState, string> = {
  done: 'bg-[#00b87a] text-white border-[#00b87a] ring-4 ring-[#00b87a]/15 shadow-2xs',
  active: 'bg-[#006cee] text-white border-[#006cee] ring-4 ring-[#006cee]/18 shadow-xs',
  rejected: 'bg-[#e11d48] text-white border-[#e11d48] ring-4 ring-[#e11d48]/18 shadow-xs',
  upcoming: 'bg-white text-[#20446c]/65 border-[#cbd5e1]'
};

const LABEL_STYLE: Record<NodeState, string> = {
  done: 'text-[#008f5d]',
  active: 'text-[#006cee]',
  rejected: 'text-[#b42318]',
  upcoming: 'text-[#20446c]/70'
};

function normalizeStatus(raw?: string | null): WorkbookReviewStatus {
  const valid: WorkbookReviewStatus[] = [
    'chua_gui', 'cho_tham_dinh', 'dang_tham_dinh', 'can_bo_sung', 'da_gui_lai', 'dat_yeu_cau', 'da_khoa'
  ];
  return valid.includes(raw as WorkbookReviewStatus) ? (raw as WorkbookReviewStatus) : 'chua_gui';
}

function formatShortTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm} · ${dd}/${mo}`;
}

function formatPerson(name?: string | null, email?: string | null): string {
  const n = (name || '').trim();
  const e = (email || '').trim();
  if (n && e && n.toLowerCase() !== e.toLowerCase()) return `${n} (${e})`;
  return n || e || '';
}

export function WorkbookReviewProgressStepper({
  unitCode, unitNameVi, status, statusLabel, submittedBy, submittedByName, submittedAt,
  submittedRevision, submissionCount, reviewerEmail, reviewerName, reviewedAt, reviewNote,
  submissionLogs = [], loading, onOpenHistory
}: WorkbookReviewProgressStepperProps) {
  const [expanded, setExpanded] = useState(false);
  const norm = normalizeStatus(status);
  const isApproved = norm === 'dat_yeu_cau' || norm === 'da_khoa';
  const isSubmittedLocked = norm === 'cho_tham_dinh' || norm === 'da_gui_lai' || norm === 'dang_tham_dinh';
  const isRejected = norm === 'can_bo_sung';
  const isResubmit = norm === 'da_gui_lai' || (submissionCount ?? 0) > 1;

  const senderText = formatPerson(submittedByName, submittedBy);
  const reviewerText = formatPerson(reviewerName, reviewerEmail);
  const fullSubmitTime = submittedAt ? formatCompactTime(submittedAt) : '';
  const fullReviewTime = reviewedAt ? formatCompactTime(reviewedAt) : '';
  const shortSubmitTime = formatShortTime(submittedAt);
  const shortReviewTime = formatShortTime(reviewedAt);
  const unitDisplay = unitNameVi && unitCode ? `${unitNameVi} [${unitCode}]` : unitNameVi || (unitCode ? `Đơn vị [${unitCode}]` : 'Đơn vị');
  const badgeLabel = statusLabel || REVIEW_STATUS_LABELS[norm] || 'Chưa gửi';

  const steps: MilestoneStep[] = [
    { key: 'prepare', num: 1, label: 'Lập & rà soát biểu', sub: norm === 'chua_gui' ? 'Đang kê khai' : 'Đã kiểm tra 0 lỗi', state: norm === 'chua_gui' ? 'active' : 'done', Icon: FileEdit },
    { key: 'submit', num: 2, label: isResubmit ? `Gửi lại & khóa${submittedRevision ? ` (v${submittedRevision})` : ''}` : 'Gửi TCNS & khóa', sub: norm === 'chua_gui' ? 'Chưa gửi' : shortSubmitTime || 'Đã gửi & khóa', state: norm === 'chua_gui' ? 'upcoming' : 'done', Icon: isResubmit ? RefreshCw : Send },
    { key: 'review', num: 3, label: isRejected ? 'Yêu cầu bổ sung' : isApproved ? 'Thẩm định đạt' : norm === 'dang_tham_dinh' ? 'Đang thẩm định' : 'Chờ thẩm định', sub: isRejected ? shortReviewTime || 'Đã mở khóa sửa' : isApproved ? shortReviewTime || 'Phòng TCNS duyệt' : isSubmittedLocked ? 'Phòng TCNS xét' : 'Chờ bước trước', state: isRejected ? 'rejected' : isApproved ? 'done' : isSubmittedLocked ? 'active' : 'upcoming', Icon: isRejected ? X : isSubmittedLocked ? Clock : ShieldCheck },
    { key: 'finalize', num: 4, label: isApproved ? 'Đã chốt & khóa' : 'Chốt hồ sơ trường', sub: isApproved ? shortReviewTime || 'Hoàn tất' : 'Sau thẩm định', state: isApproved ? 'done' : 'upcoming', Icon: isApproved ? CheckCircle2 : Lock }
  ];

  const pillBadgeCls = isApproved
    ? 'bg-[#e6f9f1] text-[#008f5d] border-[#a7f3d0]'
    : isRejected
      ? 'bg-[#fdeceb] text-[#b42318] border-[#f8b4af]'
      : isSubmittedLocked
        ? 'bg-[#eef5ff] text-[#006cee] border-[#bfdbfe]'
        : 'bg-[#f1f6fc] text-[#20446c] border-[#cbd5e1]';

  return (
    <section
      aria-label="Tiến trình gửi và thẩm định hồ sơ đơn vị"
      className="w-full rounded-2xl border border-[#cfe0f2] bg-gradient-to-r from-[#f8fbff] via-[#f4f9ff] to-[#eef6ff] px-4 sm:px-5 py-3.5 sm:py-4 shadow-2xs print:hidden"
    >
      {/* Hàng tiêu đề gọn chuẩn S-Link */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs sm:text-[13px] font-bold text-[#0072BC]">Tiến trình gửi &amp; thẩm định hồ sơ</span>
          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${pillBadgeCls}`}>
            {(isSubmittedLocked || isApproved) && <Lock className="w-3 h-3" />}
            {isRejected && <X className="w-3 h-3 stroke-[2.5]" />}
            <span>{loading && !status ? 'Đang tải…' : isSubmittedLocked ? `${badgeLabel} · Đã khóa` : badgeLabel}</span>
          </span>
          {(submissionCount ?? 0) > 0 && (
            <span className="text-[11px] font-medium text-[#476885]">
              · Đã gửi {submissionCount} lần{submittedRevision ? ` (v${submittedRevision})` : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {submissionLogs.length > 0 && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="h-7 px-2.5 rounded-full border border-[#cfe2fc] bg-white hover:bg-[#eef5ff] text-[#006cee] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
            >
              <History className="w-3.5 h-3.5" />
              <span>{expanded ? 'Ẩn lịch sử' : `Lịch sử gửi (${submissionLogs.length})`}</span>
              {expanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
          {onOpenHistory && (
            <button type="button" onClick={onOpenHistory} className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#004776] hover:text-[#006cee] hover:underline cursor-pointer">
              <span>Chi tiết nhật ký</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Thanh tiến trình 4 mốc tròn có dấu Tick (✓), dấu X (✕) đồng bộ TicketApprovalProgress */}
      <div className="grid grid-cols-4 items-start py-1">
        {steps.map((step, idx) => {
          const prevDone = idx > 0 && steps[idx - 1].state === 'done';
          const leftLine =
            prevDone && step.state === 'rejected'
              ? 'bg-[#e11d48]'
              : prevDone && (step.state === 'done' || step.state === 'active')
                ? 'bg-[#00b87a]'
                : 'bg-[#d5e3f2]';

          const nextState = idx < steps.length - 1 ? steps[idx + 1].state : 'upcoming';
          const rightLine =
            step.state === 'done' && nextState === 'rejected'
              ? 'bg-[#e11d48]'
              : step.state === 'done' && (nextState === 'done' || nextState === 'active')
                ? 'bg-[#00b87a]'
                : 'bg-[#d5e3f2]';

          const StepIcon = step.Icon;

          return (
            <div key={step.key} className="relative flex flex-col items-center text-center px-1">
              {idx > 0 && (
                <span aria-hidden="true" className={`absolute left-0 right-1/2 top-4 h-[2.5px] -translate-y-1/2 transition-colors ${leftLine}`} />
              )}
              {idx < steps.length - 1 && (
                <span aria-hidden="true" className={`absolute left-1/2 right-0 top-4 h-[2.5px] -translate-y-1/2 transition-colors ${rightLine}`} />
              )}

              <div className={`relative z-10 w-8 h-8 flex items-center justify-center rounded-full border-2 transition-all ${NODE_STYLE[step.state]}`}>
                {step.state === 'done' ? (
                  <Check className="w-4 h-4 stroke-[2.75]" />
                ) : step.state === 'rejected' ? (
                  <X className="w-4 h-4 stroke-[2.75]" />
                ) : step.state === 'upcoming' ? (
                  <span className="text-xs font-bold tabular-nums">{step.num}</span>
                ) : (
                  <StepIcon className="w-4 h-4" />
                )}
              </div>

              <div className={`mt-2 text-xs sm:text-[13px] font-bold leading-snug ${LABEL_STYLE[step.state]}`}>
                {step.label}
              </div>
              <div className="mt-0.5 text-[11px] text-[#20446c]/80 tabular-nums leading-tight">
                {step.sub}
              </div>
            </div>
          );
        })}
      </div>

      {/* Dải thông báo nổi bật tên đơn vị · giờ gửi · người gửi */}
      <div className="mt-3 pt-2.5 border-t border-[#dbe8f5] text-xs text-[#004776]">
        {isSubmittedLocked && (
          <div role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Lock className="w-3.5 h-3.5 text-[#006cee] shrink-0" />
            <span>
              <strong>{unitDisplay}</strong>, gửi thẩm định{fullSubmitTime ? <> lúc <strong>{fullSubmitTime}</strong></> : ''}{senderText ? <>; người gửi: <strong>{senderText}</strong></> : ''}{submittedRevision ? ` (v${submittedRevision})` : ''} — <span className="text-[#006cee] font-semibold">Đã tự động khóa biểu chờ Phòng TCNS thẩm định.</span>
            </span>
          </div>
        )}

        {isApproved && (
          <div role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#008f5d]">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#00b87a] shrink-0" />
            <span>
              <strong className="text-[#004776]">{unitDisplay}</strong>{fullSubmitTime ? <>, gửi thẩm định lúc <strong>{fullSubmitTime}</strong></> : ''}{senderText ? <>; người gửi: <strong className="text-[#004776]">{senderText}</strong></> : ''} — <strong>Đã đạt thẩm định &amp; khóa chính thức</strong>{reviewerText ? ` (Người duyệt: ${reviewerText}${fullReviewTime ? ` · ${fullReviewTime}` : ''})` : ''}.
            </span>
          </div>
        )}

        {isRejected && (
          <div role="alert" className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#b42318]">
              <X className="w-3.5 h-3.5 stroke-[2.5] shrink-0" />
              <span>
                <strong>Phòng TCNS yêu cầu bổ sung</strong>{fullReviewTime ? ` lúc ${fullReviewTime}` : ''}{reviewerText ? ` · Người phản hồi: ${reviewerText}` : ''} — <span className="font-semibold">Đã mở khóa để {unitDisplay} chỉnh sửa và gửi lại.</span>
              </span>
            </div>
            {reviewNote && <div className="pl-5 text-[#8f4f00]"><strong>Nội dung cần bổ sung:</strong> {reviewNote}</div>}
          </div>
        )}

        {norm === 'chua_gui' && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[#476885]">
            <Clock className="w-3.5 h-3.5 text-[#006cee] shrink-0" />
            <span>
              Đơn vị <strong className="text-[#004776]">{unitDisplay}</strong> chưa gửi thẩm định · Sau khi rà soát đạt <strong className="text-[#004776]">0 mục Phải sửa</strong>, bấm <strong className="text-[#13653f]">Gửi hồ sơ cho Phòng TCNS</strong> để khóa biểu và gửi duyệt.
            </span>
          </div>
        )}
      </div>

      {/* Dòng thời gian xổ xuống trực tiếp giống hệt thẻ phiếu công việc */}
      {expanded && submissionLogs.length > 0 && (
        <div className="mt-2.5 pt-2.5 border-t border-[#dbe8f5] space-y-1.5">
          {submissionLogs.map((ev, i) => {
            const actor = formatPerson(ev.actorName, ev.actorEmail);
            const isSend = ev.action === 'GUI_TCNS' || ev.action === 'GUI_LAI_TCNS';
            const isRejectEv = ev.action === 'THAM_DINH_YEU_CAU_BO_SUNG';
            return (
              <div key={ev.id || i} className="flex flex-wrap items-baseline justify-between gap-2 text-[11.5px] bg-white/85 rounded-lg border border-[#e2ecf7] px-3 py-1.5 text-[#004776]">
                <div className="space-y-0.5">
                  <div>
                    <span className={`font-bold ${isRejectEv ? 'text-[#b42318]' : isSend ? 'text-[#006cee]' : 'text-[#008f5d]'}`}>
                      {isSend ? `${unitDisplay} gửi thẩm định` : ev.actionLabel}
                    </span>
                    {' · '}lúc <strong>{formatCompactTime(ev.timestamp)}</strong>
                    {actor ? <> · {isSend ? 'Người gửi' : 'Thực hiện'}: <strong>{actor}</strong></> : null}
                    {ev.revision ? ` (v${ev.revision})` : ''}
                  </div>
                  {ev.note && <div className="text-[#476885]">Ghi chú: {ev.note}</div>}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
