import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { PreSubmitCriterionEvaluation } from '@/configs/hcmute-audit-criteria';
import { normalizeWorkNameForDuplicate } from '@/services/tickets/ticket-duplicate-helpers';
import { AuditIssue, AuditReportResult } from '@/types/vtvl';

const str = (v: unknown) => String(v ?? '').trim();

function countByRules(issues: AuditIssue[], prefixes: string[]): number {
  return issues.filter((i) => prefixes.some((p) => i.ruleId.startsWith(p))).length;
}

function makeEval(
  code: string,
  status: PreSubmitCriterionEvaluation['status'],
  issueCount: number,
  remark: string
): PreSubmitCriterionEvaluation {
  return { code, status, issueCount, remark };
}

/**
 * Đối chiếu và sinh nhận xét tự động cho cả 15 tiêu chí Mục 8.1
 * trực tiếp từ dữ liệu 10 biểu nghiệp vụ live và danh sách vấn đề đã quét.
 */
export function evaluatePreSubmitCriteriaFromWorkbook(
  data: Record<ExcelSheetKey, GenericGridRow[]>,
  issues: AuditIssue[]
): PreSubmitCriterionEvaluation[] {
  const a1 = data.A1 || [];
  const a2 = data.A2 || [];
  const b1 = data.B1 || [];
  const b2ct = data.B2_CT || [];
  const c1 = data.C1 || [];
  const c2 = data.C2 || [];
  const c3 = data.C3 || [];
  const d1 = data.D1 || [];
  const d2 = data.D2 || [];
  const duBao = data.DU_BAO || [];

  // TC-01: A1 đối chiếu QĐ 2266
  const a1Err = countByRules(issues, ['R-A1-01', 'R-A1-02', 'R-A1-03', 'R-A1-04', 'R-A1-06', 'R-SYS-02']);
  const a2MissionSet = new Set(a2.map((r) => str(r.maNhiemVu)).filter(Boolean));
  const a1NoTask = a1.filter((r) => {
    const code = str(r.maNhiemVu);
    const st = str(r.trangThai);
    return code && st !== 'Đã chuyển giao' && st !== 'Không còn thực hiện' && !a2MissionSet.has(code);
  }).length;
  const tc01 = a1.length === 0 || a1Err > 0
    ? makeEval('TC-01', 'fail', a1Err || 1, a1.length === 0 ? 'Chưa khai báo danh mục nhiệm vụ tại Biểu 1. A1_NhiemVu.' : `Còn ${a1Err} lỗi mã/tên/trạng thái nhiệm vụ ở Biểu A1 cần sửa.`)
    : a1NoTask > 0
      ? makeEval('TC-01', 'warning', a1NoTask, `Đã khai ${a1.length} nhiệm vụ A1, nhưng có ${a1NoTask} nhiệm vụ đang thực hiện chưa có đầu việc ở Biểu A2.`)
      : makeEval('TC-01', 'pass', 0, `Đạt: đã đối chiếu đầy đủ ${a1.length} nhiệm vụ QĐ 2266 và đều có công việc tương ứng tại Biểu A2.`);

  // TC-02: Nhiệm vụ mới, chuyển giao, chưa triển khai có giải trình
  const specialA1 = a1.filter((r) => ['Mới tiếp nhận', 'Đã chuyển giao', 'Không còn thực hiện'].includes(str(r.trangThai)));
  const specialA1NoExplain = specialA1.filter((r) => !str(r.ghiChu) && !str(r.giaiTrinh) && !str(r.canCu)).length;
  const tc02 = specialA1.length === 0
    ? makeEval('TC-02', 'pass', 0, 'Đạt: toàn bộ nhiệm vụ A1 đều thuộc diện tiếp tục thực hiện, không phát sinh nhiệm vụ mới/chuyển giao.')
    : specialA1NoExplain > 0
      ? makeEval('TC-02', 'warning', specialA1NoExplain, `Có ${specialA1.length} nhiệm vụ mới/chuyển giao/ngừng thực hiện, trong đó ${specialA1NoExplain} dòng chưa có ghi chú/căn cứ giải trình.`)
      : makeEval('TC-02', 'pass', 0, `Đạt: cả ${specialA1.length} nhiệm vụ mới/chuyển giao/ngừng thực hiện đều đã có căn cứ/giải trình.`);

  // TC-03: Mã liên kết thống nhất A2 & B1
  const linkErr = countByRules(issues, ['R-A2-01', 'R-A2-02', 'R-A2-03', 'R-A2-04', 'R-A2-05', 'R-B1-01', 'R-B1-02']);
  const b1TaskSet = new Set(b1.map((r) => str(r.maCongViec)).filter(Boolean));
  const a2MissingB1 = a2.filter((r) => str(r.maCongViec) && !b1TaskSet.has(str(r.maCongViec))).length;
  const nonStdProducts = countByRules(issues, ['R-A2-SP']);
  const tc03Warnings: string[] = [];
  if (a2MissingB1 > 0) tc03Warnings.push(`còn ${a2MissingB1} công việc tại A2 chưa có dòng khối lượng ở B1`);
  if (nonStdProducts > 0) tc03Warnings.push(`có ${nonStdProducts} tên sản phẩm đầu ra chưa thuộc danh mục sản phẩm chuẩn toàn Trường`);
  const tc03 = linkErr > 0
    ? makeEval('TC-03', 'fail', linkErr, `Phát hiện ${linkErr} lỗi liên kết mã giữa A1 ↔ A2 ↔ B1 ↔ C1 (xem chi tiết tại Tab 1).`)
    : tc03Warnings.length > 0
      ? makeEval('TC-03', 'warning', a2MissingB1 + nonStdProducts, `Liên kết mã A2–B1 hợp lệ, nhưng ${tc03Warnings.join('; ')}.`)
      : makeEval('TC-03', 'pass', 0, `Đạt: ${a2.length} công việc A2 và ${b1.length} dòng B1 có mã liên kết thống nhất 100%.`);

  // TC-04: Trùng sản phẩm / thời gian lao động (A2 + B2_CT)
  const seenA2Pair = new Map<string, number>();
  for (const r of a2) {
    const key = `${normalizeWorkNameForDuplicate(str(r.tenCongViec))}||${normalizeWorkNameForDuplicate(str(r.sanPham))}`;
    if (key !== '||') seenA2Pair.set(key, (seenA2Pair.get(key) || 0) + 1);
  }
  const dupA2Groups = Array.from(seenA2Pair.values()).filter((c) => c >= 2).length;
  const pendingB2 = b2ct.filter((r) => /chờ đối chiếu/i.test(str(r.doiChieuTrung || r.trangThai || r.ghiChu))).length;
  const tc04 = dupA2Groups > 0 || pendingB2 > 0
    ? makeEval('TC-04', 'warning', dupA2Groups + pendingB2, `Phát hiện ${dupA2Groups} nhóm trùng Tên + Sản phẩm trên A2${pendingB2 > 0 ? ` và ${pendingB2} dòng B2_CT đang "Chờ đối chiếu"` : ''}; cần kiểm tra tránh tính trùng giờ.`)
    : makeEval('TC-04', 'pass', 0, `Đạt: không phát hiện dòng trùng hệt Tên + Sản phẩm trên A2 (${a2.length} việc) và không còn dòng B2_CT chờ đối chiếu.`);

  // TC-05: VTVL dùng đúng mã & tên danh mục chung C1
  const c1Err = countByRules(issues, ['R-C1-01', 'R-C1-02', 'R-C1-03', 'R-C1-04', 'R-C1-05', 'R-C1-06', 'R-SYS-01']);
  const tc05 = c1Err > 0 || c1.length === 0
    ? makeEval('TC-05', 'fail', c1Err || 1, c1.length === 0 ? 'Chưa có danh mục VTVL tại Biểu 3. C1_VTVL.' : `Còn ${c1Err} lỗi mã, trạng thái hoặc quỹ giờ chuẩn tại Biểu 3. C1_VTVL.`)
    : makeEval('TC-05', 'pass', 0, `Đạt: ${c1.length} VTVL tại Biểu C1 đều đúng chuẩn mã, trạng thái và loại nhân lực.`);

  // TC-06: Tách riêng VTVL đề xuất bổ sung, điều chỉnh
  const proposedC1 = c1.filter((r) => ['Đề nghị bổ sung', 'Đề nghị sửa đổi', 'Đề nghị bãi bỏ', 'Cần cập nhật'].includes(str(r.trangThai)));
  const tc06 = proposedC1.length > 0
    ? makeEval('TC-06', 'warning', proposedC1.length, `Có ${proposedC1.length} VTVL đề xuất bổ sung/điều chỉnh (${proposedC1.slice(0, 3).map((r) => str(r.maVtvl)).join(', ')}${proposedC1.length > 3 ? '…' : ''}); cần kèm mục giải trình riêng trong Báo cáo thuyết minh.`)
    : makeEval('TC-06', 'pass', 0, 'Đạt: toàn bộ VTVL đều ở trạng thái Tiếp tục sử dụng theo danh mục chung, không phát sinh đề xuất bổ sung/điều chỉnh.');

  // TC-07: Bản mô tả công việc và khung năng lực C2
  const c2Map = new Map(c2.map((r) => [str(r.maVtvl), r]));
  const c1MissingC2 = c1.filter((r) => {
    const code = str(r.maVtvl);
    const row = c2Map.get(code);
    return code && (!row || (!str(row.khungNangLuc) && !str(row.trachNhiem) && !str(row.moTa) && !str(row.yeuCauTrinhDo)));
  }).length;
  const tc07 = c1.length === 0
    ? makeEval('TC-07', 'warning', 1, 'Chưa có danh mục C1 để đối chiếu khung năng lực tại Biểu 7. C2_NangLuc.')
    : c1MissingC2 > 0
      ? makeEval('TC-07', 'warning', c1MissingC2, `Còn ${c1MissingC2}/${c1.length} VTVL chưa có đủ mô tả/khung năng lực tại Biểu 7. C2_NangLuc.`)
      : makeEval('TC-07', 'pass', 0, `Đạt: đủ ${c1.length}/${c1.length} VTVL đã có bản mô tả và khung năng lực tại Biểu 7. C2_NangLuc.`);

  // TC-08: Định mức đúng đối tượng, thời điểm và phạm vi
  const normErr = countByRules(issues, ['R-A1-05', 'R-B1-03', 'R-B1-04', 'R-B1-06', 'R-B1-07', 'R-TT31-40']);
  const tc08 = normErr > 0
    ? makeEval('TC-08', 'fail', normErr, `Phát hiện ${normErr} lỗi về kỳ thống kê, sản lượng/thời gian, căn cứ hết hiệu lực hoặc lệch > 30% chưa giải trình.`)
    : makeEval('TC-08', 'pass', 0, 'Đạt: kỳ 01/10/2025–30/9/2026 đồng bộ, sản lượng & định mức thời gian đầy đủ, không còn văn bản hết hiệu lực.');

  // TC-09: Dữ liệu thiếu ghi trạng thái chưa kiểm chứng
  const b1SrcIssues = countByRules(issues, ['R-B1-05']);
  const unverifiedB1 = b1.filter((r) => /chưa kiểm chứng/i.test(str(r.trangThaiCanCu || r.trangThai || r.canhBao))).length;
  const unverifiedD1 = d1.filter((r) => /chưa kiểm chứng/i.test(str(r.trangThai || r.trangThaiKiemChung))).length;
  const totalUnverified = b1SrcIssues + unverifiedB1 + unverifiedD1;
  const tc09 = totalUnverified > 0
    ? makeEval('TC-09', 'warning', totalUnverified, `Còn ${b1SrcIssues} dòng B1 thiếu nguồn thực tế${unverifiedB1 + unverifiedD1 > 0 ? ` và ${unverifiedB1 + unverifiedD1} dòng ở trạng thái "Chưa kiểm chứng"` : ''}; cần lập danh sách bổ sung theo Mục 8.2.`)
    : makeEval('TC-09', 'pass', 0, 'Đạt: không còn dòng dữ liệu dùng câu gợi ý mẫu hoặc ở trạng thái Chưa kiểm chứng.');

  // TC-10: Lựa chọn đúng phương pháp C3
  const methodErr = countByRules(issues, ['R-C3-02', 'R-C3-03']);
  const tc10 = methodErr > 0 || c3.length === 0
    ? makeEval('TC-10', 'fail', methodErr || 1, c3.length === 0 ? 'Chưa có dữ liệu tính nhu cầu tại Biểu 8. C3_NhuCau.' : `Còn ${methodErr} dòng chọn phương pháp không hợp lệ hoặc giờ ròng âm ở Biểu C3.`)
    : makeEval('TC-10', 'pass', 0, `Đạt: ${c3.length} VTVL tại Biểu C3 đã chọn đúng phương pháp (PP1/PP2/PP3/kết hợp) và giờ ròng hợp lệ.`);

  // TC-11: Không nhầm lẫn người quy đổi, người cần bố trí và biên chế
  const fteErr = countByRules(issues, ['R-C3-05', 'R-D2-02', 'R-D2-03']);
  const tc11 = fteErr > 0
    ? makeEval('TC-11', 'fail', fteErr, `Còn ${fteErr} ô chưa điền Người cần bố trí (C3) hoặc Biên chế giao / Đề nghị điều chỉnh (D2).`)
    : makeEval('TC-11', 'pass', 0, `Đạt: đã tách bạch và điền đầy đủ Người quy đổi (C3), Người cần bố trí (C3) và Biên chế giao/Điều chỉnh (D2).`);

  // TC-12: Kiểm soát nhân lực kiêm nhiệm tránh tính trùng D1
  const d1Err = countByRules(issues, ['R-D1-01', 'R-D1-03']);
  const tc12 = d1Err > 0
    ? makeEval('TC-12', 'fail', d1Err, `Phát hiện ${d1Err} lỗi trùng Mã CBVC hoặc vượt quỹ giờ chuẩn năm trên Biểu 9. D1_NhanLuc.`)
    : d1.length === 0
      ? makeEval('TC-12', 'warning', 1, 'Biểu 9. D1_NhanLuc chưa có dòng nhân sự hiện có (chốt tại 30/9/2026).')
      : makeEval('TC-12', 'pass', 0, `Đạt: ${d1.length} nhân sự tại Biểu D1 không trùng Mã CBVC và tổng giờ phân bổ trong giới hạn quỹ giờ năm.`);

  // TC-13: Tách biệt nguồn lực hiện có và dự báo 5 năm
  const dbErr = countByRules(issues, ['R-DB-01', 'R-DB-02', 'R-DB-03', 'R-DB-04']);
  const tc13 = dbErr > 0
    ? makeEval('TC-13', 'fail', dbErr, `Còn ${dbErr} lỗi năm dự báo, trùng cặp VTVL–Năm hoặc thiếu biến động tại Biểu 10. DU_BAO_5_NAM.`)
    : duBao.length === 0
      ? makeEval('TC-13', 'warning', 1, 'Chưa có dòng dự báo giai đoạn 2027–2031 tại Biểu 10. DU_BAO_5_NAM.')
      : makeEval('TC-13', 'pass', 0, `Đạt: đã tách riêng hiện có (${d1.length} người tại D1) và dự báo 2027–2031 (${duBao.length} dòng tại DU_BAO_5_NAM).`);

  // TC-14: Phương án từng năm có giải trình và căn cứ
  const planErr = countByRules(issues, ['R-C3-04', 'R-D2-04']);
  const duBaoNoNote = duBao.filter((r) => Number(r.bienDong) !== 0 && !str(r.giaiTrinh) && !str(r.ghiChu) && !str(r.canCu)).length;
  const tc14 = planErr > 0
    ? makeEval('TC-14', 'fail', planErr, `Còn ${planErr} dòng thiếu nguồn/giải trình căn cứ tại Biểu C3 hoặc Biểu D2.`)
    : duBaoNoNote > 0
      ? makeEval('TC-14', 'warning', duBaoNoNote, `Biểu C3 & D2 đủ giải trình, nhưng còn ${duBaoNoNote} dòng có biến động ≠ 0 tại DU_BAO_5_NAM chưa ghi lý do/căn cứ.`)
      : makeEval('TC-14', 'pass', 0, `Đạt: đầy đủ giải trình và căn cứ phương án nhân lực tại Biểu C3, D2 (${d2.length} dòng) và dự báo 5 năm.`);

  // TC-15: Đầy đủ minh chứng, người kiểm tra và người xác nhận
  const tc15 = makeEval(
    'TC-15',
    'manual',
    0,
    'Trưởng đơn vị tự rà soát đủ 5 thành phần hồ sơ (Thuyết minh, Bộ 10 biểu, Hồ sơ VTVL, Minh chứng khối lượng, Danh sách nhân sự 30/9/2026) và ký xác nhận trước khi gửi.'
  );

  return [tc01, tc02, tc03, tc04, tc05, tc06, tc07, tc08, tc09, tc10, tc11, tc12, tc13, tc14, tc15];
}

