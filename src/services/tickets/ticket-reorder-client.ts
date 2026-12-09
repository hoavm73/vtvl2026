'use client';

/** Gọi API lưu thứ tự công việc trong nhiệm vụ; trả về true khi thành công (lỗi hiển thị thông báo tiếng Việt). */
export async function saveMissionTaskOrder(
  unitCode: string,
  missionCode: string,
  orderedIds: string[],
  authHeaders: Record<string, string>
): Promise<boolean> {
  try {
    const res = await fetch('/api/tickets/reorder', {
      method: 'POST',
      headers: { ...authHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({ unitCode, missionCode, orderedIds })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      alert(json.error || `Không thể lưu thứ tự công việc (HTTP ${res.status}).`);
      return false;
    }
    if (json.workbookLocked) alert('Đã lưu thứ tự phiếu. Hồ sơ bảng tính đã được phê duyệt nên thứ tự dòng tại Biểu A2 & B1 không thay đổi.');
    return true;
  } catch {
    alert('Lỗi kết nối máy chủ khi lưu thứ tự công việc.');
    return false;
  }
}
