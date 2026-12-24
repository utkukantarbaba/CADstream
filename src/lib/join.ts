import { supabase } from "@/lib/supabase/browser";

/** Joins with a project code or a community code. Returns the page to open, or the database error. */
export async function joinWithCode(code: string, displayName: string): Promise<{ href?: string; error?: string }> {
  const sb = supabase();
  const args = { p_invite_code: code.trim(), p_display_name: displayName };
  const team = await sb.rpc("join_team", args);
  if (!team.error) {
    const slug = (team.data as { slug?: string } | null)?.slug;
    return { href: slug ? `/t/${slug}` : undefined };
  }
  const community = await sb.rpc("join_community", args);
  if (community.error) return { error: team.error.message };
  const slug = (community.data as { slug?: string } | null)?.slug;
  return { href: slug ? `/c/${slug}` : undefined };
}
