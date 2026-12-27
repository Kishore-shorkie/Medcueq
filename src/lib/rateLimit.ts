// Lightweight sliding-window rate limiter for API routes.
// Uses process memory for single-instance/MVP deployments; swap with Redis
// (Upstash / ioredis) when scaling horizontally across multiple nodes.

interface Bucket {
  count: number;
  resetAt: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __medicueqRateBuckets?: Map<string, Bucket>;
};

function getBuckets(): Map<string, Bucket> {
  if (!globalForRateLimit.__medicueqRateBuckets) {
    globalForRateLimit.__medicueqRateBuckets = new Map();
  }
  return globalForRateLimit.__medicueqRateBuckets;
}

export function getClientKey(req: Request, scope: string): string {
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
  return `${scope}:${ip}`;
}

export function checkRateLimit(
  req: Request,
  scope: string,
  limit: number,
  windowMs: number
): { allowed: boolean; retryAfterSec: number } {
  const buckets = getBuckets();
  const key = getClientKey(req, scope);
  const now = Date.now();
  const current = buckets.get(key);

  if (!current || now >= current.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }

  if (current.count >= limit) {
    const retryAfterSec = Math.max(1, Math.ceil((current.resetAt - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  current.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}
