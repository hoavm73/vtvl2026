'use client';

interface SystemCacheItem<T> {
  value: T;
  fetchedAt: number;
}

const clientMemCache = new Map<string, SystemCacheItem<unknown>>();
const clientInFlight = new Map<string, Promise<unknown>>();
let listenersBound = false;

function ensureInvalidationListeners(): void {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;
  const clearAll = () => {
    clientMemCache.clear();
  };
  window.addEventListener('vtvl-unit-session-updated', clearAll);
  window.addEventListener('vtvl-activity-updated', clearAll);
  window.addEventListener('vtvl-operator-changed', clearAll);
  if ('BroadcastChannel' in window) {
    try {
      const bc = new BroadcastChannel('hcmute_vtvl_realtime');
      bc.onmessage = clearAll;
    } catch {
      /* ignore */
    }
  }
}

export function getSystemReadCache<T>(key: string, maxAgeMs = 60_000): T | null {
  ensureInvalidationListeners();
  const hit = clientMemCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.fetchedAt > maxAgeMs) return null;
  return hit.value as T;
}

export function setSystemReadCache<T>(key: string, value: T): T {
  ensureInvalidationListeners();
  if (clientMemCache.size > 300) {
    const oldest = clientMemCache.keys().next().value;
    if (oldest) clientMemCache.delete(oldest);
  }
  clientMemCache.set(key, { value, fetchedAt: Date.now() });
  return value;
}

export function invalidateSystemReadCache(prefix?: string): void {
  if (!prefix) {
    clientMemCache.clear();
    return;
  }
  for (const k of Array.from(clientMemCache.keys())) {
    if (k.startsWith(prefix)) clientMemCache.delete(k);
  }
}

export async function fetchWithSystemCache<T>(
  key: string,
  fetcher: () => Promise<T>,
  opts?: { ttlMs?: number; force?: boolean }
): Promise<T> {
  ensureInvalidationListeners();
  const ttl = opts?.ttlMs ?? 30_000;
  if (!opts?.force) {
    const cached = getSystemReadCache<T>(key, ttl);
    if (cached !== null) return cached;
    const inflight = clientInFlight.get(key) as Promise<T> | undefined;
    if (inflight) return inflight;
  }
  const p = fetcher()
    .then((res) => setSystemReadCache(key, res))
    .finally(() => {
      clientInFlight.delete(key);
    });
  clientInFlight.set(key, p);
  return p;
}
