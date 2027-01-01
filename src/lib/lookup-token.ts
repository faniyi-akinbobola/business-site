import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Short-lived authorization tokens for guest booking management.
 *
 * After a customer verifies ownership with booking reference + email/phone,
 * the lookup API issues one of these tokens (15 minutes, scoped to that
 * single booking reference). Sensitive actions (e.g. cancelling) require
 * the token, so a leaked reference alone can never mutate a booking.
 */
export const LOOKUP_TOKEN_TTL_SECONDS = 15 * 60;

function secret(): string {
  const s =
    process.env.LOOKUP_TOKEN_SECRET ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.CRON_SECRET;
  if (s) return s;
  if (process.env.NODE_ENV === "production") {
    throw new Error("lookup_token_secret_not_configured");
  }
  return "dev-only-lookup-secret";
}

const b64url = (buf: Buffer) => buf.toString("base64url");

export function issueLookupToken(reference: string, now = new Date()): string {
  const payload = {
    ref: reference,
    scope: "booking:manage",
    exp: Math.floor(now.getTime() / 1000) + LOOKUP_TOKEN_TTL_SECONDS,
  };
  const body = b64url(Buffer.from(JSON.stringify(payload)));
  const sig = b64url(createHmac("sha256", secret()).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyLookupToken(
  token: string | null | undefined,
  reference: string,
  now = new Date(),
): boolean {
  if (!token) return false;
  const [body, sig, ...rest] = token.split(".");
  if (!body || !sig || rest.length > 0) return false;
  const expected = b64url(createHmac("sha256", secret()).update(body).digest());
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString()) as {
      ref?: string; scope?: string; exp?: number;
    };
    if (payload.ref !== reference || payload.scope !== "booking:manage") return false;
    if (!payload.exp || payload.exp <= Math.floor(now.getTime() / 1000)) return false;
    return true;
  } catch {
    return false;
  }
}
