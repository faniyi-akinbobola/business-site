import { describe, expect, it, beforeEach } from "vitest";
import { createServiceSchema, slugifyServiceName, uniqueServiceSlug } from "@/features/admin/service-input";
import {
  resetDemoStore, createDemoService, setDemoServiceActive, demoServices,
  demoAdminState, createDemoHold,
} from "@/features/demo/store";

const valid = {
  name: "Boho Knotless Braids", category: "hair" as const, description: "Soft boho finish.",
  durationMinutes: 270, priceKobo: 5_500_000, depositType: "percentage" as const,
  depositValue: 30, isActive: true,
};

describe("create service validation", () => {
  it("accepts a valid service and slugifies the name", () => {
    expect(createServiceSchema.safeParse(valid).success).toBe(true);
    expect(slugifyServiceName("Boho Knotless Braids!")).toBe("boho-knotless-braids");
    expect(uniqueServiceSlug("Soft Glam", ["soft-glam"])).toBe("soft-glam-2");
  });
  it("rejects bad price, duration and deposit values", () => {
    expect(createServiceSchema.safeParse({ ...valid, priceKobo: 0 }).success).toBe(false);
    expect(createServiceSchema.safeParse({ ...valid, durationMinutes: 5 }).success).toBe(false);
    expect(createServiceSchema.safeParse({ ...valid, depositValue: 140 }).success).toBe(false);
    expect(createServiceSchema.safeParse({ ...valid, depositType: "fixed", depositValue: 9_000_000 }).success).toBe(false);
    expect(createServiceSchema.safeParse({ ...valid, name: "x" }).success).toBe(false);
  });
});

describe("demo service management", () => {
  beforeEach(() => resetDemoStore());
  it("new active service appears in admin state and public catalogue, and is bookable", () => {
    const created = createDemoService(valid);
    expect(demoAdminState().services.some((s) => s.slug === created.slug)).toBe(true);
    expect(demoServices().some((s) => s.slug === created.slug)).toBe(true);
    const start = new Date(); start.setDate(start.getDate() + 3); start.setHours(9, 0, 0, 0);
    const hold = createDemoHold({
      fullName: "Ada Lovelace", email: "ada@example.com", phone: "08031234567",
      startsAt: start.toISOString(), items: [{ slug: created.slug }],
    });
    expect(hold.items[0].name).toBe("Boho Knotless Braids");
    expect(hold.depositDueKobo).toBe(1_650_000);
  });
  it("inactive services are hidden publicly and cannot be booked; reactivation restores them", () => {
    const created = createDemoService({ ...valid, isActive: false });
    expect(demoServices().some((s) => s.slug === created.slug)).toBe(false);
    expect(demoAdminState().services.some((s) => s.slug === created.slug)).toBe(true);
    const start = new Date(); start.setDate(start.getDate() + 3); start.setHours(9, 0, 0, 0);
    expect(() => createDemoHold({
      fullName: "Ada Lovelace", email: "ada@example.com", phone: "08031234567",
      startsAt: start.toISOString(), items: [{ slug: created.slug }],
    })).toThrow("service_not_available");
    setDemoServiceActive(created.slug, true);
    expect(demoServices().some((s) => s.slug === created.slug)).toBe(true);
    setDemoServiceActive(created.slug, false);
    expect(demoServices().some((s) => s.slug === created.slug)).toBe(false);
  });
});
