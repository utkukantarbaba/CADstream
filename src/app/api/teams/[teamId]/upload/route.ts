import { randomUUID } from "node:crypto";
import { errorResponse, HttpError, requireMember } from "@/lib/api-auth";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { pruneOldModels } from "@/lib/sync";

export const maxDuration = 60;
const MAX_BYTES = 49 * 1024 * 1024;

/**
 * Adds a model by hand, without any Onshape API call: the member exports a .glb from Onshape
 * (or any CAD tool) and uploads it straight to storage.
 * step "start" returns a one-time upload URL; step "finish" checks the file and adds it to the timeline.
 */
export async function POST(req: Request, ctx: RouteContext<"/api/teams/[teamId]/upload">) {
  try {
    const { teamId } = await ctx.params;
    await requireMember(req, teamId);
    const body = (await req.json().catch(() => ({}))) as { step?: string; size?: number; path?: string; elementId?: string | null; label?: string };
    const db = supabaseAdmin();

    if (body.step === "start") {
      if (!body.size || body.size > MAX_BYTES) throw new HttpError(400, "The file must be smaller than 49 MB.");
      const path = `${teamId}/upload-${randomUUID()}.glb`;
      const { data, error } = await db.storage.from("models").createSignedUploadUrl(path);
      if (error || !data) throw new HttpError(500, error?.message ?? "Could not prepare the upload");
      return Response.json({ path, token: data.token });
    }

    if (body.step === "finish") {
      const path = body.path ?? "";
      if (!path.startsWith(`${teamId}/upload-`) || !path.endsWith(".glb")) throw new HttpError(400, "Bad upload path");
      const { data: file, error } = await db.storage.from("models").download(path);
      if (error || !file) throw new HttpError(400, "The upload did not arrive. Try again.");
      const head = new Uint8Array(await file.slice(0, 4).arrayBuffer());
      if (String.fromCharCode(...head) !== "glTF" || file.size > MAX_BYTES) {
        await db.storage.from("models").remove([path]);
        throw new HttpError(400, "This is not a .glb file. In Onshape use Export, format GLTF, and pick .glb.");
      }
      const { data: link } = await db.from("onshape_links").select("element_id").eq("team_id", teamId).maybeSingle();
      const now = new Date().toISOString();
      const { data: snap, error: insErr } = await db.from("snapshots").insert({
        team_id: teamId,
        trigger: "manual",
        label: "Uploaded file",
        element_id: body.elementId ?? link?.element_id ?? null,
        status: "ready",
        storage_path: path,
        ready_at: now,
      }).select("id").single();
      if (insErr || !snap) throw new HttpError(500, insErr?.message ?? "Could not save the model");
      if (link?.element_id) await pruneOldModels(teamId, link.element_id).catch(() => 0);
      return Response.json({ snapshotId: snap.id });
    }
    throw new HttpError(400, "Unknown step");
  } catch (e) {
    return errorResponse(e);
  }
}
