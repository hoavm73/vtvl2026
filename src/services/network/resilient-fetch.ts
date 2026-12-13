const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function parseRetryDelayMs(res: Response | null, attempt: number): number {
  const retryAfter = res?.headers?.get('Retry-After');
  if (retryAfter) {
    const secs = Number(retryAfter);
    if (!Number.isNaN(secs) && secs > 0) return Math.min(3500, secs * 1000);
  }
  const base = [600, 1400, 2600][attempt] ?? 2600;
  const jitter = Math.floor(Math.random() * 250);
  return base + jitter;
}

export async function fetchWithRetry(
  input: string,
  init: RequestInit = {},
  maxRetries = 3,
  timeoutMs = 18000
): Promise<Response> {
  const method = String(init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers || {});
  if (method !== 'GET' && method !== 'HEAD' && !headers.has('x-idempotency-key')) {
    headers.set('x-idempotency-key', generateIdempotencyKey());
  }

  let lastError: unknown = null;
  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(input, {
        ...init,
        headers,
        ...(controller && !init.signal ? { signal: controller.signal } : {})
      });
      if (!RETRYABLE_STATUSES.has(res.status) || attempt === maxRetries) {
        return res;
      }
      await new Promise((r) => setTimeout(r, parseRetryDelayMs(res, attempt)));
    } catch (err) {
      lastError = err;
      if (attempt === maxRetries) throw err;
      await new Promise((r) => setTimeout(r, parseRetryDelayMs(null, attempt)));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Lỗi kết nối máy chủ.');
}

export async function readJsonSafe<T = Record<string, unknown>>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
