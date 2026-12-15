import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';

const tsxScript = `
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as XLSX from 'xlsx';
import { parseEvalSheetsExcelBuffer } from '@/services/workbooks/eval-sheets-excel-service';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { validateNewSheetRowsForSave } from '@/services/workbooks/workbook-sheet-validation';

(async () => {
  // 1. Tạo workbook giả lập cố tình điền giá trị rác vào toàn bộ cột tự sinh để chứng minh bộ đọc BỎ QUA 100%
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Biểu C1'],
    ['Mã VTVL', 'Tên VTVL', 'Nhóm VTVL', 'Ngạch', 'Loại nhân lực', 'Quyết định', 'Giờ chuẩn PP2', 'Căn cứ xác định quỹ giờ', 'Trạng thái', 'Giờ riêng', 'Xác nhận giờ riêng', 'Chế độ làm việc', 'Kiểm tra'],
    ['CM79', 'TÊN RÁC PHẢI BỎ QUA', 'NHÓM RÁC', '99.999', 'Viên chức', 'QĐ 2266', 9999, 'Mức chung 1.904 giờ', 'Tiếp tục sử dụng', '', '', 'Phổ biến (40 giờ/tuần)', 'LỖI GIẢ'],
    ['DT.QL33', 'TRƯỞNG PHÒNG RÁC', '', '', 'Viên chức', 'QĐ 2266', 5555, 'PP1 – quản lý', 'Tiếp tục sử dụng', '', '', 'Đặc thù', 'LỖI GIẢ']
  ]), '3. C1_VTVL');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Biểu C2'],
    ['Mã VTVL', 'Trách nhiệm', 'Năng lực chung', 'Chuyên môn', 'Lãnh đạo', 'Căn cứ', 'Nguồn bản mô tả'],
    ['DT.CM79', 'Quản lý đào tạo', 'Năng lực chung chuẩn', 'Bậc 3, Bậc 4', 'Không áp dụng', 'NĐ 232', 'BMTCV CM79'],
    ['DT.QL33', 'Điều hành phòng', 'Năng lực chung chuẩn', 'Theo VTVL gắn kèm', 'Điều hành đơn vị', 'NĐ 232', 'BMTCV QL33']
  ]), '7. C2_NangLuc');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Biểu C3'],
    ['Mã VTVL', 'Phương pháp', 'Giờ B1', 'Giờ tác động B2', 'Giờ ròng', 'Giờ PP2 (từ C1)', 'Người quy đổi PP2', 'Người PP1', 'Người PP3 (ước lượng, cần giải trình)', 'Người cần bố trí', 'Nguồn/giải trình', 'Trạng thái', 'Cảnh báo'],
    ['DT.CM79', 'PP2', 99999, -8888, 91111, 9999, 99.9, 0, '', 12, 'Phương pháp 2', 'Đã kiểm chứng', 'SAI GIẢ'],
    ['DT.QL33', 'PP1+PP2', 99999, 0, 99999, 9999, 99.9, 1, '', 1, 'Phương pháp 1 + 2', 'Đã kiểm chứng', 'SAI GIẢ']
  ]), '8. C3_NhuCau');

  const years = [2027, 2028, 2029, 2030, 2031];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Biểu Dự báo'],
    ['Mã VTVL', 'Năm', 'Biến động từng năm', 'Nội dung thay đổi', 'Căn cứ nguồn', 'Người C3 năm cơ sở', 'Người cần bố trí trong năm', 'Kiểm tra'],
    ...years.flatMap((y) => [
      ['DT.CM79', y, 1, 'Tăng quy mô đào tạo', 'KHCL 2025-2030', 999, 999, 'LỖI GIẢ'],
      ['DT.QL33', y, 0, 'Không đổi', 'KHCL 2025-2030', 999, 999, 'LỖI GIẢ']
    ])
  ]), '10. DU_BAO_5_NAM');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
    ['Biểu D2'],
    ['Mã VTVL', 'Năm', 'Số người cần bố trí trong năm', 'Số người có thể bố trí', 'Biên chế được giao', 'Đề nghị điều chỉnh', 'Nguồn/giải trình', 'Trạng thái', 'Cảnh báo'],
    ...years.flatMap((y, idx) => [
      ['DT.CM79', y, 999, 999, 9, 4 + idx, 'KHCL 2025-2030', 'Đã kiểm chứng', 'LỖI GIẢ'],
      ['DT.QL33', y, 999, 999, 1, 0, 'KHCL 2025-2030', 'Đã hoàn thành ở đơn vị', 'LỖI GIẢ']
    ])
  ]), '11. D2_PhuongAn');

  const rawBuf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  const parsed = parseEvalSheetsExcelBuffer(rawBuf, 'DT', []);
  assert.equal(parsed.ok, true, 'Phải đọc thành công 5 biểu: ' + parsed.errors.join('; '));
  assert.deepEqual(parsed.detectedSheets, ['C1', 'C2', 'C3', 'DU_BAO', 'D2']);

  // Cột tự sinh KHÔNG được có trong dữ liệu dòng sau khi parse
  assert.equal(parsed.sheets.C1!.rows[0].tenVtvl, undefined);
  assert.equal(parsed.sheets.C1!.rows[0].gioChuanPp2, undefined);
  assert.equal(parsed.sheets.C3!.rows[0].gioB1, undefined);
  assert.equal(parsed.sheets.C3!.rows[0].nguoiQuyDoi, undefined);
  assert.equal(parsed.sheets.DU_BAO!.rows[0].nguoiC3, undefined);
  assert.equal(parsed.sheets.DU_BAO!.rows[0].nguoiCanBoTriNam, undefined);
  assert.equal(parsed.sheets.D2!.rows[0].soNguoiCanBoTri, undefined);
  assert.equal(parsed.sheets.D2!.rows[0].soNguoiCoTheBoTri, undefined);

  // Chạy recalculateGridFormulas -> hệ thống tự điền toàn bộ cột công thức chuẩn xác
  const computed = recalculateGridFormulas({
    A1: [{ id: 'a1-1', maNhiemVu: 'DT.NV01', tenNhiemVu: 'NV1', coQuan: 'Phòng Đào tạo', canCu: 'QĐ 2266', ky: '2025-2026', trangThai: 'Tiếp tục thực hiện', nguon: 'QĐ 2266' }],
    A2: [{ id: 'a2-1', sourceTicketId: 'tk-1', maCongViec: 'DT.NV01.CV01', maNhiemVu: 'DT.NV01', maVtvl: 'DT.CM79', tenCongViec: 'CV1', sanPham: 'SP1', dvt: 'Hồ sơ', chatLuong: 'Đạt', canCu: 'QĐ', trangThaiPhieu: 'Đã duyệt' }],
    B1: [{ id: 'b1-1', sourceTicketId: 'tk-1', maCongViec: 'DT.NV01.CV01', maVtvl: 'DT.CM79', soSpNam: 10, phutThucTe: 600, gioBoSung: 0, nguon: 'Sổ', ppThucTe: 'nhật ký công việc', trangThaiPhieu: 'Đã duyệt' }],
    B2_CT: [], B2: [],
    C1: parsed.sheets.C1!.rows,
    C2: parsed.sheets.C2!.rows,
    C3: parsed.sheets.C3!.rows,
    D1: [{ id: 'd1-1', maNguonLuc: 'DT-01', hoVaTen: 'Nguyễn Văn A', maVtvl: 'DT.CM79', loaiNhanLuc: 'Viên chức', gioChoVtvl: 1904, gioViecKhac: 0, noiTinhBc: 'Phòng Đào tạo', nguon: 'DS 30/9/2026', trangThai: 'Đã kiểm chứng' }],
    DU_BAO: parsed.sheets.DU_BAO!.rows,
    D2: parsed.sheets.D2!.rows,
    DM_SP: [], K: [], T: [], S: []
  }, 'DT', 'Phòng Đào tạo');

  assert.equal(computed.C1[0].tenVtvl, 'Quản lý đào tạo', 'Phải tự lấy Tên VTVL chuẩn từ PL1 thay vì giá trị rác');
  assert.equal(computed.C1[0].gioChuanPp2, 1904);
  assert.equal(computed.C1[1].gioChuanPp2, 1760, 'Chế độ Đặc thù phải tự tính 1760h');
  assert.equal(computed.C3[0].gioB1, 100, 'Giờ B1 phải tự tính từ B1 (10 * 600 / 60 = 100h), bỏ qua 99999');
  assert.deepEqual(computed.DU_BAO.filter((r) => r.maVtvl === 'DT.CM79').map((r) => r.nguoiCanBoTriNam), [13, 14, 15, 16, 17]);
  assert.deepEqual(computed.D2.filter((r) => r.maVtvl === 'DT.CM79').map((r) => r.soNguoiCanBoTri), [13, 14, 15, 16, 17]);
  assert.equal(computed.D2.find((r) => r.maVtvl === 'DT.CM79')!.soNguoiCoTheBoTri, 1, 'Phải tự đếm 1 nhân sự từ D1');

  for (const k of ['C1', 'C2', 'C3', 'DU_BAO', 'D2'] as const) {
    const check = validateNewSheetRowsForSave({ sheetKey: k, incomingRows: computed[k], existingRows: [] });
    assert.equal(check.ok, true, 'Lỗi lưu biểu ' + k + ': ' + (check.error || ''));
  }

  // 2. Kiểm tra trực tiếp tệp gộp 5 biểu C1–D2 của Phòng Đào tạo nếu đang có trên máy
  const dtFile02 = '/Users/macaz/Desktop/PDT_DT_CapNhat_READY/02_Buoc2_Gop_5_Bieu_C1_C2_C3_DuBao_D2_DT_READY.xlsx';
  if (fs.existsSync(dtFile02)) {
    const b02 = fs.readFileSync(dtFile02);
    const p04 = parseEvalSheetsExcelBuffer(b02.buffer.slice(b02.byteOffset, b02.byteOffset + b02.byteLength), 'DT', []);
    assert.equal(p04.ok, true, 'Tệp 04 Phòng Đào tạo phải đọc 0 lỗi: ' + p04.errors.join('; '));
    const wb04 = recalculateGridFormulas({
      A1: [], A2: [], B1: [], B2_CT: [], B2: [],
      C1: p04.sheets.C1!.rows, C2: p04.sheets.C2!.rows, C3: p04.sheets.C3!.rows,
      D1: [], DU_BAO: p04.sheets.DU_BAO!.rows, D2: p04.sheets.D2!.rows,
      DM_SP: [], K: [], T: [], S: []
    }, 'DT', 'Phòng Đào tạo');
    assert.deepEqual(wb04.DU_BAO.filter((r) => r.maVtvl === 'DT.CM79').map((r) => r.nguoiCanBoTriNam), [13, 14, 15, 16, 17]);
    assert.deepEqual(wb04.D2.filter((r) => r.maVtvl === 'DT.CM79').map((r) => r.soNguoiCanBoTri), [13, 14, 15, 16, 17]);
    for (const k of ['C1', 'C2', 'C3', 'DU_BAO', 'D2'] as const) {
      const ck = validateNewSheetRowsForSave({ sheetKey: k, incomingRows: wb04[k], existingRows: [] });
      assert.equal(ck.ok, true, 'Tệp 04 lỗi lưu ' + k + ': ' + (ck.error || ''));
    }
  }

  // 3. Chống lỗi React Hooks đặt sau early return (if (!isOpen) return null) trong toàn bộ modal nhập Excel
  for (const modalPath of [
    'src/components/excel-grid/EvalSheetsImportModal.tsx',
    'src/components/excel-grid/D1ImportModal.tsx',
    'src/components/excel-grid/A1ImportModal.tsx',
    'src/components/admin/ProductCatalogImportModal.tsx'
  ]) {
    const lines = fs.readFileSync(modalPath, 'utf8').split('\\n');
    let seenEarlyReturn = false;
    for (let i = 0; i < lines.length; i++) {
      if (/^  if\\s*\\([^)]*\\)\\s*return\\s+null\\s*;/.test(lines[i])) seenEarlyReturn = true;
      else if (seenEarlyReturn && /^  .*\\buse(State|Memo|Callback|Effect|Ref)\\s*[<(]/.test(lines[i])) {
        assert.fail(\`Phát hiện React Hook đặt sau early return tại \${modalPath}:\${i + 1}\`);
      }
    }
  }

  console.log('✓ [PASS] Nhập Excel C1–D2 tách biệt 100% cột nhập & cột tự sinh, vượt qua kiểm tra lưu 5/5 biểu');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
`;

const res = spawnSync(process.execPath, ['--import', 'tsx', '-e', tsxScript], {
  cwd: process.cwd(),
  encoding: 'utf8'
});
if (res.stdout) process.stdout.write(res.stdout);
if (res.stderr) process.stderr.write(res.stderr);
assert.equal(res.status, 0, 'Kiểm thử nhập Excel C1–D2 thất bại');
