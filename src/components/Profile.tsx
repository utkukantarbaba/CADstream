"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Camera, ChevronRight, LogOut, Trash2 } from "lucide-react";
import { avatarOf, UserAvatar } from "@/components/ProfileMenu";
import { TeamLogo, toSquareDataUrl } from "@/components/TeamLogo";
import { TopBar } from "@/components/TopBar";
import { apiFetch, supabase } from "@/lib/supabase/browser";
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
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoMsg, setPhotoMsg] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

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

  async function uploadPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoMsg(null);
    if (!file.type.startsWith("image/")) return setPhotoMsg("Choose an image file.");
    if (file.size > 10 * 1024 * 1024) return setPhotoMsg("Image is larger than 10 MB.");
    setPhotoBusy(true);
    try {
      const image = await toSquareDataUrl(file, true);
      await apiFetch("/api/me/avatar", { method: "POST", body: JSON.stringify({ image }) });
      await supabase().auth.refreshSession();
      setPhotoMsg("Photo updated.");
    } catch (e) {
      setPhotoMsg((e as Error).message);
    } finally {
      setPhotoBusy(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  async function removePhoto() {
    setPhotoBusy(true);
    setPhotoMsg(null);
    try {
      await apiFetch("/api/me/avatar", { method: "DELETE" });
      await supabase().auth.refreshSession();
    } catch (e) {
      setPhotoMsg((e as Error).message);
    } finally {
      setPhotoBusy(false);
    }
  }

  async function signOut() {
    await supabase().auth.signOut();
    router.replace("/");
  }

  async function leave(teamId: string) {
    if (!window.confirm("Are you sure you want to leave this project?")) return;
    await supabase().from("team_members").delete().eq("team_id", teamId).eq("user_id", session!.user.id);
    setMemberships((m) => m?.filter((x) => x.teams?.id !== teamId) ?? null);
  }

  const avatar = avatarOf(session);
  const owned = memberships?.filter((m) => m.role === "owner").length ?? 0;
  const since = session.user.created_at ? new Date(session.user.created_at).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }) : null;

  return (
    <div className="min-h-full">
      <TopBar />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <section className="card overflow-hidden">
          <div className="h-20 bg-gradient-to-r from-neutral-900 via-neutral-800 to-neutral-700" />
          <div className="flex flex-col gap-4 px-6 pb-6 sm:flex-row sm:items-end">
            <button type="button" onClick={() => fileInput.current?.click()} disabled={photoBusy} title={avatar ? "Change photo" : "Add a photo"}
              className="group relative -mt-12 w-fit rounded-full ring-4 ring-white">
              <UserAvatar name={displayNameOf(session)} url={avatar} size={96} />
              <span className="absolute inset-0 flex flex-col items-center justify-center rounded-full bg-black/55 text-[11px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
                <Camera className="mb-0.5 h-4 w-4" strokeWidth={1.75} aria-hidden />{photoBusy ? "Uploading…" : avatar ? "Change" : "Add photo"}
              </span>
            </button>
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => uploadPhoto(e.target.files?.[0])} />
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-2xl font-semibold tracking-tight">{displayNameOf(session)}</h1>
              <p className="truncate text-sm text-neutral-500">{session.user.email}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" className="btn py-1.5 text-xs" onClick={() => fileInput.current?.click()} disabled={photoBusy}>
                <Camera className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> {avatar ? "Change photo" : "Upload photo"}
              </button>
              {avatar && (
                <button type="button" className="btn py-1.5 text-xs" onClick={removePhoto} disabled={photoBusy}>
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Remove
                </button>
              )}
            </div>
          </div>
          {photoMsg && <p className="-mt-3 px-6 pb-4 text-sm text-neutral-500">{photoMsg}</p>}
          <dl className="grid grid-cols-3 divide-x divide-neutral-200 border-t border-neutral-200 text-center">
            <div className="px-4 py-3"><dt className="text-xs text-neutral-500">Projects</dt><dd className="text-lg font-semibold">{memberships?.length ?? "–"}</dd></div>
            <div className="px-4 py-3"><dt className="text-xs text-neutral-500">You own</dt><dd className="text-lg font-semibold">{memberships ? owned : "–"}</dd></div>
            <div className="px-4 py-3"><dt className="text-xs text-neutral-500">Member since</dt><dd className="truncate text-lg font-semibold">{since ?? "–"}</dd></div>
          </dl>
        </section>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <div className="space-y-6">
            <form onSubmit={saveName} className="card space-y-3 p-5">
              <h2 className="font-semibold">Profile</h2>
              <p className="-mt-2 text-sm text-neutral-500">Your name and photo show next to your notes and in every project you are in.</p>
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-neutral-700">Display name</span>
                <input className="input" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={60} />
              </label>
              <label className="block space-y-1 text-sm">
                <span className="font-medium text-neutral-700">Email</span>
                <input className="input bg-neutral-50 text-neutral-500" value={session.user.email ?? ""} disabled />
              </label>
              <div className="flex items-center gap-3">
                <button className="btn-solid">Save</button>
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
                <button className="btn">Change password</button>
                {pwMsg && <span className="text-sm text-neutral-500">{pwMsg}</span>}
              </div>
            </form>

            <button type="button" onClick={signOut} className="inline-flex items-center gap-1.5 text-sm text-red-600 hover:underline">
              <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden /> Sign out
            </button>
          </div>

          <section className="card h-fit p-5">
            <div className="mb-3 flex items-center">
              <h2 className="font-semibold">My projects</h2>
              <Link href="/projects" className="ml-auto text-xs text-neutral-500 hover:text-neutral-900 hover:underline">All projects</Link>
            </div>
            {memberships === null ? (
              <p className="text-sm text-neutral-400">Loading…</p>
            ) : memberships.length === 0 ? (
              <p className="text-sm text-neutral-400">You are not in any project yet.</p>
            ) : (
              <ul className="-mx-2">
                {memberships.map((m) => m.teams && (
                  <li key={m.teams.id} className="group flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-neutral-50">
                    <TeamLogo name={m.teams.name} url={m.teams.logo_url} size={36} />
                    <Link href={`/t/${m.teams.slug}`} className="min-w-0 flex-1">
                      <span className="block truncate font-medium text-neutral-900">{m.teams.name}</span>
                      <span className="block text-xs text-neutral-500">{m.teams.team_number ? `Team #${m.teams.team_number} · ` : ""}{m.role === "owner" ? "Owner" : m.role === "viewer" ? "View only" : "Member"}</span>
                    </Link>
                    {m.role !== "owner" && (
                      <button className="text-xs text-red-600 opacity-0 hover:underline group-hover:opacity-100" onClick={() => leave(m.teams!.id)}>Leave</button>
                    )}
                    <ChevronRight className="h-4 w-4 text-neutral-400" strokeWidth={1.75} aria-hidden />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
