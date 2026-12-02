import { StaffWorkTicket } from '@/types/staff-ticket';

export type DuplicateSimilarityThreshold = 100 | 85 | 75 | 65;

export interface TicketDuplicateMeta {
  groupKey: string;
  groupIndex: number;
  count: number;
  similarityPct: number;
  isExact: boolean;
  sameOwner: boolean;
  sameVtvl: boolean;
}

export interface TicketDuplicateIndex {
  threshold: DuplicateSimilarityThreshold;
  duplicateGroupCount: number;
  duplicateTicketCount: number;
  exactTicketCount: number;
  similarTicketCount: number;
  byTicketId: Map<string, TicketDuplicateMeta>;
}

/**
 * Chuẩn hóa chuỗi tiếng Việt để so khớp trùng & tương đồng:
 * - Unicode NFC, chữ thường, gom khoảng trắng
 * - Loại bỏ ký tự dấu câu thừa để so khớp từ tiếng Việt chính xác
 */
export function normalizeWorkNameForDuplicate(name: string | undefined): string {
  return String(name ?? '')
    .normalize('NFC')
    .toLowerCase()
    .replace(/[.,;:!?–—\-()[\]/"'“”‘’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizeWords(norm: string): string[] {
  return norm ? norm.split(' ').filter(Boolean) : [];
}

function diceSimilarity(tokensA: string[], tokensB: string[]): number {
  if (!tokensA.length || !tokensB.length) return 0;
  const freqA = new Map<string, number>();
  for (const w of tokensA) freqA.set(w, (freqA.get(w) || 0) + 1);
  let overlap = 0;
  for (const w of tokensB) {
    const c = freqA.get(w) || 0;
    if (c > 0) {
      overlap += 1;
      freqA.set(w, c - 1);
    }
  }
  return (2 * overlap) / (tokensA.length + tokensB.length);
}

/**
 * Tính % trùng / tương đồng giữa 2 chuỗi văn bản (0..100).
 * - Trả về 100 chỉ khi chuỗi đã chuẩn hóa trùng hệt nhau.
 * - Các cặp khác kết hợp Dice theo từ (75%) + Dice theo cụm 2 từ (25%), tối đa 99%.
 */
export function computeWorkNameSimilarityPct(normA: string, normB: string, tokensA?: string[], tokensB?: string[]): number {
  if (!normA || !normB) return 0;
  if (normA === normB) return 100;
  const a = tokensA || tokenizeWords(normA);
  const b = tokensB || tokenizeWords(normB);
  const minLen = Math.min(a.length, b.length);
  const maxLen = Math.max(a.length, b.length);
  if (minLen === 0) return 0;
  const wordScore = diceSimilarity(a, b);
  if (minLen < 2 || maxLen < 2) return Math.min(99, Math.round(wordScore * 100));
  const biA = a.slice(0, -1).map((w, i) => `${w}_${a[i + 1]}`);
  const biB = b.slice(0, -1).map((w, i) => `${w}_${b[i + 1]}`);
  const biScore = diceSimilarity(biA, biB);
  return Math.min(99, Math.round((wordScore * 0.75 + biScore * 0.25) * 100));
}

/**
 * Tính % tương đồng tổng hợp của 2 phiếu dựa trên:
 * - Tên công việc cụ thể (70% trọng số)
 * - Sản phẩm đầu ra (30% trọng số — chỉ áp dụng khi cả 2 phiếu đều có sản phẩm đầu ra;
 *   nếu 1 trong 2 phiếu để trống sản phẩm thì tính theo Tên công việc).
 */
export function computeTicketPairSimilarityPct(
  a: { normName: string; nameTokens: string[]; normProduct: string; productTokens: string[] },
  b: { normName: string; nameTokens: string[]; normProduct: string; productTokens: string[] }
): number {
  const namePct = computeWorkNameSimilarityPct(a.normName, b.normName, a.nameTokens, b.nameTokens);
  if (!a.normProduct || !b.normProduct) return namePct;
  const productPct = computeWorkNameSimilarityPct(a.normProduct, b.normProduct, a.productTokens, b.productTokens);
  if (namePct === 100 && productPct === 100) return 100;
  return Math.min(99, Math.round(namePct * 0.7 + productPct * 0.3));
}

/**
 * Lập chỉ mục các nhóm phiếu trùng (100%) và tương đồng (>= threshold%) trong cùng đơn vị,
 * xét kết hợp Tên công việc (70%) + Sản phẩm đầu ra (30%).
 */
export function buildTicketDuplicateIndex(
  tickets: StaffWorkTicket[],
  threshold: DuplicateSimilarityThreshold = 75
): TicketDuplicateIndex {
  interface IndexedEntry {
    ticket: StaffWorkTicket;
    normName: string;
    nameTokens: string[];
    normProduct: string;
    productTokens: string[];
  }
  const byUnit = new Map<string, IndexedEntry[]>();
  for (const t of tickets) {
    const normName = normalizeWorkNameForDuplicate(t.tenCongViec);
    if (!normName) continue;
    const normProduct = normalizeWorkNameForDuplicate(t.sanPham);
    const unitKey = String(t.unitCode || '').trim().toUpperCase();
    const list = byUnit.get(unitKey);
    const entry: IndexedEntry = {
      ticket: t,
      normName,
      nameTokens: tokenizeWords(normName),
      normProduct,
      productTokens: tokenizeWords(normProduct)
    };
    if (list) list.push(entry);
    else byUnit.set(unitKey, [entry]);
  }

  interface RawCluster {
    unitKey: string;
    items: Array<{ ticket: StaffWorkTicket; bestPct: number }>;
    maxPct: number;
  }
  const clusters: RawCluster[] = [];

  for (const [unitKey, entries] of byUnit.entries()) {
    const n = entries.length;
    if (n < 2) continue;
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
    const union = (a: number, b: number) => {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent[rb] = ra;
    };
    const bestPct = new Array<number>(n).fill(0);

    if (threshold === 100) {
      const exactMap = new Map<string, number[]>();
      entries.forEach((e, idx) => {
        const key = `${e.normName}||${e.normProduct}`;
        const arr = exactMap.get(key);
        if (arr) arr.push(idx);
        else exactMap.set(key, [idx]);
      });
      for (const idxs of exactMap.values()) {
        if (idxs.length < 2) continue;
        for (let k = 1; k < idxs.length; k++) union(idxs[0], idxs[k]);
        for (const i of idxs) bestPct[i] = 100;
      }
    } else {
      // Lọc nhanh theo cận trên: ngay cả khi sản phẩm trùng 100% (đóng góp tối đa 30 điểm),
      // Tên công việc vẫn phải đạt tối thiểu (threshold - 30) / 0.7 điểm.
      const minNamePctNeeded = Math.max(0, (threshold - 30) / 0.7);
      const minLenRatio = minNamePctNeeded > 0 ? (minNamePctNeeded / (200 - minNamePctNeeded)) * 0.85 : 0;
      for (let i = 0; i < n; i++) {
        const ei = entries[i];
        for (let j = i + 1; j < n; j++) {
          const ej = entries[j];
          const minL = Math.min(ei.nameTokens.length, ej.nameTokens.length);
          const maxL = Math.max(ei.nameTokens.length, ej.nameTokens.length);
          if (maxL === 0 || minL / maxL < minLenRatio) continue;
          const pct = computeTicketPairSimilarityPct(ei, ej);
          if (pct >= threshold) {
            union(i, j);
            if (pct > bestPct[i]) bestPct[i] = pct;
            if (pct > bestPct[j]) bestPct[j] = pct;
          }
        }
      }
    }

    const grouped = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      if (bestPct[i] < threshold) continue;
      const root = find(i);
      const arr = grouped.get(root);
      if (arr) arr.push(i);
      else grouped.set(root, [i]);
    }

    for (const idxs of grouped.values()) {
      if (idxs.length < 2) continue;
      let maxPct = 0;
      const items = idxs.map((i) => {
        if (bestPct[i] > maxPct) maxPct = bestPct[i];
        return { ticket: entries[i].ticket, bestPct: bestPct[i] };
      });
      clusters.push({ unitKey, items, maxPct });
    }
  }

  clusters.sort((a, b) => b.maxPct - a.maxPct || b.items.length - a.items.length || a.unitKey.localeCompare(b.unitKey));

  const byTicketId = new Map<string, TicketDuplicateMeta>();
  let groupIndex = 0;
  let duplicateTicketCount = 0;
  let exactTicketCount = 0;
  let similarTicketCount = 0;

  for (const cluster of clusters) {
    groupIndex += 1;
    duplicateTicketCount += cluster.items.length;
    const owners = new Set(cluster.items.map((x) => String(x.ticket.ownerEmail || '').trim().toLowerCase()));
    const vtvls = new Set(cluster.items.map((x) => String(x.ticket.maVtvl || '').trim().toUpperCase()));
    for (const item of cluster.items) {
      const isExact = item.bestPct === 100;
      if (isExact) exactTicketCount += 1;
      else similarTicketCount += 1;
      byTicketId.set(item.ticket.id, {
        groupKey: `${cluster.unitKey}#${groupIndex}`,
        groupIndex,
        count: cluster.items.length,
        similarityPct: item.bestPct,
        isExact,
        sameOwner: owners.size === 1,
        sameVtvl: vtvls.size === 1
      });
    }
  }

  return {
    threshold,
    duplicateGroupCount: groupIndex,
    duplicateTicketCount,
    exactTicketCount,
    similarTicketCount,
    byTicketId
  };
}

/**
 * Lọc chỉ giữ các phiếu thuộc nhóm trùng/tương đồng và gom chúng đứng liền kề theo từng nhóm.
 */
export function filterAndGroupDuplicateTickets(
  tickets: StaffWorkTicket[],
  index: TicketDuplicateIndex
): StaffWorkTicket[] {
  return tickets
    .filter((t) => index.byTicketId.has(t.id))
    .sort((a, b) => {
      const ma = index.byTicketId.get(a.id)!;
      const mb = index.byTicketId.get(b.id)!;
      if (ma.groupIndex !== mb.groupIndex) return ma.groupIndex - mb.groupIndex;
      if (ma.similarityPct !== mb.similarityPct) return mb.similarityPct - ma.similarityPct;
      return (a.maCongViec || '').localeCompare(b.maCongViec || '', undefined, { numeric: true });
    });
}
