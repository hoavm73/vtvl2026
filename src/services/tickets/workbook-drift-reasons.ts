import type { UnitDriftRowDetail } from './workbook-ticket-drift';
import type { DriftReason, RawTk } from './workbook-drift-types';

interface ReasonInput {
  row: Pick<UnitDriftRowDetail, 'type' | 'diffs'>;
  ticket?: RawTk;
  a2?: Record<string, unknown>;
  b1?: Record<string, unknown>;
  ambiguous: boolean;
}

/** Explain observations and recorded adjustments; never infer a manual edit from a value difference alone. */
export function explainWorkbookDrift({ row, ticket, a2, b1, ambiguous }: ReasonInput): DriftReason {
  if (ambiguous) return {
    code: 'AMBIGUOUS_TASK_CODE', basis: 'unconfirmed', title: 'Mã công việc có nhiều phiếu đã duyệt',
    explanation: 'Có nhiều nguồn phiếu cùng mã công việc. Kết quả ghép theo mã chưa đủ để kết luận dòng nào bị sửa.',
    suggestion: 'Đối chiếu liên kết của từng phiếu trước khi đồng bộ.'
  };
  if (ticket?.isMergedToB1B2 && ticket.status && !['approved', 'Đã duyệt', 'Đã gộp'].includes(ticket.status)) return {
    code: 'TICKET_STATUS_INCONSISTENT', basis: 'data', title: 'Trạng thái phiếu và ghi nhận gộp chưa nhất quán',
    explanation: `Phiếu có ghi nhận đã gộp nhưng trạng thái hiện là “${ticket.status}”. Cần kiểm tra lịch sử duyệt, thu hồi hoặc cập nhật phiếu.`,
    suggestion: 'Xác minh trạng thái phiếu trước khi đồng bộ dữ liệu.'
  };
  if (row.type === 'wb_only_a2' && ticket) return {
    code: 'SOURCE_TASK_CODE_CHANGED', basis: 'data', title: 'Mã công việc trên bảng khác phiếu cùng nguồn',
    explanation: `Dòng A2 còn mã ${String(a2?.maCongViec || '(trống)')}; phiếu đã duyệt cùng nguồn hiện mang mã ${ticket.maCongViec}.`,
    suggestion: 'Đối chiếu lịch sử đổi mã rồi xem trước đồng bộ lại từ phiếu.'
  };
  if (row.type === 'wb_only_a2') return {
    code: a2?.sourceTicketId ? 'SOURCE_NOT_IN_APPROVED_SET' : 'NO_APPROVED_TICKET', basis: 'data',
    title: 'Chưa tìm thấy phiếu đã duyệt tương ứng',
    explanation: a2?.sourceTicketId
      ? 'Dòng có liên kết nguồn, nhưng nguồn đó không nằm trong tập phiếu đã duyệt đang đối soát. Cần kiểm tra trạng thái hoặc lịch sử phiếu.'
      : 'Dòng đang có trên bảng tính nhưng chưa khớp phiếu đã duyệt. Có thể là dữ liệu nhập trực tiếp, dữ liệu mẫu hoặc phiếu chưa duyệt.',
    suggestion: 'Kiểm tra nguồn nhập và phiếu hiện có trước khi dùng “Nhập lên hệ thống”.'
  };
  if (row.type === 'missing_a2' || row.type === 'missing_b1') {
    const sheet = row.type === 'missing_a2' ? 'A2' : 'B1';
    const sourceRow = sheet === 'A2' ? a2 : b1;
    if (sourceRow && ticket?.id) return {
      code: 'SOURCE_TASK_CODE_CHANGED', basis: 'data', title: `Dòng ${sheet} cùng nguồn đang mang mã công việc khác`,
      explanation: `Phiếu hiện mang mã ${ticket.maCongViec}; dòng ${sheet} cùng nguồn đang mang mã ${String(sourceRow.maCongViec || '(trống)')}. Vì vậy đối soát theo mã đang báo thiếu.`,
      suggestion: 'Kiểm tra lịch sử đổi mã rồi xem trước đồng bộ từ phiếu đã duyệt.'
    };
    return {
      code: ticket?.isMergedToB1B2 ? 'MERGED_ROW_MISSING' : 'MERGE_NOT_RECORDED', basis: 'data',
      title: `Phiếu đã duyệt đang thiếu dòng ${sheet}`,
      explanation: ticket?.isMergedToB1B2
        ? `Phiếu có ghi nhận đã đưa vào bảng tính, nhưng hiện không tìm thấy dòng ${sheet} tương ứng. Chưa xác định được thời điểm và nguyên nhân dòng bị thiếu.`
        : `Phiếu đã được duyệt, chưa ghi nhận hoàn tất đưa vào bảng tính và hiện chưa có dòng ${sheet} tương ứng.`,
      suggestion: 'Dùng bản xem trước đồng bộ để bổ sung từ phiếu đã duyệt.'
    };
  }
  const involved = Array.from(new Set(row.diffs.map((d) => d.sheet)));
  const foreignLinks = involved.filter((sheet) => {
    const r = sheet === 'A2' ? a2 : b1;
    return ticket?.id && r?.sourceTicketId && String(r.sourceTicketId) !== ticket.id;
  });
  if (foreignLinks.length) return {
    code: 'SOURCE_LINK_MISMATCH', basis: 'data', title: 'Dòng bảng tính đang gắn nguồn phiếu khác',
    explanation: `Mã công việc khớp, nhưng liên kết nguồn của ${foreignLinks.join(', ')} khác phiếu đang đối soát. Chưa thể quy chênh lệch cho việc sửa giá trị.`,
    suggestion: 'Xác minh nguồn của từng dòng trước khi đồng bộ.'
  };
  const linked = involved.map((sheet) => ({ sheet, data: sheet === 'A2' ? a2 : b1 })).filter(({ sheet, data }) =>
    ticket?.id && (String(data?.sourceTicketId || '') === ticket.id || String(data?.id || '') === `${sheet.toLowerCase()}-${ticket.id}`)
  );
  const older = linked.filter(({ data }) => Number(data?.sourceVersion) > 0 && Number(data?.sourceVersion) < Number(ticket?.currentVersionNo));
  if (older.length) return {
    code: 'OLDER_TICKET_VERSION', basis: 'data', title: 'Bảng tính đang giữ phiên bản phiếu cũ',
    explanation: older.map(({ sheet, data }) => `${sheet}: phiên bản nguồn v${data?.sourceVersion}, phiếu hiện tại v${ticket?.currentVersionNo}`).join('; ') + '.',
    suggestion: 'Đồng bộ lại giá trị hiệu lực của phiếu đã duyệt hiện tại.'
  };
  const adjustmentDiff = row.diffs.some((d) => ticket?.adjustedFields?.includes(d.field === 'dvt' ? 'donViTinh' : d.field));
  if (adjustmentDiff) return {
    code: 'ADJUSTMENT_VALUE_MISMATCH', basis: 'recorded_adjustment', title: 'Giá trị khác phần điều chỉnh đã lưu khi duyệt',
    explanation: 'Phiếu có điều chỉnh tại trường đang lệch. Bảng tính hiện chưa khớp giá trị điều chỉnh đó; cần xem căn cứ đã ghi nhận.',
    suggestion: 'Đối chiếu lý do điều chỉnh trước khi lấy phiếu đã duyệt làm nguồn chuẩn.',
    adjustment: { reason: ticket?.adjustmentReason || '', by: ticket?.adjustedBy || '', at: ticket?.adjustedAt || '' }
  };
  const sameVersion = linked.length === involved.length && linked.length > 0 && linked.every(({ data }) =>
    Number(ticket?.currentVersionNo) > 0 && Number(data?.sourceVersion) === Number(ticket?.currentVersionNo)
  );
  return {
    code: sameVersion ? 'SAME_VERSION_VALUE_MISMATCH' : 'VALUE_MISMATCH_UNCONFIRMED', basis: 'unconfirmed',
    title: sameVersion ? 'Cùng phiên bản nguồn nhưng giá trị khác nhau' : 'Giá trị bảng tính chưa khớp phiếu hiệu lực',
    explanation: `Các trường đang lệch: ${Array.from(new Set(row.diffs.map((d) => `${d.sheet} · ${d.label}`))).join(', ')}. Chưa đối chiếu đủ nhật ký để xác định ai thay đổi và vì sao.`,
    suggestion: 'Xem lịch sử bảng tính và phiếu trước khi quyết định đồng bộ.'
  };
}
