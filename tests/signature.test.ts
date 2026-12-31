import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyPaystackSignature } from "@/features/payments/signature";
import { normalizePhone, normalizeEmail } from "@/features/booking/normalize";

const body = Buffer.from(JSON.stringify({ event: "charge.success", data: { reference: "r1" } }));
const signingSecret = "whsec_testsecret";
const secretKey = "sk_test_secret";
const now = 1_800_000_000;

function newHeader(t: number, secret = signingSecret) {
  const sig = createHmac("sha512", secret).update(`${t}.`).update(body).digest("hex");
  return `t=${t},v1=whk_abc123:${sig}`;
}
function legacyHeader(secret = secretKey) {
  return createHmac("sha512", secret).update(body).digest("hex");
}

describe("Paystack signature verification", () => {
  it("accepts a valid Paystack-Signature (whsec_, timestamped)", () => {
    const res = verifyPaystackSignature(body, { paystackSignature: newHeader(now) },
      { signingSecret, secretKey, nowSeconds: now });
    expect(res).toEqual({ valid: true, scheme: "paystack-signature" });
  });

  it("rejects a replayed timestamp outside the 300s window", () => {
    const res = verifyPaystackSignature(body, { paystackSignature: newHeader(now - 301) },
      { signingSecret, secretKey, nowSeconds: now });
    expect(res.valid).toBe(false);
  });

  it("rejects a tampered body", () => {
    const res = verifyPaystackSignature(Buffer.from("{}"), { paystackSignature: newHeader(now) },
      { signingSecret, secretKey, nowSeconds: now });
    expect(res.valid).toBe(false);
  });

  it("accepts legacy x-paystack-signature during transition", () => {
    const res = verifyPaystackSignature(body, { legacySignature: legacyHeader() },
      { signingSecret, secretKey, allowLegacy: true, nowSeconds: now });
    expect(res).toEqual({ valid: true, scheme: "legacy" });
  });

  it("rejects legacy when disabled", () => {
    const res = verifyPaystackSignature(body, { legacySignature: legacyHeader() },
      { signingSecret, secretKey, allowLegacy: false, nowSeconds: now });
    expect(res.valid).toBe(false);
  });

  it("never falls back to legacy when Paystack-Signature is present but invalid", () => {
    const res = verifyPaystackSignature(body,
      { paystackSignature: newHeader(now, "whsec_wrong"), legacySignature: legacyHeader() },
      { signingSecret, secretKey, allowLegacy: true, nowSeconds: now });
    expect(res.valid).toBe(false);
  });
});

describe("identifier normalization", () => {
  it("normalizes Nigerian phone formats to +234", () => {
    expect(normalizePhone("0803 123 4567")).toBe("+2348031234567");
    expect(normalizePhone("+234 803 123 4567")).toBe("+2348031234567");
    expect(normalizePhone("2348031234567")).toBe("+2348031234567");
    expect(normalizePhone("12345")).toBeNull();
  });
  it("normalizes email case/whitespace", () => {
    expect(normalizeEmail("  Ada@Example.COM ")).toBe("ada@example.com");
  });
});
