import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync("src/app/globals.css", "utf8");
const card = readFileSync("src/components/ServiceCard.tsx", "utf8");
const booking = readFileSync("src/components/booking/BookingFlow.tsx", "utf8");
const admin = readFileSync("src/app/admin/page.tsx", "utf8");

describe("service drawer form alignment", () => {
  it("controls are uniform height and fields top-align, so help text cannot stretch a select", () => {
    expect(css).toContain(".field input, .field select { height: 52px;");
    expect(css).toContain("align-content: start");
    expect(css).toMatch(/\.form-grid \{[^}]*align-items: start/);
  });
});

describe("service image rendering", () => {
  it("renders in admin table, public service card and booking selection, labelled placeholder when blank", () => {
    expect(admin).toContain('className="service-thumb"');
    expect(card).toContain('className="service-card-img"');
    expect(card).toContain("Photo of Tiffe");
    expect(booking).toContain('className="pick-thumb"');
    expect(booking).toContain("pick-thumb is-placeholder");
  });
});
