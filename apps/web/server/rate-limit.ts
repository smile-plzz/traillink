/**
 * Atomic Rate-Limit Bucket Utility (`T-205`, `0003_rate_limits_and_retention.sql`, `T-109`).
 * Implements sliding/fixed atomic buckets cleanly in local store AND mirrors the PostgreSQL RPC signature.
 */

interface BucketEntry {
  count: number;
  resetAtMs: number;
}

const BUCKET_MAP = new Map<string, BucketEntry>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  currentCount: number;
}

export function consumeAtomicRateLimitBucket(
  bucketKey: string,
  maxTokens: number,
  windowSeconds: number,
): RateLimitResult {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  const existing = BUCKET_MAP.get(bucketKey);

  if (!existing || existing.resetAtMs <= now) {
    BUCKET_MAP.set(bucketKey, { count: 1, resetAtMs: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, maxTokens - 1),
      retryAfterSeconds: 0,
      currentCount: 1,
    };
  }

  if (existing.count >= maxTokens) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAtMs - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
      currentCount: existing.count,
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxTokens - existing.count),
    retryAfterSeconds: 0,
    currentCount: existing.count,
  };
}

export function resetRateLimitBucketsForTest(): void {
  BUCKET_MAP.clear();
}

export async function verifyTurnstileChallenge(token: string | undefined | null): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    // Local/test mode: accept explicit non-empty test clearance token
    return typeof token === 'string' && token.trim().length >= 6;
  }
  if (!token) return false;
  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
    });
    const data = (await res.json()) as { success?: boolean };
    return Boolean(data.success);
  } catch {
    return false;
  }
}
