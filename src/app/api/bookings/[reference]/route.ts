import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/mode";
import { getDemoBooking } from "@/features/demo/store";
import { createServiceClient } from "@/lib/supabase";
import { rateLimit } from "@/lib/rate-limit";
import { issueLookupToken } from "@/lib/lookup-token";
export const runtime = "nodejs";
/** Verified lookup: reference + matching email/phone. Generic 404 otherwise. */
export async function GET(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  const ip = request.headers.get("x-forwarded-for") ?? "unknown";
  if (!rateLimit(`lookup:${ip}`, 30, 60_000)) return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  const { reference } = await params;
  const contact = new URL(request.url).searchParams.get("contact") ?? "";
  if (!contact) return NextResponse.json({ error: "not_found" }, { status: 404 });
  if (isDemoMode()) {
    const booking = getDemoBooking(reference, contact);
    if (!booking) return NextResponse.json({ error: "not_found" }, { status: 404 });
    return NextResponse.json({ mode: "demo", booking, manageToken: issueLookupToken(reference) });
  }
  const supabase = createServiceClient();
  const { data: booking } = await supabase.from("bookings")
    .select("reference,status,starts_at,ends_at,subtotal_kobo,deposit_due_kobo,hold_expires_at,customers(full_name,email_normalized,phone_normalized),booking_items(service_name,category_slug,price_kobo,duration_minutes,add_ons_snapshot)")
    .eq("reference", reference).single();
  const c = booking?.customers as unknown as { email_normalized: string; phone_normalized: string } | undefined;
  const normalized = contact.trim().toLowerCase();
  if (!booking || !c || (c.email_normalized !== normalized && c.phone_normalized !== contact.trim() && c.phone_normalized !== contact.trim().replace(/^0/, "+234"))) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }
  return NextResponse.json({ mode: "live", booking, manageToken: issueLookupToken(reference) });
}
