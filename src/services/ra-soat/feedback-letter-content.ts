import { ExcelSheetKey, GenericGridRow } from '@/components/excel-grid/excel-grid-types';
import { recalculateGridFormulas } from '@/components/excel-grid/excel-grid-formulas';
import { PRE_SUBMIT_VERBATIM_CRITERIA, PreSubmitEvalStatus } from '@/configs/hcmute-audit-criteria';
import { evaluatePreSubmitCriteriaFromWorkbook } from '@/services/ra-soat/evaluate-pre-submit-criteria';
import { normalizeWorkNameForDuplicate } from '@/services/tickets/ticket-duplicate-helpers';
import { validateWorkbookData } from '@/services/validation/vtvl-data-quality-checker';
import { buildProductCatalogIndex } from '@/services/products/product-catalog-matcher';
import type { ProductCatalogItem } from '@/services/products/product-catalog-clustering';
import { AuditIssue, AuditSheetCode } from '@/types/vtvl';

export interface FeedbackLetterCriteriaRow {
  stt: number;
  code: string;
  textVerbatim: string;
  status: PreSubmitEvalStatus;
  statusLabel: string;
  remark: string;
  locations: string[];
  suggestions: string[];
}

export interface FeedbackLetterDocument {
  unitCode: string;
  unitNameVi: string;
  revision: number;
  docNumber: string;
  dateLine: string;
  deadlineText: string;
  signerName: string;
  recipientTitle: string;
  recipientShort: string;
  openingParagraph: string;
  overviewSections: Array<{ lead: string; body: string }>;
  criteriaRows: FeedbackLetterCriteriaRow[];
  closingParagraph: string;
  stats: {
    a1Count: number;
    a2Count: number;
    b1Count: number;
    c1Count: number;
    d1Count: number;
    duBaoCount: number;
    criteriaPassCount: number;
    actionableCriteriaCount: number;
    fixCount: number;
    evidenceCount: number;
    reviewCount: number;
  };
}

export interface BuildFeedbackLetterInput {
  unitCode: string;
  unitNameVi: string;
  revision?: number;
  workbookData: Record<string, GenericGridRow[]>;
  docNumber?: string;
  deadlineText?: string;
  signerName?: string;
  onlyUnresolved?: boolean;
  productCatalog?: ProductCatalogItem[];
}

const str = (v: unknown) => String(v ?? '').trim();

export function resolveUnitLeaderSalutation(unitNameVi: string): { full: string; short: string } {
  const n = unitNameVi.trim();
  if (/^Khoa\b/i.test(n)) return { full: `Trưởng ${n}`, short: 'Trưởng khoa' };
  if (/^Phòng\b/i.test(n)) return { full: `Trưởng ${n}`, short: 'Trưởng phòng' };
  if (/^Viện\b/i.test(n)) return { full: `Viện trưởng ${n}`, short: 'Viện trưởng' };
  if (/^Trung tâm\b/i.test(n)) return { full: `Giám đốc ${n}`, short: 'Giám đốc trung tâm' };
  if (/^Phân hiệu\b/i.test(n)) return { full: `Giám đốc ${n}`, short: 'Giám đốc phân hiệu' };
  if (/^Ban\b/i.test(n)) return { full: `Trưởng ${n}`, short: 'Trưởng ban' };
  return { full: `Trưởng ${n}`, short: 'Trưởng đơn vị' };
}

function statusToLabel(status: PreSubmitEvalStatus, count: number): string {
  if (status === 'pass') return 'Đạt';
  if (status === 'fail') return `Chưa đạt (${count})`;
  if (status === 'warning') return `Cần rà soát (${count})`;
  return 'Tự xác nhận';
}

function mapSheetCode(key: ExcelSheetKey): AuditSheetCode {
  if (key === 'DU_BAO') return 'DU_BAO';
  if (key === 'DM_SP') return 'DM';
  if (key === 'B2_CT') return 'B2_CT';
  return key as AuditSheetCode;
}

