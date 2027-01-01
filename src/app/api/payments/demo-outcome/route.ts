import { NextResponse } from "next/server";
import { z } from "zod";
import { isDemoMode } from "@/lib/mode";
import { applyDemoPaymentOutcome } from "@/features/demo/store";
export const runtime = "nodejs";
const schema = z.object({ paymentReference: z.string().min(4), outcome: z.enum(["success", "failure", "pending"]) });
/** DEMO ONLY: simulates the Paystack webhook outcome for a payment attempt.
 *  Disabled entirely when Supabase/Paystack are configured. */
export async function POST(request: Request) {
  if (!isDemoMode()) return NextResponse.json({ error: "not_available_in_live_mode" }, { status: 404 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  try {
    const result = await applyDemoPaymentOutcome(parsed.data.paymentReference, parsed.data.outcome);
    return NextResponse.json({ mode: "demo", ...result });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 404 });
  }
}
