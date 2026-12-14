import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');

function loadTs(relPath) {
  const src = fs.readFileSync(relPath, 'utf8');
  const transpiled = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', transpiled);
  fn(require, mod, mod.exports);
  return mod.exports;
}

const helpers = loadTs('src/services/tickets/leader-adjustment-helpers.ts');

const baseTicket = {
  id: 'tkt-test-1',
  unitCode: 'CNTT',
  ownerEmail: 'gv@hcmute.edu.vn',
  ownerName: 'Nguyễn Văn A',
  ownerTitle: 'Giảng viên',
  status: 'Đã duyệt',
  maNhiemVu: 'CNTT.NV01',
  maCongViec: 'CNTT.NV01.CV01',
  tenCongViec: 'Soạn đề thi học kỳ',
  maVtvl: 'CNTT.CM76',
  maVtvlPhoiHop: '',
  sanPham: 'Bộ đề thi',
  chatLuong: 'Đúng chuẩn đầu ra',
  canCu: 'Quy chế đào tạo',
  soSpNam: 10,
  nguonSoLieu: 'Sổ giao nhận',
  phutThucTe: 120,
  gioBoSung: 2,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z'
};

// 1. No adjustments -> returns original Column 2 values
assert.equal(helpers.hasLeaderAdjustments(baseTicket.leaderAdjustments), false);
const eff0 = helpers.getEffectiveTicketValues(baseTicket);
assert.equal(eff0.sanPham, 'Bộ đề thi');
assert.equal(eff0.phutThucTe, 120);
assert.equal(eff0.totalHours, 22);

// 2. Sanitize keeps ONLY fields that differ from Column 2
const cleaned = helpers.sanitizeLeaderAdjustmentFields(baseTicket, {
  tenCongViec: 'Soạn đề thi học kỳ', // unchanged -> omitted
  sanPham: 'Bộ đề thi và đáp án chuẩn hóa', // changed
  phutThucTe: 90, // changed
  gioBoSung: 2 // unchanged -> omitted
});
assert.deepEqual(Object.keys(cleaned).sort(), ['phutThucTe', 'sanPham']);
assert.equal(cleaned.sanPham, 'Bộ đề thi và đáp án chuẩn hóa');
assert.equal(cleaned.phutThucTe, 90);

// 3. Effective values prioritize Column 3 while preserving original staff fields untouched
const adjustedTicket = {
  ...baseTicket,
  leaderAdjustments: {
    fields: cleaned,
    reason: 'Chuẩn hóa tên sản phẩm và định mức 90 phút/SP theo chuẩn Khoa',
    adjustedBy: 'cntt@hcmute.edu.vn',
    adjustedByName: 'Trưởng khoa CNTT',
    adjustedAt: '2026-12-09T14:55:00Z'
  }
};
assert.equal(helpers.hasLeaderAdjustments(adjustedTicket.leaderAdjustments), true);
assert.equal(adjustedTicket.sanPham, 'Bộ đề thi'); // Column 2 intact!
assert.equal(adjustedTicket.phutThucTe, 120); // Column 2 intact!
const eff1 = helpers.getEffectiveTicketValues(adjustedTicket);
assert.equal(eff1.sanPham, 'Bộ đề thi và đáp án chuẩn hóa');
assert.equal(eff1.phutThucTe, 90);
assert.equal(eff1.totalHours, 17); // 10*90/60 + 2 = 17h

// 4. formatLeaderCell displays 'Thống nhất' for unchanged fields & override text for changed fields
assert.deepEqual(helpers.formatLeaderCell(adjustedTicket.leaderAdjustments, 'tenCongViec'), { changed: false, text: 'Thống nhất' });
assert.deepEqual(helpers.formatLeaderCell(adjustedTicket.leaderAdjustments, 'phutThucTe', 'phút/SP'), { changed: true, text: '90 phút/SP' });

// 5. Verify UI & API wiring & Revoke Approval flow preservation
const a4Src = fs.readFileSync('src/components/staff-portal/TicketA4FieldsTable.tsx', 'utf8');
assert.ok(a4Src.includes('Lãnh đạo đơn vị điều chỉnh / đề nghị'), 'Cột 3 header missing in TicketA4FieldsTable');
const btnSrc = fs.readFileSync('src/components/staff-portal/UnitTicketActionButtons.tsx', 'utf8');
assert.ok(btnSrc.includes('onRevokeApproval'), 'Revoke approval flow must remain intact');
assert.ok(btnSrc.includes('onLeaderAdjustTicket'), 'Leader adjust button must be wired');
const mergeSrc = fs.readFileSync('src/services/storage/server-ticket-merge-helpers.ts', 'utf8');
assert.ok(mergeSrc.includes('getEffectiveTicketValues'), 'buildMergedA2B1Rows must use Column 3 effective values');
assert.ok(mergeSrc.includes('eff.donViTinh') && mergeSrc.includes('existingA2Dvt'), 'buildMergedA2B1Rows must sync donViTinh and preserve existing custom A2 dvt');

// 6. Verify donViTinh sanitization & effective resolution for legacy tickets (donViTinh undefined)
const dvtCleaned = helpers.sanitizeLeaderAdjustmentFields(baseTicket, { donViTinh: 'Bộ đề thi' });
assert.deepEqual(dvtCleaned, { donViTinh: 'Bộ đề thi' });
const effDvt = helpers.getEffectiveTicketValues({
  ...baseTicket,
  leaderAdjustments: { fields: dvtCleaned, reason: 'Bổ sung ĐVT cụ thể', adjustedBy: 'cntt@hcmute.edu.vn', adjustedAt: '2026-12-14T08:30:00Z' }
});
assert.equal(effDvt.donViTinh, 'Bộ đề thi');

console.log('✓ [PASS] Smoke test Cột 3 (Lãnh đạo điều chỉnh, Đơn vị tính, giữ nguyên Cột 2, đồng bộ A2/B1 & giữ nguyên luồng thu hồi duyệt)');
