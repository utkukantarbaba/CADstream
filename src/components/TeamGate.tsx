"use client";
import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { friendly } from "@/components/Projects";
import { TopBar } from "@/components/TopBar";
import { ensureSchema } from "@/lib/ensure-schema";
import { joinWithCode } from "@/lib/join";
import { TEAM_NAME } from "@/lib/site";
import { supabase } from "@/lib/supabase/browser";
import { displayNameOf, useSession } from "@/lib/useSession";

/** The account already confirmed as a team member on this page load, so moving between pages does not ask again */
let confirmed: string | null = null;

/**
 * Wraps the signed-in pages. The page opens right away and loads while the membership check runs;
 * accounts that turn out not to be in the team get a box for the invite code in its place.
 * This is only what they see: the database and the API refuse them on their own.
 */
export function TeamGate({ children, waiting = children }: {
  children: React.ReactNode;
  /** Shown during the membership check in place of the page itself */
  waiting?: React.ReactNode;
}) {
  const session = useSession();
  // While loading or signed out, the page itself shows its skeleton or goes to the sign-in page
  if (!session) return children;
  return <Check key={session.user.id} session={session} waiting={waiting}>{children}</Check>;
}

function Check({ session, children, waiting }: { session: Session; children: React.ReactNode; waiting: React.ReactNode }) {
  const userId = session.user.id;
  const [state, setState] = useState<"checking" | "member" | "outside" | "error">(confirmed === userId ? "member" : "checking");
  const check = useCallback(async () => {
    await ensureSchema();
    const { data, error } = await supabase().rpc("is_site_member");
    if (data === true) confirmed = userId;
    setState(error ? "error" : data === true ? "member" : "outside");
  }, [userId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (confirmed !== userId) check();
  }, [check, userId]);

  if (state === "member") return children;
  if (state === "checking") return waiting;
  return (
    <div className="min-h-full">
      <TopBar />
      <main className="flex justify-center px-4 py-16">
        {state === "outside" && <CodeForm session={session} onJoined={check} />}
        {state === "error" && (
          <div className="card w-full max-w-sm space-y-3 p-6">
            <p className="text-sm text-neutral-700">We could not check your team membership. Try again in a moment.</p>
            <button className="btn-primary w-full" onClick={check}>Try again</button>
          </div>
        )}
      </main>
    </div>
  );
}

function CodeForm({ session, onJoined }: { session: Session; onJoined: () => Promise<void> }) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const { error } = await joinWithCode(code, displayNameOf(session));
    if (error) setMsg(friendly(error));
    else await onJoined();
    setBusy(false);
  }
  return (
    <form onSubmit={submit} className="card w-full max-w-sm space-y-3 p-6">
      <h1 className="text-xl font-bold tracking-tight">Enter your team&apos;s invite code</h1>
      <p className="text-sm text-neutral-500">
        This site is only for {TEAM_NAME}. You are signed in as {session.user.email}, but this account is not in the team yet.
      </p>
      <input className="input font-mono" placeholder="Invite code" aria-label="Invite code" value={code}
        onChange={(e) => setCode(e.target.value)} required autoFocus />
      {msg && <p className="text-sm text-amber-600">{msg}</p>}
      <button className="btn-primary w-full" disabled={busy || !code.trim()}>{busy ? "Checking…" : "Join the team"}</button>
      <button type="button" className="text-sm text-neutral-500 underline" onClick={() => supabase().auth.signOut()}>
        Sign out
      </button>
    </form>
  );
}
