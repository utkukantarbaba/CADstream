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
    <main className="mx-auto flex min-h-full max-w-4xl flex-col gap-8 px-4 py-10">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">CADstream</h1>
          <p className="text-slate-400">
            Robotunuzun Onshape assembly&apos;si canlı olarak burada. Takımca izleyin, not bırakın, soru sorun.
          </p>
        </div>
        {session && (
          <button className="btn" onClick={() => supabase().auth.signOut()}>
            Çıkış
          </button>
        )}
      </header>
      {session === undefined ? (
        <p className="text-slate-400">Yükleniyor…</p>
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
        <h2 className="mb-3 font-semibold">Takımların</h2>
        {teams === null ? (
          <p className="text-slate-400">Yükleniyor…</p>
        ) : teams.length === 0 ? (
          <p className="text-slate-400">Henüz bir takımda değilsin. Aşağıdan takım oluştur ya da davet koduyla katıl.</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {teams.map((t) => (
              <li key={t.id}>
                <Link href={`/t/${t.slug}`}
                  className="block rounded-lg border border-slate-700 p-4 hover:border-sky-500">
                  <div className="text-lg font-semibold">{t.name}</div>
                  {t.team_number && <div className="text-sm text-slate-400">FRC #{t.team_number}</div>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-6 sm:grid-cols-2">
        <form onSubmit={createTeam} className="card space-y-3 p-5">
          <h2 className="font-semibold">Yeni takım ortamı oluştur</h2>
          <input className="input" placeholder="Takım adı" value={name}
            onChange={(e) => setName(e.target.value)} required minLength={2} />
          <input className="input" placeholder="FRC takım numarası (isteğe bağlı)" inputMode="numeric"
            value={number} onChange={(e) => setNumber(e.target.value.replace(/\D/g, ""))} />
          <button className="btn-primary">Oluştur</button>
        </form>
        <form onSubmit={joinTeam} className="card space-y-3 p-5">
          <h2 className="font-semibold">Davet koduyla katıl</h2>
          <input className="input font-mono" placeholder="örn. 3fa9c21b04de" value={code}
            onChange={(e) => setCode(e.target.value)} required />
          <button className="btn-primary">Katıl</button>
        </form>
      </div>
      {msg && <p className="text-sm text-amber-300">{msg}</p>}
    </div>
  );
}
