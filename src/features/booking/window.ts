/**
 * Booking window: how far ahead customers may book.
 *
 * Previously the date picker hardcoded 14 days, which hid availability
 * beyond two weeks. The window is now configurable via
 * NEXT_PUBLIC_BOOKING_WINDOW_DAYS (read on both client and server so the
 * picker, availability API and hold creation always agree) and defaults
 * to 60 days. The window is the next N Lagos calendar dates including
 * today; dates beyond it are rejected server-side, not just hidden in UI.
 */
export const DEFAULT_BOOKING_WINDOW_DAYS = 60;

export function bookingWindowDays(): number {
  const raw = Number(
    process.env.NEXT_PUBLIC_BOOKING_WINDOW_DAYS ??
      process.env.BOOKING_WINDOW_DAYS ??
      DEFAULT_BOOKING_WINDOW_DAYS,
  );
  if (!Number.isFinite(raw)) return DEFAULT_BOOKING_WINDOW_DAYS;
  return Math.min(180, Math.max(1, Math.floor(raw)));
}

/** YYYY-MM-DD in Africa/Lagos for a given instant. */
export function lagosDateString(instant: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(instant);
}

/** Add days to a YYYY-MM-DD date string (calendar arithmetic, UTC-safe). */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export interface BookingDay {
  date: string; // YYYY-MM-DD (Lagos)
  dow: string; // Mon, Tue, …
  day: string; // day of month
  month: string; // Jan, Feb, …
  monthLabel: string; // January 2027
  closed: boolean;
}

/** The next `windowDays` Lagos dates starting today. Sundays closed by default. */
export function buildBookingDays(
  windowDays: number = bookingWindowDays(),
  now: Date = new Date(),
  closedDays: number[] = [0],
): BookingDay[] {
  const today = lagosDateString(now);
  const fmt = new Intl.DateTimeFormat("en-NG", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const monthFmt = new Intl.DateTimeFormat("en-NG", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  });
  return Array.from({ length: windowDays }, (_, i) => {
    const date = addDays(today, i);
    const noonUtc = new Date(`${date}T12:00:00Z`);
    const parts = Object.fromEntries(
      fmt.formatToParts(noonUtc).map((p) => [p.type, p.value]),
    );
    return {
      date,
      dow: parts.weekday,
      day: parts.day,
      month: parts.month,
      monthLabel: monthFmt.format(noonUtc),
      closed: closedDays.includes(noonUtc.getUTCDay()),
    };
  });
}

/** True when a Lagos YYYY-MM-DD date is inside the booking window. */
export function isDateWithinBookingWindow(
  date: string,
  now: Date = new Date(),
  windowDays: number = bookingWindowDays(),
): boolean {
  const today = lagosDateString(now);
  return date >= today && date <= addDays(today, windowDays - 1);
}
