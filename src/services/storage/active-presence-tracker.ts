export interface ActivePresenceEntry {
  email: string;
  unitCode: string;
  role: string;
  lastSeenAt: number;
}

export interface ActivePresenceSnapshot {
  activeUsers5m: number;
  activeUsers15m: number;
  activeUnits5m: number;
  trackedTotal: number;
  topUnits5m: Array<{ unitCode: string; count: number }>;
}

const MAX_TRACKED_USERS = 2000;
const STALE_CUTOFF_MS = 30 * 60_000;

const globalPresence = globalThis as unknown as {
  __uteVtvlActivePresence?: Map<string, ActivePresenceEntry>;
};

const presenceMap: Map<string, ActivePresenceEntry> =
  globalPresence.__uteVtvlActivePresence || new Map<string, ActivePresenceEntry>();
globalPresence.__uteVtvlActivePresence = presenceMap;

function pruneStale(nowMs: number): void {
  if (presenceMap.size < MAX_TRACKED_USERS) return;
  for (const [key, entry] of presenceMap.entries()) {
    if (nowMs - entry.lastSeenAt > STALE_CUTOFF_MS) {
      presenceMap.delete(key);
    }
  }
}

export function recordUserLastSeen(email: string, unitCode: string, role: string): void {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail) return;
  const nowMs = Date.now();
  pruneStale(nowMs);
  presenceMap.set(cleanEmail, {
    email: cleanEmail,
    unitCode: (unitCode || 'UNKNOWN').trim().toUpperCase(),
    role: role || 'staff',
    lastSeenAt: nowMs
  });
}

export function getActivePresenceMetrics(nowMs = Date.now()): ActivePresenceSnapshot {
  const cutoff5m = nowMs - 5 * 60_000;
  const cutoff15m = nowMs - 15 * 60_000;
  let activeUsers5m = 0;
  let activeUsers15m = 0;
  const unitCounts = new Map<string, number>();

  for (const [key, entry] of presenceMap.entries()) {
    if (nowMs - entry.lastSeenAt > STALE_CUTOFF_MS) {
      presenceMap.delete(key);
      continue;
    }
    if (entry.lastSeenAt >= cutoff15m) activeUsers15m += 1;
    if (entry.lastSeenAt >= cutoff5m) {
      activeUsers5m += 1;
      unitCounts.set(entry.unitCode, (unitCounts.get(entry.unitCode) || 0) + 1);
    }
  }

  const topUnits5m = Array.from(unitCounts.entries())
    .map(([unitCode, count]) => ({ unitCode, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    activeUsers5m,
    activeUsers15m,
    activeUnits5m: unitCounts.size,
    trackedTotal: presenceMap.size,
    topUnits5m
  };
}

export function resetActivePresenceMetrics(): void {
  presenceMap.clear();
}
