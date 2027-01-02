import { NextResponse } from "next/server";
import { z } from "zod";
import { isDemoMode } from "@/lib/mode";
import { demoAdminState, cancelDemoBooking, rescheduleDemoBooking, updateDemoService, updateDemoServiceDetails, createDemoService, setDemoServiceActive, addDemoBlock, flushDemoNotifications } from "@/features/demo/store";
import { createServiceSchema, uniqueServiceSlug } from "@/features/admin/service-input";
import { createServiceClient } from "@/lib/supabase";
import { requireAdmin } from "@/lib/admin-auth";
export const runtime = "nodejs";

/**
 * Admin API. Authorization is enforced server-side on every request via
 * requireAdmin (Supabase Auth + owner/staff role live; login-gated demo
 * cookie in explicit non-production demo mode; rejected when production
 * setup is missing). Hiding the URL is never the security.
 */

export async function GET(request: Request) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (isDemoMode()) { await flushDemoNotifications(); return NextResponse.json({ mode: "demo", ...demoAdminState() }); }
  const supabase = createServiceClient();
  const [{ data: bookings }, { data: services }, { data: notifications }] = await Promise.all([
    supabase.from("bookings").select("reference,status,starts_at,ends_at,subtotal_kobo,deposit_due_kobo,customers(full_name,email_normalized,phone_normalized),booking_items(service_name)").order("starts_at").limit(200),
    supabase.from("services").select("*, service_categories(slug)").order("sort_order"),
    supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(50),
  ]);
  return NextResponse.json({ mode: "live", bookings: bookings ?? [], services: (services ?? []).map((s: Record<string, unknown>) => ({ ...s, category: (s.service_categories as { slug?: string } | null)?.slug ?? "" })), notifications: notifications ?? [], payments: [], refunds: [], blocks: [] });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel"), reference: z.string() }),
  z.object({ action: z.literal("reschedule"), reference: z.string(), startsAt: z.string() }),
  z.object({ action: z.literal("update_service_price"), slug: z.string(), priceKobo: z.number().int().positive() }),
  z.object({ action: z.literal("add_block"), date: z.string(), reason: z.string().max(120).default("Unavailable") }),
  z.object({ action: z.literal("create_service"), service: createServiceSchema }),
  z.object({ action: z.literal("update_service"), slug: z.string(), service: createServiceSchema }),
  z.object({ action: z.literal("set_service_active"), slug: z.string(), isActive: z.boolean() }),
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
      if (a.action === "create_service") createDemoService(a.service);
      if (a.action === "update_service") updateDemoServiceDetails(a.slug, a.service);
      if (a.action === "set_service_active") setDemoServiceActive(a.slug, a.isActive);
      return NextResponse.json({ mode: "demo", ok: true, ...demoAdminState() });
    }
    const supabase = createServiceClient();
    if ((a.action === "create_service" || a.action === "update_service") && a.service.imageUrl?.startsWith("data:")) {
      return NextResponse.json({ error: "image_upload_required" }, { status: 400 });
    }
    if (a.action === "cancel") {
      const { error } = await supabase.from("bookings").update({ status: "cancelled", cancelled_at: new Date().toISOString() }).eq("reference", a.reference);
      if (error) throw error;
    } else if (a.action === "update_service_price") {
      const { error } = await supabase.from("services").update({ price_kobo: a.priceKobo }).eq("slug", a.slug);
      if (error) throw error;
    } else if (a.action === "create_service") {
      const { data: cat, error: catErr } = await supabase.from("service_categories").select("id").eq("slug", a.service.category).single();
      if (catErr || !cat) throw new Error("category_not_found");
      const { data: existing } = await supabase.from("services").select("slug");
      const slug = uniqueServiceSlug(a.service.name, (existing ?? []).map((s: { slug: string }) => s.slug));
      const { error } = await supabase.from("services").insert({
        category_id: cat.id, slug, name: a.service.name, description: a.service.description || null,
        price_kobo: a.service.priceKobo, duration_minutes: a.service.durationMinutes,
        cleanup_buffer_minutes: 15, deposit_type: a.service.depositType,
        deposit_value: a.service.depositValue, is_active: a.service.isActive,
        image_url: a.service.imageUrl ?? null,
        preparation_instructions: a.service.preparationInstructions || null,
      });
      if (error) throw error;
    } else if (a.action === "update_service") {
      const { data: cat, error: catErr } = await supabase.from("service_categories").select("id").eq("slug", a.service.category).single();
      if (catErr || !cat) throw new Error("category_not_found");
      const { error } = await supabase.from("services").update({
        category_id: cat.id, name: a.service.name, description: a.service.description || null,
        price_kobo: a.service.priceKobo, duration_minutes: a.service.durationMinutes,
        deposit_type: a.service.depositType, deposit_value: a.service.depositValue,
        is_active: a.service.isActive, image_url: a.service.imageUrl ?? null,
        preparation_instructions: a.service.preparationInstructions || null,
        updated_at: new Date().toISOString(),
      }).eq("slug", a.slug);
      if (error) throw error;
    } else if (a.action === "set_service_active") {
      const { error } = await supabase.from("services").update({ is_active: a.isActive }).eq("slug", a.slug);
      if (error) throw error;
    } else {
      return NextResponse.json({ error: "not_implemented_live_yet" }, { status: 501 });
    }
    return NextResponse.json({ mode: "live", ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "failed" }, { status: 409 });
  }
}
