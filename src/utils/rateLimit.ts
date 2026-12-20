export interface RateLimitRule {
  maxActions: number;
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  retryAfterMs: number;
}

export const ACTION_RATE_LIMITS = {
  post: { maxActions: 5, windowMs: 60_000 },
  comment: { maxActions: 10, windowMs: 60_000 },
  message: { maxActions: 20, windowMs: 60_000 },
  connection: { maxActions: 15, windowMs: 300_000 },
  report: { maxActions: 5, windowMs: 300_000 },
} as const satisfies Record<string, RateLimitRule>;

/**
 * Lightweight in-memory sliding-window throttle to prevent accidental double-submits
 * and casual UI spam bursts. This is client-side friction only and does NOT replace
 * server-side rate limiting (such as Cloud Functions or Firebase App Check).
 */
export function createActionRateLimiter() {
  const buckets = new Map<string, number[]>();

  function check(key: string, rule: RateLimitRule, now: number = Date.now()): RateLimitResult {
    const cutoff = now - rule.windowMs;
    const recent = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
    if (recent.length >= rule.maxActions) {
      const retryAfterMs = Math.max(0, recent[0] + rule.windowMs - now);
      buckets.set(key, recent);
      return { allowed: false, retryAfterMs };
    }
    recent.push(now);
    buckets.set(key, recent);
    return { allowed: true, retryAfterMs: 0 };
  }

  function reset(key?: string): void {
    if (key) buckets.delete(key);
    else buckets.clear();
  }

  return { check, reset };
}

export const clientRateLimiter = createActionRateLimiter();

export function enforceClientRateLimit(action: keyof typeof ACTION_RATE_LIMITS, uid: string): void {
  const result = clientRateLimiter.check(`${action}:${uid}`, ACTION_RATE_LIMITS[action]);
  if (!result.allowed) {
    const seconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
    throw new Error(`Too many requests. Please wait ${seconds}s before trying again.`);
  }
}
