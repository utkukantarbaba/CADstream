import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { ensureSchema, waitForLogoColumn } from "@/lib/migrate";
import { LOGO_BUCKET, removeLogos, uploadLogo } from "@/lib/logo-store";
import { supabaseAdmin } from "@/lib/supabase/admin";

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
    const { path, url } = await uploadLogo(teamId, image);
    const db = supabaseAdmin();
    let { error } = await db.from("teams").update({ logo_url: url }).eq("id", teamId);
    if (missingColumn(error) && (await ensureSchema().catch(() => false)) && (await waitForLogoColumn())) {
      ({ error } = await db.from("teams").update({ logo_url: url }).eq("id", teamId));
    }
    if (error) {
      await db.storage.from(LOGO_BUCKET).remove([path]);
      throw new HttpError(500, missingColumn(error) ? SQL_HINT : error.message);
    }
    await removeLogos(teamId, path);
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
    await removeLogos(teamId).catch(() => {});
    return Response.json({ logo_url: null });
  } catch (e) {
    return errorResponse(e);
  }
}
