import { fetchWithRetry, readJsonSafe } from '@/services/network/resilient-fetch';
import { StaffWorkTicket, toCanonicalStatus } from '@/types/staff-ticket';

export async function runBatchApproveRequest(
  targetTickets: StaffWorkTicket[],
  headers: Record<string, string>,
  onReload: () => Promise<void>
): Promise<boolean> {
  if (targetTickets.length === 0) return false;
  if (!window.confirm(`Xác nhận phê duyệt hàng loạt ${targetTickets.length} phiếu đã chọn và tự động đưa vào Biểu A2 & B1?`)) {
    return false;
  }
  try {
    const res = await fetchWithRetry('/api/tickets', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({
        action: 'batch_approve',
        ticketIds: targetTickets.map((t) => t.id),
        unitCode: targetTickets[0]?.unitCode
      })
    }, 0, 60000);
    const json = await readJsonSafe<{ ok?: boolean; approvedCount?: number; failed?: string[]; error?: string }>(res);
    await onReload();
    if (!res.ok) {
      alert(json?.error || `Duyệt hàng loạt không thành công (HTTP ${res.status}).`);
      return false;
    }
    if (json?.failed && json.failed.length > 0) {
      alert(`Đã duyệt ${json.approvedCount ?? 0}/${targetTickets.length} phiếu. Không thể duyệt: ${json.failed.join(', ')}`);
    }
    return true;
  } catch {
    alert('Không kết nối được với máy chủ sau nhiều lần thử. Vui lòng thử lại sau vài giây.');
    return false;
  }
}

export async function runBatchDeleteRequest(
  targetTickets: StaffWorkTicket[],
  headers: Record<string, string>,
  onReload: () => Promise<void>
): Promise<boolean> {
  if (targetTickets.length === 0) return false;
  const approvedCnt = targetTickets.filter((t) => toCanonicalStatus(t.status) === 'approved').length;
  const nonDraftCnt = targetTickets.filter((t) => toCanonicalStatus(t.status) !== 'draft').length;

  let reason = 'Xóa hàng loạt phiếu nháp';
  if (nonDraftCnt > 0) {
    const promptMsg =
      `Xác nhận xóa hàng loạt ${targetTickets.length} phiếu đã chọn` +
      (approvedCnt > 0 ? ` (trong đó ${approvedCnt} phiếu Đã duyệt sẽ tự động gỡ khỏi Biểu A2, B1 & tính lại giờ C3/D2)` : '') +
      `.\n\nVui lòng nhập lý do hủy / xóa hàng loạt:`;
    const entered = window.prompt(promptMsg, 'Xóa hàng loạt để chuẩn hóa / cập nhật lại dữ liệu đơn vị');
    if (entered === null) return false;
    if (!entered.trim()) {
      alert('Vui lòng nhập lý do hủy / xóa đối với phiếu đã nộp hoặc đã duyệt.');
      return false;
    }
    reason = entered.trim();
  } else {
    if (!window.confirm(`Xác nhận xóa vĩnh viễn ${targetTickets.length} phiếu nháp đã chọn?`)) return false;
  }

  try {
    const res = await fetchWithRetry('/api/tickets', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({
        action: 'batch_delete',
        ticketIds: targetTickets.map((t) => t.id),
        unitCode: targetTickets[0]?.unitCode,
        reason
      })
    }, 0, 60000);
    const json = await readJsonSafe<{ ok?: boolean; deletedCount?: number; removedWorkbookRows?: number; error?: string }>(res);
    await onReload();
    if (!res.ok) {
      alert(json?.error || `Xóa hàng loạt không thành công (HTTP ${res.status}).`);
      return false;
    }
    return true;
  } catch {
    alert('Không kết nối được với máy chủ khi xóa hàng loạt phiếu.');
    return false;
  }
}
