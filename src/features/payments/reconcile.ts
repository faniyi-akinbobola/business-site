import type { SupabaseClient } from "@supabase/supabase-js";
import { deadlineFromNow, processWithBudget } from "@/features/jobs/runner";
import { verifyWithPaystack } from "./webhook-processor";

/**
 * Scheduled reconciliation: webhooks can be delayed or never arrive, so
 * pending payments are checked against Paystack's verify API, prioritising
 * bookings near hold expiry. Applies the same idempotent confirmation path
 * as webhook processing. Individual failures are recorded and do not stop
 * the remaining payments in the batch.
 */
export interface ReconcileResult {
  checked: number;
  processed: number;
  failures: number;
  deferred: number;
  results: { reference: string; outcome: string; error?: string }[];
}

export async function reconcilePendingPayments(
  supabase: SupabaseClient,
  opts: { deadlineMs?: number; limit?: number; concurrency?: number } = {},
): Promise<ReconcileResult> {
  const cutoff = new Date(Date.now() - 2 * 60 * 1000).toISOString();
  const { data: payments, error } = await supabase
    .from("payments")
    .select("id, reference, status, created_at, bookings(hold_expires_at)")
    .in("status", ["initiated", "pending"])
    .lt("created_at", cutoff)
    .order("created_at", { ascending: true })
    .limit(opts.limit ?? 20);
  if (error) throw error;

  const batch = payments ?? [];
  const { results, deferred } = await processWithBudget(batch, {
    concurrency: opts.concurrency ?? 4,
    deadlineMs: opts.deadlineMs ?? deadlineFromNow(),
    worker: async (payment: any) => {
      try {
        const verified = await verifyWithPaystack(payment.reference);
        if (!verified) {
          // Still not successful at Paystack. Mark abandoned after the transfer
          // window + grace so it stops being polled; a later success would still
          // arrive via webhook and go through late-payment handling. The status
          // guard prevents overwriting a payment confirmed concurrently.
          const ageMs = Date.now() - new Date(payment.created_at).getTime();
          if (ageMs > 2 * 60 * 60 * 1000) {
            const { error: updateError } = await supabase
              .from("payments")
              .update({ status: "abandoned" })
              .eq("id", payment.id)
              .in("status", ["initiated", "pending"]);
            if (updateError) throw updateError;
            return { reference: payment.reference, outcome: "marked_abandoned", failed: false };
          }
          return { reference: payment.reference, outcome: "still_pending", failed: false };
        }
        const { data: outcome, error: rpcError } = await supabase.rpc("confirm_booking_payment", {
          p_reference: verified.reference,
          p_amount_kobo: verified.amount,
          p_currency: verified.currency,
          p_channel: verified.channel ?? null,
          p_provider_transaction_id: verified.id != null ? String(verified.id) : null,
        });
        if (rpcError) throw rpcError;
        return { reference: payment.reference, outcome: String(outcome), failed: false };
      } catch (err) {
        return {
          reference: payment.reference,
          outcome: "failed_will_retry",
          failed: true,
          error: err instanceof Error ? err.message : String(err),
        };
      }
    },
  });

  const failures = results.filter((r) => r.failed).length;
  return {
    checked: batch.length,
    processed: results.length - failures,
    failures,
    deferred,
    results: results.map(({ reference, outcome, error }) => ({ reference, outcome, error })),
  };
}
