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
});
