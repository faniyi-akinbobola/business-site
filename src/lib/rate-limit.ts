import { createHash, timingSafeEqual } from "node:crypto";

/** Minimal in-memory fixed-window limiter for API routes (per instance).
 *  Authoritative hold limits are enforced in Postgres (create_booking_hold);
 *  this only blunts request floods. Swap for Upstash Redis if multi-instance
 *  precision is needed. */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  bucket.count += 1;
  return bucket.count <= limit;
}

export function requireCronSecret(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const provided = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  // Hash both sides first so timingSafeEqual always compares equal-length
  // buffers and does not leak the expected length through early return.
  const providedHash = createHash("sha256").update(provided).digest();
  const expectedHash = createHash("sha256").update(expected).digest();
  return timingSafeEqual(providedHash, expectedHash);
}
