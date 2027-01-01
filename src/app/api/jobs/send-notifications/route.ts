import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { requireCronSecret } from "@/lib/rate-limit";
import { isDemoMode } from "@/lib/mode";
import { flushDemoNotifications } from "@/features/demo/store";
import { renderNotification, type NotificationTemplate } from "@/features/notifications/templates";
import { sendNotification } from "@/features/notifications/sender";

export const runtime = "nodejs";

/** Scheduled job: claim queued notifications from the outbox and send via
 *  Resend (RESEND_API_KEY) or the simulated sender. Idempotent: dedupe keys
 *  + conditional claim completion; failures back off, never drop. */
export async function GET(request: Request) {
  if (!requireCronSecret(request)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (isDemoMode()) {
    const sent = await flushDemoNotifications();
    return NextResponse.json({ mode: "demo", sent });
  }
  const supabase = createServiceClient();
  try {
    const { data: claimed, error } = await supabase.rpc("claim_notifications", {
      p_worker: `vercel:${Date.now()}`, p_limit: 50, p_lease_seconds: 120,
    });
    if (error) throw error;
    let sent = 0;
    for (const n of claimed ?? []) {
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
        await sendNotification({ recipient: n.recipient, subject, body });
        await supabase.rpc("complete_notification", { p_id: n.id, p_claim_token: n.claim_token });
        sent++;
      } catch (err) {
        await supabase.rpc("fail_notification", {
          p_id: n.id, p_claim_token: n.claim_token,
          p_error: err instanceof Error ? err.message : "send_failed",
        });
      }
    }
    return NextResponse.json({ claimed: (claimed ?? []).length, sent });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "job_failed" }, { status: 500 });
  }
}
