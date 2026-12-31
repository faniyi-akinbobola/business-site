import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { requireCronSecret } from "@/lib/rate-limit";
import { reconcilePendingPayments } from "@/features/payments/reconcile";

export const runtime = "nodejs";

/** Scheduled job: reconcile pending Paystack payments. Idempotent and recoverable; protected by CRON_SECRET. */
export async function GET(request: Request) {
  if (!requireCronSecret(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const supabase = createServiceClient();
  try {
  const results = await reconcilePendingPayments(supabase);
  return NextResponse.json({ reconciled: results });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "job_failed" },
      { status: 500 },
    );
  }
}
