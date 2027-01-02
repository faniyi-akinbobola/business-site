"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { CATEGORIES, type CategorySlug, type Service } from "@/data/catalogue";
import { formatNaira, priceBooking } from "@/features/booking/pricing";
import { validateCustomerIdentifiers } from "@/features/booking/holds";
import { durationLabel } from "@/components/ServiceCard";
import Money from "@/components/Money";
import { bookingWindowDays, buildBookingDays } from "@/features/booking/window";
import { initialVisibleCategories, otherCategory } from "@/features/booking/category";

type Step = "services" | "time" | "details" | "payment";
const STEPS: { id: Step; label: string }[] = [
  { id: "services", label: "1 · Services" },
  { id: "time", label: "2 · Date & time" },
  { id: "details", label: "3 · Your details" },
  { id: "payment", label: "4 · Deposit" },
];
interface BookingResult {
  reference: string; status: string; startsAt: string; endsAt: string;
  subtotalKobo: number; depositDueKobo: number; balanceKobo: number; holdExpiresAt: string | null;
  items: { name: string }[];
}
const ERROR_COPY: Record<string, string> = {
  slot_taken: "That slot was just taken. Please choose another time.",
  slot_blocked: "That day isn't available. Please choose another date.",
  hold_limit_email: "You already have 2 slots on hold for this email. Complete or let one expire first.",
  hold_limit_phone: "You already have 2 slots on hold for this phone number. Complete or let one expire first.",
  hold_rate_email: "Too many booking attempts for this email in the last hour. Please wait a little.",
  hold_rate_phone: "Too many booking attempts for this phone number in the last hour. Please wait a little.",
  hold_cooldown_email: "Several held slots expired unpaid for this email, so new holds are paused briefly. Contact the studio if you need help.",
  hold_cooldown_phone: "Several held slots expired unpaid for this phone number, so new holds are paused briefly. Contact the studio if you need help.",
  hold_expired: "Your hold expired before payment completed, so the slot was released.",
  invalid_email: "Please enter a valid email address.",
  invalid_phone: "Please enter a valid Nigerian phone number (e.g. 0803 123 4567).",
  starts_at_in_past: "That time has passed. Please choose another slot.",
  outside_booking_window: "That date is beyond the booking window. Please choose an earlier date.",
  rate_limited: "Too many requests, please wait a moment and try again.",
};
const errCopy = (code: string) => ERROR_COPY[code] ?? "Something went wrong. Please try again.";

const slotLabel = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-NG", { timeZone: "Africa/Lagos", hour: "numeric", minute: "2-digit" });
const dateTimeLabel = (iso: string) =>
  new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });

