type RateLimitEntry = {
  count: number;
  resetAt: number;
};

const store = new Map<string, RateLimitEntry>();

let opsSinceCleanup = 0;

function maybeCleanup(now: number) {
  if (++opsSinceCleanup % 100 !== 0) return;
  for (const [key, entry] of store) {
    if (now >= entry.resetAt) store.delete(key);
  }
}

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSec: number };

function getOrCreateEntry(key: string, limit: number, windowMs: number, now: number) {
  const entry = store.get(key);

  if (!entry || now >= entry.resetAt) {
    const fresh = { count: 0, resetAt: now + windowMs };
    store.set(key, fresh);
    return fresh;
  }

  return entry;
}

/**
 * Check whether a key is currently over the limit (does not increment).
 */
export function isRateLimited(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  maybeCleanup(now);

  const entry = store.get(key);
  if (!entry || now >= entry.resetAt) {
    return { allowed: true };
  }

  if (entry.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  return { allowed: true };
}

/**
 * Fixed-window in-memory rate limiter.
 * Suitable for single-instance dev/small deploys; use Redis at scale.
 */
export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  maybeCleanup(now);

  const entry = getOrCreateEntry(key, limit, windowMs, now);

  if (entry.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }

  entry.count += 1;
  return { allowed: true };
}

/** Record a failed attempt against a limit (e.g. wrong password). */
export function recordRateLimitFailure(
  key: string,
  limit: number,
  windowMs: number
): void {
  const now = Date.now();
  maybeCleanup(now);
  const entry = getOrCreateEntry(key, limit, windowMs, now);
  if (entry.count < limit) {
    entry.count += 1;
  }
}

/** Visible for tests — reset all counters. */
export function resetRateLimits() {
  store.clear();
  opsSinceCleanup = 0;
}
