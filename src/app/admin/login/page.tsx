import AdminShell from "@/components/admin/AdminShell";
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
    <AdminShell demo={mode === "demo"}>
      <div className="admin-login-wrap">
        <AdminLoginForm mode={mode} />
      </div>
    </AdminShell>
  );
}
