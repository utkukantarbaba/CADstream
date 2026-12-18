import { HttpError } from "@/lib/api-auth";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Public bucket for project and community logos; created on first use so no manual setup is needed */
export const LOGO_BUCKET = "logos";
export const LOGO_MAX_BYTES = 400 * 1024;

export async function ensureLogoBucket() {
  const db = supabaseAdmin();
  const { data } = await db.storage.getBucket(LOGO_BUCKET);
  if (data) return;
  const { error } = await db.storage.createBucket(LOGO_BUCKET, {
    public: true,
    fileSizeLimit: LOGO_MAX_BYTES,
    allowedMimeTypes: ["image/webp", "image/png"],
  });
  if (error && !/exists/i.test(error.message)) throw error;
}

/** Checks a data URL the browser sent (already resized to a small square WebP or PNG) */
export function parseLogo(image: string | undefined) {
  const m = /^data:(image\/(?:webp|png));base64,([A-Za-z0-9+/=]+)$/.exec(image ?? "");
  if (!m) throw new HttpError(400, "Send a PNG or WebP image");
  const bytes = Buffer.from(m[2], "base64");
  if (bytes.length > LOGO_MAX_BYTES) throw new HttpError(400, "The image is too large (max 400 KB)");
  const isPng = bytes.subarray(0, 4).toString("hex") === "89504e47";
  const isWebp = bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
  if (!(isPng || isWebp)) throw new HttpError(400, "That file is not a valid image");
  return { bytes, ext: isPng ? "png" : "webp", contentType: isPng ? "image/png" : "image/webp" };
}

/** Uploads under `folder/` and returns the stored path and its public URL */
export async function uploadLogo(folder: string, image: string | undefined) {
  const { bytes, ext, contentType } = parseLogo(image);
  await ensureLogoBucket();
  const db = supabaseAdmin();
  const path = `${folder}/${Date.now()}.${ext}`;
  const up = await db.storage.from(LOGO_BUCKET).upload(path, bytes, { contentType, cacheControl: "31536000" });
  if (up.error) throw up.error;
  return { path, url: db.storage.from(LOGO_BUCKET).getPublicUrl(path).data.publicUrl };
}

/** Deletes every file in `folder/` except `keep` */
export async function removeLogos(folder: string, keep?: string) {
  const db = supabaseAdmin();
  const { data } = await db.storage.from(LOGO_BUCKET).list(folder);
  const old = (data ?? []).map((f) => `${folder}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await db.storage.from(LOGO_BUCKET).remove(old);
}
