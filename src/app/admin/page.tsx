"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AdminShell, { AdminIcons } from "@/components/admin/AdminShell";
import { formatNaira } from "@/features/booking/pricing";
import { pageNumbers, paginate } from "@/features/admin/pagination";

interface AdminBooking {
  reference: string; status: string; startsAt?: string; starts_at?: string;
  depositDueKobo?: number; deposit_due_kobo?: number; balanceKobo?: number; subtotal_kobo?: number;
  customer?: { name: string; email: string; phone: string };
  customers?: { full_name: string; email_normalized: string; phone_normalized: string };
  items?: { name: string }[]; booking_items?: { service_name: string }[];
}
interface AdminService {
  slug: string; name: string; category?: string; description?: string;
  priceKobo?: number; price_kobo?: number; durationMinutes?: number; duration_minutes?: number;
  depositType?: string; deposit_type?: string; depositValue?: number; deposit_value?: number;
  isActive?: boolean; is_active?: boolean;
}
interface AdminState {
  mode: string; bookings: AdminBooking[]; services: AdminService[];
  notifications: { id: number | string; template: string; recipient: string; subject?: string; status: string }[];
  refunds: { paymentReference: string; amountKobo: number; reason: string; status: string }[];
  blocks: { date: string; reason: string }[];
}
const label = (iso?: string) => iso ? new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }) : "";
const timeLabel = (iso?: string) => iso ? new Date(iso).toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit" }) : "";
const lagosDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" });
function greeting() {
  const hour = Number(new Date().toLocaleString("en-GB", { timeZone: "Africa/Lagos", hour: "numeric", hour12: false }));
  return hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
}
const serviceActive = (s: AdminService) => (s.isActive ?? s.is_active) !== false;

function Pagination({ page, pageCount, from, to, total, label, onPage }: {
  page: number; pageCount: number; from: number; to: number; total: number;
  label: string; onPage: (p: number) => void;
}) {
  if (total === 0) return null;
  return (
    <nav className="pagination" aria-label={`${label} pagination`}>
      <span className="pagination-info">Showing {from} to {to} of {total}</span>
      <span className="pagination-controls">
        <button type="button" className="small-btn" disabled={page <= 1} onClick={() => onPage(page - 1)}>Prev</button>
        {pageNumbers(page, pageCount).map((n, i) =>
          n === "…" ? <span key={`gap-${i}`} className="pagination-gap" aria-hidden="true">…</span> : (
            <button key={n} type="button" className={`small-btn${n === page ? " is-current" : ""}`}
              aria-current={n === page ? "page" : undefined} onClick={() => onPage(n)}>{n}</button>
          ))}
        <button type="button" className="small-btn" disabled={page >= pageCount} onClick={() => onPage(page + 1)}>Next</button>
      </span>
    </nav>
  );
}

