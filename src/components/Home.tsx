"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Landing } from "@/components/Landing";
import { TopBar } from "@/components/TopBar";
import { supabase } from "@/lib/supabase/browser";
import { timeAgo, type Team } from "@/lib/types";
import { displayNameOf, useSession } from "@/lib/useSession";

export function Home() {
  const session = useSession();
  if (session === undefined) return <div className="min-h-full"><TopBar /></div>;
  if (session === null) return <Landing />;
  return (
    <div className="min-h-full">
      <TopBar />
      <Projects displayName={displayNameOf(session)} />
    </div>
  );
}

type ProjectRow = Team & {
  link: { document_name: string | null; last_export_at: string | null } | null;
  members: number;
};

function Projects({ displayName }: { displayName: string }) {
  const [projects, setProjects] = useState<ProjectRow[] | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = supabase();
    const { data, error } = await sb.from("teams").select("*").order("created_at", { ascending: false });
    if (error) setMsg(error.message);
    const teams = (data as Team[]) ?? [];
    const ids = teams.map((t) => t.id);
    const [{ data: links }, { data: members }] = await Promise.all([
      sb.from("onshape_links").select("team_id, document_name, last_export_at").in("team_id", ids),
      sb.from("team_members").select("team_id").in("team_id", ids),
    ]);
    setProjects(
      teams.map((t) => ({
        ...t,
        link: links?.find((l) => l.team_id === t.id) ?? null,
        members: members?.filter((m) => m.team_id === t.id).length ?? 0,
      })),
    );
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projelerin</h1>
          <p className="text-sm text-slate-500">Her proje bir Onshape assembly&apos;sine bağlanır ve kendi notları, üyeleri olur.</p>
        </div>
        <div className="ml-auto flex gap-2">
          <button className="btn" onClick={() => { setShowJoin(true); setShowNew(false); }}>Davet koduyla katıl</button>
          <button className="btn-primary" onClick={() => { setShowNew(true); setShowJoin(false); }}>+ Yeni proje</button>
        </div>
      </div>

      {showNew && <NewProject displayName={displayName} onDone={() => { setShowNew(false); load(); }} />}
      {showJoin && <JoinProject displayName={displayName} onDone={() => { setShowJoin(false); load(); }} />}
      {msg && <p className="mb-4 text-sm text-red-600">{msg}</p>}

      {projects === null ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => <div key={i} className="card h-40 animate-pulse bg-slate-50" />)}
        </div>
      ) : projects.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 p-10 text-center">
          <div className="text-lg font-semibold">Henüz projen yok</div>
          <p className="max-w-md text-sm text-slate-500">
            İlk projeni oluştur, Onshape assembly bağlantını ekle ve takım arkadaşlarını davet kodu ile çağır.
          </p>
          <button className="btn-primary" onClick={() => setShowNew(true)}>+ Yeni proje</button>
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => (
            <li key={p.id}>
              <Link href={`/t/${p.slug}`} className="card group block overflow-hidden transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="relative flex h-28 items-center justify-center bg-[radial-gradient(ellipse_at_top,#ffffff_0%,#eef1f5_55%,#dde3ea_100%)]">
                  <CubeIcon />
                  {p.team_number && (
                    <span className="chip absolute left-3 top-3">FRC #{p.team_number}</span>
                  )}
                </div>
                <div className="space-y-1 p-4">
                  <div className="flex items-center gap-2">
                    <span className="truncate font-semibold">{p.name}</span>
                    <span className="ml-auto text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-900">→</span>
                  </div>
                  <div className="truncate text-sm text-slate-500">
                    {p.link?.document_name ?? "Onshape bağlı değil"}
                  </div>
                  <div className="flex gap-3 pt-1 text-xs text-slate-400">
                    <span>{p.members} üye</span>
                    {p.link?.last_export_at && <span>Son güncelleme {timeAgo(p.link.last_export_at)}</span>}
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

function CubeIcon() {
  return (
    <svg width="56" height="56" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.2" strokeLinejoin="round">
      <path d="M12 2 3 7v10l9 5 9-5V7l-9-5Z" />
      <path d="m3 7 9 5 9-5M12 12v10" />
    </svg>
  );
}

function NewProject({ displayName, onDone }: { displayName: string; onDone: () => void }) {
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const { error } = await supabase().rpc("create_team", {
      p_name: name.trim(),
      p_team_number: number ? Number(number) : null,
      p_display_name: displayName,
    });
    if (error) return setMsg(error.message);
    onDone();
  }
  return (
    <form onSubmit={submit} className="card mb-6 grid gap-3 p-5 sm:grid-cols-[1fr_200px_auto] sm:items-end">
      <label className="space-y-1 text-sm">
        <span className="font-medium text-slate-700">Proje adı</span>
        <input className="input" placeholder="örn. 2026 Yarışma Robotu" value={name}
          onChange={(e) => setName(e.target.value)} required minLength={2} autoFocus />
      </label>
      <label className="space-y-1 text-sm">
        <span className="font-medium text-slate-700">FRC takım no (isteğe bağlı)</span>
        <input className="input" placeholder="6838" inputMode="numeric" value={number}
          onChange={(e) => setNumber(e.target.value.replace(/\D/g, ""))} />
      </label>
      <button className="btn-primary">Oluştur</button>
      {msg && <p className="text-sm text-red-600 sm:col-span-3">{msg}</p>}
    </form>
  );
}

function JoinProject({ displayName, onDone }: { displayName: string; onDone: () => void }) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const { error } = await supabase().rpc("join_team", { p_invite_code: code.trim(), p_display_name: displayName });
    if (error) return setMsg(error.message);
    onDone();
  }
  return (
    <form onSubmit={submit} className="card mb-6 grid gap-3 p-5 sm:grid-cols-[1fr_auto] sm:items-end">
      <label className="space-y-1 text-sm">
        <span className="font-medium text-slate-700">Davet kodu</span>
        <input className="input font-mono" placeholder="örn. 3fa9c21b04de" value={code}
          onChange={(e) => setCode(e.target.value)} required autoFocus />
      </label>
      <button className="btn-primary">Katıl</button>
      {msg && <p className="text-sm text-red-600 sm:col-span-2">{msg}</p>}
    </form>
  );
}
