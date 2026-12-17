import { randomBytes } from "node:crypto";
import { errorResponse, requireMember } from "@/lib/api-auth";
import { ensureSchema } from "@/lib/migrate";
import { supabaseAdmin } from "@/lib/supabase/admin";

async function setToken(teamId: string, token: string | null) {
  await ensureSchema().catch(() => false);
  const { error } = await supabaseAdmin().from("teams").update({ share_token: token }).eq("id", teamId);
  if (error) throw error;
}

/** Owner creates (or replaces) the read-only link */
export async function POST(req: Request, ctx: RouteContext<"/api/teams/[teamId]/share">) {
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId, true);
    const token = randomBytes(12).toString("base64url");
    await setToken(teamId, token);
    return Response.json({ token });
  } catch (e) {
    return errorResponse(e);
  }
}

/** Owner turns the link off; the old link stops working at once */
export async function DELETE(req: Request, ctx: RouteContext<"/api/teams/[teamId]/share">) {
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId, true);
    await setToken(teamId, null);
    return Response.json({ token: null });
  } catch (e) {
    return errorResponse(e);
  }
}
