import { NextResponse } from "next/server";
import { verifyPaystackSignature } from "@/features/payments/signature";
import { createServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";

/**
 * Webhook intake: verify signature on the RAW body, durably insert into the
 * payment_events inbox, return 200 fast. Processing happens asynchronously
 * (process-webhooks job) with atomic claiming and leases. A redelivery of an
 * event that failed processing requeues it; only processed events are no-ops.
 */
export async function POST(request: Request) {
  const rawBody = Buffer.from(await request.arrayBuffer());
  const result = verifyPaystackSignature(
    rawBody,
    {
      paystackSignature: request.headers.get("paystack-signature"),
      legacySignature: request.headers.get("x-paystack-signature"),
    },
    {
      signingSecret: process.env.PAYSTACK_WEBHOOK_SECRET,
      secretKey: process.env.PAYSTACK_SECRET_KEY,
      allowLegacy: process.env.PAYSTACK_ALLOW_LEGACY_SIGNATURE !== "false",
    },
  );
  if (!result.valid) {
    return NextResponse.json({ error: "invalid_signature" }, { status: 401 });
  }

  let payload: { event?: string; data?: { reference?: string; id?: number } };
  try {
    payload = JSON.parse(rawBody.toString("utf8"));
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }
  const eventType = payload.event ?? "unknown";
  const reference = payload.data?.reference ?? null;
  const eventKey = `${eventType}:${reference ?? payload.data?.id ?? "unknown"}`;

  const supabase = createServiceClient();
  const { error } = await supabase.from("payment_events").insert({
    provider: "paystack",
    event_type: eventType,
    event_key: eventKey,
    reference,
    payload,
    signature_scheme: result.scheme,
  });
  if (error) {
    // Unique violation = redelivery. If the stored event is not processed,
    // make sure it is claimable again rather than discarding the retry.
    if (error.code === "23505") {
      await supabase
        .from("payment_events")
        .update({ next_retry_at: new Date().toISOString() })
        .eq("provider", "paystack")
        .eq("event_key", eventKey)
        .in("status", ["received", "failed"]);
      return NextResponse.json({ received: true, duplicate: true });
    }
    return NextResponse.json({ error: "inbox_insert_failed" }, { status: 500 });
  }
  return NextResponse.json({ received: true });
}