export default function AdminPage() {
  const router = useRouter();
  const [state, setState] = useState<AdminState | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [reschedule, setReschedule] = useState<Record<string, string>>({});
  const [blockDate, setBlockDate] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: "", category: "hair", description: "", duration: "90", price: "", depositType: "percentage", depositValue: "30", isActive: true });
  const [formError, setFormError] = useState("");
  const [bookingPage, setBookingPage] = useState(1);
  const [bookingStatus, setBookingStatus] = useState("all");
  const [servicePage, setServicePage] = useState(1);
  const [serviceCategory, setServiceCategory] = useState("all");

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

  async function act(body: Record<string, unknown>, message: string): Promise<boolean> {
    setNotice(""); setError("");
    const r = await fetch("/api/admin", {
      method: "POST", headers: { "Content-Type": "application/json", ...headers() },
      body: JSON.stringify(body),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setError(j.error ?? "action_failed"); return false; }
    setNotice(message);
    if (j.bookings) setState(j); else await load();
    return true;
  }

  async function addService(e: React.FormEvent) {
    e.preventDefault(); setFormError("");
    const priceNaira = Number(form.price);
    const duration = Number(form.duration);
    const depositValue = form.depositType === "fixed" ? Math.round(Number(form.depositValue) * 100) : Number(form.depositValue);
    if (form.name.trim().length < 2) return setFormError("Give the service a name.");
    if (!Number.isFinite(priceNaira) || priceNaira <= 0) return setFormError("Enter a price above zero.");
    if (!Number.isInteger(duration) || duration < 15 || duration > 720) return setFormError("Duration must be between 15 minutes and 12 hours.");
    if (form.depositType === "percentage" && (depositValue < 1 || depositValue > 100)) return setFormError("Deposit percentage must be between 1 and 100.");
    if (form.depositType === "fixed" && (depositValue <= 0 || depositValue > priceNaira * 100)) return setFormError("Fixed deposit must be above zero and no more than the price.");
    const ok = await act({
      action: "create_service",
      service: {
        name: form.name.trim(), category: form.category, description: form.description.trim(),
        durationMinutes: duration, priceKobo: Math.round(priceNaira * 100),
        depositType: form.depositType, depositValue, isActive: form.isActive,
      },
    }, `${form.name.trim()} added to the ${form.category === "hair" ? "Hair" : "Makeup"} menu${form.isActive ? " and live for booking" : " as inactive"}.`);
    if (ok) {
      setForm({ name: "", category: form.category, description: "", duration: "90", price: "", depositType: "percentage", depositValue: "30", isActive: true });
      setShowAdd(false);
    }
  }

  const demo = state?.mode === "demo";
  const bookings = state?.bookings ?? [];
  const confirmed = bookings.filter((b) => b.status === "confirmed");
  const deposits = confirmed.reduce((s, b) => s + (b.depositDueKobo ?? b.deposit_due_kobo ?? 0), 0);
  const today = lagosDay(new Date());
  const agenda = confirmed.filter((b) => lagosDay(new Date(b.startsAt ?? b.starts_at ?? "")) === today);
  const upcoming = confirmed.filter((b) => +new Date(b.startsAt ?? b.starts_at ?? 0) > Date.now()).slice(0, 3);
  const todayLabel = new Date().toLocaleDateString("en-NG", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const bookingStatuses = [...new Set(bookings.map((b) => b.status))];
  const filteredBookings = bookingStatus === "all" ? bookings : bookings.filter((b) => b.status === bookingStatus);
  const bookingList = paginate(filteredBookings, bookingPage);
  const allServices = state?.services ?? [];
  const filteredServices = serviceCategory === "all" ? allServices : allServices.filter((s) => (s.category ?? "") === serviceCategory);
  const serviceList = paginate(filteredServices, servicePage);

  return (
    <AdminShell demo={demo}>
      <section id="overview" className="admin-section">
        <p className="eyebrow">Studio admin{demo ? " · demo data" : ""}</p>
        <h1 className="admin-greeting">{greeting()}, Tiffe.</h1>
        <p className="admin-date">{todayLabel}. {!state ? "Loading your studio…" : agenda.length > 0
          ? `You have ${agenda.length} confirmed ${agenda.length === 1 ? "appointment" : "appointments"} today.`
          : upcoming.length > 0
            ? `Nothing in the chair today. Next up is ${label(upcoming[0].startsAt ?? upcoming[0].starts_at)}.`
            : "A clear diary. New bookings will land here the moment a deposit is confirmed."}</p>
        {error && <div className="alert alert-error" role="alert">Something failed: {error.replaceAll("_", " ")}. Please try again.</div>}
        {notice && <div className="alert alert-ok" role="status">{notice}</div>}
        {!state && !error && <div className="spinner" role="status" aria-label="Loading admin" />}
        {state && (
          <>
            <div className="admin-stats">
              <div className="stat-card"><span className="stat-icon">{AdminIcons.bookings}</span><strong>{confirmed.length}</strong>Confirmed bookings</div>
              <div className="stat-card"><span className="stat-icon">{AdminIcons.availability}</span><strong>{bookings.filter((b) => b.status === "held").length}</strong>Active holds</div>
              <div className="stat-card"><span className="stat-icon">{AdminIcons.wallet}</span><strong>{formatNaira(deposits)}</strong>Deposits secured</div>
              <div className="stat-card"><span className="stat-icon">{AdminIcons.notifications}</span><strong>{state.refunds.length}</strong>Refunds queued</div>
            </div>
            <section className="panel agenda-panel" aria-labelledby="admin-agenda">
              <h2 id="admin-agenda">Today at the studio</h2>
              {agenda.length === 0 ? (
                <p className="empty-note">{AdminIcons.sparkle}<span>No appointments today. A good day for content, restocking, or rest. Upcoming bookings are in the diary below.</span></p>
              ) : (
                <ul className="agenda-list">
                  {agenda.map((b) => (
                    <li key={b.reference}>
                      <span className="agenda-time">{timeLabel(b.startsAt ?? b.starts_at)}</span>
                      <span><strong>{b.customer?.name ?? b.customers?.full_name}</strong><br />
                        <span className="muted">{(b.items?.map((i) => i.name) ?? b.booking_items?.map((i) => i.service_name) ?? []).join(" + ")} · {b.reference}</span></span>
                      <span className={`status ${b.status}`}>{b.status}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </section>

      {state && (
        <div className="stack">
          <section id="bookings" className="panel admin-section" aria-labelledby="admin-bookings">
            <div className="panel-head">
              <h2 id="admin-bookings">Bookings</h2>
              <label className="filter-field">Status
                <select value={bookingStatus} onChange={(e) => { setBookingStatus(e.target.value); setBookingPage(1); }}>
                  <option value="all">All bookings</option>
                  {bookingStatuses.map((s) => <option key={s} value={s}>{s.replaceAll("_", " ")}</option>)}
                </select>
              </label>
            </div>
            {filteredBookings.length === 0 ? <p className="empty-note">{AdminIcons.bookings}<span>{bookings.length === 0 ? "No bookings yet. Share your booking link and the first deposit will appear here, confirmed and paid." : "No bookings with this status."}</span></p> : (
              <>
              
              <div className="table-scroll"><table className="admin-table">
                <thead><tr><th>When</th><th>Customer</th><th>Services</th><th>Status</th><th>Deposit / balance</th><th>Actions</th></tr></thead>
                <tbody>
                  {bookingList.items.map((b) => (
                    <tr key={b.reference}>
                      <td data-label="When">{label(b.startsAt ?? b.starts_at)}<br /><span className="muted">{b.reference}</span></td>
                      <td data-label="Customer">{b.customer?.name ?? b.customers?.full_name}<br /><span className="muted">{b.customer?.email ?? b.customers?.email_normalized}<br />{b.customer?.phone ?? b.customers?.phone_normalized}</span></td>
                      <td data-label="Services">{(b.items?.map((i) => i.name) ?? b.booking_items?.map((i) => i.service_name) ?? []).join(" + ")}</td>
                      <td data-label="Status"><span className={`status ${b.status}`}>{b.status.replaceAll("_", " ")}</span></td>
                      <td data-label="Deposit / balance">{formatNaira(b.depositDueKobo ?? b.deposit_due_kobo ?? 0)} / {formatNaira(b.balanceKobo ?? ((b.subtotal_kobo ?? 0) - (b.deposit_due_kobo ?? 0)))}</td>
                      <td data-label="Actions" className="cell-actions">
                        {b.status !== "cancelled" && b.status !== "expired" && (
                          <>
                            <input type="datetime-local" aria-label={`New time for ${b.reference}`}
                              value={reschedule[b.reference] ?? ""}
                              onChange={(e) => setReschedule({ ...reschedule, [b.reference]: e.target.value })}
                              className="admin-input" />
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
              <Pagination {...bookingList} label="Bookings" onPage={setBookingPage} />
              </>
            )}
          </section>

          <section id="services" className="panel admin-section" aria-labelledby="admin-services">
            <div className="panel-head">
              <h2 id="admin-services">Services &amp; pricing {demo && <span className="chip">sample menu</span>}</h2>
              <span className="panel-head-actions">
                <label className="filter-field">Category
                  <select value={serviceCategory} onChange={(e) => { setServiceCategory(e.target.value); setServicePage(1); }}>
                    <option value="all">All services</option>
                    <option value="hair">Hair</option>
                    <option value="makeup">Makeup</option>
                  </select>
                </label>
                <button type="button" className="btn btn-primary admin-add-btn" aria-expanded={showAdd}
                  onClick={() => setShowAdd(!showAdd)}>{showAdd ? "Close form" : "+ Add new service"}</button>
              </span>
            </div>
            {showAdd && (
              <form className="add-service-form" onSubmit={addService} noValidate>
                <h3>New service</h3>
                <div className="form-grid">
                  <div className="field"><label htmlFor="svc-name">Service name</label>
                    <input id="svc-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Boho Knotless Braids" required /></div>
                  <div className="field"><label htmlFor="svc-category">Category</label>
                    <select id="svc-category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                      <option value="hair">Hair</option><option value="makeup">Makeup</option>
                    </select></div>
                  <div className="field span-2"><label htmlFor="svc-desc">Description</label>
                    <textarea id="svc-desc" rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What it is, what is included, how to prepare." /></div>
                  <div className="field"><label htmlFor="svc-duration">Duration (minutes)</label>
                    <input id="svc-duration" type="number" min="15" max="720" step="15" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} required /></div>
                  <div className="field"><label htmlFor="svc-price">Price (₦)</label>
                    <input id="svc-price" type="number" min="1" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="45000" required /></div>
                  <div className="field"><label htmlFor="svc-deposit-type">Deposit type</label>
                    <select id="svc-deposit-type" value={form.depositType} onChange={(e) => setForm({ ...form, depositType: e.target.value, depositValue: e.target.value === "percentage" ? "30" : "" })}>
                      <option value="percentage">Percentage of price</option><option value="fixed">Fixed amount (₦)</option>
                    </select></div>
                  <div className="field"><label htmlFor="svc-deposit">{form.depositType === "percentage" ? "Deposit (%)" : "Deposit (₦)"}</label>
                    <input id="svc-deposit" type="number" min="1" value={form.depositValue} onChange={(e) => setForm({ ...form, depositValue: e.target.value })} required /></div>
                  <label className="toggle-field">
                    <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />
                    <span><strong>Active</strong><br /><span className="muted">Visible on the website and bookable straight away.</span></span>
                  </label>
                </div>
                {formError && <div className="alert alert-error" role="alert">{formError}</div>}
                <div className="flow-actions">
                  <button type="submit" className="btn btn-primary">Add service</button>
                  <button type="button" className="btn btn-ghost" style={{ color: "var(--ink)" }} onClick={() => setShowAdd(false)}>Cancel</button>
                </div>
              </form>
            )}
            <div className="table-scroll"><table className="admin-table">
              <thead><tr><th>Service</th><th>Category</th><th>Duration</th><th>Deposit</th><th>Price (₦)</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {serviceList.items.map((s) => {
                  const price = s.priceKobo ?? s.price_kobo ?? 0;
                  const active = serviceActive(s);
                  const depType = s.depositType ?? s.deposit_type ?? "percentage";
                  const depValue = s.depositValue ?? s.deposit_value ?? 30;
                  return (
                    <tr key={s.slug} className={active ? "" : "row-inactive"}>
                      <td data-label="Service"><strong>{s.name}</strong>{s.description && <><br /><span className="muted">{s.description}</span></>}</td>
                      <td data-label="Category" style={{ textTransform: "capitalize" }}>{s.category ?? ""}</td>
                      <td data-label="Duration">{s.durationMinutes ?? s.duration_minutes} min</td>
                      <td data-label="Deposit">{depType === "fixed" ? formatNaira(depValue) : `${depValue}%`}</td>
                      <td data-label="Price (₦)"><input type="number" min="1" aria-label={`Price for ${s.name}`}
                        value={prices[s.slug] ?? String(price / 100)}
                        onChange={(e) => setPrices({ ...prices, [s.slug]: e.target.value })}
                        className="admin-input price-input" /></td>
                      <td data-label="Status"><span className={`status ${active ? "confirmed" : "expired"}`}>{active ? "active" : "inactive"}</span></td>
                      <td data-label="Actions" className="row-actions cell-actions">
                        <button type="button" className="small-btn"
                          onClick={() => void act({ action: "update_service_price", slug: s.slug, priceKobo: Math.round(Number(prices[s.slug] ?? price / 100) * 100) }, `Updated ${s.name} price.`)}>
                          Save price</button>
                        <button type="button" className="small-btn"
                          onClick={() => void act({ action: "set_service_active", slug: s.slug, isActive: !active }, `${s.name} ${active ? "deactivated and hidden from booking" : "reactivated and bookable again"}.`)}>
                          {active ? "Deactivate" : "Reactivate"}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
            <Pagination {...serviceList} label="Services" onPage={setServicePage} />
            <p className="muted" style={{ fontSize: ".88rem" }}>Price changes and deactivation apply to new bookings only, existing bookings keep their snapshot.</p>
          </section>

          <section id="availability" className="panel admin-section" aria-labelledby="admin-availability">
            <h2 id="admin-availability">Availability</h2>
            <p className="muted">Block a full day for holidays, travel or rest. Blocked days disappear from customer availability immediately. Regular hours are Monday to Saturday, 9am to 6pm, closed Sundays{demo ? " (sample hours)" : ""}.</p>
            <div style={{ display: "flex", gap: ".7rem", flexWrap: "wrap", alignItems: "center" }}>
              <input type="date" aria-label="Date to block" value={blockDate} onChange={(e) => setBlockDate(e.target.value)} className="admin-input" />
              <button type="button" className="btn btn-dark" disabled={!blockDate}
                onClick={() => void act({ action: "add_block", date: blockDate, reason: "Unavailable" }, `Blocked ${blockDate}.`)}>
                Block day
              </button>
            </div>
            {state.blocks.length > 0
              ? <ul className="block-list">{state.blocks.map((b) => <li key={b.date}><strong>{b.date}</strong> · {b.reason}</li>)}</ul>
              : <p className="empty-note">{AdminIcons.availability}<span>No blocked days. The diary is open for the next 60 days.</span></p>}
          </section>

          <section id="notifications" className="panel admin-section" aria-labelledby="admin-notifications">
            <h2 id="admin-notifications">Notifications</h2>
            {state.notifications.length === 0 ? <p className="empty-note">{AdminIcons.notifications}<span>Quiet for now. Confirmations, payment receipts and new-booking alerts will gather here.</span></p> : (
              <div className="table-scroll"><table className="admin-table">
                <thead><tr><th>Template</th><th>To</th><th>Subject</th><th>Status</th></tr></thead>
                <tbody>
                  {state.notifications.map((n) => (
                    <tr key={String(n.id)}>
                      <td data-label="Template">{n.template.replaceAll("_", " ")}</td><td data-label="To">{n.recipient}</td>
                      <td data-label="Subject">{n.subject ?? ""}</td><td data-label="Status"><span className={`status ${n.status}`}>{n.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
            {demo && <p className="muted" style={{ fontSize: ".88rem" }}>Demo mode: notifications are simulated and logged here. With RESEND_API_KEY set, they send as real email. <Link href="/">View the customer website</Link> to see what clients see.</p>}
          </section>
        </div>
      )}
    </AdminShell>
  );
}
