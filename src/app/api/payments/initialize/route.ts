import { NextResponse } from "next/server";
import { z } from "zod";
import { createServiceClient } from "@/lib/supabase";
import { isDemoMode } from "@/lib/mode";
import { initializeDemoPayment } from "@/features/demo/store";

export const runtime = "nodejs";

const schema = z.object({ bookingReference: z.string().min(4).max(40) });

/**
 * Initialize a Paystack deposit payment. Amount comes from the booking
 * snapshot in the database, never from the client. Each attempt gets its own
 * payment row + unique reference, so retries/duplicates are auditable.
 */
export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  if (isDemoMode()) {
    try {
      const payment = initializeDemoPayment(parsed.data.bookingReference);
      return NextResponse.json({ mode: "demo", reference: payment.reference, amountKobo: payment.amountKobo, simulated: true, note: "Demo checkout: no real payment is taken." });
    } catch (err) {
      const code = err instanceof Error ? err.message : "payment_create_failed";
      return NextResponse.json({ error: code }, { status: code === "booking_not_found" ? 404 : 409 });
    }
  }
  const supabase = createServiceClient();
  const { data: booking } = await supabase
    .from("bookings")
    .select("id, reference, status, deposit_due_kobo, hold_expires_at, customers(email_normalized)")
    .eq("reference", parsed.data.bookingReference)
    .single();
  if (!booking) return NextResponse.json({ error: "booking_not_found" }, { status: 404 });
  if (booking.status !== "held" || new Date(booking.hold_expires_at) <= new Date()) {
    return NextResponse.json({ error: "hold_expired" }, { status: 409 });
  }

  const reference = `${booking.reference}-${Date.now().toString(36)}`;
  const { error: insertError } = await supabase.from("payments").insert({
    booking_id: booking.id,
    provider: "paystack",
    reference,
    amount_kobo: booking.deposit_due_kobo,
    currency: "NGN",
    status: "initiated",
  });
  if (insertError) return NextResponse.json({ error: "payment_create_failed" }, { status: 500 });

  const secret = process.env.PAYSTACK_SECRET_KEY;
  if (!secret) {
    // Test/simulated mode until Tiffe's Paystack account is ready.
    return NextResponse.json({
      reference,
      amountKobo: booking.deposit_due_kobo,
      mode: "simulated",
      note: "PAYSTACK_SECRET_KEY not configured; no real checkout created.",
    });
  }
  const customer = booking.customers as unknown as { email_normalized: string };
  const res = await fetch("https://api.paystack.co/transaction/initialize", {
    method: "POST",
    headers: { Authorization: `Bearer ${secret}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      email: customer.email_normalized,
      amount: booking.deposit_due_kobo,
      currency: "NGN",
      reference,
      metadata: { booking_reference: booking.reference },
    }),
  });
  const json = (await res.json()) as {
    status?: boolean;
    data?: { authorization_url?: string; access_code?: string };
  };
  if (!res.ok || !json.status) {
    await supabase.from("payments").update({ status: "failed" }).eq("reference", reference);
    return NextResponse.json({ error: "paystack_initialize_failed" }, { status: 502 });
  }
  await supabase.from("payments").update({ status: "pending" }).eq("reference", reference);
  return NextResponse.json({
    reference,
    amountKobo: booking.deposit_due_kobo,
    authorizationUrl: json.data?.authorization_url,
    accessCode: json.data?.access_code,
  });
}
