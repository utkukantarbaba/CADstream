"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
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
  // "Continue with Google" shows only once Google sign-in is turned on in Supabase
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!base || !key) return;
    fetch(`${base}/auth/v1/settings`, { headers: { apikey: key } })
      .then((r) => r.json())
      .then((j: { external?: Record<string, boolean> }) => setGoogle(!!j.external?.google))
      .catch(() => {});
  }, []);

  async function withGoogle() {
    setBusy(true);
    setMsg(null);
    const { error } = await supabase().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/projects` },
    });
    if (error) {
      setBusy(false);
      setMsg(error.message);
    }
  }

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
      {google && (
        <>
          <button type="button" onClick={withGoogle} disabled={busy}
            className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium text-neutral-800 transition hover:bg-neutral-50 disabled:opacity-60">
            <svg viewBox="0 0 48 48" className="h-4 w-4" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            Continue with Google
          </button>
          <div className="flex items-center gap-3 text-xs text-neutral-400"><span className="h-px flex-1 bg-neutral-200" />or with email<span className="h-px flex-1 bg-neutral-200" /></div>
        </>
      )}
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
