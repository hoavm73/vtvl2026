import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

// No writes to the developer's .data or any remote database, even when run on its own.
const root = process.cwd();
const isolated = fs.mkdtempSync(path.join(os.tmpdir(), 'vtvl-admin-sync-test-'));
for (const entry of ['src', 'node_modules', 'package.json', 'tsconfig.json']) {
  fs.symlinkSync(path.join(root, entry), path.join(isolated, entry));
}
fs.mkdirSync(path.join(isolated, '.data'));
const runner = path.join(isolated, '.data', 'runner.ts');
fs.writeFileSync(runner, `
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NextRequest } from 'next/server';
import { POST } from '@/app/api/admin/sync-drift/reconcile/route';
import { buildUnitTicketSyncPlan } from '@/services/tickets/unit-ticket-sync-plan';
import { previewUnitTicketSync, applyUnitTicketSync } from '@/services/storage/server-unit-ticket-sync';
import { getWorkbookById, resetWorkbookMemoryStore } from '@/services/storage/server-workbook-store';
import { loadTickets, resetTicketMemoryStore } from '@/services/storage/server-ticket-store';
import { upsertUserAccount } from '@/services/storage/server-account-store';
import { generateUserSessionToken } from '@/services/storage/server-auth-guard';
import { GET as getDrift } from '@/app/api/admin/sync-drift/route';

async function main() {
  const now = '2026-12-16T06:00:00.000Z';
  const ticket = (id, extras = {}) => ({
    id, unitCode: 'CNTT', ownerEmail: 'staff.cntt@hcmute.edu.vn', ownerName: 'Cán bộ thử nghiệm', ownerTitle: 'Giảng viên',
    status: 'Đã duyệt', maNhiemVu: 'CNTT.NV01', maCongViec: 'CNTT.NV01.CV01', maVtvl: 'CNTT.CM76',
    tenCongViec: 'Công việc chuẩn', sanPham: 'Hồ sơ', donViTinh: 'Bộ', chatLuong: 'Đủ', canCu: 'Căn cứ',
    soSpNam: 10, phutThucTe: 60, gioBoSung: 1, nguonSoLieu: 'Sổ công việc', currentVersionNo: 2,
    isMergedToB1B2: true, createdAt: now, updatedAt: now, ...extras
  });
  const t1 = ticket('tkt-one', { leaderAdjustments: { fields: { soSpNam: 20, phutThucTe: 30 }, reason: 'Đã duyệt', adjustedBy: 'tcns@hcmute.edu.vn', adjustedAt: now } });
  const t2 = ticket('tkt-two');
  const excluded = [ticket('draft', { status: 'Nháp', maCongViec: 'CNTT.NV01.CV02' }), ticket('test', { isTestData: true }), ticket('archived', { isArchived: true }), ticket('cross', { unitCode: 'CK' })];
  const manualA2 = { id: 'manual-a2', maCongViec: 'CNTT.NV01.CV99', maNhiemVu: 'CNTT.NV01', maVtvl: 'CNTT.CM76', tenCongViec: 'Nhập tay', dvt: 'Bộ' };
  const manualB1 = { id: 'manual-b1', maCongViec: 'CNTT.NV01.CV99', maVtvl: 'CNTT.CM76', soSpNam: 4, phutThucTe: 60, gioBoSung: 0, ghiChuRieng: 'Giữ căn cứ nhập tay', trangThaiPhieu: 'Nháp' };
  const data = {
    A1: [{ id: 'mission', maNhiemVu: 'CNTT.NV01' }], C1: [{ id: 'pos', maVtvl: 'CNTT.CM76', gioChuanPp2: 1904 }],
    A2: [{ id: 'a2-tkt-one', sourceTicketId: t1.id, maCongViec: t1.maCongViec, tenCongViec: 'Sửa tay sai' }, manualA2],
    B1: [{ id: 'b1-tkt-one', sourceTicketId: t1.id, maCongViec: t1.maCongViec, soSpNam: 999, phutThucTe: 500, gioBoSung: 999 }, manualB1],
    B2_CT: [], B2: [], C2: [], C3: [], D1: [], DU_BAO: [], D2: [], DM_SP: [], K: [], T: [], S: [{ id: 'old-log', noiDungThayDoi: 'Lịch sử cũ' }]
  };
  const fixtures = [t1, t2, ...excluded];
  const originalTickets = JSON.stringify(fixtures);
  const plan = buildUnitTicketSyncPlan('CNTT', 7, data, fixtures);
  assert.equal(plan.summary.approvedTickets, 2);
  assert.equal(plan.summary.changedTickets, 2);
  assert.equal(plan.summary.missingA2, 1); assert.equal(plan.summary.missingB1, 1);
  assert.equal(plan.summary.updatedA2, 1); assert.equal(plan.summary.updatedB1, 1);
  assert.equal(plan.summary.blockers.length, 0);
  assert.equal(plan.nextData.A2.filter(r => r.maCongViec === t1.maCongViec).length, 2, 'Giữ đủ hai người cùng mã công việc');
  assert.equal(plan.nextData.B1.find(r => r.sourceTicketId === t1.id).soSpNam, 20, 'Dùng điều chỉnh đã duyệt');
  assert.deepEqual(plan.nextData.A2.find(r => r.id === manualA2.id), manualA2);
  assert.equal(JSON.stringify(fixtures), originalTickets, 'Không sửa phiếu nguồn');
  const ambiguous = buildUnitTicketSyncPlan('CNTT', 7, { ...data, A2: [{ ...manualA2, maCongViec: t1.maCongViec }] }, fixtures);
  assert.ok(ambiguous.summary.blockers.length, 'Không đoán nguồn khi nhiều phiếu cùng mã');
  const orphan = buildUnitTicketSyncPlan('CNTT', 7, { ...data, B1: [...data.B1, { ...manualB1, id: 'orphan', maCongViec: 'CNTT.NV01.CV88' }] }, fixtures);
  assert.ok(orphan.summary.blockers.some(s => s.includes('không có dòng A2')), 'Không làm rơi B1 nhập tay mồ côi khi tính lại');
  console.log('PASS plan: nhiều phiếu cùng mã, điều chỉnh, loại phiếu ngoài phạm vi, giữ dòng tay, chặn mơ hồ');

  fs.writeFileSync('.data/staff_tickets.json', originalTickets);
  const wb = { id: 'wb_CNTT_2026', unitId: 'CNTT', unitNameVi: 'Khoa Công nghệ Thông tin', reportingPeriod: '2026', status: 'draft', currentRevision: 7,
    data, touchedCells: [], participants: [], revisions: [{ id: 'old-rev', revision: 7, data }], createdAt: now, updatedAt: now };
  fs.writeFileSync('.data/server_workbooks.json', JSON.stringify([wb]));
  resetWorkbookMemoryStore(); resetTicketMemoryStore();
  for (const [email, role, unitCode] of [['tcns@hcmute.edu.vn', 'admin', 'TCNS'], ['leader.cntt@hcmute.edu.vn', 'unit_leader', 'CNTT'], ['staff.cntt@hcmute.edu.vn', 'staff', 'CNTT']]) {
    await upsertUserAccount({ email, displayName: email, role, unitCode, unitNameVi: unitCode, title: role, authProvider: 'email', status: 'active', hasSelectedUnit: true }, true);
  }
  const token = (role, email, unitCode = 'CNTT') => generateUserSessionToken({ email, role, unitCode });
  const admin = token('admin', 'tcns@hcmute.edu.vn', 'TCNS');
  const detail = await getDrift(new NextRequest('http://localhost/api/admin/sync-drift?unitCode=CNTT', { headers: { authorization: 'Bearer ' + admin } }));
  assert.equal(detail.status, 200);
  const detailJson = await detail.json();
  assert.ok(detailJson.rows.length > 0 && detailJson.rows.every(r => r.reason?.title && r.reason?.suggestion));
  assert.equal(detailJson.rows.find(r => r.type === 'value_diff').reason.code, 'AMBIGUOUS_TASK_CODE');
  const missingTicket = ticket('tkt-missing', { maCongViec: 'CNTT.NV01.CV88' });
  loadTickets().set(missingTicket.id, missingTicket);
  const missingDetail = await getDrift(new NextRequest('http://localhost/api/admin/sync-drift?unitCode=CNTT', { headers: { authorization: 'Bearer ' + admin } }));
  const missingRows = (await missingDetail.json()).rows.filter(r => r.maCongViec === missingTicket.maCongViec);
  assert.deepEqual(missingRows.map(r => r.type).sort(), ['missing_a2', 'missing_b1']);
  assert.ok(missingRows.every(r => r.reason.code === 'MERGED_ROW_MISSING'));
  loadTickets().delete(missingTicket.id);
  const call = (body, bearer = admin) => POST(new NextRequest('http://localhost/api/admin/sync-drift/reconcile', { method: 'POST', headers: { ...(bearer ? { authorization: 'Bearer ' + bearer } : {}), 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  assert.equal((await call({ unitCode: 'CNTT', action: 'preview' }, '')).status, 401);
  for (const role of ['staff', 'unit_leader']) {
    const bearer = token(role, role === 'staff' ? 'staff.cntt@hcmute.edu.vn' : 'leader.cntt@hcmute.edu.vn');
    for (const action of ['preview', 'apply']) assert.equal((await call({ unitCode: 'CNTT', action }, bearer)).status, 403);
  }
  assert.equal((await call({ unitCode: 'ALL', action: 'preview' })).status, 400);
  assert.equal((await call({ unitCode: 'UNKNOWN', action: 'preview' })).status, 400);
  assert.equal((await call({ unitCode: 'CNTT', action: 'apply' })).status, 400);
  console.log('PASS API: 401, Admin-only 403 ở cả hai bước, chặn ALL/mã lạ và thiếu xác nhận');

  const beforePreview = JSON.stringify(getWorkbookById(wb.id));
  const previewRes = await call({ unitCode: 'CNTT', action: 'preview' });
  assert.equal(previewRes.status, 200);
  let preview = (await previewRes.json()).summary;
  assert.equal(JSON.stringify(getWorkbookById(wb.id)), beforePreview, 'Xem trước không ghi bảng tính');
  loadTickets().get(t1.id).soSpNam = 15;
  const stale = await call({ unitCode: 'CNTT', action: 'apply', snapshot: preview.snapshot, reason: 'Đồng bộ kiểm thử' });
  assert.equal(stale.status, 409, 'Thay phiếu sau xem trước phải bị chặn');
  assert.equal(getWorkbookById(wb.id).currentRevision, 7);
  loadTickets().get(t1.id).soSpNam = 10;
  preview = await previewUnitTicketSync('CNTT');
  await assert.rejects(() => applyUnitTicketSync('CNTT', 'tcns@hcmute.edu.vn', preview.snapshot, 'Kiểm thử lỗi ghi', { simulateTxError: true }), /TX_ABORTED/);
  assert.equal(getWorkbookById(wb.id).currentRevision, 7);
  assert.deepEqual(getWorkbookById(wb.id).data, data, 'Lỗi ghi phải trả bảng tính về nguyên trạng');
  console.log('PASS bảo toàn: xem trước chỉ đọc, phát hiện nguồn thay đổi, rollback khi lưu thất bại');

  preview = await previewUnitTicketSync('CNTT');
  const applied = await call({ unitCode: 'CNTT', action: 'apply', snapshot: preview.snapshot, reason: 'Chốt theo phiếu đã duyệt' });
  assert.equal(applied.status, 200, JSON.stringify(await applied.clone().json()));
  const result = (await applied.json()).summary;
  assert.equal(result.workbookWrites, 1); assert.equal(result.revision, 8);
  const saved = getWorkbookById(wb.id);
  assert.equal(saved.data.B1.find(r => r.sourceTicketId === t1.id).gioTong, 11);
  assert.equal(saved.data.B1.find(r => r.id === manualB1.id).gioTong, 4);
  assert.equal(saved.data.B1.find(r => r.id === manualB1.id).ghiChuRieng, manualB1.ghiChuRieng);
  assert.equal(saved.data.B1.find(r => r.id === manualB1.id).trangThaiPhieu, 'Nháp');
  assert.equal(saved.data.C3[0].gioB1, 26);
  assert.equal(saved.data.S.length, 2); assert.equal(saved.data.S[0].noiDungThayDoi, 'Lịch sử cũ');
  assert.ok(saved.revisions.some(r => r.revision === 7), 'Giữ phiên bản trước');
  assert.equal(JSON.stringify([...loadTickets().values()]), originalTickets, 'Phiếu không thay trạng thái/nội dung/lịch sử');
  preview = await previewUnitTicketSync('CNTT');
  assert.equal(preview.changedTickets, 0);
  const again = await applyUnitTicketSync('CNTT', 'tcns@hcmute.edu.vn', preview.snapshot, 'Kiểm tra bấm lặp');
  assert.equal(again.workbookWrites, 0); assert.equal(again.revision, 8);
  assert.equal(getWorkbookById(wb.id).data.S.length, 2);
  saved.status = 'submitted';
  assert.equal((await call({ unitCode: 'CNTT', action: 'preview' })).status, 403);
  console.log('PASS đồng bộ: đúng công thức, một lần ghi, nhật ký, giữ bản cũ, bấm lặp không ghi, chặn hồ sơ khóa');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
`);
const result = spawnSync(process.execPath, ['--import', 'tsx', runner], {
  cwd: isolated, encoding: 'utf8', env: { ...process.env, DATABASE_URL: '', NODE_ENV: 'test', VTVL_ISOLATED_LOCAL_STORE: 'true', VTVL_API_RATE_LIMIT_ENABLED: 'false' }
});
process.stdout.write(result.stdout || ''); process.stderr.write(result.stderr || '');
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
