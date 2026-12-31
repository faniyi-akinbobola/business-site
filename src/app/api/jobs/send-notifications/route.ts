import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { requireCronSecret } from "@/lib/rate-limit";

export const runtime = "nodejs";

/** Scheduled job: claim and send queued notifications. Idempotent and recoverable; protected by CRON_SECRET. */
export async function GET(request: Request) {
  if (!requireCronSecret(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const supabase = createServiceClient();
  try {
  const { data: claimed, error } = await supabase.rpc("claim_notifications", {
    p_worker: `vercel:${Date.now()}`, p_limit: 50, p_lease_seconds: 120,
  });
  if (error) throw error;
  // Phase 1: no email provider wired yet. Claimed rows are failed back with
  // backoff rather than silently dropped; Phase 2 connects the sender.
  for (const n of claimed ?? []) {
    await supabase.rpc("fail_notification", {
      p_id: n.id, p_claim_token: n.claim_token, p_error: "sender_not_configured_phase1",
    });
  }
  return NextResponse.json({ claimed: (claimed ?? []).length, note: "sender arrives in Phase 2" });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "job_failed" },
      { status: 500 },
    );
  }
}
