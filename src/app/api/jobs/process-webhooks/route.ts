import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { requireCronSecret } from "@/lib/rate-limit";
import { runScheduledJob } from "@/features/jobs/runner";
import { processPaymentEvents } from "@/features/payments/webhook-processor";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Scheduled job: process claimed payment events. Idempotent and recoverable; protected by CRON_SECRET. */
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
      "process-webhooks",
      async ({ executionId, deadlineMs }) => {
        const batch = await processPaymentEvents(supabase, `cron-job.org:${executionId}`, {
          deadlineMs,
          limit: 10,
          concurrency: 3,
        });
        return {
          processed: batch.processed,
          failures: batch.failures,
          detail: {
            claimed: batch.claimed,
            deferred: batch.deferred,
            results: batch.results,
          },
          error: batch.failures ? "one_or_more_webhook_events_failed" : undefined,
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
