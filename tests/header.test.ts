import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";

const header = readFileSync("src/components/SiteHeader.tsx", "utf8");
const home = readFileSync("src/app/page.tsx", "utf8");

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

  it("no public admin links in the header", () => {
    expect(header).not.toContain("/admin");
  });

  it("About and Gallery routes exist", () => {
    expect(existsSync("src/app/about/page.tsx")).toBe(true);
    expect(existsSync("src/app/gallery/page.tsx")).toBe(true);
    const gallery = readFileSync("src/app/gallery/page.tsx", "utf8");
    expect(gallery).toContain("placeholders");
    expect(gallery).toContain("do not use stock images");
  });

  it("homepage heading swapped, no em dashes", () => {
    expect(home).toContain("Clear prices. Real slots. Instant confirmation.");
    expect(home).not.toContain("No DMs");
    expect(home).not.toContain("—");
    expect(header).not.toContain("—");
  });
});
