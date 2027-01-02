/**
 * Generated SAMPLE imagery used only until Tiffe's real portfolio photos
 * arrive. These are not Tiffe's work and must always be labelled as sample
 * imagery wherever they appear. Uploads in admin replace service images;
 * swap these paths for real photography before launch.
 */
export const SAMPLE_LABEL = "Sample imagery, Tiffe portfolio coming soon";

export const SAMPLE_IMAGES = {
  heroGlam: "/images/sample/hero-glam.webp",
  hairBraids: "/images/sample/hair-braids.webp",
  makeupBridal: "/images/sample/makeup-bridal.webp",
  studio: "/images/sample/studio.webp",
} as const;

export const isSampleImage = (src?: string | null) =>
  !!src && src.startsWith("/images/sample/");
