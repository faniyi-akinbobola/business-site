/** Shared validation for service image uploads (client, server route, tests). */
export const SERVICE_IMAGE_BUCKET = "service-images";
export const MAX_SERVICE_IMAGE_BYTES = 5 * 1024 * 1024; // 5MB original file
/** Demo stores a compressed data URL in memory; cap its size so it stays light. */
export const MAX_DEMO_IMAGE_DATA_URL_CHARS = 2_800_000;
export const ACCEPTED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export type AcceptedImageType = (typeof ACCEPTED_IMAGE_TYPES)[number];

const EXTENSIONS: Record<AcceptedImageType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function isAcceptedImageType(type: string): type is AcceptedImageType {
  return (ACCEPTED_IMAGE_TYPES as readonly string[]).includes(type);
}

/** Returns a human error message, or null when the file is acceptable. */
export function validateServiceImageFile(file: { type: string; size: number }): string | null {
  if (!isAcceptedImageType(file.type)) return "Use a JPG, PNG or WebP image.";
  if (file.size <= 0) return "That file looks empty. Choose another image.";
  if (file.size > MAX_SERVICE_IMAGE_BYTES) return "Image is over 5MB. Choose a smaller photo.";
  return null;
}

/** Magic-byte check so a renamed non-image cannot slip through server-side. */
export function sniffImageType(bytes: Uint8Array): AcceptedImageType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) return "image/webp";
  return null;
}

export function serviceImageExtension(type: AcceptedImageType): string {
  return EXTENSIONS[type];
}

export function uniqueServiceImagePath(type: AcceptedImageType, id: string): string {
  return `${id}.${EXTENSIONS[type]}`;
}

const DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
export function isDemoImageDataUrl(value: string): boolean {
  return value.length <= MAX_DEMO_IMAGE_DATA_URL_CHARS && DATA_URL_RE.test(value);
}
