import { computeWorkNameSimilarityPct, normalizeWorkNameForDuplicate } from '@/services/tickets/ticket-duplicate-helpers';

export type ProductGroupRoman = 'I' | 'II' | 'III' | 'IV' | 'V' | 'VI';

export const PRODUCT_GROUP_LABELS: Record<ProductGroupRoman, string> = {
  I: 'Nhóm I — Văn bản chỉ đạo, quản lý, quy chế, đề án, kế hoạch',
  II: 'Nhóm II — Báo cáo, thẩm định, kiểm tra, đánh giá chất lượng',
  III: 'Nhóm III — Đào tạo, giảng dạy, hướng dẫn và học liệu',
  IV: 'Nhóm IV — Nghiên cứu khoa học, chuyển giao công nghệ, hợp tác',
  V: 'Nhóm V — Thủ tục hành chính, phục vụ người học và viên chức',
  VI: 'Nhóm VI — Vận hành kỹ thuật, hạ tầng số và hỗ trợ phục vụ'
};

export interface ProductCatalogItem {
  code: string;
  name: string;
  dvt: string;
  groupRoman: ProductGroupRoman;
  variants: string[];
  usageCount: number;
  unitCodes: string[];
  isActive: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface ProductUsageEntry {
  unitCode: string;
  name: string;
  dvt?: string;
}

export interface ProductVariantStat {
  name: string;
  count: number;
  unitCodes: string[];
}

export interface ProductClusterProposal extends ProductCatalogItem {
  members: ProductVariantStat[];
}

const GROUP_RULES: Array<{ roman: ProductGroupRoman; re: RegExp }> = [
  { roman: 'III', re: /(lớp|học phần|giảng|bài giảng|giáo trình|đề cương|đề thi|ngân hàng câu hỏi|đồ án|luận văn|luận án|khóa luận|khoá luận|học liệu|chương trình đào tạo|thời khóa biểu|điểm|thực tập|tốt nghiệp|cố vấn học tập|tuyển sinh)/ },
  { roman: 'IV', re: /(đề tài|bài báo|công bố|hội thảo|hội nghị khoa học|nghiên cứu|chuyển giao|hợp tác|quốc tế|sáng chế|sở hữu trí tuệ|tạp chí)/ },
  { roman: 'VI', re: /(thiết bị|bảo trì|bảo dưỡng|máy chủ|hệ thống|phòng thí nghiệm|phòng máy|xưởng|sửa chữa|vận hành|mạng|website|cổng thông tin|cơ sở vật chất|vệ sinh|an ninh|phần mềm)/ },
  { roman: 'II', re: /(báo cáo|biên bản kiểm tra|thẩm định|đánh giá|kiểm định|khảo sát|thống kê|kiểm tra|giám sát)/ },
  { roman: 'I', re: /(quyết định|quy chế|quy định|quy trình|kế hoạch|đề án|chiến lược|nghị quyết|tờ trình|hướng dẫn)/ }
];

const DVT_RULES: Array<[RegExp, string]> = [
  [/^báo cáo/, 'Báo cáo'], [/^hồ sơ/, 'Bộ hồ sơ'], [/^kế hoạch/, 'Kế hoạch'], [/^quyết định/, 'Quyết định'],
  [/^biên bản/, 'Biên bản'], [/^danh sách/, 'Danh sách'], [/^(công văn|văn bản)/, 'Văn bản'], [/^tờ trình/, 'Tờ trình'],
  [/^đề tài/, 'Đề tài'], [/^bài báo/, 'Bài báo'], [/^(lớp|học phần)/, 'Lớp học phần'], [/^đề thi/, 'Đề thi'],
  [/^hợp đồng/, 'Hợp đồng'], [/^(bảng|biểu)/, 'Bảng biểu'], [/^(giáo trình|tài liệu|bài giảng)/, 'Tài liệu']
];

export function classifyProductGroup(name: string): ProductGroupRoman {
  const n = normalizeWorkNameForDuplicate(name);
  for (const rule of GROUP_RULES) if (rule.re.test(n)) return rule.roman;
  return 'V';
}

export function inferProductDvt(name: string): string {
  const n = normalizeWorkNameForDuplicate(name);
  for (const [re, dvt] of DVT_RULES) if (re.test(n)) return dvt;
  return 'Sản phẩm';
}

const GENERIC_DVT = /^(sản phẩm(\s*\/\s*hồ sơ)?|hồ sơ\s*\/\s*báo cáo|dự thảo|khác)$/i;

/** Làm sạch tên chuẩn: bỏ khoảng trắng thừa, dấu câu cuối câu và viết hoa chữ cái đầu (Sentence case). */
export function cleanCanonicalProductName(raw: string): string {
  const s = String(raw || '').replace(/\s+/g, ' ').replace(/[\s.;,:]+$/g, '').trim();
  return s ? s.charAt(0).toLocaleUpperCase('vi') + s.slice(1) : s;
}

function resolveDvt(name: string, dvts: Map<string, number>): string {
  const inferred = inferProductDvt(name);
  if (inferred !== 'Sản phẩm') return inferred;
  const specific = new Map(Array.from(dvts.entries()).filter(([k]) => !GENERIC_DVT.test(k.trim())));
  return pickMostFrequent(specific) || inferred;
}

function pickMostFrequent(freq: Map<string, number>): string {
  let best = '';
  let bestCount = -1;
  for (const [value, count] of freq.entries()) {
    if (!value) continue;
    if (count > bestCount || (count === bestCount && value.length < best.length)) {
      best = value;
      bestCount = count;
    }
  }
  return best;
}

interface DistinctProduct {
  norm: string;
  tokens: string[];
  count: number;
  units: Set<string>;
  originals: Map<string, number>;
  dvts: Map<string, number>;
}

/**
 * 2.1 — Gom nhóm các sản phẩm đầu ra đang dùng trên toàn Trường thành danh mục đề xuất.
 * Thuật toán: chuẩn hóa chuỗi → gộp trùng hệt → chia khối theo từ đầu tiên → gom tương đồng (≥ ngưỡng) theo Dice từ & cụm 2 từ.
 */
export function clusterProductUsages(entries: ProductUsageEntry[], threshold = 80, actorEmail = 'system@hcmute.edu.vn'): ProductClusterProposal[] {
  const distinct = new Map<string, DistinctProduct>();
  for (const e of entries) {
    const original = String(e.name || '').replace(/\s+/g, ' ').trim();
    const norm = normalizeWorkNameForDuplicate(original);
    if (!norm) continue;
    let d = distinct.get(norm);
    if (!d) {
      d = { norm, tokens: norm.split(' '), count: 0, units: new Set(), originals: new Map(), dvts: new Map() };
      distinct.set(norm, d);
    }
    d.count += 1;
    if (e.unitCode) d.units.add(e.unitCode.toUpperCase());
    d.originals.set(original, (d.originals.get(original) || 0) + 1);
    const dvt = String(e.dvt || '').trim();
    if (dvt) d.dvts.set(dvt, (d.dvts.get(dvt) || 0) + 1);
  }

  const blocks = new Map<string, DistinctProduct[]>();
  for (const d of distinct.values()) {
    const key = d.tokens[0] || '';
    const arr = blocks.get(key);
    if (arr) arr.push(d);
    else blocks.set(key, [d]);
  }

  const clusters: DistinctProduct[][] = [];
  for (const list of blocks.values()) {
    list.sort((a, b) => b.count - a.count || a.norm.length - b.norm.length);
    const local: DistinctProduct[][] = [];
    for (const d of list) {
      const target = local.find((c) => computeWorkNameSimilarityPct(c[0].norm, d.norm, c[0].tokens, d.tokens) >= threshold);
      if (target) target.push(d);
      else local.push([d]);
    }
    clusters.push(...local);
  }

  const now = new Date().toISOString();
  const proposals: ProductClusterProposal[] = clusters.map((c) => {
    const originals = new Map<string, number>();
    const dvts = new Map<string, number>();
    const units = new Set<string>();
    let usageCount = 0;
    const members: ProductVariantStat[] = [];
    for (const d of c) {
      usageCount += d.count;
      d.units.forEach((u) => units.add(u));
      d.originals.forEach((n, k) => originals.set(k, (originals.get(k) || 0) + n));
      d.dvts.forEach((n, k) => dvts.set(k, (dvts.get(k) || 0) + n));
      members.push({ name: pickMostFrequent(d.originals), count: d.count, unitCodes: Array.from(d.units).sort() });
    }
    const name = cleanCanonicalProductName(pickMostFrequent(originals));
    return {
      code: '',
      name,
      dvt: resolveDvt(name, dvts),
      groupRoman: classifyProductGroup(name),
      variants: Array.from(originals.keys()).filter((v) => v !== name),
      usageCount,
      unitCodes: Array.from(units).sort(),
      isActive: true,
      updatedAt: now,
      updatedBy: actorEmail,
      members: members.sort((a, b) => b.count - a.count)
    };
  });

  // Đánh mã SP.<Nhóm>.<STT> theo mức độ sử dụng giảm dần trong từng nhóm
  const counters: Record<string, number> = {};
  return proposals
    .sort((a, b) => a.groupRoman.localeCompare(b.groupRoman) || b.usageCount - a.usageCount || a.name.localeCompare(b.name, 'vi'))
    .map((p) => {
      counters[p.groupRoman] = (counters[p.groupRoman] || 0) + 1;
      return { ...p, code: `SP.${p.groupRoman}.${String(counters[p.groupRoman]).padStart(3, '0')}` };
    });
}
