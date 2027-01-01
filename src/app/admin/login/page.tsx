import { DemoBanner, SiteHeader } from "@/components/SiteChrome";
import AdminLoginForm, { type AdminLoginMode } from "@/components/admin/AdminLoginForm";
import { isDemoMode, isSetupRequired, isSupabaseConfigured } from "@/lib/mode";

export const dynamic = "force-dynamic";

export default function AdminLoginPage() {
  const mode: AdminLoginMode = isDemoMode()
    ? "demo"
    : isSupabaseConfigured() && !isSetupRequired()
      ? "live"
      : "setup-required";
  return (
    <><DemoBanner /><SiteHeader />
    <main><div className="wrap booking-shell" style={{ maxWidth: 560 }}>
      <AdminLoginForm mode={mode} />
    </div></main></>
  );
}
