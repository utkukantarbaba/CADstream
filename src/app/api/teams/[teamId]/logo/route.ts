import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { ensureSchema, waitForLogoColumn } from "@/lib/migrate";
import { supabaseAdmin } from "@/lib/supabase/admin";

const BUCKET = "logos";
const MAX_BYTES = 400 * 1024;

/** Public bucket for project logos; created on first use so no manual setup is needed */
async function ensureBucket() {
  const db = supabaseAdmin();
  const { data } = await db.storage.getBucket(BUCKET);
  if (data) return;
  const { error } = await db.storage.createBucket(BUCKET, {
    public: true,
    fileSizeLimit: MAX_BYTES,
    allowedMimeTypes: ["image/webp", "image/png"],
  });
  if (error && !/exists/i.test(error.message)) throw error;
}

async function removeOld(teamId: string, keep?: string) {
  const db = supabaseAdmin();
  const { data } = await db.storage.from(BUCKET).list(teamId);
  const old = (data ?? []).map((f) => `${teamId}/${f.name}`).filter((p) => p !== keep);
  if (old.length) await db.storage.from(BUCKET).remove(old);
}

function missingColumn(e: { message?: string } | null) {
  return !!e?.message && /logo_url/.test(e.message);
}
const SQL_HINT = "The database needs one update first: alter table public.teams add column if not exists logo_url text;";

/** Owner uploads a logo (a small square image the browser already resized to WebP or PNG). */
export async function POST(req: Request, ctx: RouteContext<"/api/teams/[teamId]/logo">) {
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId, true);
    const { image } = (await req.json()) as { image?: string };
    const m = /^data:(image\/(?:webp|png));base64,([A-Za-z0-9+/=]+)$/.exec(image ?? "");
    if (!m) throw new HttpError(400, "Send a PNG or WebP image");
    const bytes = Buffer.from(m[2], "base64");
    if (bytes.length > MAX_BYTES) throw new HttpError(400, "The logo is too large (max 400 KB)");
    const isPng = bytes.subarray(0, 4).toString("hex") === "89504e47";
    const isWebp = bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
    if (!(isPng || isWebp)) throw new HttpError(400, "That file is not a valid image");

    await ensureBucket();
    const db = supabaseAdmin();
    const path = `${teamId}/${Date.now()}.${isPng ? "png" : "webp"}`;
    const up = await db.storage.from(BUCKET).upload(path, bytes, {
      contentType: isPng ? "image/png" : "image/webp",
      cacheControl: "31536000",
    });
    if (up.error) throw up.error;
    const url = db.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
    let { error } = await db.from("teams").update({ logo_url: url }).eq("id", teamId);
    if (missingColumn(error) && (await ensureSchema().catch(() => false)) && (await waitForLogoColumn())) {
      ({ error } = await db.from("teams").update({ logo_url: url }).eq("id", teamId));
    }
    if (error) {
      await db.storage.from(BUCKET).remove([path]);
      throw new HttpError(500, missingColumn(error) ? SQL_HINT : error.message);
    }
    await removeOld(teamId, path);
    return Response.json({ logo_url: url });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Owner removes the logo */
export async function DELETE(req: Request, ctx: RouteContext<"/api/teams/[teamId]/logo">) {
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId, true);
    const db = supabaseAdmin();
    const { error } = await db.from("teams").update({ logo_url: null }).eq("id", teamId);
    if (error) throw new HttpError(500, missingColumn(error) ? SQL_HINT : error.message);
    await removeOld(teamId).catch(() => {});
    return Response.json({ logo_url: null });
  } catch (e) {
    return errorResponse(e);
  }
}
