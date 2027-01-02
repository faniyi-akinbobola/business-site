import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync("src/app/globals.css", "utf8");
const card = readFileSync("src/components/ServiceCard.tsx", "utf8");
const booking = readFileSync("src/components/booking/BookingFlow.tsx", "utf8");
const admin = readFileSync("src/app/admin/page.tsx", "utf8");
const money = readFileSync("src/components/Money.tsx", "utf8");

describe("price meta row", () => {
  it("naira sign is set in sans, digits tabular, so serif prices render cleanly", () => {
    expect(money).toContain('className="money-sign"');
    expect(css).toMatch(/\.money-sign \{ font-family: var\(--sans\)/);
    expect(css).toMatch(/\.money \{ font-variant-numeric: tabular-nums/);
  });

  it("service card meta is baseline-aligned: prominent price, quiet duration/deposit with dot separator", () => {
    expect(card).toContain("service-meta-details");
    expect(card).toContain("meta-dot");
    expect(card).toContain("<Money kobo={service.priceKobo} />");
    expect(card).toContain("<Money kobo={depositDueKobo}");
    expect(css).toMatch(/\.service-meta \{[^}]*align-items: baseline/);
    expect(css).toMatch(/\.service-meta \{[^}]*justify-content: space-between/);
  });

  it("booking selection, summary and admin amounts use the same Money treatment", () => {
    expect(booking).toContain("<Money kobo={s.priceKobo} />");
    expect(booking).toContain("<Money kobo={totals.depositDueKobo} />");
    expect(admin).toContain("<Money kobo={price} />");
    expect(admin).toContain("<Money kobo={deposits} />");
  });
});
