import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { requireCronSecret } from "@/lib/rate-limit";
import { isDemoMode } from "@/lib/mode";
import { processWithBudget, runScheduledJob } from "@/features/jobs/runner";
import { flushDemoNotifications } from "@/features/demo/store";
import { renderNotification, type NotificationTemplate } from "@/features/notifications/templates";
import { sendNotification } from "@/features/notifications/sender";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Scheduled job: claim queued notifications from the outbox and send via
 *  Resend (RESEND_API_KEY) or the simulated sender. Idempotent: dedupe keys,
 *  conditional claim completion and Resend idempotency keys; failures back
 *  off, never drop. */
export async function GET(request: Request) {
  if (!requireCronSecret(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (isDemoMode()) {
    const sent = await flushDemoNotifications();
    return NextResponse.json({ mode: "demo", sent });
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
      "send-notifications",
      async ({ executionId, deadlineMs }) => {
        const { data: claimed, error } = await supabase.rpc("claim_notifications", {
          p_worker: `cron-job.org:${executionId}`,
          p_limit: 20,
          p_lease_seconds: 120,
        });
        if (error) throw error;

        const batch = claimed ?? [];
        const { results, deferred } = await processWithBudget(batch, {
          concurrency: 4,
          deadlineMs,
          worker: async (n: any) => {
            try {
              const payload = (n.payload ?? {}) as Record<string, unknown>;
              const { subject, body } = renderNotification(n.template as NotificationTemplate, {
                reference: String(payload.reference ?? ""),
                customerName: String(payload.customer_name ?? "there"),
                services: Array.isArray(payload.services) ? (payload.services as string[]) : [],
                startsAtLabel: String(payload.starts_at_label ?? ""),
                depositKobo: Number(payload.deposit_kobo ?? 0),
                balanceKobo: Number(payload.balance_kobo ?? 0),
              });
              const sent = await sendNotification({
                recipient: n.recipient,
                subject,
                body,
                // Stable across retries for this outbox row. Resend retains
                // idempotency keys for 24h, covering send-then-complete
                // failures inside that window.
                idempotencyKey: `notification/${n.dedupe_key ?? n.id}`,
              });
              const { data: completed, error: completeError } = await supabase.rpc(
                "complete_notification",
                { p_id: n.id, p_claim_token: n.claim_token },
              );
              if (completeError) throw completeError;
              if (!completed) throw new Error("notification_lease_lost");
              return { id: n.id, outcome: sent.mode, failed: false };
            } catch (err) {
              const message = err instanceof Error ? err.message : "send_failed";
              await supabase.rpc("fail_notification", {
                p_id: n.id,
                p_claim_token: n.claim_token,
                p_error: message,
              });
              return { id: n.id, outcome: "failed_will_retry", failed: true, error: message };
            }
          },
        });

        const failures = results.filter((r) => r.failed).length;
        return {
          processed: results.length - failures,
          failures,
          detail: {
            claimed: batch.length,
            sent: results.length - failures,
            deferred,
            results,
          },
          error: failures ? "one_or_more_notifications_failed" : undefined,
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
