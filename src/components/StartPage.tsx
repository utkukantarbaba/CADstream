"use client";
import type { Session } from "@supabase/supabase-js";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { AuthForm, type AuthMode } from "@/components/AuthForm";
import { avatarOf, UserAvatar } from "@/components/ProfileMenu";
import { SiteFooter } from "@/components/SiteFooter";
import { TeamHero, TeamName } from "@/components/TeamHero";
import { TopBar } from "@/components/TopBar";
import { ensureSchema } from "@/lib/ensure-schema";
import { supabase } from "@/lib/supabase/browser";
import { displayNameOf } from "@/lib/useSession";

/**
 * The first screen for everyone: the team, its robot, and a card on the right.
 * Visitors get the sign-in form; someone who is already signed in gets one button to the projects.
 */
export function StartPage({ session, mode = "signin" }: {
  /** undefined = still finding out who is visiting */
  session: Session | null | undefined;
  mode?: AuthMode;
}) {
  return (
    <div className="flex min-h-full flex-col bg-white">
      <TopBar />
      <TeamHero className="flex flex-1 items-center">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-6 py-14 lg:grid-cols-[1fr_24rem]">
          <div>
            <TeamName big />
            <p className="mt-4 max-w-md text-lg text-neutral-200">Our robots in live 3D, with the team&apos;s notes on every part.</p>
            {session === null && <p className="mt-2 text-sm text-neutral-400">Only for team members. New here? Ask for the invite code.</p>}
          </div>
          {session === undefined ? <div role="status" aria-label="Loading" className="h-44 w-full max-w-sm animate-pulse rounded-2xl bg-white/10" />
            : session ? <WelcomeBack session={session} />
            : <AuthForm key={mode} initialMode={mode} />}
        </div>
      </TeamHero>
      <SiteFooter />
    </div>
  );
}

function WelcomeBack({ session }: { session: Session }) {
  const name = displayNameOf(session);
  // Done here already, so the projects do not have to wait for it
  useEffect(() => { void ensureSchema(); }, []);
  return (
    <div className="card w-full max-w-sm p-6 text-neutral-900">
      <div className="flex items-center gap-3">
        <UserAvatar name={name} url={avatarOf(session)} size={44} />
        <div className="min-w-0">
          <p className="text-sm text-neutral-500">Welcome back</p>
          <h2 className="truncate text-xl font-bold tracking-tight">{name}</h2>
        </div>
      </div>
      <Link href="/projects" className="btn-primary mt-5 w-full py-3 text-base">
        Go to projects <ArrowRight className="h-4 w-4" strokeWidth={2.25} aria-hidden />
      </Link>
      <button type="button" className="mt-4 text-sm text-neutral-500 underline" onClick={() => supabase().auth.signOut()}>
        Not you? Sign out
      </button>
    </div>
  );
}
