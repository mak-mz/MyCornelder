/**
 * Fixed-window in-memory rate limiter.
 *
 * Decision: sufficient for a single-instance Phase 1 deployment. When the app
 * runs on several instances, swap the store for Redis/Upstash behind the same
 * `RateLimiter` interface.
 */

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

export interface RateLimiter {
  check(key: string): RateLimitResult;
  reset(key: string): void;
}

interface Window {
  count: number;
  resetAt: number;
}

export interface RateLimiterOptions {
  /** Maximum attempts per window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
  /** Injected for tests. */
  now?: () => number;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const { limit, windowMs, now = Date.now } = options;
  const windows = new Map<string, Window>();

  const prune = (current: number): void => {
    for (const [key, window] of windows) {
      if (window.resetAt <= current) windows.delete(key);
    }
  };

  return {
    check(key) {
      const current = now();
      if (windows.size > 10_000) prune(current);

      const existing = windows.get(key);
      const window: Window =
        existing && existing.resetAt > current
          ? { ...existing, count: existing.count + 1 }
          : { count: 1, resetAt: current + windowMs };
      windows.set(key, window);

      const allowed = window.count <= limit;
      return {
        allowed,
        remaining: Math.max(0, limit - window.count),
        retryAfterMs: allowed ? 0 : window.resetAt - current,
      };
    },
    reset(key) {
      windows.delete(key);
    },
  };
}

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const LOGIN_ATTEMPT_LIMIT = 10;

/** Shared limiter for the credentials login endpoint (per IP + e-mail). */
export const loginRateLimiter: RateLimiter = createRateLimiter({
  limit: LOGIN_ATTEMPT_LIMIT,
  windowMs: FIFTEEN_MINUTES_MS,
});
