import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

const require = createRequire(import.meta.url);
const ts = require('typescript');
function loadTs(file) {
  const source = fs.readFileSync(file, 'utf8');
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const mod = { exports: {} };
  new Function('require', 'module', 'exports', code)(require, mod, mod.exports);
  return mod.exports;
}
const { explainWorkbookDrift: explain } = loadTs('src/services/tickets/workbook-drift-reasons.ts');
const { DriftReasonCell } = loadTs('src/components/admin/DriftReasonCell.tsx');
const diff = { sheet: 'B1', field: 'gioBoSung', label: 'Giờ bổ sung', ticketVal: '1', workbookVal: '2000' };
const row = { type: 'value_diff', diffs: [diff] };
const ticket = { id: 'tkt-example', maCongViec: 'CNTT.NV01.CV02', currentVersionNo: 3 };
const b1 = { id: 'b1-tkt-example', sourceTicketId: ticket.id, sourceVersion: 3 };
const input = { row, ticket, b1, ambiguous: false };

const same = explain(input);
assert.equal(same.code, 'SAME_VERSION_VALUE_MISMATCH');
assert.equal(same.basis, 'unconfirmed');
assert.match(same.explanation, /Giờ bổ sung/);
assert.doesNotMatch(same.explanation, /đã bị sửa tay|do sửa tay|người sửa:/i);
assert.equal(explain({ ...input, b1: {} }).code, 'VALUE_MISMATCH_UNCONFIRMED');

const older = explain({ ...input, b1: { ...b1, sourceVersion: 1 } });
assert.equal(older.code, 'OLDER_TICKET_VERSION');
assert.match(older.explanation, /v1.*v3/);
assert.equal(older.basis, 'data');
assert.equal(explain({ ...input, b1: { ...b1, sourceTicketId: 'a-different-ticket', sourceVersion: 1 } }).code, 'SOURCE_LINK_MISMATCH');

const adjustedTicket = { ...ticket, adjustedFields: ['gioBoSung'], adjustmentReason: 'Theo căn cứ mới', adjustedBy: 'admin@example.test', adjustedAt: '2026-12-16T06:05:00Z' };
const adjusted = explain({ ...input, ticket: adjustedTicket });
assert.equal(adjusted.code, 'ADJUSTMENT_VALUE_MISMATCH');
assert.deepEqual(adjusted.adjustment, { reason: 'Theo căn cứ mới', by: 'admin@example.test', at: '2026-12-16T06:05:00Z' });
assert.equal(explain({ ...input, ticket: { ...adjustedTicket, adjustedFields: ['maVtvl'] } }).adjustment, undefined, 'Không quy lệch giờ cho một điều chỉnh VTVL không liên quan');
const unitDiff = { sheet: 'A2', field: 'dvt', label: 'Đơn vị tính', ticketVal: 'Bộ', workbookVal: 'Tệp' };
assert.equal(explain({ ...input, row: { type: 'value_diff', diffs: [unitDiff] }, ticket: { ...adjustedTicket, adjustedFields: ['donViTinh'] } }).code, 'ADJUSTMENT_VALUE_MISMATCH');

for (const sheet of ['a2', 'b1']) {
  const missing = { row: { type: 'missing_' + sheet, diffs: [] }, ticket, ambiguous: false };
  assert.equal(explain(missing).code, 'MERGE_NOT_RECORDED');
  assert.equal(explain({ ...missing, ticket: { ...ticket, isMergedToB1B2: true } }).code, 'MERGED_ROW_MISSING');
  assert.equal(explain({ ...missing, [sheet]: { maCongViec: 'CNTT.NV01.CV01', sourceTicketId: ticket.id } }).code, 'SOURCE_TASK_CODE_CHANGED');
}
const boardOnly = { row: { type: 'wb_only_a2', diffs: [] }, ambiguous: false };
assert.equal(explain(boardOnly).code, 'NO_APPROVED_TICKET');
assert.equal(explain({ ...boardOnly, a2: { sourceTicketId: 'unknown' } }).code, 'SOURCE_NOT_IN_APPROVED_SET');
assert.equal(explain({ ...boardOnly, ticket, a2: { sourceTicketId: ticket.id, maCongViec: 'CNTT.NV01.CV01' } }).code, 'SOURCE_TASK_CODE_CHANGED');
assert.equal(explain({ ...input, ticket: adjustedTicket, ambiguous: true }).code, 'AMBIGUOUS_TASK_CODE');
assert.equal(explain({ ...input, ticket: { ...ticket, status: 'Nháp', isMergedToB1B2: true } }).code, 'TICKET_STATUS_INCONSISTENT');

const html = renderToStaticMarkup(createElement(DriftReasonCell, { reason: adjusted }));
assert.match(html, /Lý do điều chỉnh đã lưu/);
assert.match(html, /admin@example.test/);
assert.match(html, /13:05/);
assert.match(html, /Hướng xử lý/);
const escaped = renderToStaticMarkup(createElement(DriftReasonCell, { reason: { ...adjusted, adjustment: { ...adjusted.adjustment, reason: '<script>unsafe</script>' } } }));
assert.match(escaped, /&lt;script&gt;/);
assert.doesNotMatch(escaped, /<script>/);
assert.match(renderToStaticMarkup(createElement(DriftReasonCell)), /Chưa có thông tin nguyên nhân/);
console.log('PASS drift reasons: nguồn cũ, điều chỉnh có căn cứ, thiếu cả hai biểu, đổi mã, nguồn khác, mã mơ hồ và nguyên nhân chưa xác định');
console.log('PASS reason UI render: lý do/người/thời gian đã lưu, giờ Việt Nam, hướng xử lý và escape nội dung');
