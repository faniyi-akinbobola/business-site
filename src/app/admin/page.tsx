"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { DemoBanner, SiteHeader } from "@/components/SiteChrome";
import { formatNaira } from "@/features/booking/pricing";

interface AdminBooking {
  reference: string; status: string; startsAt?: string; starts_at?: string;
  depositDueKobo?: number; deposit_due_kobo?: number; balanceKobo?: number; subtotal_kobo?: number;
  customer?: { name: string; email: string; phone: string };
  customers?: { full_name: string; email_normalized: string; phone_normalized: string };
  items?: { name: string }[]; booking_items?: { service_name: string }[];
}
interface AdminState {
  mode: string; bookings: AdminBooking[];
  services: { slug: string; name: string; category?: string; priceKobo?: number; price_kobo?: number; durationMinutes?: number; duration_minutes?: number }[];
  notifications: { id: number | string; template: string; recipient: string; subject?: string; status: string }[];
  refunds: { paymentReference: string; amountKobo: number; reason: string; status: string }[];
  blocks: { date: string; reason: string }[];
}
const label = (iso?: string) => iso ? new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";

export default function AdminPage() {
  const router = useRouter();
  const [state, setState] = useState<AdminState | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [reschedule, setReschedule] = useState<Record<string, string>>({});
  const [blockDate, setBlockDate] = useState("");

  const headers = useCallback((): Record<string, string> => {
    const token = sessionStorage.getItem("adminAccessToken");
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, []);
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin", { headers: headers() });
      if (r.status === 401 || r.status === 503) { router.replace("/admin/login"); return; }
      setState(await r.json());
    } catch { setError("load_failed"); }
  }, [headers, router]);
  useEffect(() => { void load(); }, [load]);

  async function act(body: Record<string, unknown>, message: string) {
    setNotice(""); setError("");
    const r = await fetch("/api/admin", {
      method: "POST", headers: { "Content-Type": "application/json", ...headers() },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    if (!r.ok) { setError(j.error ?? "action_failed"); return; }
    setNotice(message);
    if (j.bookings) setState(j); else await load();
  }

  if (error === "unauthorized") {
    return (<><DemoBanner /><SiteHeader /><main><div className="wrap booking-shell" style={{ maxWidth: 560 }}>
      <section className="panel"><h2>Sign in required</h2>
      <p className="muted">Admin access is verified server-side. Please sign in with your owner account.</p>
      <Link href="/admin/login" className="btn btn-primary">Go to sign in</Link></section>
    </div></main></>);
  }
  const bookings = state?.bookings ?? [];
  const confirmed = bookings.filter((b) => b.status === "confirmed");
  const deposits = confirmed.reduce((s, b) => s + (b.depositDueKobo ?? b.deposit_due_kobo ?? 0), 0);

  return (
    <><DemoBanner /><SiteHeader />
    <main><div className="wrap booking-shell">
      <p className="eyebrow">Studio admin {state?.mode === "demo" ? "· demo data" : ""}</p>
      <h1 className="serif" style={{ color: "var(--noir)", fontSize: "2.6rem", margin: ".3rem 0 1.6rem" }}>Bookings &amp; business</h1>
      {error && error !== "unauthorized" && <div className="alert alert-error" role="alert">Action failed: {error.replaceAll("_", " ")}. Please try again.</div>}
      {notice && <div className="alert alert-ok" role="status">{notice}</div>}
      {!state && !error && <div className="spinner" role="status" aria-label="Loading admin" />}
      {state && (
        <div className="stack">
          <div className="admin-stats">
            <div className="stat-card"><strong>{confirmed.length}</strong>Confirmed bookings</div>
            <div className="stat-card"><strong>{bookings.filter((b) => b.status === "held").length}</strong>Active holds</div>
            <div className="stat-card"><strong>{formatNaira(deposits)}</strong>Deposits secured</div>
            <div className="stat-card"><strong>{state.refunds.length}</strong>Refunds queued</div>
          </div>

          <section className="panel" aria-labelledby="admin-bookings">
            <h2 id="admin-bookings">Bookings</h2>
            {bookings.length === 0 ? <p className="muted">No bookings yet. New bookings appear here the moment a deposit is confirmed.</p> : (
              <div className="table-scroll"><table className="admin-table">
                <thead><tr><th>When</th><th>Customer</th><th>Services</th><th>Status</th><th>Deposit / balance</th><th>Actions</th></tr></thead>
                <tbody>
                  {bookings.map((b) => (
                    <tr key={b.reference}>
                      <td>{label(b.startsAt ?? b.starts_at)}<br /><span className="muted">{b.reference}</span></td>
                      <td>{b.customer?.name ?? b.customers?.full_name}<br /><span className="muted">{b.customer?.email ?? b.customers?.email_normalized}<br />{b.customer?.phone ?? b.customers?.phone_normalized}</span></td>
                      <td>{(b.items?.map((i) => i.name) ?? b.booking_items?.map((i) => i.service_name) ?? []).join(" + ")}</td>
                      <td><span className={`status ${b.status}`}>{b.status.replaceAll("_", " ")}</span></td>
                      <td>{formatNaira(b.depositDueKobo ?? b.deposit_due_kobo ?? 0)} / {formatNaira(b.balanceKobo ?? ((b.subtotal_kobo ?? 0) - (b.deposit_due_kobo ?? 0)))}</td>
                      <td>
                        {b.status !== "cancelled" && b.status !== "expired" && (
                          <>
                            <input type="datetime-local" aria-label={`New time for ${b.reference}`}
                              value={reschedule[b.reference] ?? ""}
                              onChange={(e) => setReschedule({ ...reschedule, [b.reference]: e.target.value })}
                              style={{ display: "block", marginBottom: ".4rem", font: "inherit", padding: ".4rem", borderRadius: 8, border: "1px solid var(--line)" }} />
                            <button type="button" className="small-btn" disabled={!reschedule[b.reference]}
                              onClick={() => void act({ action: "reschedule", reference: b.reference, startsAt: new Date(reschedule[b.reference]).toISOString() }, `Rescheduled ${b.reference}; customer notified.`)}>
                              Reschedule
                            </button>
                            <button type="button" className="small-btn danger"
                              onClick={() => { if (window.confirm(`Cancel booking ${b.reference}?`)) void act({ action: "cancel", reference: b.reference }, `Cancelled ${b.reference}; customer notified.`); }}>
                              Cancel
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </section>

          <section className="panel" aria-labelledby="admin-services">
            <h2 id="admin-services">Services &amp; pricing <span className="chip">sample menu</span></h2>
            <div className="table-scroll"><table className="admin-table">
              <thead><tr><th>Service</th><th>Category</th><th>Duration</th><th>Price (₦)</th><th></th></tr></thead>
              <tbody>
                {state.services.map((s) => {
                  const price = s.priceKobo ?? s.price_kobo ?? 0;
                  return (
                    <tr key={s.slug}>
                      <td>{s.name}</td><td>{s.category ?? ""}</td>
                      <td>{s.durationMinutes ?? s.duration_minutes} min</td>
                      <td><input type="number" min="1" aria-label={`Price for ${s.name}`}
                        value={prices[s.slug] ?? String(price / 100)}
                        onChange={(e) => setPrices({ ...prices, [s.slug]: e.target.value })}
                        style={{ width: 110, font: "inherit", padding: ".4rem", borderRadius: 8, border: "1px solid var(--line)" }} /></td>
                      <td><button type="button" className="small-btn"
                        onClick={() => void act({ action: "update_service_price", slug: s.slug, priceKobo: Math.round(Number(prices[s.slug] ?? price / 100) * 100) }, `Updated ${s.name} price.`)}>
                        Save</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
            <p className="muted" style={{ fontSize: ".88rem" }}>Price changes apply to new bookings only — existing bookings keep their snapshot.</p>
          </section>

          <section className="panel" aria-labelledby="admin-availability">
            <h2 id="admin-availability">Availability blocks</h2>
            <p className="muted">Block a full day (holiday, personal day). Blocked days disappear from customer availability immediately.</p>
            <div style={{ display: "flex", gap: ".7rem", flexWrap: "wrap", alignItems: "center" }}>
              <input type="date" aria-label="Date to block" value={blockDate} onChange={(e) => setBlockDate(e.target.value)}
                style={{ font: "inherit", padding: ".6rem", borderRadius: 10, border: "1px solid var(--line)" }} />
              <button type="button" className="btn btn-dark" disabled={!blockDate}
                onClick={() => void act({ action: "add_block", date: blockDate, reason: "Unavailable" }, `Blocked ${blockDate}.`)}>
                Block day
              </button>
            </div>
            {state.blocks.length > 0 && <ul>{state.blocks.map((b) => <li key={b.date}>{b.date} — {b.reason}</li>)}</ul>}
          </section>

          <section className="panel" aria-labelledby="admin-notifications">
            <h2 id="admin-notifications">Notifications</h2>
            {state.notifications.length === 0 ? <p className="muted">No notifications yet. Booking confirmations, payment receipts and new-booking alerts will appear here.</p> : (
              <div className="table-scroll"><table className="admin-table">
                <thead><tr><th>Template</th><th>To</th><th>Subject</th><th>Status</th></tr></thead>
                <tbody>
                  {state.notifications.map((n) => (
                    <tr key={String(n.id)}>
                      <td>{n.template.replaceAll("_", " ")}</td><td>{n.recipient}</td>
                      <td>{n.subject ?? ""}</td><td><span className={`status ${n.status}`}>{n.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
            {state.mode === "demo" && <p className="muted" style={{ fontSize: ".88rem" }}>Demo mode: notifications are simulated and logged here. With RESEND_API_KEY set, they send as real email.</p>}
          </section>
        </div>
      )}
    </div></main></>
  );
}
