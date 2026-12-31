/**
 * Demo mode is active until Supabase is configured. In demo mode the same
 * API routes are backed by an in-memory adapter that implements the Phase 1
 * domain rules (holds, expiry, overlap, combined pricing, simulated
 * Paystack outcomes). It is a persistence/payment simulator only — pricing,
 * normalization and hold-limit logic are shared with the live path.
 */
export function isDemoMode(): boolean {
  return !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY;
}
export function isPaystackLive(): boolean {
  return Boolean(process.env.PAYSTACK_SECRET_KEY);
}
