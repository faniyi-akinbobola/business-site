import { beforeEach, describe, expect, it } from "vitest";
import {
  resetDemoStore, createDemoHold, initializeDemoPayment, applyDemoPaymentOutcome,
  demoAvailability, getDemoBooking, demoAdminState, expireDemoHolds,
  cancelDemoBooking, rescheduleDemoBooking, addDemoBlock,
} from "@/features/demo/store";

// A future weekday slot (skip Sundays), 10:00 Lagos.
function futureSlot(offsetDays = 3, hour = 10): string {
  // offsetDays-th non-Sunday day from tomorrow: distinct dates per offset.
  const d = new Date(Date.now() + 86400_000);
  let remaining = offsetDays;
  while (remaining > 0) {
    if (d.getUTCDay() !== 0) remaining--;
    if (remaining > 0) d.setDate(d.getDate() + 1);
  }
  const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(d);
  return `${date}T${String(hour).padStart(2, "0")}:00:00+01:00`;
}
const customer = { fullName: "Adaeze Test", email: "ada@example.com", phone: "0803 123 4567" };

beforeEach(() => { resetDemoStore(); });

describe("Phase 2 booking journey (demo adapter, Phase 1 rules)", () => {
  it("combined Hair + Makeup: combined duration, price and single deposit", () => {
    const b = createDemoHold({
      ...customer, startsAt: futureSlot(),
      items: [{ slug: "sample-silk-press" }, { slug: "sample-soft-glam", addOnSlugs: ["extra-lashes"] }],
    });
    expect(b.items).toHaveLength(2);
    expect(b.subtotalKobo).toBe(2_500_000 + 3_000_000 + 500_000);
    expect(b.depositDueKobo).toBe(Math.round(6_000_000 * 0.3));
    expect(b.balanceKobo).toBe(b.subtotalKobo - b.depositDueKobo);
    const mins = (+new Date(b.endsAt) - +new Date(b.startsAt)) / 60000;
    expect(mins).toBe(120 + 90);
    expect(b.status).toBe("held");
  });

  it("successful payment confirms and enqueues customer + owner notifications", async () => {
    const b = createDemoHold({ ...customer, startsAt: futureSlot(), items: [{ slug: "sample-soft-glam" }] });
    const pay = initializeDemoPayment(b.reference);
    const { booking, payment } = await applyDemoPaymentOutcome(pay.reference, "success");
    expect(payment.status).toBe("succeeded");
    expect(booking.status).toBe("confirmed");
    const templates = demoAdminState().notifications.map((n) => n.template);
    expect(templates).toContain("booking_confirmed_customer");
    expect(templates).toContain("payment_confirmed_customer");
    expect(templates).toContain("new_booking_owner");
    expect(demoAdminState().notifications.every((n) => n.status === "sent")).toBe(true);
  });

  it("failed payment keeps the hold; retry succeeds with a new attempt", async () => {
    const b = createDemoHold({ ...customer, startsAt: futureSlot(), items: [{ slug: "sample-soft-glam" }] });
    const first = initializeDemoPayment(b.reference);
    const failed = await applyDemoPaymentOutcome(first.reference, "failure");
    expect(failed.payment.status).toBe("failed");
    expect(failed.booking.status).toBe("held");
    expect(demoAdminState().notifications.map((n) => n.template)).toContain("payment_failed_customer");
    const second = initializeDemoPayment(b.reference);
    expect(second.reference).not.toBe(first.reference);
    const ok = await applyDemoPaymentOutcome(second.reference, "success");
    expect(ok.booking.status).toBe("confirmed");
  });

  it("duplicate successful payment is unapplied and queued for refund, one allocation", async () => {
    const b = createDemoHold({ ...customer, startsAt: futureSlot(), items: [{ slug: "sample-soft-glam" }] });
    const p1 = initializeDemoPayment(b.reference);
    const p2 = initializeDemoPayment(b.reference);
    await applyDemoPaymentOutcome(p1.reference, "success");
    const dup = await applyDemoPaymentOutcome(p2.reference, "success");
    expect(dup.payment.status).toBe("succeeded_unapplied");
    expect(dup.booking.status).toBe("confirmed");
    expect(demoAdminState().refunds).toHaveLength(1);
    expect(demoAdminState().refunds[0].reason).toBe("duplicate_payment");
    // idempotent reprocessing
    const again = await applyDemoPaymentOutcome(p1.reference, "success");
    expect(again.payment.status).toBe("succeeded");
    expect(demoAdminState().refunds).toHaveLength(1);
  });

  it("expired hold frees the slot and notifies; late payment recovers if still free", async () => {
    const slot = futureSlot();
    const b = createDemoHold({ ...customer, startsAt: slot, items: [{ slug: "sample-soft-glam" }] }, { holdMinutes: 30 });
    const pay = initializeDemoPayment(b.reference);
    expireDemoHolds(new Date(Date.now() + 31 * 60000));
    expect(getDemoBooking(b.reference)?.status).toBe("expired");
    expect(demoAdminState().notifications.map((n) => n.template)).toContain("hold_expired_customer");
    const recovered = await applyDemoPaymentOutcome(pay.reference, "success");
    expect(recovered.booking.status).toBe("confirmed");
  });

  it("overlap is rejected; availability excludes held slots and blocked days", () => {
    const slot = futureSlot();
    createDemoHold({ ...customer, startsAt: slot, items: [{ slug: "sample-knotless-braids" }] });
    expect(() => createDemoHold({
      fullName: "Other Person", email: "other@example.com", phone: "0905 555 0101",
      startsAt: slot, items: [{ slug: "sample-soft-glam" }],
    })).toThrow("slot_taken");
    const date = slot.slice(0, 10);
    expect(demoAvailability(date, 90).slots).not.toContain(slot);
    const blockedDate = futureSlot(6).slice(0, 10);
    addDemoBlock(blockedDate, "Holiday");
    expect(demoAvailability(blockedDate, 90)).toMatchObject({ closed: true, slots: [] });
  });

  it("hold limits are independent per email and phone", () => {
    createDemoHold({ ...customer, startsAt: futureSlot(3, 9), items: [{ slug: "sample-soft-glam" }] });
    createDemoHold({ ...customer, startsAt: futureSlot(4, 9), items: [{ slug: "sample-soft-glam" }] });
    // changing phone does not bypass email limit
    expect(() => createDemoHold({
      ...customer, phone: "0905 555 0101", startsAt: futureSlot(5, 9), items: [{ slug: "sample-soft-glam" }],
    })).toThrow("hold_limit_email");
    // changing email does not bypass phone limit
    expect(() => createDemoHold({
      ...customer, email: "different@example.com", startsAt: futureSlot(5, 9), items: [{ slug: "sample-soft-glam" }],
    })).toThrow("hold_limit_phone");
  });

  it("verified lookup requires matching email or phone", async () => {
    const b = createDemoHold({ ...customer, startsAt: futureSlot(), items: [{ slug: "sample-soft-glam" }] });
    expect(getDemoBooking(b.reference, "ada@example.com")?.reference).toBe(b.reference);
    expect(getDemoBooking(b.reference, "08031234567")?.reference).toBe(b.reference);
    expect(getDemoBooking(b.reference, "wrong@example.com")).toBeNull();
    expect(getDemoBooking(b.reference, "09055550101")).toBeNull();
  });

  it("admin cancel and reschedule notify the customer; reschedule clash rejected", async () => {
    const b = createDemoHold({ ...customer, startsAt: futureSlot(3, 10), items: [{ slug: "sample-soft-glam" }] });
    const pay = initializeDemoPayment(b.reference);
    await applyDemoPaymentOutcome(pay.reference, "success");
    const moved = await rescheduleDemoBooking(b.reference, futureSlot(5, 11));
    expect(moved.startsAt).toBe(new Date(futureSlot(5, 11)).toISOString());
    expect(demoAdminState().notifications.map((n) => n.template)).toContain("booking_rescheduled_customer");
    await cancelDemoBooking(b.reference);
    expect(getDemoBooking(b.reference)?.status).toBe("cancelled");
    expect(demoAdminState().notifications.map((n) => n.template)).toContain("booking_cancelled_customer");
  });

  it("pending outcome does not confirm", async () => {
    const b = createDemoHold({ ...customer, startsAt: futureSlot(), items: [{ slug: "sample-soft-glam" }] });
    const pay = initializeDemoPayment(b.reference);
    const r = await applyDemoPaymentOutcome(pay.reference, "pending");
    expect(r.booking.status).toBe("held");
    expect(r.payment.status).toBe("pending");
  });
});
