import { NextResponse } from "next/server";
import { isDemoMode } from "@/lib/mode";
import { demoAvailability } from "@/features/demo/store";
import { createServiceClient } from "@/lib/supabase";
import { BUSINESS } from "@/data/catalogue";
import { bookingWindowDays, isDateWithinBookingWindow } from "@/features/booking/window";
export const runtime = "nodejs";
/** GET ?date=YYYY-MM-DD&durationMinutes=90 -> bookable start times (ISO +01:00). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const date = url.searchParams.get("date");
  const duration = Math.min(600, Math.max(15, Number(url.searchParams.get("durationMinutes") ?? 60)));
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return NextResponse.json({ error: "date required (YYYY-MM-DD)" }, { status: 400 });
  if (!isDateWithinBookingWindow(date)) {
    return NextResponse.json({ mode: isDemoMode() ? "demo" : "live", date, closed: false, outsideWindow: true, bookingWindowDays: bookingWindowDays(), slots: [] });
  }
  if (isDemoMode()) return NextResponse.json({ mode: "demo", ...demoAvailability(date, duration) });
  const supabase = createServiceClient();
  await supabase.rpc("expire_holds");
  const { data: resource } = await supabase.from("resources").select("id").limit(1).single();
  if (!resource) return NextResponse.json({ error: "no_resource" }, { status: 500 });
  const { data: bookings } = await supabase.from("bookings").select("starts_at,ends_at")
    .eq("resource_id", resource.id).in("status", ["held", "confirmed"])
    .gte("starts_at", `${date}T00:00:00+01:00`).lte("starts_at", `${date}T23:59:59+01:00`);
  const dow = new Date(`${date}T12:00:00+01:00`).getUTCDay();
  const closed = BUSINESS.hours.closedDays.includes(dow);
  const slots: string[] = [];
  if (!closed) {
    const [oh, om] = BUSINESS.hours.open.split(":").map(Number);
    const [ch, cm] = BUSINESS.hours.close.split(":").map(Number);
    for (let mins = oh * 60 + om; mins + duration + 15 <= ch * 60 + cm; mins += 30) {
      const iso = `${date}T${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}:00+01:00`;
      const start = +new Date(iso); const end = start + (duration + 15) * 60000;
      if (start <= Date.now() + 2 * 3600_000) continue;
      const taken = (bookings ?? []).some((b) => start < +new Date(b.ends_at) + 15 * 60000 && +new Date(b.starts_at) < end);
      if (!taken) slots.push(iso);
    }
  }
  return NextResponse.json({ mode: "live", date, closed, bookingWindowDays: bookingWindowDays(), slots });
}
