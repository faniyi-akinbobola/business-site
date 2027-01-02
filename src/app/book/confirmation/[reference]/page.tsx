"use client";
import { use, useEffect, useState } from "react";
import Link from "next/link";
import { PageShell } from "@/components/SiteChrome";
import { formatNaira } from "@/features/booking/pricing";
import Money from "@/components/Money";

interface Booking {
  reference: string; status: string; startsAt: string;
  depositDueKobo: number; balanceKobo: number; subtotalKobo: number;
  items: { name: string; preparationInstructions?: string }[]; customer?: { name: string; email: string };
}
export default function ConfirmationPage({ params }: { params: Promise<{ reference: string }> }) {
  const { reference } = use(params);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [contact, setContact] = useState("");
  const [state, setState] = useState<"loading" | "need-contact" | "error" | "done">("loading");

  async function load(c: string) {
    setState("loading");
    try {
      const r = await fetch(`/api/bookings/${reference}?contact=${encodeURIComponent(c)}`);
      const j = await r.json();
      if (!r.ok) { setState("need-contact"); return; }
      const b = j.booking;
      setBooking({
        reference: b.reference, status: b.status,
        startsAt: b.startsAt ?? b.starts_at,
        depositDueKobo: b.depositDueKobo ?? b.deposit_due_kobo,
        balanceKobo: b.balanceKobo ?? (b.subtotal_kobo - b.deposit_due_kobo),
        subtotalKobo: b.subtotalKobo ?? b.subtotal_kobo,
        items: (b.items ?? b.booking_items ?? []).map((i: { name?: string; service_name?: string; preparationInstructions?: string; preparation_instructions?: string }) => ({ name: i.name ?? i.service_name ?? "", preparationInstructions: i.preparationInstructions ?? i.preparation_instructions ?? "" })),
        customer: b.customer,
      });
      setState("done");
    } catch { setState("error"); }
  }
  useEffect(() => {
    const saved = sessionStorage.getItem("bookingContact");
    if (saved) { setContact(saved); void load(saved); } else setState("need-contact");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reference]);

  return (
    <PageShell>
      <div className="wrap booking-shell" style={{ maxWidth: 760 }}>
        {state === "loading" && <div className="panel"><div className="spinner" role="status" aria-label="Loading booking" /></div>}
        {state === "need-contact" && (
          <section className="panel">
            <h2>Verify it&apos;s you</h2>
            <p className="muted">Enter the email or phone number used for booking <strong>{reference}</strong> to see the confirmation.</p>
            <form onSubmit={(e) => { e.preventDefault(); void load(contact); }}>
              <div className="field">
                <label htmlFor="contact">Email or phone</label>
                <input id="contact" value={contact} onChange={(e) => setContact(e.target.value)} autoComplete="email" />
              </div>
              <button type="submit" className="btn btn-primary">View confirmation</button>
            </form>
          </section>
        )}
        {state === "error" && <div className="panel"><div className="alert alert-error" role="alert">We couldn&apos;t load this booking. Please try again.</div></div>}
        {state === "done" && booking && (
          <section className="panel" aria-labelledby="confirmed">
            {booking.status === "confirmed" ? (
              <>
                <div className="confirm-badge" aria-hidden="true">✓</div>
                <h2 id="confirmed">You&apos;re booked{booking.customer ? `, ${booking.customer.name.split(" ")[0]}` : ""}.</h2>
                <p className="muted">Confirmation and payment receipt have been emailed to you. Tiffe has been notified too.</p>
              </>
            ) : (
              <>
                <h2 id="confirmed">Booking {booking.status.replaceAll("_", " ")}</h2>
                <p className="muted">This booking isn&apos;t confirmed yet. If you just paid, give it a few seconds and refresh, we confirm from Paystack directly.</p>
              </>
            )}
            <dl style={{ display: "grid", gap: ".6rem", margin: "1.4rem 0" }}>
              <div><dt className="muted">Services</dt><dd style={{ margin: 0, fontWeight: 700 }}>{booking.items.map((i) => i.name).join(" + ")}</dd></div>
              <div><dt className="muted">When</dt><dd style={{ margin: 0, fontWeight: 700 }}>{new Date(booking.startsAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</dd></div>
              <div><dt className="muted">Reference</dt><dd style={{ margin: 0, fontWeight: 700 }}>{booking.reference}</dd></div>
              <div><dt className="muted">Deposit paid</dt><dd style={{ margin: 0, fontWeight: 700 }}><Money kobo={booking.depositDueKobo} /></dd></div>
              <div><dt className="muted">Balance on the day</dt><dd style={{ margin: 0, fontWeight: 700 }}><Money kobo={booking.balanceKobo} /></dd></div>
            </dl>
            {booking.items.some((i) => i.preparationInstructions) && (
              <div className="prep-panel">
                <h3>Before your appointment</h3>
                {booking.items.filter((i) => i.preparationInstructions).map((i) => (
                  <p key={i.name}><strong>{i.name}:</strong> {i.preparationInstructions}</p>
                ))}
              </div>
            )}
            <div className="flow-actions">
              <Link href="/my-booking" className="btn btn-dark">Manage my booking</Link>
              <Link href="/" className="btn btn-ghost">Back home</Link>
            </div>
          </section>
        )}
      </div>
    </PageShell>
  );
}
