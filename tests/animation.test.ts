import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const read = (f: string) => readFileSync(f, "utf8");
describe("animation pass", () => {
  const css = read("src/app/globals.css");
  it("reveal is progressive enhancement: visible by default, hidden only when armed", () => {
    expect(css).toContain(".reveal.armed:not(.in)");
    expect(read("src/components/Reveal.tsx")).toContain("IntersectionObserver");
    expect(read("src/components/Reveal.tsx")).toContain("prefers-reduced-motion");
  });
  it("marquee present, pauses on hover, static under reduced motion", () => {
    expect(read("src/app/page.tsx")).toContain("<Marquee />");
    expect(css).toContain(".marquee:hover .marquee-inner { animation-play-state: paused; }");
    expect(css).toContain(".marquee-inner { animation: none;");
  });
  it("banner zoom is fine-pointer only, page/step transitions exist", () => {
    expect(css).toContain("@media (hover: hover) and (pointer: fine)");
    expect(read("src/app/template.tsx")).toContain("page-transition");
    expect(read("src/components/booking/BookingFlow.tsx")).toContain("step-panel");
  });
  it("hero slider uses labelled sample imagery only", () => {
    expect(read("src/app/page.tsx")).toContain("<HeroSlider />");
    expect(read("src/components/HeroSlider.tsx")).toContain("SAMPLE_LABEL");
  });
  it("premium pass adds Ken Burns, image reveals and desktop-only parallax", () => {
    const hero = read("src/components/HeroSlider.tsx");
    expect(hero).toContain("6000");
    expect(hero).toContain("visibilitychange");
    expect(hero).toContain("IntersectionObserver");
    expect(css).toContain("@keyframes ken-burns");
    expect(css).toContain(".reveal-image.armed:not(.in)");
    expect(read("src/components/Reveal.tsx")).toContain('"image"');
    expect(read("src/components/Parallax.tsx")).toContain("min-width: 900px");
    expect(read("src/components/Parallax.tsx")).toContain("prefers-reduced-motion");
    expect(css).toContain(".parallax-frame .photo-panel-img");
  });
  it("motion is consistent across services, category, about and gallery", () => {
    expect(read("src/app/services/page.tsx")).toContain("<BannerCard");
    expect(read("src/app/services/[category]/page.tsx")).toContain('variant="image"');
    expect(read("src/app/services/[category]/page.tsx")).toContain("<Parallax>");
    expect(read("src/app/about/page.tsx")).toContain("<Parallax");
    expect(read("src/components/GalleryLightbox.tsx")).toContain('variant="image"');
    expect(read("src/components/GalleryLightbox.tsx")).toContain("key={filter}");
  });
  it("homepage hero is full-background cinematic, not a split image card", () => {
    const page = read("src/app/page.tsx");
    const hero = read("src/components/HeroSlider.tsx");
    expect(page).toContain('className="hero hero-cinematic"');
    expect(page.indexOf("<HeroSlider />")).toBeLessThan(page.indexOf('className="hero-copy"'));
    expect(page).toContain('className="hero-shade"');
    expect(page).toContain('className="hero-stats"');
    expect(hero).not.toContain("onMouseEnter");
    expect(hero).not.toContain("onTouchStart");
    expect(hero).toContain("mobilePosition");
    expect(hero).toContain("aria-current");
    expect(css).toContain(".hero-cinematic .hero-slider");
    expect(css).toContain("position: absolute; inset: 0; z-index: 0;");
    expect(css).toContain("from { transform: scale(1.14)");
    expect(css).toContain("to { transform: scale(1.04)");
    expect(css).toContain("object-position: var(--hero-position-mobile");
  });
  it("reduced motion disables the premium effects", () => {
    expect(css).toContain(".hero-slide.is-active { animation: none; }");
    expect(css).toContain(".reveal-image, .reveal-image.armed:not(.in), .reveal-image.in");
    expect(css).toContain(".parallax-frame .photo-panel-img { transform: none;");
  });
});
