import { connection } from "next/server";
import { modelUrl } from "@/lib/model-store";
import { isSiteUser } from "@/lib/site-team";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Data for a public read-only link: the latest model of the main assembly and the open notes.
 * No Onshape API calls. Member lists, e-mails and the invite code are never returned.
 */
export async function GET(_req: Request, ctx: RouteContext<"/api/view/[token]">) {
  await connection();
  const { token } = await ctx.params;
  const notFound = () => Response.json({ error: "This link is not valid or was turned off." }, { status: 404 });
  if (!/^[A-Za-z0-9_-]{12,64}$/.test(token)) return notFound();
  try {
    const db = supabaseAdmin();
    const { data: team } = await db.from("teams").select("id, name, team_number, logo_url, created_by").eq("share_token", token).maybeSingle();
    if (!team || !(await isSiteUser(team.created_by))) return notFound();
    const [{ data: link }, { data: snaps }, { data: notes }, { data: allSnaps }] = await Promise.all([
      db.from("onshape_links").select("element_id, document_name").eq("team_id", team.id).maybeSingle(),
      db.from("snapshots").select("id, storage_path, ready_at, element_id, trigger, label")
        .eq("team_id", team.id).eq("status", "ready").not("storage_path", "is", null)
        .order("created_at", { ascending: false }).limit(10),
      db.from("notes").select("id, author_name, kind, body, position, snapshot_id, parent_id, resolved, created_at, part_name, camera, priority, assignee_name, due_date")
        .eq("team_id", team.id).order("created_at").limit(500),
      db.from("snapshots").select("id, element_id").eq("team_id", team.id),
    ]);
    const main = (snaps ?? []).find((s) => !s.element_id || s.element_id === link?.element_id);
    let url: string | null = null;
    if (main?.storage_path) {
      url = await modelUrl(main.storage_path, 60 * 60).catch(() => null);
    }
    // Separate query: an older database without the column still opens the link
    const kin = main ? (await db.from("snapshots").select("kinematics").eq("id", main.id).maybeSingle()).data : null;
    const js = (await db.from("teams").select("joint_settings").eq("id", team.id).maybeSingle()).data;
    const mainSnapIds = new Set((allSnaps ?? []).filter((s) => !s.element_id || s.element_id === link?.element_id).map((s) => s.id));
    return Response.json({
      team: { name: team.name, number: team.team_number, logo_url: team.logo_url },
      document: link?.document_name ?? null,
      updatedAt: main?.ready_at ?? null,
      url,
      gz: !!main?.storage_path?.endsWith(".gz"),
      kinematics: kin?.kinematics ?? null,
      jointSettings: js?.joint_settings ?? null,
      // Pins only make sense on the main assembly
      notes: (notes ?? []).map((n) => ({
        ...n,
        position: n.position && (!n.snapshot_id || mainSnapIds.has(n.snapshot_id)) ? n.position : null,
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Could not load this project right now." }, { status: 500 });
  }
}
