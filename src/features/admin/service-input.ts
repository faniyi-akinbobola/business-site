import { z } from "zod";
import { isDemoImageDataUrl } from "./image-upload";

/** Validation for admin-managed services, shared by API route, form and tests. */
export const serviceInputSchema = z.object({
  name: z.string().trim().min(2, "Give the service a name").max(80),
  category: z.enum(["hair", "makeup"]),
  description: z.string().trim().max(600).default(""),
  durationMinutes: z.number().int().min(15, "At least 15 minutes").max(720, "At most 12 hours"),
  priceKobo: z.number().int().positive("Price must be above zero"),
  depositType: z.enum(["percentage", "fixed"]).default("percentage"),
  depositValue: z.number().int().min(0),
  isActive: z.boolean().default(true),
  // A pasted URL, an uploaded live-storage URL, or (demo only) a compressed
  // data URL from the upload control. Live admin route rejects data URLs.
  imageUrl: z.union([
    z.literal(""),
    z.string().trim().url("Enter a valid image URL").max(1000)
      .refine((v) => /^https?:\/\//i.test(v), "Image link must start with http:// or https://"),
    z.string().refine(isDemoImageDataUrl, "Uploaded image is too large or not a JPG, PNG or WebP"),
  ])
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .default(null),
  preparationInstructions: z.string().trim().max(1000).default(""),
}).superRefine((v, ctx) => {
  if (v.depositType === "percentage" && (v.depositValue < 1 || v.depositValue > 100)) {
    ctx.addIssue({ code: "custom", path: ["depositValue"], message: "Deposit percentage must be between 1 and 100" });
  }
  if (v.depositType === "fixed" && v.depositValue <= 0) {
    ctx.addIssue({ code: "custom", path: ["depositValue"], message: "Fixed deposit must be above zero" });
  }
  if (v.depositType === "fixed" && v.depositValue > v.priceKobo) {
    ctx.addIssue({ code: "custom", path: ["depositValue"], message: "Deposit cannot exceed the price" });
  }
});
/** Backwards-compatible alias: create and update share one shape. */
export const createServiceSchema = serviceInputSchema;
export type CreateServiceInput = z.input<typeof serviceInputSchema>;
export type ServiceInput = CreateServiceInput;

export function slugifyServiceName(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "service";
}
export function uniqueServiceSlug(name: string, taken: Iterable<string>): string {
  const base = slugifyServiceName(name);
  const set = new Set(taken);
  if (!set.has(base)) return base;
  for (let i = 2; ; i++) { const s = `${base}-${i}`; if (!set.has(s)) return s; }
}

export type ServiceCategoryTab = "all" | "hair" | "makeup";

/** Category tabs (All / Hair / Makeup) with counts for the admin list. */
export function serviceCategoryTabs<T extends { category?: string }>(services: T[]) {
  return [
    { key: "all" as const, label: "All", count: services.length },
    { key: "hair" as const, label: "Hair", count: services.filter((s) => s.category === "hair").length },
    { key: "makeup" as const, label: "Makeup", count: services.filter((s) => s.category === "makeup").length },
  ];
}
export function filterServicesByCategory<T extends { category?: string }>(services: T[], tab: ServiceCategoryTab): T[] {
  return tab === "all" ? services : services.filter((s) => s.category === tab);
}
