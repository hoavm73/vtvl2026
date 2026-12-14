import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dataDir = path.join(process.cwd(), '.data');
const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vtvl-batch-del-bak-'));
if (fs.existsSync(dataDir)) {
  fs.cpSync(dataDir, path.join(backupDir, 'data'), { recursive: true });
  for (const f of fs.readdirSync(dataDir)) {
    if (f.endsWith('.json')) fs.rmSync(path.join(dataDir, f), { force: true });
  }
}

const tsxScript = `
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { generateUserSessionToken } from '@/services/storage/server-auth-guard';
import { upsertUserAccount } from '@/services/storage/server-account-store';
import { getOrCreateWorkbook, saveServerWorkbookAndPersist } from '@/services/storage/server-workbook-store';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { GET as getTickets, POST as postTicket, PATCH as patchTicket } from '@/app/api/tickets/route';

(async () => {
  await upsertUserAccount({ email: 'tcns@hcmute.edu.vn', displayName: 'Phòng TCNS', unitCode: 'TCNS', role: 'admin', hasSelectedUnit: true }, true);
  await upsertUserAccount({ email: 'leader.dt@hcmute.edu.vn', displayName: 'Trưởng phòng ĐT', unitCode: 'DT', role: 'unit_leader', hasSelectedUnit: true }, true);
  await upsertUserAccount({ email: 'staff.dt@hcmute.edu.vn', displayName: 'Chuyên viên ĐT', unitCode: 'DT', role: 'staff', hasSelectedUnit: true }, true);
  await upsertUserAccount({ email: 'leader.sdh@hcmute.edu.vn', displayName: 'Viện trưởng SĐH', unitCode: 'SDH', role: 'unit_leader', hasSelectedUnit: true }, true);

  const tokAdmin = generateUserSessionToken({ email: 'tcns@hcmute.edu.vn', role: 'admin', unitCode: 'TCNS' });
  const tokLeaderDt = generateUserSessionToken({ email: 'leader.dt@hcmute.edu.vn', role: 'unit_leader', unitCode: 'DT' });
  const tokStaffDt = generateUserSessionToken({ email: 'staff.dt@hcmute.edu.vn', role: 'staff', unitCode: 'DT' });
  const tokLeaderSdh = generateUserSessionToken({ email: 'leader.sdh@hcmute.edu.vn', role: 'unit_leader', unitCode: 'SDH' });

  const wb = getOrCreateWorkbook('DT', '01/10/2025–30/9/2026', 'tcns@hcmute.edu.vn', 'Admin');
  const seeded = recalculateGridFormulas({
    ...wb.data,
    A1: [{ id: 'DT-a1-1', maNhiemVu: 'DT.NV01', tenNhiemVu: 'Nhiệm vụ 1', nhomNhiemVu: 'Chuyên môn', canCu: 'QĐ' }],
    C1: [{ id: 'DT-c1-1', maVtvl: 'DT.CV01', tenVtvl: 'Chuyên viên ĐT', nhomVtvl: 'Hỗ trợ, phục vụ', gioChuan: 1904 }],
    A2: [], B1: [], B2_CT: [], B2: []
  }, 'DT', 'Phòng Đào tạo');
  await saveServerWorkbookAndPersist({ workbookId: wb.id, baseRevision: wb.currentRevision, data: seeded, actorEmail: 'tcns@hcmute.edu.vn', unitCode: 'DT' });

  const makeTicket = async (idx, asSubmit) => {
    const res = await postTicket(new NextRequest('http://localhost:3360/api/tickets', {
      method: 'POST',
      headers: { authorization: 'Bearer ' + tokStaffDt, 'content-type': 'application/json' },
      body: JSON.stringify({
        action: asSubmit ? 'submit' : 'draft',
        status: asSubmit ? 'Đã nộp' : 'Nháp',
        unitCode: 'DT', maNhiemVu: 'DT.NV01', maVtvl: 'DT.CV01',
        tenCongViec: 'Công việc thử xóa hàng loạt #' + idx,
        sanPham: 'Hồ sơ #' + idx, donViTinh: 'Hồ sơ', chatLuong: 'Đạt', canCu: 'QĐ',
        soSpNam: 10, phutThucTe: 60, gioBoSung: 0, nguonSoLieu: 'Sổ'
      })
    }));
    assert.equal(res.status, 200);
    return (await res.json()).ticket;
  };

  const tDraft = await makeTicket(1, false);
  const tPending = await makeTicket(2, true);
  const tApp1 = await makeTicket(3, true);
  const tApp2 = await makeTicket(4, true);

  // Batch approve tApp1 & tApp2 into DT's A2 & B1
  const batchAppRes = await patchTicket(new NextRequest('http://localhost:3360/api/tickets', {
    method: 'PATCH',
    headers: { authorization: 'Bearer ' + tokLeaderDt, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'batch_approve', ticketIds: [tApp1.id, tApp2.id], unitCode: 'DT' })
  }));
  assert.equal(batchAppRes.status, 200);

  const wbBefore = getOrCreateWorkbook('DT', '01/10/2025–30/9/2026', 'tcns@hcmute.edu.vn');
  const revBefore = wbBefore.currentRevision;
  assert.equal(wbBefore.data.A2.length, 2);
  assert.equal(Number(wbBefore.data.C3[0].gioB1), 20); // 2 * 10h = 20h

  const allIds = [tDraft.id, tPending.id, tApp1.id, tApp2.id];

  // 1. Staff blocked 403
  const staffDel = await patchTicket(new NextRequest('http://localhost:3360/api/tickets', {
    method: 'PATCH',
    headers: { authorization: 'Bearer ' + tokStaffDt, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'batch_delete', ticketIds: allIds, reason: 'Thử xóa' })
  }));
  assert.equal(staffDel.status, 403);

  // 2. Cross-unit leader blocked 403
  const crossDel = await patchTicket(new NextRequest('http://localhost:3360/api/tickets', {
    method: 'PATCH',
    headers: { authorization: 'Bearer ' + tokLeaderSdh, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'batch_delete', ticketIds: allIds, reason: 'Thử xóa chéo' })
  }));
  assert.equal(crossDel.status, 403);

  // 3. Missing reason when non-drafts included -> 400
  const noReasonDel = await patchTicket(new NextRequest('http://localhost:3360/api/tickets', {
    method: 'PATCH',
    headers: { authorization: 'Bearer ' + tokAdmin, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'batch_delete', ticketIds: allIds, reason: '   ' })
  }));
  assert.equal(noReasonDel.status, 400);

  // 4. Admin batch deletes all 4 tickets in ONE pass
  const adminDel = await patchTicket(new NextRequest('http://localhost:3360/api/tickets', {
    method: 'PATCH',
    headers: { authorization: 'Bearer ' + tokAdmin, 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'batch_delete', ticketIds: allIds, unitCode: 'DT', reason: 'Xóa sạch để nạp lại bộ phiếu chuẩn' })
  }));
  assert.equal(adminDel.status, 200);
  const delBody = await adminDel.json();
  assert.equal(delBody.deletedCount, 4);
  assert.equal(delBody.removedWorkbookRows, 4); // 2 A2 + 2 B1

  // Verify workbook incremented revision ONLY ONCE, A2 & B1 are empty, and C3 gioB1 dropped to 0
  const wbAfter = getOrCreateWorkbook('DT', '01/10/2025–30/9/2026', 'tcns@hcmute.edu.vn');
  assert.equal(wbAfter.currentRevision, revBefore + 1, 'Chỉ được ghi bảng tính đúng 1 lần cho cả lô xóa');
  assert.equal(wbAfter.data.A2.length, 0);
  assert.equal(wbAfter.data.B1.length, 0);
  assert.equal(Number(wbAfter.data.C3[0].gioB1), 0);

  // Verify GET /api/tickets returns 0 remaining tickets for DT
  const listRes = await getTickets(new NextRequest('http://localhost:3360/api/tickets?unitCode=DT', {
    headers: { authorization: 'Bearer ' + tokAdmin }
  }));
  const listJson = await listRes.json();
  assert.equal((listJson.unitTickets || []).length, 0);

  console.log('✓ [PASS] E2E Xóa phiếu hàng loạt (RBAC 403, gỡ biểu A2/B1 1 lần duy nhất, tính lại C3 về 0h)');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
`;

try {
  const res = spawnSync(process.execPath, ['--import', 'tsx', '-e', tsxScript], {
    cwd: process.cwd(),
    env: { ...process.env, VTVL_ISOLATED_LOCAL_STORE: 'true', DATABASE_URL: '', NEXTAUTH_SECRET: 'test-batch-del-2026' },
    encoding: 'utf8'
  });
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  assert.equal(res.status, 0, 'Kiểm thử xóa phiếu hàng loạt thất bại');
} finally {
  if (fs.existsSync(dataDir)) fs.rmSync(dataDir, { recursive: true, force: true });
  if (fs.existsSync(path.join(backupDir, 'data'))) fs.cpSync(path.join(backupDir, 'data'), dataDir, { recursive: true });
  fs.rmSync(backupDir, { recursive: true, force: true });
}
