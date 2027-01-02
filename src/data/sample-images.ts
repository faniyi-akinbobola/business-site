/**
 * Generated SAMPLE imagery used only until Tiffe's real portfolio photos
 * arrive. These are not Tiffe's work and must always be labelled as sample
 * imagery wherever they appear (one chip per image, plus a page note).
 *
 * Files live in public/images/sample/. Uploads in admin replace service
 * images; swap these for real photography before launch.
 */
export const SAMPLE_LABEL = "Sample imagery, Tiffe portfolio coming soon";

export const SAMPLE_IMAGES = {
  heroGlam: "/images/sample/hero-glam.webp",
  hairBraids: "/images/sample/hair-braids.webp",
  makeupBridal: "/images/sample/makeup-bridal.webp",
  studio: "/images/sample/studio.webp",
} as const;

const SAMPLE_IMAGE_SET: ReadonlySet<string> = new Set(Object.values(SAMPLE_IMAGES));

/** Exact-match check, so a real photo uploaded in admin (a data URI in
 *  demo mode, a storage URL live) is never mislabelled as sample imagery. */
export const isSampleImage = (src?: string | null) =>
  !!src && SAMPLE_IMAGE_SET.has(src);
