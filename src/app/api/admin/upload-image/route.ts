import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { requireAdmin } from "@/lib/admin-auth";
import { isDemoMode, isSupabaseConfigured } from "@/lib/mode";
import { createServiceClient } from "@/lib/supabase";
import {
  SERVICE_IMAGE_BUCKET, sniffImageType, uniqueServiceImagePath, validateServiceImageFile,
} from "@/features/admin/image-upload";
export const runtime = "nodejs";

/**
 * Live service image upload: owner/staff only (requireAdmin), validated
 * server-side (declared type, size, and magic bytes), stored in the
 * Supabase Storage bucket created by migration 0005. Returns the public
 * URL, which the drawer saves as the service image_url.
 * Demo mode never reaches here: the drawer keeps a compressed data URL.
 */
export async function POST(request: Request) {
  if (!(await requireAdmin(request))) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  if (isDemoMode()) return NextResponse.json({ error: "demo_mode_data_url" }, { status: 400 });
  if (!isSupabaseConfigured()) return NextResponse.json({ error: "storage_not_configured" }, { status: 503 });

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "no_file" }, { status: 400 });

  const invalid = validateServiceImageFile(file);
  if (invalid) return NextResponse.json({ error: "invalid_image", message: invalid }, { status: 400 });

  const bytes = new Uint8Array(await file.arrayBuffer());
  const sniffed = sniffImageType(bytes);
  if (!sniffed || sniffed !== file.type) {
    return NextResponse.json({ error: "invalid_image", message: "That file is not really a JPG, PNG or WebP image." }, { status: 400 });
  }

  const supabase = createServiceClient();
  const path = uniqueServiceImagePath(sniffed, randomUUID());
  const { error } = await supabase.storage
    .from(SERVICE_IMAGE_BUCKET)
    .upload(path, bytes, { contentType: sniffed, upsert: false });
  if (error) {
    const missing = /bucket/i.test(error.message) && /not found/i.test(error.message);
    return NextResponse.json(
      { error: missing ? "storage_bucket_missing" : "upload_failed", message: missing
        ? "Image storage is not set up yet. Apply migration 0005, then try again."
        : "Upload failed. Please try again." },
      { status: missing ? 503 : 502 },
    );
  }
  const { data } = supabase.storage.from(SERVICE_IMAGE_BUCKET).getPublicUrl(path);
  return NextResponse.json({ url: data.publicUrl, path });
}
