"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import AdminShell, { AdminIcons } from "@/components/admin/AdminShell";
import { formatNaira } from "@/features/booking/pricing";
import Money from "@/components/Money";
import { pageNumbers, paginate } from "@/features/admin/pagination";
import { filterServicesByCategory, serviceCategoryTabs, type ServiceCategoryTab } from "@/features/admin/service-input";
import { validateServiceImageFile, isDemoImageDataUrl } from "@/features/admin/image-upload";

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
  imageUrl?: string | null; image_url?: string | null;
  preparationInstructions?: string; preparation_instructions?: string | null;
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


interface ServiceFormState {
  name: string; category: string; description: string; duration: string; price: string;
  depositType: string; depositValue: string; isActive: boolean;
  imageUrl: string; preparationInstructions: string;
}
const emptyServiceForm = (category = "hair"): ServiceFormState => ({
  name: "", category, description: "", duration: "90", price: "",
  depositType: "percentage", depositValue: "30", isActive: true,
  imageUrl: "", preparationInstructions: "",
});
function formFromService(s: AdminService): ServiceFormState {
  const depType = s.depositType ?? s.deposit_type ?? "percentage";
  const depValue = s.depositValue ?? s.deposit_value ?? 30;
  return {
    name: s.name, category: s.category || "hair", description: s.description ?? "",
    duration: String(s.durationMinutes ?? s.duration_minutes ?? 90),
    price: String((s.priceKobo ?? s.price_kobo ?? 0) / 100),
    depositType: depType,
    depositValue: depType === "fixed" ? String(depValue / 100) : String(depValue),
    isActive: serviceActive(s),
    imageUrl: s.imageUrl ?? s.image_url ?? "",
    preparationInstructions: s.preparationInstructions ?? s.preparation_instructions ?? "",
  };
}
function validateServiceForm(f: ServiceFormState): Record<string, string> {
  const errors: Record<string, string> = {};
  const price = Number(f.price), duration = Number(f.duration), deposit = Number(f.depositValue);
  if (f.name.trim().length < 2) errors.name = "Give the service a name.";
  if (!Number.isFinite(price) || price <= 0) errors.price = "Enter a price above zero.";
  if (!Number.isInteger(duration) || duration < 15 || duration > 720) errors.duration = "Between 15 minutes and 12 hours.";
  if (f.depositType === "percentage" && (!Number.isFinite(deposit) || deposit < 1 || deposit > 100)) errors.depositValue = "Between 1 and 100 percent.";
  if (f.depositType === "fixed" && (!Number.isFinite(deposit) || deposit <= 0 || deposit > price)) errors.depositValue = "Above zero and no more than the price.";
  if (f.imageUrl.trim() && !isDemoImageDataUrl(f.imageUrl.trim())) {
    try { new URL(f.imageUrl.trim()); } catch { errors.imageUrl = "Enter a valid image URL, upload a photo, or leave blank."; }
  }
  if (f.description.length > 600) errors.description = "Keep the description under 600 characters.";
  if (f.preparationInstructions.length > 1000) errors.preparationInstructions = "Keep preparation instructions under 1000 characters.";
  return errors;
}
function servicePayload(f: ServiceFormState) {
  return {
    name: f.name.trim(), category: f.category, description: f.description.trim(),
    durationMinutes: Number(f.duration), priceKobo: Math.round(Number(f.price) * 100),
    depositType: f.depositType,
    depositValue: f.depositType === "fixed" ? Math.round(Number(f.depositValue) * 100) : Number(f.depositValue),
    isActive: f.isActive, imageUrl: f.imageUrl.trim(),
    preparationInstructions: f.preparationInstructions.trim(),
  };
}


/** Resize to max 1600px and re-encode as JPEG so uploads stay light. */
async function compressServiceImage(file: File): Promise<{ dataUrl: string; blob: Blob }> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  const img = bitmap ?? await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el); el.onerror = reject;
    el.src = URL.createObjectURL(file);
  });
  const w0 = "width" in img ? img.width : 0, h0 = "height" in img ? img.height : 0;
  let scale = Math.min(1, 1600 / Math.max(w0, h0, 1));
  for (let attempt = 0; attempt < 4; attempt++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w0 * scale));
    canvas.height = Math.max(1, Math.round(h0 * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) break;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img as CanvasImageSource, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85 - attempt * 0.12);
    if (isDemoImageDataUrl(dataUrl) || attempt === 3) {
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.85 - attempt * 0.12));
      return { dataUrl, blob };
    }
    scale *= 0.75;
  }
  throw new Error("compress_failed");
}

