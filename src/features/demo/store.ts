/**
 * DEMO ADAPTER (Phase 2, until Supabase/Paystack are configured).
 * In-memory persistence + simulated Paystack behind the same API routes.
 * It implements the Phase 1 domain rules, hold limits per normalized
 * email AND phone, hold expiry, overlap prevention on buffer-inclusive
 * reserved ranges, combined Hair+Makeup pricing/duration, single deposit
 * allocation, duplicate-payment refund queueing, notification outbox , 
 * reusing shared pricing/normalization code. It is NOT a second booking
 * implementation for production: when Supabase env vars are set, the API
 * routes use the Postgres RPCs instead and this store is unused.
 */
import { SAMPLE_CATALOGUE, BUSINESS, type Service } from "@/data/catalogue";
import { priceBooking } from "@/features/booking/pricing";
import { validateCustomerIdentifiers, HOLD_LIMITS } from "@/features/booking/holds";
import { renderNotification, type NotificationTemplate } from "@/features/notifications/templates";
import { sendNotification } from "@/features/notifications/sender";
import { uniqueServiceSlug, type CreateServiceInput } from "@/features/admin/service-input";
import { bookingWindowDays, isDateWithinBookingWindow, lagosDateString } from "@/features/booking/window";

export type BookingStatus = "held" | "confirmed" | "expired" | "cancelled" | "completed" | "recovery_pending";
export type PaymentStatus = "initiated" | "pending" | "succeeded" | "failed" | "succeeded_unapplied";

export interface DemoBookingItem { slug: string; name: string; category: string; priceKobo: number; durationMinutes: number; addOns: string[]; preparationInstructions?: string }
export interface DemoBooking {
  reference: string; status: BookingStatus;
  customer: { name: string; email: string; phone: string };
  items: DemoBookingItem[]; startsAt: string; endsAt: string; reservedEnd: string;
  subtotalKobo: number; depositDueKobo: number; balanceKobo: number;
  holdExpiresAt: string | null; depositPaidAt: string | null; notes?: string;
  createdAt: string;
}
export interface DemoPayment { reference: string; bookingReference: string; amountKobo: number; status: PaymentStatus; createdAt: string }
export interface DemoNotification { id: number; dedupeKey: string; template: NotificationTemplate; recipient: string; subject: string; body: string; status: "queued" | "sent" | "failed"; mode?: string; createdAt: string }
export interface DemoBlock { date: string; reason: string }

interface Store {
  services: Service[]; bookings: DemoBooking[]; payments: DemoPayment[];
  allocations: { paymentReference: string; bookingReference: string; purpose: "deposit"; amountKobo: number }[];
  refunds: { paymentReference: string; bookingReference: string; amountKobo: number; reason: string; status: "queued" }[];
  notifications: DemoNotification[]; blocks: DemoBlock[];
  holdAttempts: { email: string; phone: string; outcome: "created" | "expired_unpaid"; at: number }[];
  seq: number;
}

const g = globalThis as unknown as { __demoStore?: Store };
function seedBookings(): DemoBooking[] {
  const day = (offset: number, hour: number) => {
    const d = new Date(); d.setDate(d.getDate() + offset); d.setHours(hour, 0, 0, 0);
    return d.toISOString();
  };
  const mk = (ref: string, name: string, slug: string, offset: number, hour: number): DemoBooking => {
    const s = SAMPLE_CATALOGUE.find((x) => x.slug === slug)!;
    const p = priceBooking([{ priceKobo: s.priceKobo, durationMinutes: s.durationMinutes, depositType: s.depositType, depositValue: s.depositValue, addOns: [] }]);
    const start = day(offset, hour);
    return {
      reference: ref, status: "confirmed",
      customer: { name, email: "demo.customer@example.com", phone: "+2348012345678" },
      items: [{ slug: s.slug, name: s.name, category: s.category, priceKobo: s.priceKobo, durationMinutes: s.durationMinutes, addOns: [] }],
      startsAt: start, endsAt: new Date(+new Date(start) + p.durationMinutes * 60000).toISOString(),
      reservedEnd: new Date(+new Date(start) + (p.durationMinutes + 15) * 60000).toISOString(),
      subtotalKobo: p.subtotalKobo, depositDueKobo: p.depositDueKobo, balanceKobo: p.balanceKobo,
      holdExpiresAt: null, depositPaidAt: new Date().toISOString(), createdAt: new Date().toISOString(),
    };
  };
  return [mk("TBS-DEMO01", "Demo Customer (sample)", "sample-soft-glam", 8, 10), mk("TBS-DEMO02", "Demo Customer (sample)", "sample-silk-press", 9, 13)];
}
function store(): Store {
  if (!g.__demoStore) {
    g.__demoStore = {
      services: structuredClone(SAMPLE_CATALOGUE), bookings: seedBookings(), payments: [],
      allocations: [], refunds: [], notifications: [], blocks: [], holdAttempts: [], seq: 1000,
    };
  }
  return g.__demoStore;
}
export function resetDemoStore() { g.__demoStore = undefined; return store(); }

