import { beforeEach, describe, expect, it } from "vitest";
import {
  addDays,
  bookingWindowDays,
  buildBookingDays,
  isDateWithinBookingWindow,
  lagosDateString,
} from "@/features/booking/window";
import { createDemoHold, demoAvailability, resetDemoStore } from "@/features/demo/store";

const customer = { fullName: "Adaeze Test", email: "ada@example.com", phone: "0803 123 4567" };

/** First non-Sunday Lagos date at least `offset` days from today. */
function openDateFrom(offset: number): string {
  let date = addDays(lagosDateString(new Date()), offset);
  while (new Date(`${date}T12:00:00Z`).getUTCDay() === 0) date = addDays(date, 1);
  return date;
}

beforeEach(() => {
  resetDemoStore();
});

describe("booking window (60 days)", () => {
  it("defaults to 60 days and builds 60 dates with Sundays closed", () => {
    expect(bookingWindowDays()).toBe(60);
    const days = buildBookingDays();
    expect(days).toHaveLength(60);
    expect(days[0].date).toBe(lagosDateString(new Date()));
    expect(days[59].date).toBe(addDays(days[0].date, 59));
    for (const d of days) {
      const isSunday = new Date(`${d.date}T12:00:00Z`).getUTCDay() === 0;
      expect(d.closed).toBe(isSunday);
      expect(d.monthLabel).toMatch(/20\d\d$/);
    }
  });

  it("availability works well beyond the old 14-day limit", () => {
    const date = openDateFrom(45); // ~6.5 weeks ahead
    const result = demoAvailability(date, 90);
    expect(result.closed).toBe(false);
    expect(result.slots.length).toBeGreaterThan(0);
    expect(isDateWithinBookingWindow(date)).toBe(true);
  });

  it("a hold can be created beyond 14 days, inside the window", () => {
    const date = openDateFrom(45);
    const booking = createDemoHold({
      ...customer,
      startsAt: `${date}T10:00:00+01:00`,
      items: [{ slug: "sample-soft-glam" }],
    });
    expect(booking.status).toBe("held");
    expect(lagosDateString(new Date(booking.startsAt))).toBe(date);
  });

  it("dates beyond the window are rejected server-side", () => {
    const date = openDateFrom(61);
    expect(isDateWithinBookingWindow(date)).toBe(false);
    const result = demoAvailability(date, 90);
    expect(result.slots).toHaveLength(0);
    expect(() =>
      createDemoHold({
        ...customer,
        startsAt: `${date}T10:00:00+01:00`,
        items: [{ slug: "sample-soft-glam" }],
      }),
    ).toThrow("outside_booking_window");
  });
});
