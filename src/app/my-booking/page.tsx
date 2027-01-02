"use client";
import { useState } from "react";
import Link from "next/link";
import { PageShell } from "@/components/SiteChrome";
import { formatNaira } from "@/features/booking/pricing";
import Money from "@/components/Money";

interface Booking {
  reference: string; status: string; startsAt: string; depositDueKobo: number; balanceKobo: number;
  items: { name: string }[];
}
export default function MyBookingPage() {
  const [reference, setReference] = useState("");
  const [contact, setContact] = useState("");
  const [booking, setBooking] = useState<Booking | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "not-found" | "error" | "done">("idle");
  const [manageToken, setManageToken] = useState("");
  const [notice, setNotice] = useState("");

  async function lookup(e: React.FormEvent) {
    e.preventDefault(); setState("loading"); setBooking(null);
    try {
      const r = await fetch(`/api/bookings/${encodeURIComponent(reference.trim())}?contact=${encodeURIComponent(contact.trim())}`);
      const j = await r.json();
      if (r.status === 404) { setState("not-found"); return; }
      if (!r.ok) { setState("error"); return; }
      const b = j.booking;
      setManageToken(j.manageToken ?? "");
      setBooking({
        reference: b.reference, status: b.status, startsAt: b.startsAt ?? b.starts_at,
        depositDueKobo: b.depositDueKobo ?? b.deposit_due_kobo,
        balanceKobo: b.balanceKobo ?? (b.subtotal_kobo - b.deposit_due_kobo),
        items: (b.items ?? b.booking_items ?? []).map((i: { name?: string; service_name?: string }) => ({ name: i.name ?? i.service_name ?? "" })),
      });
      setState("done");
    } catch { setState("error"); }
  }

  return (
    <PageShell>
      <section className="page-hero"><div className="wrap">
        <p className="eyebrow">My Booking</p><h1>Find your booking</h1>
        <p>For your privacy, we need your booking reference plus the email or phone number you booked with.</p>
      </div></section>
      <div className="wrap booking-shell" style={{ maxWidth: 760 }}>
        <section className="panel">
          <form onSubmit={lookup}>
            <div className="field">
              <label htmlFor="ref">Booking reference</label>
              <input id="ref" value={reference} onChange={(e) => setReference(e.target.value)} placeholder="TBS-XXXXXX" required />
            </div>
            <div className="field">
              <label htmlFor="contact">Email or phone used to book</label>
              <input id="contact" value={contact} onChange={(e) => setContact(e.target.value)} required />
            </div>
            <button type="submit" className="btn btn-primary" disabled={state === "loading"}>
              {state === "loading" ? "Looking…" : "Find my booking"}
            </button>
          </form>
          {state === "not-found" && <div className="alert alert-error" role="alert">We couldn&apos;t find a booking matching those details. Check the reference and contact, then try again.</div>}
          {state === "error" && <div className="alert alert-error" role="alert">Something went wrong. Please try again in a moment.</div>}
          {state === "done" && booking && (
            <div style={{ marginTop: "1.6rem" }}>
              <p><span className={`status ${booking.status}`}>{booking.status.replaceAll("_", " ")}</span></p>
              <h2 className="serif" style={{ color: "var(--noir)" }}>{booking.items.map((i) => i.name).join(" + ")}</h2>
              <p>{new Date(booking.startsAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</p>
              <p className="muted">Reference {booking.reference} · Deposit <Money kobo={booking.depositDueKobo} /> · Balance on the day <Money kobo={booking.balanceKobo} /></p>
              <p className="muted">Free cancellation or one free reschedule up to 48 hours before your appointment (sample policy, to confirm). To reschedule, contact the studio.</p>
              {notice && <div className="alert alert-ok" role="status">{notice}</div>}
              {booking.status !== "cancelled" && booking.status !== "expired" && (
                <button type="button" className="btn btn-ghost" style={{ marginRight: ".6rem" }}
                  onClick={async () => {
                    if (!window.confirm(`Cancel booking ${booking.reference}?`)) return;
                    const r = await fetch(`/api/bookings/${encodeURIComponent(booking.reference)}/actions`, {
                      method: "POST", headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "cancel", manageToken }),
                    });
                    if (r.ok) { setBooking({ ...booking, status: "cancelled" }); setNotice("Booking cancelled. A confirmation has been sent to you."); }
                    else setNotice("We couldn't cancel online, please contact the studio and quote your reference.");
                  }}>
                  Cancel this booking
                </button>
              )}
              <Link href="/book" className="btn btn-dark">Book another appointment</Link>
            </div>
          )}
        </section>
      </div>
    </PageShell>
  );
}
