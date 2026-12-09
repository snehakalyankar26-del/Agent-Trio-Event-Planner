export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  check(ip: string, now?: number): RateLimitResult;
  reset(): void;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Creates a per-IP in-memory rate limiter for serverless API protection.
 */
export function createRateLimiter(
  maxRequests: number = 12,
  windowMs: number = 60_000,
): RateLimiter {
  const buckets = new Map<string, Bucket>();

  return {
    check(ip: string, now: number = Date.now()): RateLimitResult {
      // Opportunistically prune expired entries to prevent unbounded memory growth
      if (buckets.size > 500) {
        for (const [key, entry] of buckets.entries()) {
          if (entry.resetAt <= now) {
            buckets.delete(key);
          }
        }
      }

      const key = ip.trim() || 'unknown';
      const existing = buckets.get(key);

      if (!existing || existing.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
        return {
          allowed: true,
          remaining: Math.max(0, maxRequests - 1),
          retryAfterSeconds: 0,
        };
      }

      if (existing.count >= maxRequests) {
        const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds,
        };
      }

      existing.count += 1;
      return {
        allowed: true,
        remaining: Math.max(0, maxRequests - existing.count),
        retryAfterSeconds: 0,
      };
    },

    reset(): void {
      buckets.clear();
    },
  };
}
