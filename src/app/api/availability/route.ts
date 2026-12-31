import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase";

export const runtime = "nodejs";

/**
 * Availability for a resource/day: business hours minus blocks minus
 * blocking bookings (held-unexpired + confirmed), buffer-inclusive.
 * Phase 1 returns busy ranges; slot generation UI arrives in Phase 2.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const resourceId = url.searchParams.get("resourceId");
  const date = url.searchParams.get("date"); // YYYY-MM-DD (Africa/Lagos)
  if (!resourceId || !date) {
    return NextResponse.json({ error: "resourceId and date required" }, { status: 400 });
  }
  const supabase = createServiceClient();
  await supabase.rpc("expire_holds");
  const dayStart = `${date}T00:00:00+01:00`;
  const dayEnd = `${date}T23:59:59+01:00`;
  const [{ data: bookings }, { data: blocks }, { data: hours }] = await Promise.all([
    supabase
      .from("bookings")
      .select("reserved_range,status")
      .eq("resource_id", resourceId)
      .in("status", ["held", "confirmed"])
      .gte("starts_at", dayStart)
      .lte("starts_at", dayEnd),
    supabase
      .from("availability_blocks")
      .select("blocked_range,reason")
      .eq("resource_id", resourceId),
    supabase.from("business_hours").select("*").eq("resource_id", resourceId),
  ]);
  return NextResponse.json({
    date,
    businessHours: hours ?? [],
    busy: (bookings ?? []).map((b) => b.reserved_range),
    blocks: blocks ?? [],
  });
}
