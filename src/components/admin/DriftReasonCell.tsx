import type { DriftReason } from '@/services/tickets/workbook-drift-types';

const BASIS_LABEL: Record<DriftReason['basis'], string> = {
  data: 'Đối chiếu dữ liệu', recorded_adjustment: 'Có điều chỉnh đã lưu', unconfirmed: 'Cần kiểm tra nhật ký'
};

export function DriftReasonCell({ reason }: { reason?: DriftReason }) {
  if (!reason) return <span className="text-[#476885]">Chưa có thông tin nguyên nhân. Vui lòng quét lại và kiểm tra lịch sử.</span>;
  const at = reason.adjustment?.at;
  const date = at ? new Date(at) : null;
  const time = date && !Number.isNaN(date.getTime()) ? date.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : at;
  return (
    <div className="min-w-[230px] max-w-md space-y-1 text-xs text-[#004776] break-words">
      <div className="font-semibold">{reason.title}</div>
      <div className="text-[11px] text-[#476885]">{BASIS_LABEL[reason.basis]}</div>
      <p>{reason.explanation}</p>
      {reason.adjustment && (
        <div className="border-l-2 border-[#cbd5e1] pl-2 text-[#20446c]">
          <p>Lý do điều chỉnh đã lưu: {reason.adjustment.reason || 'Chưa ghi lý do'}</p>
          <p>Người điều chỉnh: {reason.adjustment.by || 'Chưa ghi nhận'}{time ? ` · ${time}` : ''}</p>
        </div>
      )}
      <p className="text-[#20446c]"><strong>Hướng xử lý:</strong> {reason.suggestion}</p>
    </div>
  );
}
