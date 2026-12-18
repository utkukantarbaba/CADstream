import { after, connection } from "next/server";
import { isAutoSyncDue, loadLink, startExport } from "@/lib/sync";
import { modelUrl } from "@/lib/model-store";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Project shown on the public demo page (its Onshape document is public). Change with DEMO_TEAM_SLUG. */
const DEMO_SLUG = process.env.DEMO_TEAM_SLUG ?? "6838-x-sharc";

/**
 * Read-only access to the latest model of the demo project, for visitors without an account.
 * Uses the file already in storage, so it costs no Onshape API calls. Notes and members stay private.
 */
export async function GET() {
  await connection(); // always run at request time, never prerendered at build
  try {
    const db = supabaseAdmin();
    const { data: team } = await db.from("teams").select("id, name, team_number").eq("slug", DEMO_SLUG).maybeSingle();
    if (!team) return Response.json({ error: "Demo is not available right now" }, { status: 404 });
    const { data: link } = await db.from("onshape_links").select("element_id, document_name, has_pending_changes").eq("team_id", team.id).maybeSingle();
    // Keep the demo fresh: when Onshape reported changes and the daily auto-update is due, start it now
    // (same pacing as auto-updates in the project, so the team's yearly API budget is respected)
    if (link?.has_pending_changes) {
      after(async () => {
        const full = await loadLink(team.id);
        if (full && isAutoSyncDue(full)) await startExport(team.id, "change").catch((e) => console.error(e));
      });
    }
    const q = db
      .from("snapshots")
      .select("id, storage_path, ready_at, element_id")
      .eq("team_id", team.id)
      .eq("status", "ready")
      .not("storage_path", "is", null)
      .order("created_at", { ascending: false })
      .limit(10);
    const { data: snaps } = await q;
    const main = (snaps ?? []).find((s) => !s.element_id || s.element_id === link?.element_id) ?? snaps?.[0];
    if (!main?.storage_path) return Response.json({ error: "Demo model is not ready yet" }, { status: 404 });
    const url = await modelUrl(main.storage_path, 60 * 60);
    // Separate query: an older database without the column still shows the demo
    const { data: kin } = await db.from("snapshots").select("kinematics").eq("id", main.id).maybeSingle();
    const { data: js } = await db.from("teams").select("joint_settings").eq("id", team.id).maybeSingle();
    return Response.json(
      {
        team: { name: team.name, number: team.team_number },
        document: link?.document_name ?? null,
        updatedAt: main.ready_at,
        url,
        gz: main.storage_path.endsWith(".gz"),
        kinematics: kin?.kinematics ?? null,
        jointSettings: js?.joint_settings ?? null,
        pendingChanges: !!link?.has_pending_changes,
      },
      { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1800" } },
    );
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Demo is not available right now" }, { status: 500 });
  }
}
