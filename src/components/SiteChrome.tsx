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

/* Inline SVG icons (decorative; adjacent text carries the meaning). */
const iconProps = {
  width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: false,
} as const;
const InstagramIcon = () => (
  <svg {...iconProps}><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r="0.6" fill="currentColor" /></svg>
);
const WhatsAppIcon = () => (
  <svg {...iconProps}><path d="M21 11.5a8.5 8.5 0 0 1-12.4 7.5L3 21l2.1-5.4A8.5 8.5 0 1 1 21 11.5Z" /><path d="M9 9.5c.5 2.5 3 5 5.5 5.5l1-1.5 2.5 1c-.3 1.5-1.3 2.2-2.8 2C10.5 15.7 8.3 13.5 7.5 8.8c-.2-1.5.5-2.5 2-2.8l1 2.5L9 9.5Z" /></svg>
);
const MailIcon = () => (
  <svg {...iconProps}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>
);
const PinIcon = () => (
  <svg {...iconProps}><path d="M12 21s7-5.5 7-11a7 7 0 1 0-14 0c0 5.5 7 11 7 11Z" /><circle cx="12" cy="10" r="2.6" /></svg>
);
const ClockIcon = () => (
  <svg {...iconProps}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></svg>
);
const ShieldIcon = () => (
  <svg {...iconProps}><path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3Z" /><path d="m9 12 2 2 4-4" /></svg>
);
const CalendarIcon = () => (
  <svg {...iconProps}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>
);

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link href="/" className="footer-logo" aria-label={`${BUSINESS.name} home`}>
              <span className="name">Tiff</span>
              <span className="sub">Beauty Studio</span>
            </Link>
            <p className="footer-tagline">
              Hair and makeup by Tiff — considered, composed, and booked in minutes.
              No DMs, no guesswork: pick a real slot, secure it with a deposit, arrive &amp; glow.
            </p>
            {/* Handles are not confirmed yet, so these are labelled chips, not dead links. */}
            <ul className="footer-socials" aria-label="Contact channels (details to be confirmed)">
              <li><span className="footer-chip"><InstagramIcon /> Instagram — handle TBC</span></li>
              <li><span className="footer-chip"><WhatsAppIcon /> WhatsApp — number TBC</span></li>
              <li><span className="footer-chip"><MailIcon /> Email — TBC</span></li>
            </ul>
          </div>

          <nav className="footer-col" aria-label="Explore">
            <h3>Explore</h3>
            <ul>
              <li><Link href="/services">All services</Link></li>
              <li><Link href="/services/hair">Hair</Link></li>
              <li><Link href="/services/makeup">Makeup</Link></li>
              <li><Link href="/book">Book an appointment</Link></li>
              <li><Link href="/my-booking">Find my booking</Link></li>
            </ul>
          </nav>

          <div className="footer-col">
            <h3>Visit</h3>
            <ul className="footer-info">
              <li><PinIcon /><span>{BUSINESS.locationLabel} <span className="footer-tbc">(TBC)</span></span></li>
              <li><ClockIcon /><span>{BUSINESS.hours.label}</span></li>
              <li><CalendarIcon /><span>Book up to 60 days ahead, Sundays closed</span></li>
            </ul>
          </div>

          <div className="footer-col">
            <h3>Policies</h3>
            <ul className="footer-info">
              <li><ShieldIcon /><span>Deposit: {BUSINESS.depositPercent}% via Paystack (card, transfer or USSD), balance on the day.</span></li>
              <li><span>{BUSINESS.cancellation}</span></li>
              <li><span>No account needed to book — confirmation and a secure lookup link come by email/phone.</span></li>
            </ul>
          </div>
        </div>

        <div className="footer-base">
          <span>© {new Date().getFullYear()} {BUSINESS.name}. Sample content pending Tiff&apos;s final menu, photos &amp; contact details.</span>
          {/* Discreet owner entry point: Tiff's dashboard for bookings/services.
              Kept out of the main nav; live access needs Supabase Auth + owner role. */}
          <Link href="/admin/login" className="footer-admin" title="Owner dashboard — sign in to manage bookings and services">
            Studio admin
          </Link>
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