/**
 * Fallback khi kiểm tra từ tệp Excel tải lên (không có live grid normalizedData).
 */
export function evaluatePreSubmitCriteriaFromReport(report: AuditReportResult): PreSubmitCriterionEvaluation[] {
  const issues = report.issues || [];
  const check = (code: string, prefixes: string[], okText: string, failLabel: string) => {
    const n = countByRules(issues, prefixes);
    return n > 0 ? makeEval(code, 'fail', n, `Phát hiện ${n} ${failLabel} (xem chi tiết tại Tab 1).`) : makeEval(code, 'pass', 0, okText);
  };
  return [
    check('TC-01', ['R-A1-01', 'R-A1-02', 'R-A1-03', 'R-A1-04', 'R-A1-06', 'R-SYS-02'], 'Đạt: không phát hiện lỗi danh mục nhiệm vụ A1.', 'lỗi nhiệm vụ tại Biểu A1'),
    makeEval('TC-02', 'manual', 0, 'Cần đơn vị rà soát giải trình cho các nhiệm vụ mới tiếp nhận/chuyển giao/ngừng thực hiện.'),
    check('TC-03', ['R-A2-01', 'R-A2-02', 'R-A2-03', 'R-A2-04', 'R-A2-05', 'R-B1-01', 'R-B1-02'], 'Đạt: mã liên kết giữa A1–A2–B1–C1 thống nhất.', 'lỗi liên kết mã công việc/VTVL'),
    makeEval('TC-04', 'manual', 0, 'Cần đơn vị rà soát tránh tính trùng sản phẩm/thời gian lao động giữa các công việc.'),
    check('TC-05', ['R-C1-', 'R-SYS-01'], 'Đạt: danh mục VTVL tại C1 đúng chuẩn.', 'lỗi mã/trạng thái VTVL tại Biểu C1'),
    makeEval('TC-06', 'manual', 0, 'Cần đơn vị đối chiếu các VTVL đề xuất bổ sung/điều chỉnh đã tách riêng trong thuyết minh.'),
    check('TC-07', ['R-ND232-BAC'], 'Đạt: khung năng lực C2 đã ghi rõ bậc nghề nghiệp.', 'dòng C2 chưa ghi rõ bậc nghề nghiệp'),
    check('TC-08', ['R-A1-05', 'R-B1-SL', 'R-B1-TG', 'R-B1-03', 'R-B1-04', 'R-B1-06', 'R-B1-07', 'R-B1-LECH', 'R-TT31-40'], 'Đạt: định mức, kỳ thống kê và căn cứ pháp lý hợp lệ.', 'lỗi định mức/sản lượng/căn cứ pháp lý'),
    check('TC-09', ['R-B1-NGUON', 'R-B1-05'], 'Đạt: không còn dòng thiếu nguồn hoặc dùng câu gợi ý mẫu.', 'dòng B1 thiếu nguồn kiểm chứng'),
    check('TC-10', ['R-C3-02', 'R-C3-03'], 'Đạt: phương pháp tính nhu cầu C3 hợp lệ.', 'lỗi phương pháp hoặc giờ ròng âm ở C3'),
    check('TC-11', ['R-C3-05', 'R-D2-02', 'R-D2-03'], 'Đạt: đã điền đủ người cần bố trí và biên chế.', 'lỗi thiếu người cần bố trí/biên chế'),
    check('TC-12', ['R-D1-'], 'Đạt: không trùng Mã CBVC và không vượt quỹ giờ năm.', 'lỗi trùng CBVC hoặc vượt quỹ giờ ở D1'),
    check('TC-13', ['R-DB-'], 'Đạt: nguồn lực hiện có và dự báo 5 năm hợp lệ.', 'lỗi dự báo 5 năm tại DU_BAO_5_NAM'),
    check('TC-14', ['R-C3-04', 'R-D2-04'], 'Đạt: có đủ giải trình căn cứ tại C3 & D2.', 'dòng thiếu giải trình phương án ở C3/D2'),
    makeEval('TC-15', 'manual', 0, 'Trưởng đơn vị tự xác nhận đủ 5 thành phần hồ sơ, người kiểm tra và người xác nhận trước khi gửi.')
  ];
}