export default function BookingFlow({ preselectService, preselectCategory }: { preselectService?: string; preselectCategory?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("services");
  const [catalogue, setCatalogue] = useState<Service[]>([]);
  const [mode, setMode] = useState<string>("");
  const [loadError, setLoadError] = useState("");
  const [selected, setSelected] = useState<Record<string, string[]>>(
    preselectService ? { [preselectService]: [] } : {},
  );
  const [date, setDate] = useState("");
  const [slots, setSlots] = useState<string[] | null>(null);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slot, setSlot] = useState("");
  const [details, setDetails] = useState({ fullName: "", email: "", phone: "", notes: "" });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [booking, setBooking] = useState<BookingResult | null>(null);
  const [paymentRef, setPaymentRef] = useState("");
  const [payState, setPayState] = useState<"idle" | "initializing" | "awaiting" | "pending" | "failed" | "expired" | "error">("idle");
  const [error, setError] = useState("");
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [visibleCats, setVisibleCats] = useState<CategorySlug[]>(() => initialVisibleCategories(preselectCategory));
  const [showPickHint, setShowPickHint] = useState(false);
  const [slotsError, setSlotsError] = useState(false);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    fetch("/api/services").then((r) => r.json()).then((j) => {
      setCatalogue(j.services ?? []); setMode(j.mode ?? "");
    }).catch(() => setLoadError("We couldn't load the service menu. Please refresh."));
  }, []);

  useEffect(() => {
    if (!preselectService || preselectCategory || catalogue.length === 0) return;
    const svc = catalogue.find((s) => s.slug === preselectService);
    if (svc) setVisibleCats(initialVisibleCategories(undefined, svc.category));
  }, [catalogue, preselectService, preselectCategory]);

  const chosen = useMemo(() => catalogue.filter((s) => s.slug in selected), [catalogue, selected]);
  const totals = useMemo(() => priceBooking(chosen.map((s) => ({
    priceKobo: s.priceKobo, durationMinutes: s.durationMinutes,
    depositType: s.depositType, depositValue: s.depositValue,
    addOns: s.addOns.filter((a) => (selected[s.slug] ?? []).includes(a.slug)),
  }))), [chosen, selected]);
  // Booking window (default 60 days, NEXT_PUBLIC_BOOKING_WINDOW_DAYS),
  // paged a week at a time so customers can plan ahead without a wall of chips.
  const windowDays = bookingWindowDays();
  const days = useMemo(() => buildBookingDays(windowDays), [windowDays]);
  const weekCount = Math.ceil(days.length / 7);
  const [week, setWeek] = useState(0);
  const visibleDays = days.slice(week * 7, week * 7 + 7);
  const monthLabel = visibleDays.length
    ? visibleDays[0].monthLabel === visibleDays[visibleDays.length - 1].monthLabel
      ? visibleDays[0].monthLabel
      : `${visibleDays[0].monthLabel} – ${visibleDays[visibleDays.length - 1].monthLabel}`
    : "";

  const loadSlots = useCallback(async (d: string) => {
    setDate(d); setSlot(""); setSlots(null); setSlotsLoading(true); setSlotsError(false);
    try {
      const r = await fetch(`/api/availability?date=${d}&durationMinutes=${totals.durationMinutes}`);
      if (!r.ok) throw new Error("availability_failed");
      const j = await r.json();
      setSlots(j.slots ?? []);
    } catch { setSlotsError(true); setSlots(null); }
    setSlotsLoading(false);
  }, [totals.durationMinutes]);

  // Hold countdown + expiry
  useEffect(() => {
    if (!booking?.holdExpiresAt || payState === "failed") return;
    const tick = () => {
      const left = Math.max(0, Math.floor((+new Date(booking.holdExpiresAt!) - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left <= 0 && step === "payment") setPayState("expired");
    };
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, [booking, step, payState]);

  const pollStatus = useCallback((reference: string, contact: string) => {
    if (pollRef.current) clearInterval(pollRef.current);
    let tries = 0;
    pollRef.current = setInterval(async () => {
      tries++;
      try {
        const r = await fetch(`/api/bookings/${reference}?contact=${encodeURIComponent(contact)}`);
        const j = await r.json();
        if (j.booking?.status === "confirmed") {
          if (pollRef.current) clearInterval(pollRef.current);
          sessionStorage.setItem("bookingContact", contact);
          router.push(`/book/confirmation/${reference}`);
        } else if (j.booking?.status === "expired") {
          if (pollRef.current) clearInterval(pollRef.current);
          setPayState("expired");
        }
      } catch { /* keep polling */ }
      if (tries > 60 && pollRef.current) clearInterval(pollRef.current);
    }, 2500);
  }, [router]);

  async function createHoldAndPay() {
    const errs: Record<string, string> = {};
    if (details.fullName.trim().length < 2) errs.fullName = "Please enter your full name.";
    const ids = validateCustomerIdentifiers(details.email, details.phone);
    if (!ids.ok) errs[ids.error === "invalid_email" ? "email" : "phone"] = errCopy(ids.error);
    setFieldErrors(errs);
    if (Object.keys(errs).length) return;
    setError(""); setPayState("initializing");
    try {
      const r = await fetch("/api/bookings", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: details.fullName, email: details.email, phone: details.phone,
          startsAt: slot, notes: details.notes || undefined,
          items: chosen.map((s) => ({ slug: s.slug, addOnSlugs: selected[s.slug] ?? [] })),
        }),
      });
      const j = await r.json();
      if (!r.ok) { setError(errCopy(j.error)); setPayState("error"); if (j.error === "slot_taken") setStep("time"); return; }
      setBooking(j.booking);
      setStep("payment");
      await initializePayment(j.booking.reference);
    } catch { setError(errCopy("network")); setPayState("error"); }
  }

  async function initializePayment(reference: string) {
    setPayState("initializing"); setError("");
    try {
      const r = await fetch("/api/payments/initialize", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingReference: reference }),
      });
      const j = await r.json();
      if (!r.ok) {
        if (j.error === "hold_expired") setPayState("expired");
        else { setError(errCopy(j.error)); setPayState("error"); }
        return;
      }
      setPaymentRef(j.reference);
      if (j.authorizationUrl) {
        setPayState("pending");
        pollStatus(reference, details.email);
        window.location.href = j.authorizationUrl;
        return;
      }
      setPayState("awaiting");
    } catch { setError(errCopy("network")); setPayState("error"); }
  }

  async function demoOutcome(outcome: "success" | "failure" | "pending") {
    if (!booking) return;
    if (outcome === "pending") {
      setPayState("pending");
      await fetch("/api/payments/demo-outcome", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentReference: paymentRef, outcome }) });
      pollStatus(booking.reference, details.email);
      return;
    }
    const r = await fetch("/api/payments/demo-outcome", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ paymentReference: paymentRef, outcome }) });
    const j = await r.json();
    if (outcome === "failure") { setPayState("failed"); return; }
    if (j.booking?.status === "confirmed") {
      sessionStorage.setItem("bookingContact", details.email);
      router.push(`/book/confirmation/${booking.reference}`);
    } else if (j.booking?.status === "recovery_pending" || j.booking?.status === "expired") {
      setPayState("expired");
    } else {
      setPayState("pending");
      pollStatus(booking.reference, details.email);
    }
  }

  function restart() {
    setBooking(null); setPaymentRef(""); setPayState("idle"); setSlot(""); setSlots(null); setDate("");
    setStep("time");
  }

  const stepIndex = STEPS.findIndex((s) => s.id === step);
  return (
    <div className="booking-grid">
      <div>
        <ol className="progress" aria-label="Booking progress">
          {STEPS.map((s, i) => (
            <li key={s.id} aria-current={s.id === step ? "step" : undefined} className={i < stepIndex ? "done" : ""}>{s.label}</li>
          ))}
        </ol>
        {loadError && <div className="alert alert-error" role="alert">{loadError}</div>}
        {error && step !== "payment" && <div className="alert alert-error" role="alert">{error}</div>}

        {step === "services" && (
          <section className="panel step-panel" aria-labelledby="step-services">
            <h2 id="step-services">Choose your services</h2>
            <p className="muted">{visibleCats.length === 1
              ? `Showing ${CATEGORIES[visibleCats[0]].name} services. You can add ${CATEGORIES[otherCategory(visibleCats[0])].name} too, in the same appointment with one deposit.`
              : "Hair, Makeup, or both together, one appointment, one deposit."} Sample menu &amp; prices.</p>
            {catalogue.length === 0 && !loadError && <div className="spinner" role="status" aria-label="Loading services" />}
            {visibleCats.map((cat) => (
              <div key={cat} style={{ marginTop: "1.6rem" }}>
                <h3 className="serif" style={{ color: "var(--noir)", fontSize: "1.4rem" }}>{CATEGORIES[cat].name}</h3>
                <div className="pick-list">
                  {catalogue.filter((s) => s.category === cat).map((s) => {
                    const active = s.slug in selected;
                    return (
                      <div key={s.slug}>
                        <button type="button" className="pick" aria-pressed={active}
                          onClick={() => setSelected((prev) => {
                            const next = { ...prev };
                            if (active) delete next[s.slug]; else next[s.slug] = [];
                            return next;
                          })}>
                          <span className="tick" aria-hidden="true">{active ? "✓" : ""}</span>
                          {s.imageUrl
                            // eslint-disable-next-line @next/next/no-img-element
                            ? <img className="pick-thumb" src={s.imageUrl} alt="" loading="lazy" />
                            : <span className="pick-thumb is-placeholder" aria-hidden="true">{s.name.slice(0, 1)}</span>}
                          <span><h3>{s.name}</h3><p>{s.tagline}</p></span>
                          <span className="pick-meta"><strong><Money kobo={s.priceKobo} /></strong><span>{durationLabel(s.durationMinutes)}</span></span>
                        </button>
                        {active && s.addOns.length > 0 && (
                          <div className="addon-row" aria-label={`${s.name} add-ons`}>
                            {s.addOns.map((a) => {
                              const on = (selected[s.slug] ?? []).includes(a.slug);
                              return (
                                <button key={a.slug} type="button" className="addon" aria-pressed={on}
                                  onClick={() => setSelected((prev) => ({
                                    ...prev,
                                    [s.slug]: on ? prev[s.slug].filter((x) => x !== a.slug) : [...(prev[s.slug] ?? []), a.slug],
                                  }))}>
                                  {on ? "✓ " : "+ "}{a.name} · {formatNaira(a.priceKobo)}{a.extraMinutes ? ` · +${a.extraMinutes}m` : ""}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            {visibleCats.length === 1 && (
              <div className="add-category">
                <button type="button" className="btn btn-ghost"
                  onClick={() => setVisibleCats(["hair", "makeup"])}>
                  + Add {CATEGORIES[otherCategory(visibleCats[0])].name} too
                </button>
                <span className="muted">Combine both in one visit, one deposit.</span>
              </div>
            )}
            <div className="flow-actions">
              <button type="button" className={`btn btn-primary${chosen.length === 0 ? " btn-disabled" : ""}`}
                aria-disabled={chosen.length === 0}
                aria-describedby={showPickHint && chosen.length === 0 ? "pick-hint" : undefined}
                onClick={() => {
                  if (chosen.length === 0) { setShowPickHint(true); return; }
                  setStep("time"); const first = days.find((d) => !d.closed); if (first && !date) void loadSlots(first.date);
                }}>
                Continue to date &amp; time
              </button>
              {showPickHint && chosen.length === 0 && (
                <span id="pick-hint" className="pick-hint" role="status">Pick a service above to continue.</span>
              )}
            </div>
          </section>
        )}

        {step === "time" && (
          <section className="panel step-panel" aria-labelledby="step-time">
            <h2 id="step-time">Pick a date &amp; time</h2>
            <p className="muted">Total appointment: <strong>{durationLabel(totals.durationMinutes)}</strong>. Only genuinely available slots are shown. You can book up to {windowDays} days ahead.</p>
            <div className="date-nav">
              <span className="month-label" aria-live="polite">{monthLabel}</span>
              <span className="nav-btns">
                <button type="button" className="small-btn" disabled={week === 0}
                  onClick={() => setWeek((w) => Math.max(0, w - 1))} aria-label="Previous week">← Prev week</button>
                <button type="button" className="small-btn" disabled={week >= weekCount - 1}
                  onClick={() => setWeek((w) => Math.min(weekCount - 1, w + 1))} aria-label="Next week">Next week →</button>
              </span>
            </div>
            <div className="date-strip" role="group" aria-label="Choose a date">
              {visibleDays.map((d) => (
                <button key={d.date} type="button" className="date-btn" aria-pressed={date === d.date}
                  disabled={d.closed} onClick={() => void loadSlots(d.date)}
                  aria-label={`${d.dow} ${d.day} ${d.monthLabel}${d.closed ? " (closed)" : ""}`}>
                  <small>{d.dow}</small><strong>{d.day}</strong><small>{d.closed ? "Closed" : d.month}</small>
                </button>
              ))}
            </div>
            {slotsLoading && <div className="spinner" role="status" aria-label="Loading availability" />}
            {slotsError && !slotsLoading && (
              <div className="alert alert-error" role="alert">
                We could not load availability just now.{" "}
                <button type="button" className="small-btn" onClick={() => date && void loadSlots(date)}>Retry</button>
              </div>
            )}
            {slots !== null && !slotsLoading && !slotsError && slots.length === 0 && (
              <div className="alert alert-info" role="status">No slots left that day for a {durationLabel(totals.durationMinutes)} appointment. Try another date.</div>
            )}
            {slots && slots.length > 0 && (
              <div className="slot-grid" role="group" aria-label="Choose a time">
                {slots.map((s) => (
                  <button key={s} type="button" className="slot-btn" aria-pressed={slot === s} onClick={() => setSlot(s)}>
                    {slotLabel(s)}
                  </button>
                ))}
              </div>
            )}
            <div className="flow-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setStep("services")}>Back</button>
              <button type="button" className="btn btn-primary" disabled={!slot} onClick={() => setStep("details")}>
                Continue{slot ? ` · ${dateTimeLabel(slot)}` : ""}
              </button>
            </div>
          </section>
        )}

        {step === "details" && (
          <section className="panel step-panel" aria-labelledby="step-details">
            <h2 id="step-details">Your details</h2>
            <p className="muted">No account needed, book as a guest. Confirmation, reminders and a secure
              booking-lookup link go to this email and phone. {slot && <>Appointment: <strong>{dateTimeLabel(slot)}</strong>.</>}</p>
            <form onSubmit={(e) => { e.preventDefault(); void createHoldAndPay(); }} noValidate>
              <div className="field">
                <label htmlFor="fullName">Full name</label>
                <input id="fullName" autoComplete="name" value={details.fullName}
                  onChange={(e) => setDetails({ ...details, fullName: e.target.value })} />
                {fieldErrors.fullName && <span className="error" role="alert">{fieldErrors.fullName}</span>}
              </div>
              <div className="field">
                <label htmlFor="email">Email</label>
                <input id="email" type="email" autoComplete="email" inputMode="email" value={details.email}
                  onChange={(e) => setDetails({ ...details, email: e.target.value })} />
                {fieldErrors.email && <span className="error" role="alert">{fieldErrors.email}</span>}
              </div>
              <div className="field">
                <label htmlFor="phone">Phone (WhatsApp)</label>
                <input id="phone" type="tel" autoComplete="tel" inputMode="tel" placeholder="0803 123 4567" value={details.phone}
                  onChange={(e) => setDetails({ ...details, phone: e.target.value })} />
                <span className="hint">Nigerian number, used to verify your booking later.</span>
                {fieldErrors.phone && <span className="error" role="alert">{fieldErrors.phone}</span>}
              </div>
              <div className="field">
                <label htmlFor="notes">Anything Tiffe should know? <span className="muted">(optional)</span></label>
                <textarea id="notes" rows={3} value={details.notes}
                  onChange={(e) => setDetails({ ...details, notes: e.target.value })} />
              </div>
              <div className="alert alert-info">
                Next, we hold your slot for 30 minutes while you pay the {formatNaira(totals.depositDueKobo)} deposit via Paystack.
                Balance of {formatNaira(totals.balanceKobo)} is due on the day.
              </div>
              <div className="flow-actions">
                <button type="button" className="btn btn-ghost" onClick={() => setStep("time")}>Back</button>
                <button type="submit" className="btn btn-primary" disabled={payState === "initializing"}>
                  {payState === "initializing" ? "Holding your slot…" : `Hold slot & pay ${formatNaira(totals.depositDueKobo)} deposit`}
                </button>
              </div>
            </form>
          </section>
        )}

        {step === "payment" && booking && (
          <section className="panel step-panel" aria-labelledby="step-payment">
            <h2 id="step-payment">Secure your slot</h2>
            <p>
              <strong>{booking.items.map((i) => i.name).join(" + ")}</strong><br />
              {dateTimeLabel(booking.startsAt)} · Reference <strong>{booking.reference}</strong>
            </p>
            {secondsLeft !== null && payState !== "expired" && (
              <p>Slot held for <span className="countdown">{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")}</span> while you pay.</p>
            )}
            {error && <div className="alert alert-error" role="alert">{error}</div>}

            {payState === "initializing" && <><div className="spinner" role="status" aria-label="Preparing checkout" /><p className="muted" style={{ textAlign: "center" }}>Preparing secure checkout…</p></>}

            {payState === "awaiting" && mode === "demo" && (
              <div className="demo-checkout">
                <p className="eyebrow">Demo Paystack checkout</p>
                <h3 className="serif" style={{ margin: ".3rem 0" }}>Pay {formatNaira(booking.depositDueKobo)} deposit</h3>
                <p className="muted">Simulated checkout, no real payment. In live mode this is Paystack (card, bank transfer or USSD) and confirmation arrives by verified webhook.</p>
                <div className="flow-actions">
                  <button type="button" className="btn btn-primary" onClick={() => void demoOutcome("success")}>Pay deposit</button>
                  <button type="button" className="btn btn-ghost" onClick={() => void demoOutcome("pending")}>Simulate pending</button>
                  <button type="button" className="btn btn-ghost" onClick={() => void demoOutcome("failure")}>Simulate failure</button>
                </div>
              </div>
            )}

            {payState === "pending" && (
              <div role="status">
                <div className="spinner" aria-hidden="true" />
                <p style={{ textAlign: "center" }}><strong>Confirming your payment…</strong><br />
                <span className="muted">We confirm from Paystack directly, not from your browser. This can take a few seconds, please don&apos;t pay again.</span></p>
                {mode === "demo" && (
                  <div className="flow-actions" style={{ justifyContent: "center" }}>
                    <button type="button" className="btn btn-primary" onClick={() => void demoOutcome("success")}>Demo: payment succeeds</button>
                    <button type="button" className="btn btn-ghost" onClick={() => void demoOutcome("failure")}>Demo: payment fails</button>
                  </div>
                )}
              </div>
            )}

            {payState === "failed" && (
              <div role="alert">
                <div className="alert alert-error">That payment didn&apos;t go through. No money was taken for this attempt, and your slot is still held for now.</div>
                <div className="flow-actions">
                  <button type="button" className="btn btn-primary" onClick={() => void initializePayment(booking.reference)}>Retry payment</button>
                  <button type="button" className="btn btn-ghost" onClick={restart}>Choose another time</button>
                </div>
              </div>
            )}

            {payState === "expired" && (
              <div role="alert">
                <div className="alert alert-error">Your hold expired, so the slot has been released. If a payment did go through late, we&apos;ll offer alternative slots or refund you automatically, check your email.</div>
                <div className="flow-actions">
                  <button type="button" className="btn btn-primary" onClick={restart}>Pick a new time</button>
                  <Link href="/my-booking" className="btn btn-ghost">Check my booking</Link>
                </div>
              </div>
            )}

            {payState === "error" && (
              <div className="flow-actions">
                <button type="button" className="btn btn-primary" onClick={() => void initializePayment(booking.reference)}>Try again</button>
                <button type="button" className="btn btn-ghost" onClick={restart}>Choose another time</button>
              </div>
            )}
          </section>
        )}
      </div>

      <aside className="summary-card" aria-label="Booking summary">
        <h2>Your appointment</h2>
        {chosen.length === 0 ? (
          <p className="muted">No services selected yet. Add Hair, Makeup, or both.</p>
        ) : (
          <dl>
            {chosen.map((s) => (
              <div className="row" key={s.slug}>
                <span>{s.name}{(selected[s.slug] ?? []).length ? <span className="muted"> + {(selected[s.slug] ?? []).length} add-on(s)</span> : null}</span>
                <span>{durationLabel(s.durationMinutes)}</span>
              </div>
            ))}
            {slot && <div className="row"><span className="muted">When</span><span>{dateTimeLabel(slot)}</span></div>}
            <div className="row"><span className="muted">Total time</span><span>{durationLabel(totals.durationMinutes)}</span></div>
            <div className="row"><span className="muted">Total</span><Money kobo={totals.subtotalKobo} /></div>
            <div className="row total"><span>Deposit today</span><Money kobo={totals.depositDueKobo} /></div>
            <div className="row"><span className="muted">Balance on the day</span><Money kobo={totals.balanceKobo} /></div>
          </dl>
        )}
        <p className="muted" style={{ fontSize: ".85rem", marginTop: "1rem" }}>
          Free cancellation / one free reschedule up to 48 hours before. Sample prices.
        </p>
        {preselectCategory && chosen.length === 0 && (
          <p className="muted" style={{ fontSize: ".85rem" }}>Browsing {CATEGORIES[preselectCategory as CategorySlug]?.name ?? ""}, pick a service to begin.</p>
        )}
      </aside>
    </div>
  );
}
