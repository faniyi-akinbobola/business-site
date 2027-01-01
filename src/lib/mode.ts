/**
 * Runtime modes.
 *
 * Live mode: Supabase configured (URL + service-role key). All booking,
 * payment and admin paths use Postgres RPCs + Supabase Auth roles.
 *
 * Demo mode: in-memory adapter with sample data and simulated Paystack.
 * It auto-enables in development (NODE_ENV=development) unless
 * DEMO_MODE=false, so local booking works without extra setup. It can
 * never run in a production build, so demo/sample data can never be
 * served in production, even if Supabase env vars are missing.
 *
 * Setup-required: production build without Supabase configuration. APIs
 * refuse to serve sample/demo data (see middleware); /admin/login explains
 * that setup is required instead of offering a demo shortcut.
 */
export function isSupabaseConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
}

export function isDemoMode(env: NodeJS.ProcessEnv = process.env): boolean {
  if (isSupabaseConfigured(env)) return false;
  if (env.NODE_ENV === "production") return false;
  if (env.DEMO_MODE === "false") return false;
  return env.NODE_ENV === "development" || env.DEMO_MODE === "true";
}

export function isSetupRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "production" && !isSupabaseConfigured(env);
}

export function isPaystackLive(): boolean {
  return Boolean(process.env.PAYSTACK_SECRET_KEY);
}