export const demoServices = () => store().services.filter((s) => s.isActive !== false);
export const demoAllServices = () => store().services;
export function updateDemoService(slug: string, priceKobo: number) {
  const s = store().services.find((x) => x.slug === slug);
  if (!s) throw new Error("service_not_found");
  s.priceKobo = priceKobo; return s;
}
/** Full service edit from admin. Slug stays stable so existing links and
 *  booking snapshots keep working; edits apply to new bookings only. */
export function updateDemoServiceDetails(slug: string, input: CreateServiceInput) {
  const s = store().services.find((x) => x.slug === slug);
  if (!s) throw new Error("service_not_found");
  s.name = input.name.trim();
  s.category = input.category;
  s.description = input.description || "Details to be confirmed by Tiffe.";
  s.durationMinutes = input.durationMinutes;
  s.priceKobo = input.priceKobo;
  s.depositType = input.depositType ?? "percentage";
  s.depositValue = input.depositValue;
  s.isActive = input.isActive;
  s.imageUrl = input.imageUrl ?? null;
  s.preparationInstructions = input.preparationInstructions || "";
  return s;
}
export function createDemoService(input: CreateServiceInput) {
  const st = store();
  const service: Service = {
    slug: uniqueServiceSlug(input.name, st.services.map((s) => s.slug)),
    category: input.category, name: input.name.trim(),
    tagline: input.category === "hair" ? "New in the studio" : "New in the studio",
    description: input.description || "Details to be confirmed by Tiffe.",
    includes: [], priceKobo: input.priceKobo, durationMinutes: input.durationMinutes,
    prepBufferMinutes: 0, cleanupBufferMinutes: 15,
    depositType: input.depositType ?? "percentage", depositValue: input.depositValue,
    isActive: input.isActive, imageUrl: input.imageUrl ?? null,
    preparationInstructions: input.preparationInstructions || "", addOns: [],
  };
  st.services.push(service);
  return service;
}
export function setDemoServiceActive(slug: string, isActive: boolean) {
  const s = store().services.find((x) => x.slug === slug);
  if (!s) throw new Error("service_not_found");
  s.isActive = isActive; return s;
}

const overlaps = (aStart: number, aEnd: number, bStart: number, bEnd: number) => aStart < bEnd && bStart < aEnd;

export function expireDemoHolds(now = new Date()): number {
  const st = store(); let n = 0;
  for (const b of st.bookings) {
    if (b.status === "held" && b.holdExpiresAt && +new Date(b.holdExpiresAt) <= +now) {
      b.status = "expired"; n++;
      st.holdAttempts.push({ email: b.customer.email, phone: b.customer.phone, outcome: "expired_unpaid", at: +now });
      enqueue(b, "hold_expired_customer", b.customer.email);
    }
  }
  return n;
}

