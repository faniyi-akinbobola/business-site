import { describe, expect, it } from "vitest";
import { existsSync, readFileSync, statSync } from "node:fs";
import { SAMPLE_CATALOGUE } from "@/data/catalogue";
import { SAMPLE_IMAGES, SAMPLE_LABEL, isSampleImage } from "@/data/sample-images";
import { MARQUEE_COPIES } from "@/components/Marquee";

const read = (f: string) => readFileSync(f, "utf8");

describe("sample imagery", () => {
  it("all four renamed files exist in public and are web-sized", () => {
    for (const src of Object.values(SAMPLE_IMAGES)) {
      const path = `public${src}`;
      expect(existsSync(path), path).toBe(true);
      expect(statSync(path).size).toBeLessThan(600_000);
    }
    expect(SAMPLE_IMAGES).toEqual({
      heroGlam: "/images/sample/hero-glam.webp",
      hairBraids: "/images/sample/hair-braids.webp",
      makeupBridal: "/images/sample/makeup-bridal.webp",
      studio: "/images/sample/studio.webp",
    });
  });

  it("demo catalogue services carry sample images by category", () => {
    for (const s of SAMPLE_CATALOGUE) {
      expect(isSampleImage(s.imageUrl), s.slug).toBe(true);
      const allowed = s.category === "hair"
        ? [SAMPLE_IMAGES.hairBraids, SAMPLE_IMAGES.studio]
        : [SAMPLE_IMAGES.heroGlam, SAMPLE_IMAGES.makeupBridal];
      expect(allowed).toContain(s.imageUrl);
    }
  });

  it("sample imagery is labelled, never presented as Tiffe's work", () => {
    expect(SAMPLE_LABEL).toBe("Sample imagery, Tiffe portfolio coming soon");
    expect(read("src/components/HeroSlider.tsx")).toContain("SAMPLE_LABEL");
    expect(read("src/components/SiteChrome.tsx")).toContain("sample-chip");
    expect(read("src/components/ServiceCard.tsx")).toContain("Sample image for");
    expect(read("src/components/ServiceCard.tsx")).not.toContain("alt={`${service.name} by Tiffe`}");
    const gallery = read("src/app/gallery/page.tsx");
    expect(gallery).toContain("SAMPLE_LABEL");
    expect(gallery).toContain("not Tiffe");
    for (const src of Object.values(SAMPLE_IMAGES)) {
      expect(gallery + read("src/app/about/page.tsx") + read("src/app/page.tsx")).toContain(
        src === SAMPLE_IMAGES.studio ? "SAMPLE_IMAGES.studio" : "SAMPLE_IMAGES.",
      );
    }
  });

  it("hero slider pauses and respects reduced motion", () => {
    const slider = read("src/components/HeroSlider.tsx");
    expect(slider).toContain("prefers-reduced-motion");
    expect(slider).toContain("onMouseEnter");
    expect(slider).toContain("onTouchStart");
    expect(read("src/app/page.tsx")).toContain("<HeroSlider />");
  });

  it("marquee track is continuous: enough copies, max-content, -50% loop", () => {
    expect(MARQUEE_COPIES).toBeGreaterThanOrEqual(4);
    const marquee = read("src/components/Marquee.tsx");
    expect(marquee).toContain("MARQUEE_COPIES");
    expect(marquee).toContain("aria-hidden");
    const css = read("src/app/globals.css");
    expect(css).toContain(".marquee-inner { display: flex; width: max-content;");
    expect(css).toContain("@keyframes marquee-scroll { to { transform: translateX(-50%); } }");
    expect(css).toContain(".marquee-track { display: flex; flex: 0 0 auto; }");
  });
});
