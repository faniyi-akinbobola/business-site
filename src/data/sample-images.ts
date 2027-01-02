/**
 * Generated SAMPLE imagery used only until Tiffe's real portfolio photos
 * arrive. These are not Tiffe's work and must always be labelled as sample
 * imagery wherever they appear (one chip per image, plus a page note).
 *
 * Preview branch only: compressed copies are embedded as data URIs because
 * the WebP binaries are not in GitHub yet. Do not merge this into
 * feat/nextjs-redesign; that branch expects public/images/sample/ files.
 */
import { SAMPLE_IMAGE_DATA } from "./sample-image-data";
export const SAMPLE_LABEL = "Sample imagery, Tiffe portfolio coming soon";

export const SAMPLE_IMAGES = SAMPLE_IMAGE_DATA;

const SAMPLE_IMAGE_SET: ReadonlySet<string> = new Set(Object.values(SAMPLE_IMAGES));

/** Exact-match check, so a real photo uploaded in admin (a data URI in
 *  demo mode, a storage URL live) is never mislabelled as sample imagery. */
export const isSampleImage = (src?: string | null) =>
  !!src && SAMPLE_IMAGE_SET.has(src);
