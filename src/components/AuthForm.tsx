"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase/browser";

export type AuthMode = "signin" | "signup" | "forgot";

/** Public OAuth client id of the CadOn Google Cloud project (not a secret) */
const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "617390478959-25n9cjqj8v13t8crjpqr8pk53eoa21cn.apps.googleusercontent.com";

type GoogleId = {
  accounts: {
    id: {
      initialize: (o: Record<string, unknown> & { callback: (r: { credential: string }) => void }) => void;
      renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
    };
  };
};

let gsi: Promise<void> | null = null;
function loadGsi(): Promise<void> {
  gsi ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => {
      gsi = null;
      reject(new Error("gsi"));
    };
    document.head.appendChild(s);
  });
  return gsi;
}

async function sha256(text: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function AuthForm({ initialMode = "signin" }: { initialMode?: AuthMode }) {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [sent, setSent] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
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

  // Google's own button on getcadon.com: the Google screen then names this site, not the Supabase project
  const googleBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!google || !googleBox.current) return;
    const box = googleBox.current;
    let cancelled = false;
    (async () => {
      await loadGsi();
      const raw = crypto.randomUUID() + crypto.randomUUID();
      const hashed = await sha256(raw);
      const gid = (window as unknown as { google?: GoogleId }).google?.accounts.id;
      if (cancelled || !gid) return;
      gid.initialize({
        client_id: GOOGLE_CLIENT_ID,
        nonce: hashed,
        ux_mode: "popup",
        use_fedcm_for_button: true,
        callback: async ({ credential }) => {
          setBusy(true);
          setMsg(null);
          const { error } = await supabase().auth.signInWithIdToken({ provider: "google", token: credential, nonce: raw });
          setBusy(false);
          if (error) return setMsg(error.message);
          router.replace("/projects");
        },
      });
      box.replaceChildren();
      gid.renderButton(box, { theme: "outline", size: "large", text: "continue_with", shape: "rectangular", width: Math.min(box.clientWidth || 320, 400), logo_alignment: "center" });
    })().catch(() => setMsg("Google sign-in could not load. Use email, or try again."));
    return () => {
      cancelled = true;
    };
  }, [google, mode, router]);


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
        body: JSON.stringify({ email, password, name, code }),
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
        <h2 className="text-xl font-bold tracking-tight text-neutral-900">Reset your password</h2>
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
      <h2 className="text-xl font-bold tracking-tight text-neutral-900">{mode === "signin" ? "Sign in" : "Create account"}</h2>
      {google && (
        <>
          <div ref={googleBox} className="flex min-h-11 w-full justify-center" aria-label="Continue with Google" />
          <div className="flex items-center gap-3 text-xs text-neutral-400"><span className="h-px flex-1 bg-neutral-200" />or with email<span className="h-px flex-1 bg-neutral-200" /></div>
        </>
      )}
      {mode === "signup" && (
        <input className="input" placeholder="Your name (shown to your team)" value={name}
          onChange={(e) => setName(e.target.value)} required minLength={2} />
      )}
      {mode === "signup" && (
        <input className="input font-mono" placeholder="Team invite code" value={code} autoComplete="off"
          onChange={(e) => setCode(e.target.value)} required />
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
        {mode === "signin" ? "New on the team? Sign up with the invite code" : "Already have an account? Sign in"}
      </button>
    </form>
  );
}
