import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Browser/anon client: RLS applies. */
export function createAnonClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error("Supabase public env vars are not configured");
  return createClient(url, key);
}

/** Server-only service-role client: bypasses RLS. Never import into client components. */
export function createServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Supabase service env vars are not configured");
  return createClient(url, key, { auth: { persistSession: false } });
}
