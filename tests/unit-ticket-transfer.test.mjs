import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vtvl-transfer-test-'));

const tsxScript = `
import assert from 'node:assert/strict';
import { NextRequest } from 'next/server';
import { generateUserSessionToken as issueSignedSessionToken } from '@/services/storage/server-auth-guard';
import { upsertUserAccount, getUserAccountByEmail } from '@/services/storage/server-account-store';
import { getOrCreateWorkbook, saveServerWorkbookAndPersist } from '@/services/storage/server-workbook-store';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { GET as getTickets, POST as postTicket, PATCH as patchTicket } from '@/app/api/tickets/route';
import { GET as getTransfer, POST as postTransfer } from '@/app/api/tickets/transfer/route';

(async () => {
  // 1. Seed accounts for DT, KTDBCL, SDH, and Admin
  await upsertUserAccount({ email: 'tcns@hcmute.edu.vn', displayName: 'Phòng TCNS', unitCode: 'TCNS', role: 'admin', hasSelectedUnit: true }, true);
  await upsertUserAccount({ email: 'leader.dt@hcmute.edu.vn', displayName: 'Trưởng phòng ĐT', unitCode: 'DT', role: 'unit_leader', hasSelectedUnit: true }, true);
  await upsertUserAccount({ email: 'staffA.dt@hcmute.edu.vn', displayName: 'Nhân viên A (ĐT)', unitCode: 'DT', role: 'staff', hasSelectedUnit: true }, true);
  await upsertUserAccount({ email: 'staffB.dt@hcmute.edu.vn', displayName: 'Nhân viên B (ĐT)', unitCode: 'DT', role: 'staff', hasSelectedUnit: true }, true);
  await upsertUserAccount({ email: 'leader.ktdbcl@hcmute.edu.vn', displayName: 'Trưởng phòng KTĐBCL', unitCode: 'KTDBCL', role: 'unit_leader', hasSelectedUnit: true }, true);
  await upsertUserAccount({ email: 'leader.sdh@hcmute.edu.vn', displayName: 'Viện trưởng SĐH', unitCode: 'SDH', role: 'unit_leader', hasSelectedUnit: true }, true);

  const tokAdmin = issueSignedSessionToken({ email: 'tcns@hcmute.edu.vn', role: 'admin', unitCode: 'TCNS' });
  const tokLeaderDt = issueSignedSessionToken({ email: 'leader.dt@hcmute.edu.vn', role: 'unit_leader', unitCode: 'DT' });
  const tokStaffADt = issueSignedSessionToken({ email: 'staffA.dt@hcmute.edu.vn', role: 'staff', unitCode: 'DT' });
  const tokStaffBDt = issueSignedSessionToken({ email: 'staffB.dt@hcmute.edu.vn', role: 'staff', unitCode: 'DT' });
  const tokLeaderKt = issueSignedSessionToken({ email: 'leader.ktdbcl@hcmute.edu.vn', role: 'unit_leader', unitCode: 'KTDBCL' });
  const tokLeaderSdh = issueSignedSessionToken({ email: 'leader.sdh@hcmute.edu.vn', role: 'unit_leader', unitCode: 'SDH' });

  // 2. Seed clean A1 & C1 for DT and KTDBCL
  for (const [uc, uName] of [['DT', 'Phòng Đào tạo'], ['KTDBCL', 'Phòng Khảo thí và Đảm bảo chất lượng']]) {
    const wb = getOrCreateWorkbook(uc, '01/10/2025–30/9/2026', 'tcns@hcmute.edu.vn', 'Admin');
    const seeded = recalculateGridFormulas({
      ...wb.data,
      A1: [{ id: uc + '-a1-1', maNhiemVu: uc + '.NV01', tenNhiemVu: 'Nhiệm vụ 1 ' + uc, nhomNhiemVu: 'Chuyên môn', canCu: 'QĐ' }],
      C1: [{ id: uc + '-c1-1', maVtvl: uc + '.CV01', tenVtvl: 'Chuyên viên ' + uc, nhomVtvl: 'Hỗ trợ, phục vụ', gioChuan: 1904 }],
      A2: [], B1: [], B2_CT: [], B2: []
    }, uc, uName);
    await saveServerWorkbookAndPersist({ workbookId: wb.id, baseRevision: wb.currentRevision, data: seeded, actorEmail: 'tcns@hcmute.edu.vn', unitCode: uc });
  }

  // 3. Staff A creates & submits ticket in DT -> Leader DT approves (merges into DT A2/B1/C3)
  const createARes = await postTicket(new NextRequest('http://localhost:3360/api/tickets', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + tokStaffADt, 'content-type': 'application/json' },
    body: JSON.stringify({
      action: 'submit', status: 'Đã nộp', unitCode: 'DT', maNhiemVu: 'DT.NV01', maVtvl: 'DT.CV01',
      tenCongViec: 'Tổ chức coi thi và chấm thi học kỳ', sanPham: 'Bộ bài thi đã chấm', donViTinh: 'Túi bài thi',
      chatLuong: 'Đúng quy chế', canCu: 'Quy chế thi', soSpNam: 20, phutThucTe: 180, gioBoSung: 4, nguonSoLieu: 'Biên bản thi'
    })
  }));
  assert.equal(createARes.status, 200);
  const tktA = (await createARes.json()).ticket;
  assert.equal(tktA.maCongViec, 'DT.NV01.CV01');

  const approveARes = await patchTicket(new NextRequest('http://localhost:3360/api/tickets', {
    method: 'PATCH',
    headers: { authorization: 'Bearer ' + tokLeaderDt, 'content-type': 'application/json' },
    body: JSON.stringify({ ticketId: tktA.id, action: 'approve', unitCode: 'DT' })
  }));
  assert.equal(approveARes.status, 200);

  const wbDtBefore = getOrCreateWorkbook('DT', '01/10/2025–30/9/2026', 'tcns@hcmute.edu.vn');
  assert.equal(wbDtBefore.data.A2.length, 1);
  assert.equal(wbDtBefore.data.A2[0].dvt, 'Túi bài thi');
  assert.equal(Number(wbDtBefore.data.C3[0].gioB1), 64); // 20*180/60 + 4 = 64h

  // 4. RBAC guard: Unit Leader cannot call POST /api/tickets/transfer (403 FORBIDDEN_ADMIN_ONLY)
  const nonAdminTrf = await postTransfer(new NextRequest('http://localhost:3360/api/tickets/transfer', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + tokLeaderDt, 'content-type': 'application/json' },
    body: JSON.stringify({
      ticketId: tktA.id, toUnitCode: 'KTDBCL', newMissionCode: 'KTDBCL.NV01', newVtvlCode: 'KTDBCL.CV01',
      ownerMode: 'reassign_in_target', targetStatus: 'approved', reason: 'Thử chuyển trái phép'
    })
  }));
  assert.equal(nonAdminTrf.status, 403);

  // 5. TH2: Admin transfers tktA from DT -> KTDBCL, Staff A STAYS in DT, status = 'submitted' (Chờ KTDBCL duyệt mới vào bảng!)
  const trfARes = await postTransfer(new NextRequest('http://localhost:3360/api/tickets/transfer', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + tokAdmin, 'content-type': 'application/json' },
    body: JSON.stringify({
      ticketId: tktA.id, toUnitCode: 'KTDBCL', newMissionCode: 'KTDBCL.NV01', newVtvlCode: 'KTDBCL.CV01',
      ownerMode: 'reassign_in_target', newOwnerEmail: 'leader.ktdbcl@hcmute.edu.vn',
      targetStatus: 'submitted', reason: 'Chuyển mảng tổ chức thi từ Phòng ĐT sang Phòng KTĐBCL'
    })
  }));
  assert.equal(trfARes.status, 200);
  const trfABody = await trfARes.json();
  assert.equal(trfABody.ticket.unitCode, 'KTDBCL');
  assert.equal(trfABody.ticket.status, 'Đã nộp');
  assert.equal(trfABody.ticket.maCongViec, 'KTDBCL.NV01.CV01');
  assert.equal(trfABody.ticket.ownerEmail, 'leader.ktdbcl@hcmute.edu.vn');
  assert.equal(trfABody.ticket.unitTransfers[0].fromUnitCode, 'DT');
  assert.equal(trfABody.ticket.unitTransfers[0].oldWorkCode, 'DT.NV01.CV01');

  // 5a. Verify DT workbook lost the A2/B1 rows immediately and C3 hours dropped to 0
  const wbDtAfter = getOrCreateWorkbook('DT', '01/10/2025–30/9/2026', 'tcns@hcmute.edu.vn');
  assert.equal(wbDtAfter.data.A2.length, 0, 'Dòng A2 phải được rút khỏi Phòng Đào tạo ngay khi chuyển');
  assert.equal(wbDtAfter.data.B1.length, 0, 'Dòng B1 phải được rút khỏi Phòng Đào tạo ngay khi chuyển');
  assert.equal(Number(wbDtAfter.data.C3[0].gioB1), 0, 'Giờ B1 tại C3 của Phòng Đào tạo phải giảm về 0');

  // 5b. Before KTDBCL approves, KTDBCL workbook has 0 A2 rows; AFTER KTDBCL Leader approves, A2/B1/C3 rise to 64h!
  const wbKtBeforeApprove = getOrCreateWorkbook('KTDBCL', '01/10/2025–30/9/2026', 'tcns@hcmute.edu.vn');
  assert.equal(wbKtBeforeApprove.data.A2.length, 0, 'Chưa duyệt thì chưa được tự đổ vào Biểu A2 của KTĐBCL');

  const ktApproveRes = await patchTicket(new NextRequest('http://localhost:3360/api/tickets', {
    method: 'PATCH',
    headers: { authorization: 'Bearer ' + tokLeaderKt, 'content-type': 'application/json' },
    body: JSON.stringify({ ticketId: tktA.id, action: 'approve', unitCode: 'KTDBCL' })
  }));
  assert.equal(ktApproveRes.status, 200);

  const wbKtAfter = getOrCreateWorkbook('KTDBCL', '01/10/2025–30/9/2026', 'tcns@hcmute.edu.vn');
  assert.equal(wbKtAfter.data.A2.length, 1, 'Sau khi Lãnh đạo KTĐBCL bấm Duyệt, dòng A2 phải tự vào biểu KTĐBCL');
  assert.equal(wbKtAfter.data.A2[0].maCongViec, 'KTDBCL.NV01.CV01');
  assert.equal(wbKtAfter.data.A2[0].dvt, 'Túi bài thi');
  assert.equal(Number(wbKtAfter.data.C3[0].gioB1), 64, 'Giờ B1 tại C3 của Phòng KTĐBCL phải tự tăng lên 64h sau khi duyệt');

  // 5c. Verify Staff A (still in DT) has 0 active DT tickets, but sees read-only transfer record in scope=my-transferred
  const staffATicketsRes = await getTickets(new NextRequest('http://localhost:3360/api/tickets?email=staffA.dt@hcmute.edu.vn&unitCode=DT', {
    headers: { authorization: 'Bearer ' + tokStaffADt }
  }));
  const staffATickets = await staffATicketsRes.json();
  assert.equal((staffATickets.myTickets || []).length, 0, 'Phiếu đã bàn giao không còn nằm trong danh sách tính giờ của Nhân viên A ở ĐT');

  const staffATrfRes = await getTransfer(new NextRequest('http://localhost:3360/api/tickets/transfer?scope=my-transferred', {
    headers: { authorization: 'Bearer ' + tokStaffADt }
  }));
  const staffATrf = await staffATrfRes.json();
  assert.equal(staffATrf.transfers.length, 1, 'Nhân viên A ở ĐT phải thấy thẻ lưu vết chỉ-đọc của phiếu đã chuyển');
  assert.equal(staffATrf.transfers[0].oldWorkCode, 'DT.NV01.CV01');
  assert.equal(staffATrf.transfers[0].newWorkCode, 'KTDBCL.NV01.CV01');
  assert.equal(staffATrf.transfers[0].snapshot.tenCongViec, 'Tổ chức coi thi và chấm thi học kỳ');

  // 5d. Verify DT Leader sees unit-out history, while cross-unit SDH Leader is blocked 403
  const dtOutRes = await getTransfer(new NextRequest('http://localhost:3360/api/tickets/transfer?scope=unit-out&unitCode=DT', {
    headers: { authorization: 'Bearer ' + tokLeaderDt }
  }));
  assert.equal((await dtOutRes.json()).transfers.length, 1);

  const sdhCrossRes = await getTransfer(new NextRequest('http://localhost:3360/api/tickets/transfer?scope=unit-out&unitCode=DT', {
    headers: { authorization: 'Bearer ' + tokLeaderSdh }
  }));
  assert.equal(sdhCrossRes.status, 403);

  // 6. TH1: Staff B creates ticket in DT -> Admin transfers ticket AND moves Staff B account to KTDBCL (ownerMode: 'move_account')
  const createBRes = await postTicket(new NextRequest('http://localhost:3360/api/tickets', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + tokStaffBDt, 'content-type': 'application/json' },
    body: JSON.stringify({
      action: 'submit', status: 'Đã nộp', unitCode: 'DT', maNhiemVu: 'DT.NV01', maVtvl: 'DT.CV01',
      tenCongViec: 'Quản lý ngân hàng câu hỏi trắc nghiệm', sanPham: 'Ngân hàng đề', donViTinh: 'Ngân hàng đề',
      chatLuong: 'Bảo mật', canCu: 'QĐ', soSpNam: 5, phutThucTe: 240, gioBoSung: 0, nguonSoLieu: 'Hệ thống'
    })
  }));
  const tktB = (await createBRes.json()).ticket;

  const trfBRes = await postTransfer(new NextRequest('http://localhost:3360/api/tickets/transfer', {
    method: 'POST',
    headers: { authorization: 'Bearer ' + tokAdmin, 'content-type': 'application/json' },
    body: JSON.stringify({
      ticketId: tktB.id, toUnitCode: 'KTDBCL', newMissionCode: 'KTDBCL.NV01', newVtvlCode: 'KTDBCL.CV01',
      ownerMode: 'move_account', targetStatus: 'draft', reason: 'Nhân viên B chuyển công tác từ Phòng ĐT sang Phòng KTĐBCL cùng mảng việc (về Nháp để bổ sung)'
    })
  }));
  assert.equal(trfBRes.status, 200);
  const trfBBody = await trfBRes.json();
  assert.equal(trfBBody.ticket.ownerEmail, 'staffb.dt@hcmute.edu.vn');
  assert.equal(trfBBody.ticket.status, 'Nháp');
  assert.equal(trfBBody.ticket.unitCode, 'KTDBCL');
  assert.equal(trfBBody.ticket.maCongViec, 'KTDBCL.NV01.CV02');
  assert.equal(trfBBody.transfer.movedOwnerAccount, true);
  assert.equal(getUserAccountByEmail('staffB.dt@hcmute.edu.vn')?.unitCode, 'KTDBCL', 'Tài khoản Nhân viên B phải tự chuyển sang KTDBCL');

  // Staff B (now in KTDBCL) still sees tktB in their own myTickets!
  const tokStaffBKt = issueSignedSessionToken({ email: 'staffB.dt@hcmute.edu.vn', role: 'staff', unitCode: 'KTDBCL' });
  const staffBKtRes = await getTickets(new NextRequest('http://localhost:3360/api/tickets?email=staffB.dt@hcmute.edu.vn&unitCode=KTDBCL', {
    headers: { authorization: 'Bearer ' + tokStaffBKt }
  }));
  const staffBKtData = await staffBKtRes.json();
  assert.equal((staffBKtData.myTickets || []).length, 1, 'Nhân viên B sang KTDBCL vẫn giữ nguyên phiếu trong Phiếu của tôi');
  assert.equal(staffBKtData.myTickets[0].maCongViec, 'KTDBCL.NV01.CV02');
  assert.equal(staffBKtData.myTickets[0].unitTransfers[0].oldWorkCode, tktB.maCongViec);
  assert.equal(tktB.maCongViec, 'DT.NV01.CV02', 'Mã CV01 đã điều chuyển không bị cấp trùng lại ở đơn vị cũ');

  void tokLeaderKt;
  console.log('✓ [PASS] E2E Điều chuyển công việc liên đơn vị (TH1 chuyển cả người, TH2 người ở lại ĐV cũ, rút biểu ĐV cũ, cộng biểu ĐV mới & lưu vết bất biến)');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
`;

const dataDir = path.join(process.cwd(), '.data');
const backupDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vtvl-transfer-data-bak-'));
if (fs.existsSync(dataDir)) {
  fs.cpSync(dataDir, path.join(backupDir, 'data'), { recursive: true });
  for (const f of fs.readdirSync(dataDir)) {
    if (f.endsWith('.json')) fs.rmSync(path.join(dataDir, f), { force: true });
  }
}

try {
  const res = spawnSync(process.execPath, ['--import', 'tsx', '-e', tsxScript], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      VTVL_ISOLATED_LOCAL_STORE: 'true',
      DATABASE_URL: '',
      NEXTAUTH_SECRET: 'test-transfer-secret-2026'
    },
    encoding: 'utf8'
  });
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  assert.equal(res.status, 0, 'Kiểm thử điều chuyển phiếu liên đơn vị thất bại');
} finally {
  if (fs.existsSync(dataDir)) fs.rmSync(dataDir, { recursive: true, force: true });
  if (fs.existsSync(path.join(backupDir, 'data'))) fs.cpSync(path.join(backupDir, 'data'), dataDir, { recursive: true });
  fs.rmSync(backupDir, { recursive: true, force: true });
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
