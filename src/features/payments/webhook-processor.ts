import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Processes claimed payment_events. Business operations are idempotent
 * (confirm_booking_payment no-ops on reprocessing), so an event processed
 * more than once — e.g. after a lease expiry — cannot double-apply.
 * Completion is conditional on the claim token and an unexpired lease.
 */
export async function processPaymentEvents(supabase: SupabaseClient, workerId: string) {
  const { data: events, error } = await supabase.rpc("claim_payment_events", {
    p_worker: workerId,
    p_limit: 20,
    p_lease_seconds: 120,
  });
  if (error) throw error;

  const results: { id: string; outcome: string }[] = [];
  for (const event of events ?? []) {
    try {
      const outcome = await handleEvent(supabase, event);
      const { data: completed } = await supabase.rpc("complete_payment_event", {
        p_id: event.id,
        p_claim_token: event.claim_token,
      });
      results.push({ id: event.id, outcome: completed ? outcome : `${outcome}:lease_lost` });
    } catch (err) {
      await supabase.rpc("fail_payment_event", {
        p_id: event.id,
        p_claim_token: event.claim_token,
        p_error: err instanceof Error ? err.message : String(err),
      });
      results.push({ id: event.id, outcome: "failed_will_retry" });
    }
  }
  return results;
}

async function handleEvent(
  supabase: SupabaseClient,
  event: { event_type: string; payload: Record<string, unknown> },
): Promise<string> {
  const data = (event.payload?.data ?? {}) as Record<string, unknown>;
  if (event.event_type === "charge.success") {
    // Never trust the webhook amount alone: re-verify with Paystack, then let
    // the database check amount/currency against the booking snapshot.
    const verified = await verifyWithPaystack(String(data.reference));
    if (!verified) return "verify_unavailable_will_retry_via_reconciliation";
    const { data: outcome, error } = await supabase.rpc("confirm_booking_payment", {
      p_reference: verified.reference,
      p_amount_kobo: verified.amount,
      p_currency: verified.currency,
      p_channel: verified.channel ?? null,
      p_provider_transaction_id: verified.id != null ? String(verified.id) : null,
    });
    if (error) throw error;
    return String(outcome);
  }
  if (event.event_type.startsWith("refund.")) {
    // Refund status sync is handled by reconciliation; record-only here.
    return "refund_event_recorded";
  }
  return "ignored";
}

export interface VerifiedTransaction {
  reference: string;
  amount: number; // kobo
  currency: string;
  status: string;
  channel?: string;
  id?: number;
}

export async function verifyWithPaystack(
  reference: string,
): Promise<VerifiedTransaction | null> {
  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) return null;
  const res = await fetch(
    `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
    { headers: { Authorization: `Bearer ${secret}` } },
  );
  if (!res.ok) return null;
  const json = (await res.json()) as { data?: VerifiedTransaction };
  if (!json.data || json.data.status !== "success") return null;
  return json.data;
}
