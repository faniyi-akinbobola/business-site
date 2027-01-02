import Link from "next/link";
import type { ReactNode } from "react";
import { BUSINESS } from "@/data/catalogue";
import { SAMPLE_LABEL, isSampleImage } from "@/data/sample-images";
import { isDemoMode } from "@/lib/mode";
import { SiteHeader } from "@/components/SiteHeader";

export { SiteHeader };

export function DemoBanner() {
  if (!isDemoMode()) return null;
  return (
    <div className="demo-banner" role="note">
      <strong>Demo mode</strong>, sample services &amp; prices, simulated payments. No real booking or payment is taken yet.
    </div>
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
const TikTokIcon = () => (
  <svg {...iconProps}><path d="M16 4v9.5a3.5 3.5 0 1 1-3-3.46" /><path d="M16 4c.3 2.3 1.8 3.9 4 4.2" /></svg>
);
const MailIcon = () => (
  <svg {...iconProps}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></svg>
);

export function SiteFooter() {
  const socials = [
    { label: "Instagram, handle to be confirmed", Icon: InstagramIcon },
    { label: "WhatsApp, number to be confirmed", Icon: WhatsAppIcon },
    { label: "Email, to be confirmed", Icon: MailIcon },
    { label: "TikTok, handle to be confirmed", Icon: TikTokIcon },
  ];
  return (
    <footer className="site-footer">
      <div className="wrap">
        <div className="footer-panel">
          <div className="footer-grid">
            <div className="footer-brand">
              <Link href="/" className="footer-logo" aria-label={`${BUSINESS.name} home`}>Tiffe</Link>
              <p className="footer-tagline">Hair and makeup by Tiffe.</p>
              {/* Handles are not confirmed yet, so icons are labelled, not dead links. */}
              <ul className="footer-socials" aria-label="Contact channels (details to be confirmed)">
                {socials.map(({ label, Icon }) => (
                  <li key={label}>
                    <span className="footer-social" role="img" aria-label={label} title={label}><Icon /></span>
                  </li>
                ))}
              </ul>
            </div>

            <nav className="footer-col" aria-label="Explore">
              <h3>Explore</h3>
              <ul>
                <li><Link href="/services">Services</Link></li>
                <li><Link href="/about">About</Link></li>
                <li><Link href="/gallery">Gallery</Link></li>
                <li><Link href="/book">Book an appointment</Link></li>
                <li><Link href="/my-booking">Find my booking</Link></li>
              </ul>
            </nav>

            <div className="footer-col">
              <h3>Hours</h3>
              <p>Monday to Saturday<br />9am to 6pm</p>
              <p>Closed Sundays</p>
            </div>

            <div className="footer-col">
              <h3>Booking</h3>
              <p>{BUSINESS.depositPercent}% deposit, balance on the day.</p>
              <p>Free changes up to 48 hours before.</p>
              <p><Link href="/booking-policy" className="footer-policy-link">Booking policy</Link></p>
            </div>
          </div>

          <div className="footer-base">
            <span>© {new Date().getFullYear()} {BUSINESS.name}</span>
            <span>Sample prices and policy, to be confirmed by Tiffe.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

export function PhotoPanel({ variant, word, caption, image, imageAlt }: {
  variant: "hair" | "makeup"; word: string; caption?: string;
  image?: string; imageAlt?: string;
}) {
  return (
    <div className={`photo-panel ${variant}`} role="img"
      aria-label={image ? `${imageAlt ?? word}. ${SAMPLE_LABEL}.` : `${word}, portfolio photography coming soon`}>
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="photo-panel-img" src={image} alt="" aria-hidden="true" loading="lazy" />
      ) : null}
      <span className="big-word" aria-hidden="true">{word}</span>
      {image && isSampleImage(image) ? <span className="sample-chip">{SAMPLE_LABEL}</span> : null}
      {caption ? <p className="caption">{caption}</p> : null}
    </div>
  );
}

export function PageShell({ children }: { children: ReactNode }) {
  return (<><DemoBanner /><SiteHeader /><main>{children}</main><SiteFooter /></>);
}
