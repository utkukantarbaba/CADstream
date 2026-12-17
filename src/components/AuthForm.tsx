"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabase/browser";

type Mode = "signin" | "signup" | "forgot";

export function AuthForm({ initialMode = "signin" }: { initialMode?: Mode }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const sb = supabase();
    if (mode === "forgot") {
      const { error } = await sb.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setBusy(false);
      if (error) return setMsg(error.message);
      return setSent(true);
    }
    if (mode === "signup") {
      const res = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, name }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBusy(false);
        return setMsg(j.error ?? "Sign up failed");
      }
    }
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setMsg(error.message);
    router.replace("/projects");
  }

  if (mode === "forgot") {
    return (
      <form onSubmit={submit} className="card w-full max-w-sm space-y-3 p-6">
        <h2 className="text-xl font-bold tracking-tight">Reset your password</h2>
        {sent ? (
          <p className="rounded-lg bg-neutral-50 p-3 text-sm text-neutral-700">
            If an account exists for <b>{email}</b>, we sent a link to choose a new password. Open it in this browser.
            Check your spam folder if it does not arrive within a few minutes.
          </p>
        ) : (
          <>
            <p className="text-sm text-neutral-500">Enter your account email and we will send you a link to choose a new password. Your projects and notes stay as they are.</p>
            <input className="input" type="email" placeholder="Email" value={email} autoComplete="email"
              onChange={(e) => setEmail(e.target.value)} required />
            <button className="btn-primary w-full" disabled={busy}>{busy ? "Please wait…" : "Send reset link"}</button>
          </>
        )}
        {msg && <p className="text-sm text-amber-600">{msg}</p>}
        <button type="button" className="text-sm text-neutral-500 underline"
          onClick={() => { setMode("signin"); setSent(false); setMsg(null); }}>
          Back to sign in
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="card w-full max-w-sm space-y-3 p-6">
      <h2 className="text-xl font-bold tracking-tight">{mode === "signin" ? "Sign in" : "Create account"}</h2>
      {mode === "signup" && (
        <input className="input" placeholder="Your name (shown to your team)" value={name}
          onChange={(e) => setName(e.target.value)} required minLength={2} />
      )}
      <input className="input" type="email" placeholder="Email" value={email}
        onChange={(e) => setEmail(e.target.value)} required />
      <input className="input" type="password" placeholder="Password (at least 6 characters)" value={password}
        onChange={(e) => setPassword(e.target.value)} required minLength={6} />
      {mode === "signin" && (
        <div className="-mt-1 text-right">
          <button type="button" className="text-xs font-medium text-[var(--accent-ink)] hover:underline"
            onClick={() => { setMode("forgot"); setMsg(null); }}>
            Forgot password?
          </button>
        </div>
      )}
      <button className="btn-primary w-full" disabled={busy}>
        {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Sign up"}
      </button>
      {msg && <p className="text-sm text-amber-600">{msg}</p>}
      <button type="button" className="text-sm text-neutral-500 underline"
        onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
        {mode === "signin" ? "No account yet? Sign up" : "Already have an account? Sign in"}
      </button>
    </form>
  );
}
