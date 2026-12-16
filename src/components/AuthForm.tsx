"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabase/browser";

export function AuthForm({ initialMode = "signin" }: { initialMode?: "signin" | "signup" }) {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">(initialMode);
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
    const { data, error } =
      mode === "signin"
        ? await sb.auth.signInWithPassword({ email, password })
        : await sb.auth.signUp({
            email,
            password,
            options: { data: { display_name: name.trim() } },
          });
    setBusy(false);
    if (error) return setMsg(error.message);
    if (mode === "signup" && !data.session) {
      return setMsg("Almost done. Confirm your account with the link we emailed you, then sign in.");
    }
    router.replace("/projects");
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
