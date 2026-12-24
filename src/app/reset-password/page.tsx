"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TopBar } from "@/components/TopBar";
import { supabase } from "@/lib/supabase/browser";
import { useSession } from "@/lib/useSession";

/** Landing page of the password reset email: the link signs the user in, here they choose a new password */
export default function ResetPasswordPage() {
  const session = useSession();
  const router = useRouter();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (pw !== pw2) return setMsg("Passwords do not match.");
    setBusy(true);
    const { error } = await supabase().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setMsg(error.message);
    router.replace("/projects");
  }

  return (
    <div className="min-h-full">
      <TopBar />
      <main className="flex justify-center px-4 py-16">
        <div className="card w-full max-w-sm space-y-3 p-6">
          <h2 className="text-xl font-bold tracking-tight">Choose a new password</h2>
          {session === undefined ? (
            <p className="text-sm text-neutral-500">Checking your reset link…</p>
          ) : session === null ? (
            <>
              <p className="text-sm text-neutral-600">
                This reset link is invalid or has expired. Links work once, for a limited time, in the browser where you open them.
              </p>
              <Link href="/login" className="btn-primary w-full justify-center">Request a new link</Link>
            </>
          ) : (
            <form onSubmit={save} className="space-y-3">
              <p className="text-sm text-neutral-500">For <b>{session.user.email}</b>. Your projects and notes stay as they are.</p>
              <input className="input" type="password" placeholder="New password (at least 6 characters)" value={pw}
                onChange={(e) => setPw(e.target.value)} required minLength={6} autoComplete="new-password" />
              <input className="input" type="password" placeholder="Repeat new password" value={pw2}
                onChange={(e) => setPw2(e.target.value)} required minLength={6} autoComplete="new-password" />
              {msg && <p className="text-sm text-amber-600">{msg}</p>}
              <button className="btn-primary w-full" disabled={busy}>{busy ? "Saving…" : "Save new password"}</button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