function ctx(b: DemoBooking) {
  return {
    reference: b.reference, customerName: b.customer.name,
    services: b.items.map((i) => i.name),
    startsAtLabel: new Date(b.startsAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos", weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }),
    depositKobo: b.depositDueKobo, balanceKobo: b.balanceKobo,
  };
}
function enqueue(b: DemoBooking, template: NotificationTemplate, recipient: string) {
  const st = store();
  const dedupeKey = `${b.reference}:${template}:${recipient}`;
  if (st.notifications.some((n) => n.dedupeKey === dedupeKey)) return;
  const { subject, body } = renderNotification(template, ctx(b));
  st.notifications.push({ id: ++st.seq, dedupeKey, template, recipient, subject, body, status: "queued", createdAt: new Date().toISOString() });
}
/** Outbox sender: simulated in demo, Resend when configured. */
export async function flushDemoNotifications() {
  const st = store(); let sent = 0;
  for (const n of st.notifications.filter((x) => x.status === "queued")) {
    try {
      const r = await sendNotification({ recipient: n.recipient, subject: n.subject, body: n.body });
      n.status = "sent"; n.mode = r.mode; sent++;
    } catch { n.status = "failed"; }
  }
  return sent;
}

/** Slots for a Lagos date (YYYY-MM-DD) given total duration incl. cleanup buffer. */
export function demoAvailability(date: string, durationMinutes: number, now = new Date()) {
  expireDemoHolds(now);
  if (!isDateWithinBookingWindow(date, now)) {
    return { date, closed: false, outsideWindow: true, bookingWindowDays: bookingWindowDays(), slots: [] as string[] };
  }
  const st = store();
  const dow = new Date(`${date}T12:00:00+01:00`).getUTCDay();
  if (BUSINESS.hours.closedDays.includes(dow) || st.blocks.some((b) => b.date === date)) {
    return { date, closed: true, slots: [] as string[] };
  }
  const [oh, om] = BUSINESS.hours.open.split(":").map(Number);
  const [ch, cm] = BUSINESS.hours.close.split(":").map(Number);
  const slots: string[] = [];
  for (let mins = oh * 60 + om; mins + durationMinutes + 15 <= ch * 60 + cm; mins += 30) {
    const hh = String(Math.floor(mins / 60)).padStart(2, "0");
    const mm = String(mins % 60).padStart(2, "0");
    const startIso = `${date}T${hh}:${mm}:00+01:00`;
    const start = +new Date(startIso);
    if (start <= +now + 2 * 3600_000) continue; // 2h lead time
    const reservedEnd = start + (durationMinutes + 15) * 60000;
    const taken = st.bookings.some((b) =>
      (b.status === "held" || b.status === "confirmed") &&
      overlaps(start, reservedEnd, +new Date(b.startsAt), +new Date(b.reservedEnd)));
    if (!taken) slots.push(startIso);
  }
  return { date, closed: false, slots };
}

export interface CreateHoldInput {
  fullName: string; email: string; phone: string; startsAt: string; notes?: string;
  items: { slug: string; addOnSlugs?: string[] }[];
}
export function createDemoHold(input: CreateHoldInput, opts: { now?: Date; holdMinutes?: number } = {}): DemoBooking {
  const now = opts.now ?? new Date();
  expireDemoHolds(now);
  const st = store();
  const ids = validateCustomerIdentifiers(input.email, input.phone);
  if (!ids.ok) throw new Error(ids.error);
  const start = +new Date(input.startsAt);
  if (Number.isNaN(start) || start <= +now) throw new Error("starts_at_in_past");
  if (!isDateWithinBookingWindow(lagosDateString(new Date(start)), now)) throw new Error("outside_booking_window");

  // Independent per-identifier limits (mirrors create_booking_hold SQL).
  const active = st.bookings.filter((b) => b.status === "held" && b.holdExpiresAt && +new Date(b.holdExpiresAt) > +now);
  if (active.filter((b) => b.customer.email === ids.email).length >= HOLD_LIMITS.maxActiveHoldsPerIdentifier) throw new Error("hold_limit_email");
  if (active.filter((b) => b.customer.phone === ids.phone).length >= HOLD_LIMITS.maxActiveHoldsPerIdentifier) throw new Error("hold_limit_phone");
  const hourAgo = +now - 3600_000, dayAgo = +now - 24 * 3600_000;
  const created = st.holdAttempts.filter((a) => a.outcome === "created" && a.at > hourAgo);
  if (created.filter((a) => a.email === ids.email).length >= HOLD_LIMITS.maxCreationsPerHourPerIdentifier) throw new Error("hold_rate_email");
  if (created.filter((a) => a.phone === ids.phone).length >= HOLD_LIMITS.maxCreationsPerHourPerIdentifier) throw new Error("hold_rate_phone");
  const expired = st.holdAttempts.filter((a) => a.outcome === "expired_unpaid" && a.at > dayAgo);
  if (expired.filter((a) => a.email === ids.email).length >= HOLD_LIMITS.expiredUnpaidCooldownThreshold) throw new Error("hold_cooldown_email");
  if (expired.filter((a) => a.phone === ids.phone).length >= HOLD_LIMITS.expiredUnpaidCooldownThreshold) throw new Error("hold_cooldown_phone");

  const priced = input.items.map((item) => {
    const svc = st.services.find((s) => s.slug === item.slug && s.isActive !== false);
    if (!svc) throw new Error("service_not_available");
    const addOns = (item.addOnSlugs ?? []).map((slug) => {
      const a = svc.addOns.find((x) => x.slug === slug);
      if (!a) throw new Error("service_not_available");
      return a;
    });
    return { svc, addOns };
  });
  const totals = priceBooking(priced.map(({ svc, addOns }) => ({
    priceKobo: svc.priceKobo, durationMinutes: svc.durationMinutes,
    depositType: svc.depositType, depositValue: svc.depositValue, addOns,
  })));
  const cleanup = Math.max(...priced.map((p) => p.svc.cleanupBufferMinutes));
  const reservedEnd = start + (totals.durationMinutes + cleanup) * 60000;
  const date = input.startsAt.slice(0, 10);
  if (st.blocks.some((b) => b.date === date)) throw new Error("slot_blocked");
  const clash = st.bookings.some((b) =>
    (b.status === "held" || b.status === "confirmed") &&
    overlaps(start, reservedEnd, +new Date(b.startsAt), +new Date(b.reservedEnd)));
  if (clash) throw new Error("slot_taken");

  const holdMinutes = opts.holdMinutes ?? Number(process.env.BOOKING_HOLD_MINUTES ?? HOLD_LIMITS.defaultHoldMinutes);
  const booking: DemoBooking = {
    reference: `TBS-${(++st.seq).toString(36).toUpperCase().padStart(6, "0")}`,
    status: "held",
    customer: { name: input.fullName.trim(), email: ids.email, phone: ids.phone },
    items: priced.map(({ svc, addOns }) => ({
      slug: svc.slug, name: svc.name, category: svc.category,
      priceKobo: svc.priceKobo + addOns.reduce((s, a) => s + a.priceKobo, 0),
      durationMinutes: svc.durationMinutes + addOns.reduce((s, a) => s + a.extraMinutes, 0),
      addOns: addOns.map((a) => a.name),
      preparationInstructions: svc.preparationInstructions || "",
    })),
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(start + totals.durationMinutes * 60000).toISOString(),
    reservedEnd: new Date(reservedEnd).toISOString(),
    subtotalKobo: totals.subtotalKobo, depositDueKobo: totals.depositDueKobo, balanceKobo: totals.balanceKobo,
    holdExpiresAt: new Date(+now + holdMinutes * 60000).toISOString(),
    depositPaidAt: null, notes: input.notes, createdAt: now.toISOString(),
  };
  st.bookings.push(booking);
  st.holdAttempts.push({ email: ids.email, phone: ids.phone, outcome: "created", at: +now });
  return booking;
}

export function getDemoBooking(reference: string, contact?: string): DemoBooking | null {
  expireDemoHolds();
  const b = store().bookings.find((x) => x.reference === reference);
  if (!b) return null;
  if (contact) {
    const c = contact.trim().toLowerCase();
    const phoneOk = validateCustomerIdentifiers("a@b.co", contact);
    const matches = b.customer.email === c || (phoneOk.ok && b.customer.phone === phoneOk.phone);
    if (!matches) return null;
  }
  return b;
}

export function initializeDemoPayment(bookingReference: string): DemoPayment {
  expireDemoHolds();
  const st = store();
  const b = st.bookings.find((x) => x.reference === bookingReference);
  if (!b) throw new Error("booking_not_found");
  if (b.status !== "held" || !b.holdExpiresAt || +new Date(b.holdExpiresAt) <= Date.now()) throw new Error("hold_expired");
  const payment: DemoPayment = {
    reference: `${b.reference}-${(++st.seq).toString(36)}`,
    bookingReference: b.reference, amountKobo: b.depositDueKobo,
    status: "pending", createdAt: new Date().toISOString(),
  };
  st.payments.push(payment);
  return payment;
}

/** Simulated Paystack outcome. Success path mirrors confirm_booking_payment. */
export async function applyDemoPaymentOutcome(paymentReference: string, outcome: "success" | "failure" | "pending") {
  const st = store();
  const payment = st.payments.find((p) => p.reference === paymentReference);
  if (!payment) throw new Error("payment_not_found");
  const booking = st.bookings.find((b) => b.reference === payment.bookingReference)!;
  if (outcome === "pending") return { payment, booking };
  if (outcome === "failure") {
    if (payment.status === "pending") {
      payment.status = "failed";
      enqueue(booking, "payment_failed_customer", booking.customer.email);
      await flushDemoNotifications();
    }
    return { payment, booking };
  }
  // success
  if (payment.status === "succeeded" || payment.status === "succeeded_unapplied") return { payment, booking }; // idempotent
  expireDemoHolds();
  const alreadyAllocated = st.allocations.some((a) => a.bookingReference === booking.reference && a.purpose === "deposit");
  if (alreadyAllocated) {
    payment.status = "succeeded_unapplied";
    if (!st.refunds.some((r) => r.paymentReference === payment.reference)) {
      st.refunds.push({ paymentReference: payment.reference, bookingReference: booking.reference, amountKobo: payment.amountKobo, reason: "duplicate_payment", status: "queued" });
    }
    return { payment, booking };
  }
  if (booking.status === "expired" || booking.status === "cancelled") {
    // Late payment: recover if slot still free, else recovery_pending.
    const clash = st.bookings.some((b) => b !== booking && (b.status === "held" || b.status === "confirmed") &&
      overlaps(+new Date(booking.startsAt), +new Date(booking.reservedEnd), +new Date(b.startsAt), +new Date(b.reservedEnd)));
    if (clash || +new Date(booking.startsAt) <= Date.now()) {
      payment.status = "succeeded_unapplied";
      booking.status = "recovery_pending";
      st.refunds.push({ paymentReference: payment.reference, bookingReference: booking.reference, amountKobo: payment.amountKobo, reason: "late_payment_slot_taken", status: "queued" });
      enqueue(booking, "hold_expired_customer", booking.customer.email);
      await flushDemoNotifications();
      return { payment, booking };
    }
  }
  payment.status = "succeeded";
  st.allocations.push({ paymentReference: payment.reference, bookingReference: booking.reference, purpose: "deposit", amountKobo: payment.amountKobo });
  booking.status = "confirmed";
  booking.depositPaidAt = new Date().toISOString();
  booking.holdExpiresAt = null;
  enqueue(booking, "payment_confirmed_customer", booking.customer.email);
  enqueue(booking, "booking_confirmed_customer", booking.customer.email);
  enqueue(booking, "new_booking_owner", "owner");
  await flushDemoNotifications();
  return { payment, booking };
}

export async function cancelDemoBooking(reference: string) {
  const b = getDemoBooking(reference);
  if (!b) throw new Error("booking_not_found");
  b.status = "cancelled"; b.holdExpiresAt = null;
  enqueue(b, "booking_cancelled_customer", b.customer.email);
  await flushDemoNotifications();
  return b;
}
export async function rescheduleDemoBooking(reference: string, newStartsAt: string) {
  const st = store();
  const b = getDemoBooking(reference);
  if (!b) throw new Error("booking_not_found");
  const duration = (+new Date(b.endsAt) - +new Date(b.startsAt)) / 60000;
  const start = +new Date(newStartsAt);
  if (!isDateWithinBookingWindow(lagosDateString(new Date(start)))) throw new Error("outside_booking_window");
  const reservedEnd = start + (duration + 15) * 60000;
  const clash = st.bookings.some((x) => x !== b && (x.status === "held" || x.status === "confirmed") &&
    overlaps(start, reservedEnd, +new Date(x.startsAt), +new Date(x.reservedEnd)));
  if (clash) throw new Error("slot_taken");
  b.startsAt = new Date(start).toISOString();
  b.endsAt = new Date(start + duration * 60000).toISOString();
  b.reservedEnd = new Date(reservedEnd).toISOString();
  if (b.status === "held") b.holdExpiresAt = new Date(Date.now() + 30 * 60000).toISOString();
  // fresh dedupe for reschedule notice
  st.notifications = st.notifications.filter((n) => !(n.dedupeKey.startsWith(`${b.reference}:booking_rescheduled_customer`)));
  enqueue(b, "booking_rescheduled_customer", b.customer.email);
  await flushDemoNotifications();
  return b;
}
export function demoAdminState() {
  expireDemoHolds();
  const st = store();
  return {
    bookings: [...st.bookings].sort((a, b) => +new Date(a.startsAt) - +new Date(b.startsAt)),
    payments: st.payments, refunds: st.refunds,
    notifications: [...st.notifications].reverse(),
    blocks: st.blocks, services: st.services,
  };
}
export function addDemoBlock(date: string, reason: string) {
  const st = store();
  if (!st.blocks.some((b) => b.date === date)) st.blocks.push({ date, reason });
  return st.blocks;
}
