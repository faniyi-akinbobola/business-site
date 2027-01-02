import { describe, expect, it, beforeEach } from "vitest";
import {
  validateServiceImageFile, sniffImageType, uniqueServiceImagePath,
  isDemoImageDataUrl, MAX_SERVICE_IMAGE_BYTES,
} from "@/features/admin/image-upload";
import { createServiceSchema } from "@/features/admin/service-input";
import { resetDemoStore, createDemoService, demoServices, demoAdminState } from "@/features/demo/store";

const valid = {
  name: "Boho Knotless Braids", category: "hair" as const, description: "Soft boho finish.",
  durationMinutes: 270, priceKobo: 5_500_000, depositType: "percentage" as const,
  depositValue: 30, isActive: true,
};
// 1x1 transparent PNG
const pngDataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAwMCAO+ip1sAAAAASUVORK5CYII=";

describe("service image upload validation", () => {
  it("accepts jpg/png/webp up to 5MB and rejects others", () => {
    expect(validateServiceImageFile({ type: "image/jpeg", size: 1024 })).toBeNull();
    expect(validateServiceImageFile({ type: "image/png", size: MAX_SERVICE_IMAGE_BYTES })).toBeNull();
    expect(validateServiceImageFile({ type: "image/webp", size: 2048 })).toBeNull();
    expect(validateServiceImageFile({ type: "image/gif", size: 1024 })).toMatch(/JPG, PNG or WebP/);
    expect(validateServiceImageFile({ type: "application/pdf", size: 1024 })).toMatch(/JPG, PNG or WebP/);
    expect(validateServiceImageFile({ type: "image/jpeg", size: MAX_SERVICE_IMAGE_BYTES + 1 })).toMatch(/5MB/);
    expect(validateServiceImageFile({ type: "image/jpeg", size: 0 })).toMatch(/empty/);
  });
  it("sniffs magic bytes and builds unique storage paths", () => {
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    expect(sniffImageType(new TextEncoder().encode("RIFFxxxxWEBP"))).toBe("image/webp");
    expect(sniffImageType(new TextEncoder().encode("%PDF-1.7"))).toBeNull();
    expect(uniqueServiceImagePath("image/jpeg", "abc-123")).toBe("abc-123.jpg");
  });
  it("guards demo data URLs by type and size", () => {
    expect(isDemoImageDataUrl(pngDataUrl)).toBe(true);
    expect(isDemoImageDataUrl("data:image/gif;base64,R0lGODlh")).toBe(false);
    expect(isDemoImageDataUrl("data:image/png;base64," + "A".repeat(3_000_000))).toBe(false);
    expect(createServiceSchema.safeParse({ ...valid, imageUrl: pngDataUrl }).success).toBe(true);
    expect(createServiceSchema.safeParse({ ...valid, imageUrl: "data:text/html;base64,PHNjcmlwdD4=" }).success).toBe(false);
  });
});

describe("demo uploaded image flow", () => {
  beforeEach(() => resetDemoStore());
  it("uploaded demo image is stored and renders in admin + public catalogue", () => {
    const created = createDemoService({ ...valid, imageUrl: pngDataUrl });
    expect(created.imageUrl).toBe(pngDataUrl);
    expect(demoAdminState().services.find((s) => s.slug === created.slug)?.imageUrl).toBe(pngDataUrl);
    expect(demoServices().find((s) => s.slug === created.slug)?.imageUrl).toBe(pngDataUrl);
  });
});
