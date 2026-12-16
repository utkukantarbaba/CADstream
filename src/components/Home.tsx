"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { AuthForm } from "@/components/AuthForm";
import { supabase } from "@/lib/supabase/browser";
import type { Team } from "@/lib/types";
import { displayNameOf, useSession } from "@/lib/useSession";

export function Home() {
  const session = useSession();

  return (
    <main className="mx-auto flex min-h-full max-w-5xl flex-col gap-8 px-4 py-8">
      <nav className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="brand-mark">CS</div>
          <span className="text-lg font-bold tracking-tight">CADstream</span>
        </div>
        {session && (
          <button className="btn" onClick={() => supabase().auth.signOut()}>
            Çıkış
          </button>
        )}
      </nav>
      <header className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-blue-950 to-violet-950 px-6 py-10 text-white shadow-xl sm:px-10">
        <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-orange-500/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-64 w-64 rounded-full bg-blue-500/30 blur-3xl" />
        <span className="relative inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium ring-1 ring-white/20">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-orange-400" /> FRC takımları için
        </span>
        <h1 className="relative mt-4 max-w-2xl text-3xl font-extrabold tracking-tight sm:text-4xl">
          Robotunuz, Onshape&apos;ten canlı olarak{" "}
          <span className="bg-gradient-to-r from-sky-300 to-orange-300 bg-clip-text text-transparent">tüm takımın ekranında.</span>
        </h1>
        <p className="relative mt-3 max-w-xl text-sm text-blue-100/80 sm:text-base">
          Assembly&apos;yi 3D olarak izleyin, parçaların üzerine iğneli notlar bırakın, soru sorun ve tavsiye verin.
        </p>
      </header>
      {session === undefined ? (
        <p className="text-slate-500">Yükleniyor…</p>
      ) : session === null ? (
        <div className="flex justify-center">
          <AuthForm />
        </div>
      ) : (
        <Dashboard displayName={displayNameOf(session)} />
      )}
    </main>
  );
}

function Dashboard({ displayName }: { displayName: string }) {
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [name, setName] = useState("");
  const [number, setNumber] = useState("");
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    const { data, error } = await supabase().from("teams").select("*").order("created_at");
    if (error) setMsg(error.message);
    setTeams((data as Team[]) ?? []);
  }
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, []);

  async function createTeam(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const { error } = await supabase().rpc("create_team", {
      p_name: name.trim(),
      p_team_number: number ? Number(number) : null,
      p_display_name: displayName,
    });
    if (error) return setMsg(error.message);
    setName("");
    setNumber("");
    load();
  }

  async function joinTeam(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const { error } = await supabase().rpc("join_team", {
      p_invite_code: code,
      p_display_name: displayName,
    });
    if (error) return setMsg(error.message);
    setCode("");
    load();
  }

  return (
    <div className="space-y-6">
      <section className="card p-5">
        <h2 className="mb-4 text-lg font-semibold">Takımların</h2>
        {teams === null ? (
          <p className="text-slate-500">Yükleniyor…</p>
        ) : teams.length === 0 ? (
          <p className="text-slate-500">Henüz bir takımda değilsin. Aşağıdan takım oluştur ya da davet koduyla katıl.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {teams.map((t) => (
              <li key={t.id}>
                <Link href={`/t/${t.slug}`}
                  className="group flex items-center gap-3 rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-4 transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-lg hover:shadow-blue-600/10">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-sm font-bold text-blue-700 ring-1 ring-blue-100">
                    {t.team_number ?? t.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-base font-semibold">{t.name}</div>
                    {t.team_number && <div className="text-sm text-slate-500">FRC #{t.team_number}</div>}
                  </div>
                  <span className="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-blue-600">→</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <form onSubmit={createTeam} className="card space-y-3 p-5">
          <h2 className="font-semibold">Yeni takım ortamı oluştur</h2>
          <p className="text-sm text-slate-500">Takımın için bir çalışma alanı aç, Onshape assembly&apos;ni bağla.</p>
          <input className="input" placeholder="Takım adı" value={name}
            onChange={(e) => setName(e.target.value)} required minLength={2} />
          <input className="input" placeholder="FRC takım numarası (isteğe bağlı)" inputMode="numeric"
            value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, ""))} />
          <button className="btn-primary">Oluştur</button>
        </form>
        <form onSubmit={joinTeam} className="card space-y-3 p-5">
          <h2 className="font-semibold">Davet koduyla katıl</h2>
          <p className="text-sm text-slate-500">Takım kaptanından aldığın kodu gir.</p>
          <input className="input font-mono" placeholder="örn. 3fa9c21b04de" value={code}
            onChange={(e) => setCode(e.target.value)} required />
          <button className="btn-primary">Katıl</button>
        </form>
      </div>
      {msg && <p className="text-sm text-amber-600">{msg}</p>}
    </div>
  );
}
