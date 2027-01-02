import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { requireCronSecret } from "@/lib/rate-limit";
import { runScheduledJob } from "@/features/jobs/runner";

export const runtime = "nodejs";
export const maxDuration = 30;

/** Scheduled job: expire holds + recovery deadlines. Idempotent and recoverable; protected by CRON_SECRET. */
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
    const result = await runScheduledJob(supabase, "expire-holds", async () => {
      const { data: expired, error } = await supabase.rpc("expire_holds");
      if (error) throw error;
      const { data: recoveries, error: recError } = await supabase.rpc("expire_recoveries");
      if (recError) throw recError;
      const expiredHolds = Number(expired ?? 0);
      const expiredRecoveries = Number(recoveries ?? 0);
      return {
        processed: expiredHolds + expiredRecoveries,
        failures: 0,
        detail: { expiredHolds, expiredRecoveries },
      };
    });
    return NextResponse.json(result, { status: result.httpStatus });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "job_failed" },
      { status: 500 },
    );
  }
}
