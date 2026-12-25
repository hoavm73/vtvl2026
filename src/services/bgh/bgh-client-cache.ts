'use client';

import { getCurrentOperatorSession } from '@/services/telemetry/operator-session';
import { buildWorkbookAuthHeaders } from '@/components/excel-grid/workbook-sync-queue';
import type { AnalyticsPayload } from '@/types/bgh-analytics';
import type { StaffWorkTicket } from '@/types/staff-ticket';

const CLIENT_ANALYTICS_TTL_MS = 60_000;
const CLIENT_UNIT_TICKETS_TTL_MS = 60_000;

interface CachedAnalyticsEntry {
  payload: AnalyticsPayload;
  hasSheets: boolean;
  fetchedAt: number;
}

export interface CachedUnitTicketsEntry {
  tickets: StaffWorkTicket[];
  missions: Array<{ code: string; name: string }>;
  vtvlMap: Record<string, string>;
  fetchedAt: number;
}

let analyticsMemCache: CachedAnalyticsEntry | null = null;
let inFlightLite: Promise<AnalyticsPayload> | null = null;
let inFlightFull: Promise<AnalyticsPayload> | null = null;
const unitTicketsMemCache = new Map<string, CachedUnitTicketsEntry>();

export function getCachedBghAnalytics(requireSheets = false): AnalyticsPayload | null {
  if (!analyticsMemCache) return null;
  if (requireSheets && !analyticsMemCache.hasSheets) return null;
  return analyticsMemCache.payload;
}

export async function fetchBghAnalyticsClient(opts?: {
  includeSheets?: boolean;
  forceRefresh?: boolean;
}): Promise<AnalyticsPayload> {
  const wantSheets = Boolean(opts?.includeSheets);
  const force = Boolean(opts?.forceRefresh);
  const now = Date.now();

  if (
    !force &&
    analyticsMemCache &&
    now - analyticsMemCache.fetchedAt < CLIENT_ANALYTICS_TTL_MS &&
    (!wantSheets || analyticsMemCache.hasSheets)
  ) {
    return analyticsMemCache.payload;
  }

  if (!force) {
    if (wantSheets && inFlightFull) return inFlightFull;
    if (!wantSheets && (inFlightFull || inFlightLite)) return (inFlightFull || inFlightLite)!;
  }

  const params = new URLSearchParams();
  if (wantSheets) params.set('includeSheets', '1');
  if (force) params.set('refresh', '1');
  const qs = params.toString();
  const url = `/api/admin/analytics${qs ? `?${qs}` : ''}`;

  const promise = (async () => {
    const res = await fetch(url, {
      headers: buildWorkbookAuthHeaders(getCurrentOperatorSession()),
      cache: 'no-store'
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(json.error || `Không tải được số liệu (HTTP ${res.status}).`);
    }
    const payload = json as AnalyticsPayload;
    if (wantSheets || !analyticsMemCache || !analyticsMemCache.hasSheets || force) {
      analyticsMemCache = { payload, hasSheets: wantSheets, fetchedAt: Date.now() };
    }
    return payload;
  })().finally(() => {
    if (wantSheets) inFlightFull = null;
    else inFlightLite = null;
  });

  if (wantSheets) inFlightFull = promise;
  else inFlightLite = promise;
  return promise;
}

export function getCachedBghUnitTickets(unitCode: string): CachedUnitTicketsEntry | null {
  const key = unitCode.trim().toUpperCase();
  const hit = unitTicketsMemCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.fetchedAt > CLIENT_UNIT_TICKETS_TTL_MS) return null;
  return hit;
}

export function setCachedBghUnitTickets(unitCode: string, entry: Omit<CachedUnitTicketsEntry, 'fetchedAt'>): void {
  unitTicketsMemCache.set(unitCode.trim().toUpperCase(), { ...entry, fetchedAt: Date.now() });
}
