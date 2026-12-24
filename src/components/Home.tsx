"use client";
import type { Session } from "@supabase/supabase-js";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { SignInPage } from "@/components/SignInPage";
import { TeamGate } from "@/components/TeamGate";
import { TeamSplash } from "@/components/TeamHero";
import { WorkspaceSkeleton } from "@/components/workspace/WorkspaceSkeleton";
import { pickCurrentProject } from "@/lib/current-project";
import { supabase } from "@/lib/supabase/browser";
import { useSession } from "@/lib/useSession";

/** The start page: members go straight to the team's current robot, everyone else gets the sign-in form */
export function Home() {
  const session = useSession();
  // A password reset link can land here; useSession then sends the user on to pick a new password
  const [recovery] = useState(() => typeof window !== "undefined" && window.location.hash.includes("type=recovery"));
  if (session === undefined || recovery) return <TeamSplash />;
  if (!session) return <SignInPage />;
  return <TeamGate waiting={<WorkspaceSkeleton />}><OpenCurrentProject session={session} /></TeamGate>;
}

function OpenCurrentProject({ session }: { session: Session }) {
  const router = useRouter();
  const userId = session.user.id;
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const sb = supabase();
      const { data: mine } = await sb.from("team_members").select("team_id").eq("user_id", userId);
      const ids = (mine ?? []).map((m) => m.team_id as string);
      const [{ data: teams }, { data: links }, { data: models }] = await Promise.all([
        sb.from("teams").select("id, slug, name, created_at").in("id", ids),
        sb.from("onshape_links").select("team_id, last_export_at").in("team_id", ids),
        sb.from("snapshots").select("team_id").in("team_id", ids).eq("status", "ready").not("storage_path", "is", null),
      ]);
      const project = pickCurrentProject((teams ?? []).map((t) => ({
        ...t, last_export_at: links?.find((l) => l.team_id === t.id)?.last_export_at ?? null,
        has_model: !!models?.some((m) => m.team_id === t.id),
      })));
      // Without a project (or a connection) the list explains what to do next
      if (!cancelled) router.replace(project ? `/t/${project.slug}` : "/projects");
    })().catch(() => { if (!cancelled) router.replace("/projects"); });
    return () => {
      cancelled = true;
    };
  }, [router, userId]);
  return <WorkspaceSkeleton />;
}
