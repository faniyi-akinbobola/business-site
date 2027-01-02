import type { SupabaseClient } from "@supabase/supabase-js";
import { deadlineFromNow, processWithBudget } from "@/features/jobs/runner";

/**
 * Processes claimed payment_events. Business operations are idempotent
 * (confirm_booking_payment no-ops on reprocessing), so an event processed
 * more than once, e.g. after a lease expiry, cannot double-apply.
 * Completion is conditional on the claim token and an unexpired lease.
 */
export interface ProcessPaymentEventsResult {
  claimed: number;
  processed: number;
  failures: number;
  deferred: number;
  results: { id: string; outcome: string }[];
}

export async function processPaymentEvents(
  supabase: SupabaseClient,
  workerId: string,
  opts: { deadlineMs?: number; limit?: number; concurrency?: number } = {},
): Promise<ProcessPaymentEventsResult> {
  const { data: events, error } = await supabase.rpc("claim_payment_events", {
    p_worker: workerId,
    p_limit: opts.limit ?? 10,
    p_lease_seconds: 120,
  });
  if (error) throw error;

  const claimed = events ?? [];
  const { results, deferred } = await processWithBudget(claimed, {
    concurrency: opts.concurrency ?? 3,
    deadlineMs: opts.deadlineMs ?? deadlineFromNow(),
    worker: async (event: any) => {
      try {
        const outcome = await handleEvent(supabase, event);
        const { data: completed, error: completeError } = await supabase.rpc("complete_payment_event", {
          p_id: event.id,
          p_claim_token: event.claim_token,
        });
        if (completeError) throw completeError;
        return {
          id: event.id,
          outcome: completed ? outcome : `${outcome}:lease_lost`,
          failed: !completed,
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        await supabase.rpc("fail_payment_event", {
          p_id: event.id,
          p_claim_token: event.claim_token,
          p_error: message,
        });
        return { id: event.id, outcome: "failed_will_retry", failed: true, error: message };
      }
    },
  });

  const failures = results.filter((r) => r.failed).length;
  return {
    claimed: claimed.length,
    processed: results.length - failures,
    failures,
    deferred,
    results: results.map(({ id, outcome }) => ({ id, outcome })),
  };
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
    if (!verified) {
      // Do not mark the inbox event processed when verification could not be
      // completed. Failing it schedules retry/backoff; reconciliation is the
      // second safety net, not the only one.
      throw new Error("paystack_verify_unavailable");
    }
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
    {
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(5_000),
    },
  );
  if (!res.ok) return null;
  const json = (await res.json()) as { data?: VerifiedTransaction };
  if (!json.data || json.data.status !== "success") return null;
  return json.data;
}
