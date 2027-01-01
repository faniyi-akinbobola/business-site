import Link from "next/link";
import type { ReactNode } from "react";
import { BUSINESS } from "@/data/catalogue";
import { isDemoMode } from "@/lib/mode";

export function DemoBanner() {
  if (!isDemoMode()) return null;
  return (
    <div className="demo-banner" role="note">
      <strong>Demo mode</strong> — sample services &amp; prices, simulated payments. No real booking or payment is taken yet.
    </div>
  );
}

export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="wrap">
        <Link href="/" className="logo" aria-label={`${BUSINESS.name} home`}>
          <span className="name">Tiff</span>
          <span className="sub">Beauty Studio</span>
        </Link>
        <nav className="main-nav" aria-label="Main">
          <Link href="/services">Services</Link>
          <Link href="/services/hair">Hair</Link>
          <Link href="/services/makeup">Makeup</Link>
          <Link href="/my-booking">My Booking</Link>
          <Link href="/book" className="btn btn-primary">Book Now</Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <h3>Tiff Beauty Studio</h3>
            <p>Hair and makeup by Tiff — considered, composed, and booked in minutes.</p>
          </div>
          <div>
            <h3>Book</h3>
            <ul>
              <li><Link href="/services/hair">Hair services</Link></li>
              <li><Link href="/services/makeup">Makeup services</Link></li>
              <li><Link href="/book">Book an appointment</Link></li>
              <li><Link href="/my-booking">Find my booking</Link></li>
            </ul>
          </div>
          <div>
            <h3>Visit</h3>
            <ul>
              <li>{BUSINESS.hours.label}</li>
              <li>{BUSINESS.locationLabel}</li>
              <li>Deposit: {BUSINESS.depositPercent}% via Paystack, balance on the day</li>
            </ul>
          </div>
          <div>
            <h3>Policies</h3>
            <p>{BUSINESS.cancellation}</p>
          </div>
        </div>
        <div className="footer-base">
          <span>© {new Date().getFullYear()} {BUSINESS.name}. Sample content pending Tiff&apos;s final menu &amp; photos.</span>
          <Link href="/admin">Studio admin</Link>
        </div>
      </div>
    </footer>
  );
}

export function PhotoPanel({ variant, word, caption }: { variant: "hair" | "makeup"; word: string; caption?: string }) {
  return (
    <div className={`photo-panel ${variant}`} role="img" aria-label={`${word} — portfolio photography coming soon`}>
      <span className="big-word" aria-hidden="true">{word}</span>
      {caption ? <p className="caption">{caption}</p> : null}
    </div>
  );
}

export function PageShell({ children }: { children: ReactNode }) {
  return (<><DemoBanner /><SiteHeader /><main>{children}</main><SiteFooter /></>);
}