function mapRuleToCriterionCode(ruleId: string): string {
  if (ruleId === 'R-A1-05' || ruleId === 'R-TT31-40' || ['R-B1-03', 'R-B1-04', 'R-B1-06', 'R-B1-07'].includes(ruleId)) return 'TC-08';
  if (ruleId.startsWith('R-A1-') || ruleId === 'R-SYS-02') return 'TC-01';
  if (ruleId.startsWith('R-A2-') || ruleId === 'R-B1-01' || ruleId === 'R-B1-02') return 'TC-03';
  if (ruleId === 'R-B1-05') return 'TC-09';
  if (ruleId.startsWith('R-C1-') || ruleId === 'R-SYS-01' || ruleId === 'R-TT31-TG') return 'TC-05';
  if (ruleId === 'R-C3-01') return 'TC-03';
  if (ruleId === 'R-C3-02' || ruleId === 'R-C3-03') return 'TC-10';
  if (ruleId === 'R-C3-04' || ruleId === 'R-D2-04') return 'TC-14';
  if (ruleId === 'R-C3-05' || ruleId === 'R-D2-02' || ruleId === 'R-D2-03') return 'TC-11';
  if (ruleId === 'R-D1-02') return 'TC-03';
  if (ruleId.startsWith('R-D1-')) return 'TC-12';
  if (ruleId.startsWith('R-DB-')) return 'TC-13';
  return 'TC-08';
}

