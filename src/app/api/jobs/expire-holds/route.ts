import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { requireCronSecret } from "@/lib/rate-limit";

export const runtime = "nodejs";

/** Scheduled job: expire holds + recovery deadlines. Idempotent and recoverable; protected by CRON_SECRET. */
export async function GET(request: Request) {
  if (!requireCronSecret(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const supabase = createServiceClient();
  try {
  const { data: expired, error } = await supabase.rpc("expire_holds");
  if (error) throw error;
  const { data: recoveries, error: recError } = await supabase.rpc("expire_recoveries");
  if (recError) throw recError;
  return NextResponse.json({ expiredHolds: expired, expiredRecoveries: recoveries });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "job_failed" },
      { status: 500 },
    );
  }
}
