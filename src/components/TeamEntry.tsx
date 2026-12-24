"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AuthForm } from "@/components/AuthForm";
import { TEAM_NAME, TEAM_NUMBER } from "@/lib/site";
import { useSession } from "@/lib/useSession";

/** The front door: who the site is for, and the sign-in form. Signed-in members go straight to their projects. */
export function TeamEntry() {
  const m = useSearchParams().get("mode");
  const mode = m === "signup" ? "signup" : m === "forgot" ? "forgot" : "signin";
  const session = useSession();
  const router = useRouter();
  // A password reset link can land here; useSession then sends the user on to pick a new password
  const [recovery] = useState(() => typeof window !== "undefined" && window.location.hash.includes("type=recovery"));
  useEffect(() => {
    if (session && !recovery) router.replace("/projects");
  }, [session, recovery, router]);
  return (
    <div className="flex w-full max-w-sm flex-col items-center gap-6">
      <div className="text-center text-white">
        <p className="font-mono text-sm text-[var(--accent)]">FRC TEAM {TEAM_NUMBER}</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight">{TEAM_NAME} workspace</h1>
        <p className="mt-3 text-sm text-neutral-300">
          Our robot in live 3D, with the team&apos;s notes. Only for team members.
        </p>
      </div>
      <AuthForm key={mode} initialMode={mode} />
    </div>
  );
}
