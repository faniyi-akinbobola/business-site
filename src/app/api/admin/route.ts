import { NextResponse } from "next/server";
import { z } from "zod";
import { isDemoMode } from "@/lib/mode";
import { demoAdminState, cancelDemoBooking, rescheduleDemoBooking, updateDemoService, addDemoBlock, flushDemoNotifications } from "@/features/demo/store";
import { createServiceClient, createAnonClient } from "@/lib/supabase";
export const runtime = "nodejs";

/**
 * Admin API. Demo mode: clearly-labelled demo data, no real records.
 * Live mode: requires a Supabase Auth access token (Bearer) whose profile
 * role is owner/staff — hiding the URL is never the security.
 */
async function requireAdmin(request: Request): Promise<boolean> {
  if (isDemoMode()) return true;
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const anon = createAnonClient();
  const { data: userData } = await anon.auth.getUser(token);
  if (!userData.user) return false;
  const supabase = createServiceClient();
  const { data: profile } = await supabase.from("profiles").select("role").eq("id", userData.user.id).single();
  return profile?.role === "owner" || profile?.role === "staff";
}

export async function GET(request: Request) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (isDemoMode()) { await flushDemoNotifications(); return NextResponse.json({ mode: "demo", ...demoAdminState() }); }
  const supabase = createServiceClient();
  const [{ data: bookings }, { data: services }, { data: notifications }] = await Promise.all([
    supabase.from("bookings").select("reference,status,starts_at,ends_at,subtotal_kobo,deposit_due_kobo,customers(full_name,email_normalized,phone_normalized),booking_items(service_name)").order("starts_at").limit(200),
    supabase.from("services").select("*").order("sort_order"),
    supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(50),
  ]);
  return NextResponse.json({ mode: "live", bookings: bookings ?? [], services: services ?? [], notifications: notifications ?? [], payments: [], refunds: [], blocks: [] });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel"), reference: z.string() }),
  z.object({ action: z.literal("reschedule"), reference: z.string(), startsAt: z.string() }),
  z.object({ action: z.literal("update_service_price"), slug: z.string(), priceKobo: z.number().int().positive() }),
  z.object({ action: z.literal("add_block"), date: z.string(), reason: z.string().max(120).default("Unavailable") }),
]);
export async function POST(request: Request) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const parsed = actionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const a = parsed.data;
  try {
    if (isDemoMode()) {
      if (a.action === "cancel") await cancelDemoBooking(a.reference);
      if (a.action === "reschedule") await rescheduleDemoBooking(a.reference, a.startsAt);
      if (a.action === "update_service_price") updateDemoService(a.slug, a.priceKobo);
      if (a.action === "add_block") addDemoBlock(a.date, a.reason);
      return NextResponse.json({ mode: "demo", ok: true, ...demoAdminState() });
    }
    const supabase = createServiceClient();
    if (a.action === "cancel") {
      const { error } = await supabase.from("bookings").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("reference", a.reference);
      if (error) throw error;
    } else if (a.action === "update_service_price") {
      const { error } = await supabase.from("services").update({ price_kobo: a.priceKobo }).eq("slug", a.slug);
      if (error) throw error;
    } else {
      return NextResponse.json({ error: "not_implemented_live_yet" }, { status: 501 });
    }
    return NextResponse.json({ mode: "live", ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 409 });
  }
}
