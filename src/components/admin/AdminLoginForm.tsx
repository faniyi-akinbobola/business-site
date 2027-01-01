"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@supabase/supabase-js";

export type AdminLoginMode = "live" | "demo" | "setup-required";

/**
 * Owner/staff sign-in. There is deliberately no public registration:
 * accounts are provisioned or invited by the owner via Supabase only.
 */
export default function AdminLoginForm({ mode }: { mode: AdminLoginMode }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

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

  function openDemo() {
    // Demo gate: /admin and its API require this cookie, so the dashboard
    // is only ever entered through this login page, even in demo mode.
    document.cookie = "demo_admin=1; path=/; max-age=28800; samesite=lax";
    router.push("/admin");
  }

  return (
    <section className="panel">
      <p className="eyebrow">Studio admin</p>
      <h2>Owner sign in</h2>
      <p className="muted">
        This is Tiffe&apos;s private dashboard for managing bookings, services, pricing and
        availability. It is not linked anywhere on the public website — bookmark this page.
        Customers never need it: they book as guests and use{" "}
        <Link href="/my-booking">My Booking</Link> with their reference + email/phone.
      </p>
      {mode === "live" && (
        <form onSubmit={signIn}>
          <div className="field"><label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <div className="field"><label htmlFor="password">Password</label>
            <input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
          {error && <div className="alert alert-error" role="alert">{error}</div>}
          <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
          <p className="muted" style={{ fontSize: ".88rem" }}>
            Owner/staff accounts only — there is no public registration. New staff accounts are
            provisioned or invited by the owner. Access is verified server-side against your
            account and owner/staff role on every request; knowing this URL alone grants nothing.
          </p>
        </form>
      )}
      {mode === "demo" && (
        <>
          <div className="alert alert-info">
            <strong>Demo mode:</strong> Supabase isn&apos;t configured and demo mode is explicitly
            enabled for local development, so there are no real accounts or customer records.
            The demo dashboard uses sample data only and cannot run in production. Once Supabase
            is connected, this page becomes a real email/password sign-in (Supabase Auth +
            owner/staff role, verified server-side) and the demo entry disappears.
          </div>
          <button type="button" className="btn btn-primary" onClick={openDemo}>Open demo admin</button>
        </>
      )}
      {mode === "setup-required" && (
        <div className="alert alert-error" role="alert">
          <strong>Setup required:</strong> Supabase is not configured (and demo mode is not
          explicitly enabled outside production), so admin access and demo data are disabled.
          Configure Supabase (URL, anon key, service-role key) and provision the owner
          account to enable sign-in.
        </div>
      )}
    </section>
  );
}
