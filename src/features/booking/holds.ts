import { normalizeEmail, normalizePhone } from "./normalize";

/** Hold-abuse limits, enforced server-side in create_booking_hold (SQL).
 *  Email and phone limits are independent: changing one identifier does not
 *  reset the other. These constants mirror the SQL for UI messaging. */
export const HOLD_LIMITS = {
  maxActiveHoldsPerIdentifier: 2,
  maxCreationsPerHourPerIdentifier: 3,
  expiredUnpaidCooldownThreshold: 3,
  cooldownHours: 24,
  defaultHoldMinutes: 30,
} as const;

export function validateCustomerIdentifiers(email: string, phone: string) {
  const normalizedEmail = normalizeEmail(email);
  const normalizedPhone = normalizePhone(phone);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normalizedEmail)) {
    return { ok: false as const, error: "invalid_email" };
  }
  if (!normalizedPhone) return { ok: false as const, error: "invalid_phone" };
  return { ok: true as const, email: normalizedEmail, phone: normalizedPhone };
}
