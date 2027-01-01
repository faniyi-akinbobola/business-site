import type { CategorySlug } from "@/data/catalogue";

export const ALL_CATEGORIES: CategorySlug[] = ["hair", "makeup"];

/**
 * Which service categories step 1 shows, based on how the customer arrived.
 * Entering from a Hair page/service shows Hair only (likewise Makeup);
 * generic entry shows both. The customer can expand to both in the UI.
 */
export function initialVisibleCategories(
  preselectCategory?: string,
  preselectServiceCategory?: CategorySlug,
): CategorySlug[] {
  if (preselectCategory === "hair" || preselectCategory === "makeup") {
    return [preselectCategory];
  }
  if (preselectServiceCategory) return [preselectServiceCategory];
  return [...ALL_CATEGORIES];
}

export function otherCategory(cat: CategorySlug): CategorySlug {
  return cat === "hair" ? "makeup" : "hair";
}