export function buildFeedbackLetterContent(input: BuildFeedbackLetterInput): FeedbackLetterDocument {
  const uc = input.unitCode.toUpperCase();
  const rev = input.revision || 1;
  const normalized = recalculateGridFormulas(input.workbookData as Record<ExcelSheetKey, GenericGridRow[]>, uc, input.unitNameVi);
  const validation = validateWorkbookData(normalized, uc, input.unitNameVi, {
    productIndex: input.productCatalog?.length ? buildProductCatalogIndex(input.productCatalog) : null
  });

  const issues: AuditIssue[] = validation.issues.map((it) => ({
    id: it.id,
    ruleId: it.ruleId,
    fileName: `BangTinh_Live_${uc}_v${rev}.xlsx`,
    unitCode: uc,
    sheet: mapSheetCode(it.sheetKey),
    cellRef: it.cellRef,
    rowId: it.rowId,
    field: it.field,
    severity: it.severity,
    title: it.title,
    currentValue: it.currentValue,
    suggestion: it.suggestion
  }));

  const evals = evaluatePreSubmitCriteriaFromWorkbook(normalized, issues);
  const evalMap = new Map(evals.map((e) => [e.code, e]));

  const a1 = normalized.A1 || [];
  const a2 = normalized.A2 || [];
  const b1 = normalized.B1 || [];
  const c1 = normalized.C1 || [];
  const c2 = normalized.C2 || [];
  const d1 = normalized.D1 || [];
  const duBao = normalized.DU_BAO || [];

  // Gom vị trí & đề xuất sửa theo từng tiêu chí TC-01..TC-15
  const locByTc = new Map<string, string[]>();
  const sugByTc = new Map<string, string[]>();
  const addDetail = (tcCode: string, loc: string, sug: string) => {
    const locs = locByTc.get(tcCode) || [];
    if (loc && !locs.includes(loc)) locs.push(loc);
    locByTc.set(tcCode, locs);
    const sugs = sugByTc.get(tcCode) || [];
    if (sug && !sugs.includes(sug)) sugs.push(sug);
    sugByTc.set(tcCode, sugs);
  };

  const groupedIssues = new Map<string, AuditIssue[]>();
  for (const iss of issues) {
    const key = `${iss.sheet}::${iss.ruleId}`;
    const arr = groupedIssues.get(key);
    if (arr) arr.push(iss);
    else groupedIssues.set(key, [iss]);
  }
  for (const list of groupedIssues.values()) {
    const first = list[0];
    const tcCode = mapRuleToCriterionCode(first.ruleId);
    const refs = list.slice(0, 3).map((x) => x.cellRef).join(', ');
    const loc = list.length > 3 ? `${refs} … (${list.length} dòng)` : refs;
    addDetail(tcCode, loc, first.suggestion);
  }

  // Bổ sung chi tiết nghiệp vụ đặc thù vào đúng tiêu chí tương ứng
  const a2VtvlSet = new Set(a2.map((r) => str(r.maVtvl)).filter(Boolean));
  const c1Unused = c1.filter((r) => str(r.maVtvl) && !a2VtvlSet.has(str(r.maVtvl)));
  if (c1Unused.length > 0) {
    addDetail(
      'TC-05',
      `3. C1_VTVL (${c1Unused.slice(0, 4).map((r) => str(r.maVtvl)).join(', ')}${c1Unused.length > 4 ? '…' : ''})`,
      `${c1Unused.length} VTVL đã khai tại C1 chưa có công việc A2 liên kết — bổ sung công việc tương ứng hoặc giải trình trạng thái sử dụng.`
    );
  }

  const dupA2Map = new Map<string, string[]>();
  for (const r of a2) {
    const k = `${normalizeWorkNameForDuplicate(str(r.tenCongViec))}||${normalizeWorkNameForDuplicate(str(r.sanPham))}`;
    if (k === '||') continue;
    const code = str(r.maCongViec) || str(r.tenCongViec).slice(0, 28);
    const arr = dupA2Map.get(k);
    if (arr) arr.push(code);
    else dupA2Map.set(k, [code]);
  }
  const dupGroups = Array.from(dupA2Map.values()).filter((g) => g.length >= 2);
  if (dupGroups.length > 0) {
    const sample = dupGroups.slice(0, 3).map((g) => g.slice(0, 3).join(', ')).join('; ');
    addDetail(
      'TC-04',
      `2. A2_CongViec (${sample}${dupGroups.length > 3 ? '…' : ''})`,
      'Rà soát bằng bộ lọc trùng trên trang Quản lý phiếu đơn vị; phân định rõ đối tượng/công đoạn hoặc hủy duyệt bản dư.'
    );
  }

  const c2Map = new Map(c2.map((r) => [str(r.maVtvl), r]));
  const c1NoC2 = c1.filter((r) => {
    const code = str(r.maVtvl);
    const row = c2Map.get(code);
    return code && (!row || (!str(row.khungNangLuc) && !str(row.trachNhiem) && !str(row.moTa) && !str(row.yeuCauTrinhDo)));
  });
  if (c1NoC2.length > 0) {
    addDetail(
      'TC-07',
      `7. C2_NangLuc (${c1NoC2.slice(0, 4).map((r) => str(r.maVtvl)).join(', ')}${c1NoC2.length > 4 ? '…' : ''})`,
      'Bổ sung mô tả trách nhiệm, yêu cầu trình độ và bậc nghề nghiệp (Bậc 1–5 theo NĐ 232/2026/NĐ-CP) cho đủ các VTVL tại C1.'
    );
  }

  const duBaoNoNote = duBao.filter((r) => Number(r.bienDong) !== 0 && !str(r.giaiTrinh) && !str(r.ghiChu) && !str(r.canCu));
  if (duBaoNoNote.length > 0) {
    addDetail(
      'TC-14',
      `10. DU_BAO_5_NAM (${duBaoNoNote.length} dòng biến động ≠ 0)`,
      'Bổ sung căn cứ tăng/giảm nhân lực theo quy mô đào tạo, đề án mở ngành hoặc lộ trình chuyển đổi số từng năm.'
    );
  }

  const allCriteriaRows: FeedbackLetterCriteriaRow[] = PRE_SUBMIT_VERBATIM_CRITERIA.map((c) => {
    const ev = evalMap.get(c.code);
    const st: PreSubmitEvalStatus = ev?.status || 'manual';
    return {
      stt: c.stt,
      code: c.code,
      textVerbatim: c.textVerbatim,
      status: st,
      statusLabel: statusToLabel(st, ev?.issueCount || 0),
      remark: ev?.remark || 'Đang chờ dữ liệu đối chiếu.',
      locations: locByTc.get(c.code) || [],
      suggestions: sugByTc.get(c.code) || []
    };
  });

  const criteriaPassCount = allCriteriaRows.filter((c) => c.status === 'pass').length;
  const actionableCriteriaCount = allCriteriaRows.filter((c) => c.status !== 'pass').length;
  const criteriaRows = input.onlyUnresolved
    ? allCriteriaRows.filter((c) => c.status !== 'pass')
    : allCriteriaRows;

  const { fixCount, evidenceCount, reviewCount } = validation.summary;
  const { full: recipientTitle, short: recipientShort } = resolveUnitLeaderSalutation(input.unitNameVi);
  const tc = (code: string) => evalMap.get(code)?.remark || '';

  const overviewSections = [
    {
      lead: '1. Nhận xét chung về toàn bộ biểu. ',
      body: `Phần kê khai của ${input.unitNameVi} (phiên bản v${rev}) gồm ${a1.length} nhiệm vụ (Biểu A1), ${a2.length} dòng công việc (Biểu A2), ${b1.length} dòng khối lượng (Biểu B1), ${c1.length} vị trí việc làm (Biểu C1), ${d1.length} nhân sự hiện có (Biểu D1) và ${duBao.length} dòng dự báo 5 năm (DU_BAO_5_NAM). Kết quả đối chiếu 15 tiêu chí đạt ${criteriaPassCount}/15 tiêu chí; phát hiện ${fixCount} mục phải sửa, ${evidenceCount} mục cần bổ sung căn cứ và ${reviewCount} mục nên xem lại.`
    },
    { lead: '2. Biểu A1 – Nhiệm vụ. ', body: `${tc('TC-01')} ${tc('TC-02')}` },
    { lead: '3. Biểu A2 – Công việc, sản phẩm. ', body: `${tc('TC-03')} ${tc('TC-04')}` },
    { lead: '4. Biểu B1 – Khối lượng, thời gian và Biểu B2. ', body: `${tc('TC-08')} ${tc('TC-09')}` },
    { lead: '5. Biểu C1, C2, C3, D1, D2 và Dự báo 5 năm. ', body: `${tc('TC-05')} ${tc('TC-06')} ${tc('TC-07')} ${tc('TC-10')} ${tc('TC-11')} ${tc('TC-12')} ${tc('TC-13')} ${tc('TC-14')}` }
  ];

  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = now.getFullYear();

  return {
    unitCode: uc,
    unitNameVi: input.unitNameVi,
    revision: rev,
    docNumber: input.docNumber?.trim() || '…/ĐHCNKT-TCNS',
    dateLine: `TP. Hồ Chí Minh, ngày ${dd} tháng ${mm} năm ${yyyy}`,
    deadlineText: input.deadlineText?.trim() || '…/…/2026',
    signerName: input.signerName?.trim() || '[Họ và tên người ký]',
    recipientTitle,
    recipientShort,
    openingParagraph: `Trên cơ sở kết quả rà soát các biểu kê khai vị trí việc làm kỳ 01/10/2025 đến 30/9/2026 trên hệ thống HCM-UTE VTVL 360 và đối chiếu Quyết định số 2266/QĐ-ĐHCNKT ngày 23/6/2026 của Hiệu trưởng Trường Đại học Công nghệ Kỹ thuật TP. Hồ Chí Minh, Trường đề nghị ${recipientShort} tổ chức rà soát, chỉnh sửa và xác nhận lại các nội dung sau.`,
    overviewSections,
    criteriaRows,
    closingParagraph: `Đề nghị ${recipientShort} phân công đầu mối, kiểm tra và xác nhận nội dung chỉnh sửa trực tiếp trên hệ thống HCM-UTE VTVL 360 (kekhaivtvl.hcmute.edu.vn). Cập nhật đầy đủ giải trình theo từng mục tại Mục II và minh chứng hoặc địa chỉ truy xuất minh chứng về Phòng Tổ chức – Nhân sự chậm nhất ngày ${input.deadlineText?.trim() || '… tháng … năm 2026'} để kiểm tra, tổng hợp.`,
    stats: {
      a1Count: a1.length,
      a2Count: a2.length,
      b1Count: b1.length,
      c1Count: c1.length,
      d1Count: d1.length,
      duBaoCount: duBao.length,
      criteriaPassCount,
      actionableCriteriaCount,
      fixCount,
      evidenceCount,
      reviewCount
    }
  };
}
