import { isDemoMode, isSetupRequired } from "@/lib/mode";
import { createAnonClient, createServiceClient } from "@/lib/supabase";

/**
 * Server-side admin authorization, enforced on every admin API request.
 * Hiding the /admin URL is not the security mechanism:
 * - Live: Supabase Auth access token (Bearer) + profiles.role owner/staff.
 * - Demo (development only, auto-enabled unless DEMO_MODE=false): the visitor must first go
 *   through /admin/login, which sets the demo_admin cookie. Direct API
 *   access without it is rejected, so /admin always routes via login.
 * - Production without Supabase: setup-required, always rejected.
 * There is no public admin registration; owner/staff accounts are
 * provisioned/invited via Supabase (dashboard or Admin API) only.
 */
export const DEMO_ADMIN_COOKIE = "demo_admin";

export function isAdminRole(role: string | null | undefined): boolean {
  return role === "owner" || role === "staff";
}

export function hasDemoAdminCookie(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false;
  return cookieHeader
    .split(";")
    .some((part) => part.trim() === `${DEMO_ADMIN_COOKIE}=1`);
}

export async function requireAdmin(request: Request): Promise<boolean> {
  if (isSetupRequired()) return false;
  if (isDemoMode()) return hasDemoAdminCookie(request.headers.get("cookie"));
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return false;
  const anon = createAnonClient();
  const { data: userData } = await anon.auth.getUser(token);
  if (!userData.user) return false;
  const supabase = createServiceClient();
  const { data: profile } = await supabase
    .from("profiles").select("role").eq("id", userData.user.id).single();
  return isAdminRole(profile?.role);
}
