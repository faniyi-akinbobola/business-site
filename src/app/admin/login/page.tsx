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
        <p className="muted">
          This is Tiff&apos;s private dashboard for managing bookings, services, pricing and
          availability — customers never need it (they book as guests and use
          {" "}<Link href="/my-booking">My Booking</Link> with their reference + email/phone).
          It&apos;s linked discreetly in the footer, not the main navigation.
        </p>
        {supabaseConfigured ? (
          <form onSubmit={signIn}>
            <div className="field"><label htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
            <div className="field"><label htmlFor="password">Password</label>
              <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
            {error && <div className="alert alert-error" role="alert">{error}</div>}
            <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
            <p className="muted" style={{ fontSize: ".88rem" }}>
              Live mode: sign in with the owner email/password created in Supabase Auth.
              Access is verified server-side against that account and its owner/staff role on
              every request — knowing this URL alone grants nothing.
            </p>
          </form>
        ) : (
          <>
            <div className="alert alert-info">
              <strong>Demo mode — no login needed:</strong> Supabase isn&apos;t configured yet, so there are no
              real accounts or customer records to protect. The demo admin opens straight onto sample
              bookings so you can explore it. Once Supabase is connected, this page becomes a real
              email/password sign-in (Supabase Auth + owner/staff role, verified server-side) and
              the demo shortcut disappears.
            </div>
            <Link href="/admin" className="btn btn-primary">Open demo admin</Link>
          </>
        )}
      </section>
    </div></main></>
  );
}
