import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Paystack webhook signature verification (raw body, both schemes).
 *
 * Current: `Paystack-Signature: t=<unix seconds>,v1=<key id>:<hex>` where the
 * signature is HMAC-SHA512 over `t + "." + rawBody` keyed with the whole
 * `whsec_...` signing secret. Reject timestamps >300s from server time
 * (replay protection; Paystack re-signs retries with a fresh t).
 *
 * Legacy (deprecated): `x-paystack-signature` is HMAC-SHA512 of the raw body
 * keyed with the secret key, no timestamp. Accepted only during transition
 * (allowLegacy) and never as a fallback when a Paystack-Signature header is
 * present but invalid.
 */
export interface SignatureOptions {
  signingSecret?: string; // whsec_...
  secretKey?: string; // sk_...
  allowLegacy?: boolean;
  toleranceSeconds?: number;
  nowSeconds?: number;
}

export type SignatureResult =
  | { valid: true; scheme: "paystack-signature" | "legacy" }
  | { valid: false; reason: string };

function hexEqual(a: string, b: string): boolean {
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function verifyPaystackSignature(
  rawBody: Buffer,
  headers: { paystackSignature?: string | null; legacySignature?: string | null },
  options: SignatureOptions,
): SignatureResult {
  const tolerance = options.toleranceSeconds ?? 300;
  const now = options.nowSeconds ?? Math.floor(Date.now() / 1000);

  if (headers.paystackSignature) {
    if (!options.signingSecret) return { valid: false, reason: "no_signing_secret_configured" };
    const parts = headers.paystackSignature.split(",").map((p) => p.trim());
    const tPart = parts.find((p) => p.startsWith("t="));
    const v1s = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
    if (!tPart || v1s.length === 0) return { valid: false, reason: "malformed_header" };
    const t = tPart.slice(2);
    const tNum = Number(t);
    if (!Number.isFinite(tNum)) return { valid: false, reason: "malformed_timestamp" };
    if (Math.abs(now - tNum) > tolerance) return { valid: false, reason: "timestamp_outside_window" };
    const expected = createHmac("sha512", options.signingSecret)
      .update(t + ".")
      .update(rawBody)
      .digest("hex");
    for (const v1 of v1s) {
      const sig = v1.includes(":") ? v1.slice(v1.indexOf(":") + 1) : v1;
      if (hexEqual(sig, expected)) return { valid: true, scheme: "paystack-signature" };
    }
    return { valid: false, reason: "signature_mismatch" };
  }

  if (headers.legacySignature) {
    if (options.allowLegacy === false) return { valid: false, reason: "legacy_disabled" };
    if (!options.secretKey) return { valid: false, reason: "no_secret_key_configured" };
    const expected = createHmac("sha512", options.secretKey).update(rawBody).digest("hex");
    return hexEqual(headers.legacySignature, expected)
      ? { valid: true, scheme: "legacy" }
      : { valid: false, reason: "signature_mismatch" };
  }

  return { valid: false, reason: "missing_signature" };
}
