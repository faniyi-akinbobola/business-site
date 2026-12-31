import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";
import { requireCronSecret } from "@/lib/rate-limit";
import { processPaymentEvents } from "@/features/payments/webhook-processor";

export const runtime = "nodejs";

/** Scheduled job: process claimed payment events. Idempotent and recoverable; protected by CRON_SECRET. */
export async function GET(request: Request) {
  if (!requireCronSecret(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  const supabase = createServiceClient();
  try {
  const results = await processPaymentEvents(supabase, `vercel:${Date.now()}`);
  return NextResponse.json({ processed: results });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "job_failed" },
      { status: 500 },
    );
  }
}
