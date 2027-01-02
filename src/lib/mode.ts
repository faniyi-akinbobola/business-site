/**
 * Runtime modes.
 *
 * Live mode: Supabase configured (URL + service-role key). All booking,
 * payment and admin paths use Postgres RPCs + Supabase Auth roles.
 *
 * Demo mode: in-memory adapter with sample data and simulated Paystack.
 * It auto-enables in development (NODE_ENV=development) unless
 * DEMO_MODE=false, so local booking works without extra setup.
 *
 * Preview branch only: PREVIEW_DEMO_MODE=true also enables demo mode in a
 * production build so Tiffe can click through the owner-feedback preview,
 * including demo admin. This code must not be merged into
 * feat/nextjs-redesign or main; the real branches keep the production guard.
 *
 * Setup-required: production build without Supabase configuration. APIs
 * refuse to serve sample/demo data (see middleware); /admin/login explains
 * that setup is required instead of offering a demo shortcut.
 */
export function isSupabaseConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.NEXT_PUBLIC_SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
}

export function isPreviewDemoMode(env: NodeJS.ProcessEnv = process.env): boolean {
  return !isSupabaseConfigured(env) && env.PREVIEW_DEMO_MODE === "true";
}

export function isDemoMode(env: NodeJS.ProcessEnv = process.env): boolean {
  if (isSupabaseConfigured(env)) return false;
  if (isPreviewDemoMode(env)) return true;
  if (env.NODE_ENV === "production") return false;
  if (env.DEMO_MODE === "false") return false;
  return env.NODE_ENV === "development" || env.DEMO_MODE === "true";
}

export function isSetupRequired(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV === "production" && !isSupabaseConfigured(env) && !isPreviewDemoMode(env);
}

export function isPaystackLive(): boolean {
  return Boolean(process.env.PAYSTACK_SECRET_KEY);
}
