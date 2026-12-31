import { NextResponse } from "next/server";
import { z } from "zod";
import { validateCustomerIdentifiers } from "@/features/booking/holds";
import { createServiceClient } from "@/lib/supabase";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

const schema = z.object({
  fullName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(7).max(20),
  resourceId: z.string().uuid(),
  startsAt: z.string().datetime(),
  items: z
    .array(
      z.object({
        serviceId: z.string().uuid(),
        addOnIds: z.array(z.string().uuid()).default([]),
      }),
    )
    .min(1)
    .max(4),
});

/** Create a booking hold. All limits/overlap/pricing enforced in Postgres. */
export async function POST(request: Request) {
  const ip = request.headers.get("x-forwarded-for") ?? "unknown";
  if (!rateLimit(`bookings:${ip}`, 20, 60_000)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }
  const ids = validateCustomerIdentifiers(parsed.data.email, parsed.data.phone);
  if (!ids.ok) return NextResponse.json({ error: ids.error }, { status: 400 });

  const supabase = createServiceClient();
  const { data, error } = await supabase.rpc("create_booking_hold", {
    p_full_name: parsed.data.fullName,
    p_email: ids.email,
    p_phone: ids.phone,
    p_resource_id: parsed.data.resourceId,
    p_starts_at: parsed.data.startsAt,
    p_items: parsed.data.items.map((i) => ({
      service_id: i.serviceId,
      add_on_ids: i.addOnIds,
    })),
  });
  if (error) {
    const known = [
      "hold_limit_email", "hold_limit_phone", "hold_rate_email", "hold_rate_phone",
      "hold_cooldown_email", "hold_cooldown_phone", "slot_blocked",
      "service_not_available", "starts_at_in_past",
    ];
    const code = known.find((k) => error.message.includes(k));
    if (code) return NextResponse.json({ error: code }, { status: 409 });
    if (error.message.includes("bookings_no_overlap") || error.code === "23P01") {
      return NextResponse.json({ error: "slot_taken" }, { status: 409 });
    }
    return NextResponse.json({ error: "hold_failed" }, { status: 500 });
  }
  return NextResponse.json({ booking: data?.[0] }, { status: 201 });
}
