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
      return setMsg("Kayıt tamam. E-postana gelen bağlantıyla hesabını doğrula, sonra giriş yap.");
    }
    router.replace("/");
  }

  return (
    <form onSubmit={submit} className="card w-full max-w-sm space-y-3 p-6">
      <h2 className="text-xl font-bold tracking-tight">{mode === "signin" ? "Giriş yap" : "Hesap oluştur"}</h2>
      {mode === "signup" && (
        <input className="input" placeholder="Adın (takımda görünecek)" value={name}
          onChange={(e) => setName(e.target.value)} required minLength={2} />
      )}
      <input className="input" type="email" placeholder="E-posta" value={email}
        onChange={(e) => setEmail(e.target.value)} required />
      <input className="input" type="password" placeholder="Şifre (en az 6 karakter)" value={password}
        onChange={(e) => setPassword(e.target.value)} required minLength={6} />
      <button className="btn-primary w-full" disabled={busy}>
        {busy ? "Bekle…" : mode === "signin" ? "Giriş yap" : "Kayıt ol"}
      </button>
      {msg && <p className="text-sm text-amber-600">{msg}</p>}
      <button type="button" className="text-sm text-slate-500 underline"
        onClick={() => setMode(mode === "signin" ? "signup" : "signin")}>
        {mode === "signin" ? "Hesabın yok mu? Kayıt ol" : "Zaten hesabın var mı? Giriş yap"}
      </button>
    </form>
  );
}
