import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { requireCronSecret } from "@/lib/rate-limit";
import { runScheduledJob } from "@/features/jobs/runner";
import { reconcilePendingPayments } from "@/features/payments/reconcile";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Scheduled job: reconcile pending Paystack payments. Idempotent and recoverable; protected by CRON_SECRET. */
export async function GET(request: Request) {
  if (!requireCronSecret(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  let supabase;
  try {
    supabase = createServiceClient();
  } catch {
    return NextResponse.json({ error: "setup_required" }, { status: 503 });
  }
  try {
    const result = await runScheduledJob(
      supabase,
      "reconcile-payments",
      async ({ deadlineMs }) => {
        const batch = await reconcilePendingPayments(supabase, {
          deadlineMs,
          limit: 20,
          concurrency: 4,
        });
        return {
          processed: batch.processed,
          failures: batch.failures,
          detail: {
            checked: batch.checked,
            deferred: batch.deferred,
            results: batch.results,
          },
          error: batch.failures ? "one_or_more_payments_failed_reconciliation" : undefined,
        };
      },
    );
    return NextResponse.json(result, { status: result.httpStatus });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "job_failed" },
      { status: 500 },
    );
  }
}
