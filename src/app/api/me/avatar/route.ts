import { errorResponse, HttpError, requireUser } from "@/lib/api-auth";
import { ensureSchema } from "@/lib/migrate";
import { supabaseAdmin } from "@/lib/supabase/admin";

const BUCKET = "avatars";
const MAX_BYTES = 400 * 1024;

/** Public bucket for profile photos; created on first use */
async function ensureBucket() {
  const db = supabaseAdmin();
  const { data } = await db.storage.getBucket(BUCKET);
  if (data) return;
  const { error } = await db.storage.createBucket(BUCKET, { public: true, fileSizeLimit: MAX_BYTES, allowedMimeTypes: ["image/webp", "image/png"] });
  if (error && !/exists/i.test(error.message)) throw error;
}

async function removeOld(userId: string, keep?: string) {
  const db = supabaseAdmin();
  const { data } = await db.storage.from(BUCKET).list(userId);
  const old = (data ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await db.storage.from(BUCKET).remove(old);
}

/** Saves the photo URL on the account and on every project membership, so teammates see it too */
async function setAvatar(userId: string, meta: Record<string, unknown>, url: string | null) {
  const db = supabaseAdmin();
  const { error } = await db.auth.admin.updateUserById(userId, { user_metadata: { ...meta, avatar_url: url } });
  if (error) throw error;
  await ensureSchema().catch(() => false);
  await db.from("team_members").update({ avatar_url: url }).eq("user_id", userId);
}

/** Upload a profile photo (a small square image the browser already resized to WebP or PNG) */
export async function POST(req: Request) {
  try {
    const user = await requireUser(req);
    const { image } = (await req.json()) as { image?: string };
    const m = /^data:(image\/(?:webp|png));base64,([A-Za-z0-9+/=]+)$/.exec(image ?? "");
    if (!m) throw new HttpError(400, "Send a PNG or WebP image");
    const bytes = Buffer.from(m[2], "base64");
    if (bytes.length > MAX_BYTES) throw new HttpError(400, "The photo is too large (max 400 KB)");
    const isPng = bytes.subarray(0, 4).toString("hex") === "89504e47";
    const isWebp = bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
    if (!(isPng || isWebp)) throw new HttpError(400, "That file is not a valid image");
    await ensureBucket();
    const db = supabaseAdmin();
    const path = `${user.id}/${Date.now()}.${isPng ? "png" : "webp"}`;
    const up = await db.storage.from(BUCKET).upload(path, bytes, { contentType: isPng ? "image/png" : "image/webp", cacheControl: "31536000" });
    if (up.error) throw up.error;
    const url = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    await setAvatar(user.id, user.user_metadata ?? {}, url);
    await removeOld(user.id, path).catch(() => {});
    return Response.json({ avatar_url: url });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Remove the profile photo */
export async function DELETE(req: Request) {
  try {
    const user = await requireUser(req);
    await setAvatar(user.id, user.user_metadata ?? {}, null);
    await removeOld(user.id).catch(() => {});
    return Response.json({ avatar_url: null });
  } catch (e) {
    return errorResponse(e);
  }
}
