import type { SupabaseClient } from "@supabase/supabase-js";
import { verifyWithPaystack } from "./webhook-processor";

/**
 * Scheduled reconciliation: webhooks can be delayed or never arrive, so
 * pending payments are checked against Paystack's verify API, prioritising
 * bookings near hold expiry. Applies the same idempotent confirmation path
 * as webhook processing.
 */
export async function reconcilePendingPayments(supabase: SupabaseClient) {
  const cutoff = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const { data: payments, error } = await supabase
    .from("payments")
    .select("id, reference, status, created_at, bookings(hold_expires_at)")
    .in("status", ["initiated", "pending"])
    .lt("created_at", cutoff)
    .order("created_at", { ascending: true })
    .limit(50);
  if (error) throw error;

  const results: { reference: string; outcome: string }[] = [];
  for (const payment of payments ?? []) {
    const verified = await verifyWithPaystack(payment.reference);
    if (!verified) {
      // Still not successful at Paystack. Mark abandoned after the transfer
      // window + grace so it stops being polled; a later success would still
      // arrive via webhook and go through late-payment handling.
      const ageMs = Date.now() - new Date(payment.created_at).getTime();
      if (ageMs > 2 * 60 * 60 * 1000) {
        await supabase.from("payments").update({ status: "abandoned" }).eq("id", payment.id);
        results.push({ reference: payment.reference, outcome: "marked_abandoned" });
      } else {
        results.push({ reference: payment.reference, outcome: "still_pending" });
      }
      continue;
    }
    const { data: outcome, error: rpcError } = await supabase.rpc("confirm_booking_payment", {
      p_reference: verified.reference,
      p_amount_kobo: verified.amount,
      p_currency: verified.currency,
      p_channel: verified.channel ?? null,
      p_provider_transaction_id: verified.id != null ? String(verified.id) : null,
    });
    if (rpcError) throw rpcError;
    results.push({ reference: payment.reference, outcome: String(outcome) });
  }
  return results;
}
