import { supabase } from "@/lib/supabase/browser";

/** Joins the team with its invite code. Returns the database error, if any. */
export async function joinWithCode(code: string, displayName: string): Promise<{ error?: string }> {
  const sb = supabase();
  const args = { p_invite_code: code.trim(), p_display_name: displayName };
  const team = await sb.rpc("join_team", args);
  if (!team.error) return {};
  // Codes handed out for the X-SHARC community before communities left the site keep working
  const community = await sb.rpc("join_community", args);
  return community.error ? { error: team.error.message } : {};
}
