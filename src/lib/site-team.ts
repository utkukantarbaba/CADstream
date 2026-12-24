import { ensureSchema } from "@/lib/migrate";
import { supabaseAdmin } from "@/lib/supabase/admin";

/** Whether this account belongs to the team that owns the site (same rule as the database policies) */
export async function isSiteUser(userId: string): Promise<boolean> {
  await ensureSchema(); // the rule lives in the database; done once per server instance
  const { data, error } = await supabaseAdmin().rpc("is_site_user", { p_user: userId });
  if (error) throw error;
  return data === true;
}

export type JoinTarget = { table: "team_members"; team_id: string } | { table: "community_members"; community_id: string };

/** What an invite code joins, when it belongs to the team (one of its projects, or its community). Otherwise null. */
export async function findTeamInvite(input: string): Promise<JoinTarget | null> {
  const code = input.trim().toLowerCase();
  if (!/^[a-z0-9]{6,64}$/.test(code)) return null;
  await ensureSchema();
  const db = supabaseAdmin();
  const { data: site, error } = await db.from("site_team").select("team_id").eq("id", 1).single();
  if (error) throw error;
  if (!site.team_id) return null;
  const [{ data: main }, { data: team }, { data: community }] = await Promise.all([
    db.from("teams").select("community_id").eq("id", site.team_id).maybeSingle(),
    db.from("teams").select("id, community_id").eq("invite_code", code).maybeSingle(),
    db.from("communities").select("id").eq("invite_code", code).maybeSingle(),
  ]);
  if (!main) return null;
  const shared = main.community_id as string | null;
  if (team && (team.id === site.team_id || (shared && team.community_id === shared))) return { table: "team_members", team_id: team.id };
  if (community && shared && community.id === shared) return { table: "community_members", community_id: community.id };
  return null;
}
