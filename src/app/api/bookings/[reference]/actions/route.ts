import { NextResponse } from "next/server";
import { z } from "zod";
import { isDemoMode } from "@/lib/mode";
import { cancelDemoBooking } from "@/features/demo/store";
import { createServiceClient } from "@/lib/supabase";
import { rateLimit } from "@/lib/rate-limit";
import { verifyLookupToken } from "@/lib/lookup-token";
export const runtime = "nodejs";

/**
 * Sensitive guest actions. Require the short-lived manage token issued by
 * the verified lookup (reference + email/phone); a reference alone, or a
 * token for another booking, can never mutate a booking. Rate limited.
 */
const schema = z.object({
  action: z.literal("cancel"),
  manageToken: z.string().min(10),
});

export async function POST(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  const ip = request.headers.get("x-forwarded-for") ?? "unknown";
  if (!rateLimit(`booking-actions:${ip}`, 20, 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const { reference } = await params;
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  if (!verifyLookupToken(parsed.data.manageToken, reference)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  try {
    if (isDemoMode()) {
      const booking = await cancelDemoBooking(reference);
      return NextResponse.json({ mode: "demo", ok: true, booking });
    }
    const supabase = createServiceClient();
    const { data, error } = await supabase
      .from("bookings")
      .update({ status: "cancelled", cancelled_at: new Date().toISOString() })
      .eq("reference", reference)
      .in("status", ["held", "confirmed"])
      .select("reference,status")
      .single();
    if (error || !data) return NextResponse.json({ error: "not_cancellable" }, { status: 409 });
    return NextResponse.json({ mode: "live", ok: true, booking: data });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 409 });
  }
}
