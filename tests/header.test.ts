import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";

const header = readFileSync("src/components/SiteHeader.tsx", "utf8");
const home = readFileSync("src/app/page.tsx", "utf8");
const chrome = readFileSync("src/components/SiteChrome.tsx", "utf8");

describe("site header", () => {
  it("nav is Services dropdown plus About, Gallery, My Booking, Book Now", () => {
    expect(header).toContain('"/services/hair"');
    expect(header).toContain('"/services/makeup"');
    expect(header).toContain('"/services"');
    expect(header).toContain('"/about"');
    expect(header).toContain('"/gallery"');
    expect(header).toContain('"/my-booking"');
    expect(header).toContain('"/book"');
    expect(header).toContain("Book Now");
  });

  it("dropdown and mobile menu are accessible and close on Escape / route change", () => {
    expect(header).toContain("aria-expanded");
    expect(header).toContain("aria-haspopup");
    expect(header).toContain('e.key !== "Escape"');
    expect(header).toContain("usePathname");
    expect(header).toContain('aria-controls="mobile-menu"');
  });

  it("mobile header bar has no Book Now button; it lives in the menu panel and desktop nav", () => {
    expect(header).not.toContain("nav-cta-mobile");
    expect(header).toContain("mobile-menu-cta");
    expect(header.match(/Book Now/g)).toHaveLength(2);
  });

  it("footer is the simple 4-column layout with icon-only socials and a policy link", () => {
    expect(chrome).toContain("Hair and makeup by Tiffe.");
    expect(chrome).toContain('aria-label={label}');
    expect(chrome).toContain("TikTok, handle to be confirmed");
    expect(chrome).toContain("Instagram, handle to be confirmed");
    expect(chrome).toContain("WhatsApp, number to be confirmed");
    expect(chrome).not.toContain("footer-chip");
    expect(chrome).toContain("<h3>Hours</h3>");
    expect(chrome).toContain("<h3>Booking</h3>");
    expect(chrome).toContain('href="/booking-policy"');
    expect(chrome).not.toContain("Visit");
    expect(chrome).not.toContain("locationLabel");
    expect(chrome).not.toContain("/admin");
    expect(existsSync("src/app/booking-policy/page.tsx")).toBe(true);
  });

  it("footer is full-bleed, no rounded inset panel", () => {
    const css = readFileSync("src/app/globals.css", "utf8");
    expect(css).toMatch(/\.site-footer \{[^}]*background:/);
    expect(css).not.toMatch(/\.footer-panel \{[^}]*border-radius/);
    expect(css).not.toMatch(/\.footer-panel \{[^}]*background:/);
  });

  it("combined booking is a CTA band, not an arrow text link", () => {
    const category = readFileSync("src/app/services/[category]/page.tsx", "utf8");
    const services = readFileSync("src/app/services/page.tsx", "utf8");
    for (const page of [category, services]) {
      expect(page).toContain("cta-band combined-cta");
      expect(page).toContain("Hair and Makeup, one appointment.");
      expect(page).toContain('className="btn btn-primary">Book Hair + Makeup</Link>');
      expect(page).not.toContain("together →");
    }
  });

  it("no public admin links in the header", () => {
    expect(header).not.toContain("/admin");
  });

  it("About and Gallery routes exist", () => {
    expect(existsSync("src/app/about/page.tsx")).toBe(true);
    expect(existsSync("src/app/gallery/page.tsx")).toBe(true);
    const gallery = readFileSync("src/app/gallery/page.tsx", "utf8");
    expect(gallery).toContain("<GalleryLightbox />");
    expect(readFileSync("src/components/GalleryLightbox.tsx", "utf8")).toContain("SAMPLE_IMAGES");
    expect(gallery).toContain("not Tiffe");
  });

  it("homepage heading swapped, no em dashes", () => {
    expect(home).toContain("Clear prices. Real slots. Instant confirmation.");
    expect(home).not.toContain("No DMs");
    expect(home).not.toContain("—");
    expect(header).not.toContain("—");
  });
});
