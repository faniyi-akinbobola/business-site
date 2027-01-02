import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const read = (f: string) => readFileSync(f, "utf8");
describe("gallery lightbox", () => {
  const comp = read("src/components/GalleryLightbox.tsx");
  const css = read("src/app/globals.css");
  it("gallery page uses the lightbox component with category filters", () => {
    expect(read("src/app/gallery/page.tsx")).toContain("<GalleryLightbox />");
    for (const f of ["All", "Hair", "Makeup", "Studio"]) expect(comp).toContain(`"${f}"`);
    expect(comp).toContain('role="tablist"');
  });
  it("lightbox is an aria dialog with close, backdrop, keyboard and swipe", () => {
    expect(comp).toContain('role="dialog"');
    expect(comp).toContain('aria-modal="true"');
    expect(comp).toContain('"Escape"');
    expect(comp).toContain('"ArrowRight"');
    expect(comp).toContain('"ArrowLeft"');
    expect(comp).toContain("onTouchStart");
    expect(comp).toContain("e.target === e.currentTarget");
    expect(comp).toContain("openerRef.current?.focus()");
  });
  it("caption, sample chip and Book this look CTA per category", () => {
    expect(comp).toContain("Book this look");
    expect(comp).toContain("/book?category=hair");
    expect(comp).toContain("/book?category=makeup");
    expect(comp).toContain("SAMPLE_LABEL");
    expect(comp).toContain("lightbox-count");
  });
  it("hover zoom, view affordance and reduced motion in CSS", () => {
    expect(css).toContain(".gallery-open:hover .photo-panel-img");
    expect(css).toContain(".gallery-view");
    expect(css).toContain(".lightbox { position: fixed;");
    expect(css).toContain(".lightbox, .lightbox-figure { animation: none; }");
  });
});
