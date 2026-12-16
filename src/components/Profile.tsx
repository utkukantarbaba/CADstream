"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { initialsOf } from "@/components/ProfileMenu";
import { TopBar } from "@/components/TopBar";
import { supabase } from "@/lib/supabase/browser";
import type { Team } from "@/lib/types";
import { displayNameOf, useSession } from "@/lib/useSession";

type Membership = { role: string; teams: Team | null };

export function Profile() {
  const session = useSession();
  const router = useRouter();
  const [name, setName] = useState("");
  const [nameMsg, setNameMsg] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [memberships, setMemberships] = useState<Membership[] | null>(null);

  useEffect(() => {
    if (session === null) router.replace("/login");
    if (!session) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(displayNameOf(session));
    supabase()
      .from("team_members")
      .select("role, teams(*)")
      .eq("user_id", session.user.id)
      .then(({ data }) => setMemberships((data as unknown as Membership[]) ?? []));
  }, [session, router]);

  if (!session) return <div className="min-h-full"><TopBar /></div>;

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setNameMsg(null);
    const sb = supabase();
    const { error } = await sb.auth.updateUser({ data: { display_name: name.trim() } });
    if (error) return setNameMsg(error.message);
    await sb.rpc("update_my_display_name", { p_name: name.trim() });
    setNameMsg("Saved.");
  }

  async function savePw(e: React.FormEvent) {
    e.preventDefault();
    setPwMsg(null);
    if (pw !== pw2) return setPwMsg("Passwords do not match.");
    const { error } = await supabase().auth.updateUser({ password: pw });
    if (error) return setPwMsg(error.message);
    setPw("");
    setPw2("");
    setPwMsg("Password changed.");
  }

  async function leave(teamId: string) {
    if (!window.confirm("Are you sure you want to leave this project?")) return;
    await supabase().from("team_members").delete().eq("team_id", teamId).eq("user_id", session!.user.id);
    setMemberships((m) => m?.filter((x) => x.teams?.id !== teamId) ?? null);
  }

  return (
    <div className="min-h-full">
      <TopBar />
      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-neutral-900 text-lg font-bold text-white">
            {initialsOf(displayNameOf(session))}
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">{displayNameOf(session)}</h1>
            <p className="text-sm text-neutral-500">{session.user.email}</p>
          </div>
        </div>

        <form onSubmit={saveName} className="card space-y-3 p-5">
          <h2 className="font-semibold">Profile</h2>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-neutral-700">Display name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={60} />
          </label>
          <label className="block space-y-1 text-sm">
            <span className="font-medium text-neutral-700">Email</span>
            <input className="input bg-neutral-50 text-neutral-500" value={session.user.email ?? ""} disabled />
          </label>
          <div className="flex items-center gap-3">
            <button className="btn-primary">Save</button>
            {nameMsg && <span className="text-sm text-neutral-500">{nameMsg}</span>}
          </div>
        </form>

        <form onSubmit={savePw} className="card space-y-3 p-5">
          <h2 className="font-semibold">Password</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input className="input" type="password" placeholder="New password" value={pw}
              onChange={(e) => setPw(e.target.value)} required minLength={6} autoComplete="new-password" />
            <input className="input" type="password" placeholder="Repeat new password" value={pw2}
              onChange={(e) => setPw2(e.target.value)} required minLength={6} autoComplete="new-password" />
          </div>
          <div className="flex items-center gap-3">
            <button className="btn-primary">Change password</button>
            {pwMsg && <span className="text-sm text-neutral-500">{pwMsg}</span>}
          </div>
        </form>

        <section className="card p-5">
          <h2 className="mb-3 font-semibold">My projects</h2>
          {memberships === null ? (
            <p className="text-sm text-neutral-400">Loading…</p>
          ) : memberships.length === 0 ? (
            <p className="text-sm text-neutral-400">You are not in any project yet.</p>
          ) : (
            <ul className="divide-y divide-neutral-100">
              {memberships.map((m) => m.teams && (
                <li key={m.teams.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <Link href={`/t/${m.teams.slug}`} className="font-medium hover:underline">{m.teams.name}</Link>
                  <span className="chip">{m.role === "owner" ? "Owner" : "Member"}</span>
                  {m.role !== "owner" && (
                    <button className="ml-auto text-xs text-red-600 hover:underline" onClick={() => leave(m.teams!.id)}>
                      Leave project
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
