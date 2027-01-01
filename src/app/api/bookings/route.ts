import { NextResponse } from "next/server";
import { z } from "zod";
import { validateCustomerIdentifiers } from "@/features/booking/holds";
import { createServiceClient } from "@/lib/supabase";
import { rateLimit } from "@/lib/rate-limit";
import { isDemoMode } from "@/lib/mode";
import { createDemoHold } from "@/features/demo/store";
import { isDateWithinBookingWindow, lagosDateString } from "@/features/booking/window";
export const runtime = "nodejs";
const demoSchema = z.object({
  fullName: z.string().min(2).max(120), email: z.string().email(), phone: z.string().min(7).max(20),
  startsAt: z.string().min(10), notes: z.string().max(500).optional(),
  items: z.array(z.object({ slug: z.string().min(1), addOnSlugs: z.array(z.string()).default([]) })).min(1).max(4),
});
const liveSchema = z.object({
  fullName: z.string().min(2).max(120), email: z.string().email(), phone: z.string().min(7).max(20),
  resourceId: z.string().uuid(), startsAt: z.string().datetime(),
  items: z.array(z.object({ serviceId: z.string().uuid(), addOnIds: z.array(z.string().uuid()).default([]) })).min(1).max(4),
});
const KNOWN = ["hold_limit_email","hold_limit_phone","hold_rate_email","hold_rate_phone","hold_cooldown_email","hold_cooldown_phone","slot_blocked","slot_taken","outside_booking_window","service_not_available","starts_at_in_past","invalid_email","invalid_phone"];
/** Create a booking hold. Limits/overlap/pricing enforced server-side
 *  (Postgres RPC live; demo adapter mirrors the same rules). */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "unknown";
  if (!rateLimit(`bookings:${ip}`, 20, 60_000)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const body = await request.json().catch(() => null);
  if (isDemoMode()) {
    const parsed = demoSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
    try {
      return NextResponse.json({ mode: "demo", booking: createDemoHold(parsed.data) }, { status: 201 });
    } catch (err) {
      const code = err instanceof Error ? err.message : "hold_failed";
      return NextResponse.json({ error: code }, { status: KNOWN.includes(code) ? 409 : 500 });
    }
  }
  const parsed = liveSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  if (!isDateWithinBookingWindow(lagosDateString(new Date(parsed.data.startsAt)))) {
    return NextResponse.json({ error: "outside_booking_window" }, { status: 409 });
  }
  const ids = validateCustomerIdentifiers(parsed.data.email, parsed.data.phone);
  if (!ids.ok) return NextResponse.json({ error: ids.error }, { status: 400 });
  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("create_booking_hold", {
    p_full_name: parsed.data.fullName, p_email: ids.email, p_phone: ids.phone,
    p_resource_id: parsed.data.resourceId, p_starts_at: parsed.data.startsAt,
    p_items: parsed.data.items.map((i) => ({ service_id: i.serviceId, add_on_ids: i.addOnIds })),
  });
  if (error) {
    const code = KNOWN.find((k) => error.message.includes(k));
    if (code) return NextResponse.json({ error: code }, { status: 409 });
    if (error.message.includes("bookings_no_overlap") || error.code === "23P01") return NextResponse.json({ error: "slot_taken" }, { status: 409 });
    return NextResponse.json({ error: "hold_failed" }, { status: 500 });
  }
  return NextResponse.json({ mode: "live", booking: data?.[0] }, { status: 201 });
}