/** Organised Add / Edit service drawer: Basics, Pricing & deposit, Details. */
function ServiceDrawer({ title, submitLabel, initial, demo, authHeaders, onClose, onSubmit }: {
  title: string; submitLabel: string; initial: ServiceFormState;
  demo: boolean; authHeaders: () => Record<string, string>;
  onClose: () => void; onSubmit: (f: ServiceFormState) => Promise<boolean>;
}) {
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function handleImageFile(file: File | undefined) {
    if (!file) return;
    const invalid = validateServiceImageFile(file);
    if (invalid) { setErrors((e) => ({ ...e, imageUrl: invalid })); return; }
    setErrors((e) => ({ ...e, imageUrl: "" }));
    setUploading(true);
    try {
      const { dataUrl, blob } = await compressServiceImage(file);
      if (demo) {
        if (!isDemoImageDataUrl(dataUrl)) throw new Error("too_large");
        set({ imageUrl: dataUrl });
      } else {
        const body = new FormData();
        body.append("file", new File([blob], "service.jpg", { type: "image/jpeg" }));
        const r = await fetch("/api/admin/upload-image", { method: "POST", headers: authHeaders(), body });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.url) throw new Error(j.message ?? "Upload failed. Please try again.");
        set({ imageUrl: j.url });
      }
    } catch (err) {
      setErrors((e) => ({ ...e, imageUrl: err instanceof Error && err.message !== "too_large" && err.message !== "compress_failed"
        ? err.message : "Could not use that image. Try a smaller JPG, PNG or WebP photo." }));
    } finally { setUploading(false); }
  }
  const set = (patch: Partial<ServiceFormState>) => setForm({ ...form, ...patch });
  const price = Number(form.price) || 0;
  const depositPreview = form.depositType === "fixed"
    ? Number(form.depositValue) || 0
    : Math.round(price * (Number(form.depositValue) || 0)) / 100;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const errs = validateServiceForm(form);
    setErrors(errs);
    if (Object.keys(errs).length > 0) return;
    setSaving(true);
    const ok = await onSubmit(form);
    setSaving(false);
    if (ok) onClose();
  }
  const fieldError = (key: string) => errors[key] ? <span className="error" role="alert">{errors[key]}</span> : null;
  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside className="service-drawer" role="dialog" aria-modal="true" aria-label={title}
        onClick={(e) => e.stopPropagation()}>
        <div className="drawer-head">
          <h3>{title}</h3>
          <button type="button" className="drawer-close" aria-label="Close" onClick={onClose}>×</button>
        </div>
        <form onSubmit={submit} noValidate>
          <fieldset className="form-section">
            <legend>Basics</legend>
            <div className="field"><label htmlFor="svc-name">Service name</label>
              <input id="svc-name" value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Boho Knotless Braids" />
              {fieldError("name")}</div>
            <div className="form-grid">
              <div className="field"><label htmlFor="svc-category">Category</label>
                <select id="svc-category" value={form.category} onChange={(e) => set({ category: e.target.value })}>
                  <option value="hair">Hair</option><option value="makeup">Makeup</option>
                </select></div>
              <div className="field"><label htmlFor="svc-duration">Duration (minutes)</label>
                <input id="svc-duration" type="number" min="15" max="720" step="15" value={form.duration} onChange={(e) => set({ duration: e.target.value })} />
                <span className="hint">Chair time, not including cleanup buffer.</span>{fieldError("duration")}</div>
            </div>
            <div className="field"><label htmlFor="svc-desc">Description</label>
              <textarea id="svc-desc" rows={3} value={form.description} onChange={(e) => set({ description: e.target.value })}
                placeholder="What it is and what is included, in the words customers will read." />
              {fieldError("description")}</div>
          </fieldset>

          <fieldset className="form-section">
            <legend>Pricing &amp; deposit</legend>
            <div className="form-grid">
              <div className="field"><label htmlFor="svc-price">Price (₦)</label>
                <input id="svc-price" type="number" min="1" value={form.price} onChange={(e) => set({ price: e.target.value })} placeholder="45000" />
                {fieldError("price")}</div>
              <div className="field"><label htmlFor="svc-deposit-type">Deposit type</label>
                <select id="svc-deposit-type" value={form.depositType}
                  onChange={(e) => set({ depositType: e.target.value, depositValue: e.target.value === "percentage" ? "30" : "" })}>
                  <option value="percentage">Percentage of price</option><option value="fixed">Fixed amount (₦)</option>
                </select></div>
              <div className="field"><label htmlFor="svc-deposit">{form.depositType === "percentage" ? "Deposit (%)" : "Deposit (₦)"}</label>
                <input id="svc-deposit" type="number" min="1" value={form.depositValue} onChange={(e) => set({ depositValue: e.target.value })} />
                {price > 0 && depositPreview > 0 && <span className="hint">Customers pay {formatNaira(Math.round(depositPreview * 100))} to book, balance on the day.</span>}
                {fieldError("depositValue")}</div>
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend>Details</legend>
            <div className="field"><span className="field-label" id="svc-image-label">Service photo <span className="muted">(optional)</span></span>
              <div className={`image-upload${dragOver ? " is-dragover" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); void handleImageFile(e.dataTransfer.files?.[0]); }}>
                {form.imageUrl.trim() && !errors.imageUrl ? (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img className="image-preview" src={form.imageUrl.trim()} alt="Service image preview" />
                    <span className="image-upload-actions">
                      <button type="button" className="small-btn" disabled={uploading} onClick={() => fileInput.current?.click()}>
                        {uploading ? "Uploading…" : "Replace photo"}</button>
                      <button type="button" className="small-btn danger" disabled={uploading}
                        onClick={() => set({ imageUrl: "" })}>Remove</button>
                    </span>
                  </>
                ) : (
                  <button type="button" className="image-dropzone" disabled={uploading}
                    aria-labelledby="svc-image-label"
                    onClick={() => fileInput.current?.click()}>
                    <strong>{uploading ? "Uploading…" : "Upload a photo"}</strong>
                    <span>Tap to choose, or drag and drop. JPG, PNG or WebP, up to 5MB.</span>
                  </button>
                )}
                <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
                  aria-label="Upload service photo"
                  onChange={(e) => { void handleImageFile(e.target.files?.[0]); e.target.value = ""; }} />
              </div>
              <label htmlFor="svc-image" className="hint">Or paste an image link instead</label>
              <input id="svc-image" type="url" value={form.imageUrl.startsWith("data:") ? "" : form.imageUrl}
                onChange={(e) => set({ imageUrl: e.target.value })}
                placeholder="https://… link to a photo of Tiffe's own work" />
              <span className="hint">Only Tiffe&apos;s real work. Leave blank and the site shows a labelled placeholder, never stock.{demo ? " Demo uploads stay in this browser session only." : ""}</span>
              {fieldError("imageUrl")}
            </div>
            <div className="field"><label htmlFor="svc-prep">Preparation instructions</label>
              <textarea id="svc-prep" rows={3} value={form.preparationInstructions}
                onChange={(e) => set({ preparationInstructions: e.target.value })}
                placeholder="e.g. Please arrive with hair washed, detangled and blow-dried, with no oils." />
              <span className="hint">Shown on the service page and the booking confirmation.</span>
              {fieldError("preparationInstructions")}</div>
            <label className="toggle-field">
              <input type="checkbox" checked={form.isActive} onChange={(e) => set({ isActive: e.target.checked })} />
              <span><strong>Active</strong><br /><span className="muted">Visible on the website and bookable. Inactive services stay here for later.</span></span>
            </label>
          </fieldset>

          <div className="drawer-actions">
            <button type="submit" className="btn btn-primary" disabled={saving || uploading}>{saving ? "Saving…" : submitLabel}</button>
            <button type="button" className="btn btn-ghost drawer-cancel" onClick={onClose}>Cancel</button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export default function AdminPage() {
  const router = useRouter();
  const [state, setState] = useState<AdminState | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reschedule, setReschedule] = useState<Record<string, string>>({});
  const [blockDate, setBlockDate] = useState("");
  const [drawer, setDrawer] = useState<null | { mode: "add" } | { mode: "edit"; service: AdminService }>(null);
  const [bookingPage, setBookingPage] = useState(1);
  const [bookingStatus, setBookingStatus] = useState("all");
  const [servicePage, setServicePage] = useState(1);
  const [serviceCategory, setServiceCategory] = useState<ServiceCategoryTab>("all");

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
  const filteredServices = filterServicesByCategory(allServices, serviceCategory);
  const serviceTabs = serviceCategoryTabs(allServices);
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
              <div className="stat-card"><span className="stat-icon">{AdminIcons.wallet}</span><strong><Money kobo={deposits} /></strong>Deposits secured</div>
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
                      <td data-label="Deposit / balance" className="cell-money"><Money kobo={b.depositDueKobo ?? b.deposit_due_kobo ?? 0} /> <span className="muted">/ balance</span> <Money kobo={b.balanceKobo ?? ((b.subtotal_kobo ?? 0) - (b.deposit_due_kobo ?? 0))} /></td>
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
              <button type="button" className="btn btn-primary admin-add-btn"
                onClick={() => setDrawer({ mode: "add" })}>+ Add new service</button>
            </div>
            <div className="category-tabs" role="tablist" aria-label="Filter services by category">
              {serviceTabs.map((t) => (
                <button key={t.key} type="button" role="tab" aria-selected={serviceCategory === t.key}
                  className={`category-tab${serviceCategory === t.key ? " is-active" : ""}`}
                  onClick={() => { setServiceCategory(t.key); setServicePage(1); }}>
                  {t.label} <span className="tab-count">{t.count}</span>
                </button>
              ))}
            </div>
            {filteredServices.length === 0 ? (
              <p className="empty-note">{AdminIcons.services}<span>No services here yet. Add your first {serviceCategory === "all" ? "" : `${serviceCategory} `}service and it can be live for booking straight away.</span></p>
            ) : (
            <div className="table-scroll"><table className="admin-table services-table">
              <colgroup><col className="col-service" /><col className="col-duration" /><col className="col-price" /><col className="col-deposit" /><col className="col-status" /><col className="col-actions" /></colgroup>
              <thead><tr><th>Service</th><th>Duration</th><th>Price</th><th>Deposit</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead>
              <tbody>
                {serviceList.items.map((s) => {
                  const price = s.priceKobo ?? s.price_kobo ?? 0;
                  const active = serviceActive(s);
                  const depType = s.depositType ?? s.deposit_type ?? "percentage";
                  const depValue = s.depositValue ?? s.deposit_value ?? 30;
                  const image = s.imageUrl ?? s.image_url;
                  return (
                    <tr key={s.slug} className={active ? "" : "row-inactive"}>
                      <td data-label="Service">
                        <span className="service-cell">
                          {image
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img className="service-thumb" src={image} alt="" loading="lazy" />
                            : <span className="service-thumb is-placeholder" aria-hidden="true">{(s.category ?? "s").slice(0, 1).toUpperCase()}</span>}
                          <span className="service-cell-text">
                            <strong>{s.name}</strong>
                            <span className="service-category">{s.category}</span>
                            {s.description && <span className="service-desc muted">{s.description}</span>}
                          </span>
                        </span>
                      </td>
                      <td data-label="Duration" className="cell-nowrap">{s.durationMinutes ?? s.duration_minutes} min</td>
                      <td data-label="Price" className="cell-price"><Money kobo={price} /></td>
                      <td data-label="Deposit" className="cell-nowrap cell-money">{depType === "fixed" ? <Money kobo={depValue} /> : `${depValue}%`}</td>
                      <td data-label="Status"><span className={`status ${active ? "confirmed" : "expired"}`}>{active ? "active" : "inactive"}</span></td>
                      <td data-label="Actions" className="row-actions cell-actions">
                        <button type="button" className="quiet-btn is-edit" onClick={() => setDrawer({ mode: "edit", service: s })}>Edit</button>
                        <button type="button" className="quiet-btn"
                          onClick={() => void act({ action: "set_service_active", slug: s.slug, isActive: !active }, `${s.name} ${active ? "deactivated and hidden from booking" : "reactivated and bookable again"}.`)}>
                          {active ? "Deactivate" : "Reactivate"}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table></div>
            )}
            <Pagination {...serviceList} label="Services" onPage={setServicePage} />
            <p className="muted" style={{ fontSize: ".88rem" }}>Edits and deactivation apply to new bookings only, existing bookings keep their snapshot.</p>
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
      {drawer?.mode === "add" && (
        <ServiceDrawer title="Add new service" submitLabel="Add service" demo={demo} authHeaders={headers}
          initial={emptyServiceForm(serviceCategory === "all" ? "hair" : serviceCategory)}
          onClose={() => setDrawer(null)}
          onSubmit={(f) => act({ action: "create_service", service: servicePayload(f) },
            `${f.name.trim()} added to the ${f.category === "hair" ? "Hair" : "Makeup"} menu${f.isActive ? " and live for booking" : " as inactive"}.`)} />
      )}
      {drawer?.mode === "edit" && (
        <ServiceDrawer title={`Edit ${drawer.service.name}`} submitLabel="Save changes" demo={demo} authHeaders={headers}
          initial={formFromService(drawer.service)}
          onClose={() => setDrawer(null)}
          onSubmit={(f) => act({ action: "update_service", slug: drawer.service.slug, service: servicePayload(f) },
            `${f.name.trim()} updated. New bookings use the new details.`)} />
      )}
    </AdminShell>
  );
}
