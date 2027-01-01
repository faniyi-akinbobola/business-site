import { z } from "zod";

/** Validation for admin-created services, shared by API route and tests. */
export const createServiceSchema = z.object({
  name: z.string().trim().min(2, "Give the service a name").max(80),
  category: z.enum(["hair", "makeup"]),
  description: z.string().trim().max(600).default(""),
  durationMinutes: z.number().int().min(15, "At least 15 minutes").max(720, "At most 12 hours"),
  priceKobo: z.number().int().positive("Price must be above zero"),
  depositType: z.enum(["percentage", "fixed"]).default("percentage"),
  depositValue: z.number().int().min(0),
  isActive: z.boolean().default(true),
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
export type CreateServiceInput = z.infer<typeof createServiceSchema>;

export function slugifyServiceName(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "service";
}
export function uniqueServiceSlug(name: string, taken: Iterable<string>): string {
  const base = slugifyServiceName(name);
  const set = new Set(taken);
  if (!set.has(base)) return base;
  for (let i = 2; ; i++) { const s = `${base}-${i}`; if (!set.has(s)) return s; }
}
