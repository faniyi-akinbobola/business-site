"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";
import { DemoBanner, SiteHeader } from "@/components/SiteChrome";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const supabaseConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  async function signIn(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try {
      const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);
      const { data, error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err || !data.session) { setError("Sign-in failed. Check your email and password."); setBusy(false); return; }
      sessionStorage.setItem("adminAccessToken", data.session.access_token);
      router.push("/admin");
    } catch { setError("Sign-in failed. Please try again."); setBusy(false); }
  }

  return (
    <><DemoBanner /><SiteHeader />
    <main><div className="wrap booking-shell" style={{ maxWidth: 560 }}>
      <section className="panel">
        <p className="eyebrow">Studio admin</p>
        <h2>Owner sign in</h2>
        {supabaseConfigured ? (
          <form onSubmit={signIn}>
            <div className="field"><label htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
            <div className="field"><label htmlFor="password">Password</label>
              <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
            <p className="muted" style={{ fontSize: ".88rem" }}>Access is verified server-side against your Supabase Auth account and owner/staff role on every request.</p>
          </form>
        ) : (
          <>
            <div className="alert alert-info">
              <strong>Demo mode:</strong> Supabase isn&apos;t configured yet, so there are no real accounts or customer
              records. The demo admin shows sample bookings only. Live mode requires Supabase Auth sign-in plus an
              owner/staff role, verified server-side.
            </div>
            <Link href="/admin" className="btn btn-primary">Open demo admin</Link>
          </>
        )}
      </section>
    </div></main></>
  );
}
