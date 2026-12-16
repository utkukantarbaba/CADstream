"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/supabase/browser";
import type { OnshapeLink, Team } from "@/lib/types";

export function OnshapeSettings({
  team, link, onClose,
}: { team: Team; link: OnshapeLink | null; onClose: () => void }) {
  const [url, setUrl] = useState(link?.document_url ?? "");
  const [accessKey, setAccessKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await apiFetch(`/api/teams/${team.id}/onshape`, {
        method: "POST",
        body: JSON.stringify({ url, accessKey: accessKey || undefined, secretKey: secretKey || undefined }),
      });
      setMsg(r.webhookWarning ?? `Bağlandı: ${r.documentName}. İlk görüntü birkaç dakika içinde gelecek.`);
      setAccessKey("");
      setSecretKey("");
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!window.confirm("Onshape bağlantısı kaldırılsın mı? Eski görüntüler ve notlar kalır.")) return;
    setBusy(true);
    try {
      await apiFetch(`/api/teams/${team.id}/onshape`, { method: "DELETE" });
      onClose();
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="card w-full max-w-lg space-y-3 p-6">
        <h2 className="text-lg font-semibold">Onshape bağlantısı</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-500">
          <li>Onshape&apos;te robotun <b>assembly</b> sekmesini aç ve adres çubuğundaki bağlantıyı kopyala.</li>
          <li>
            Onshape&apos;te sağ üstten <b>My account → Developer → API keys</b> bölümünde anahtar oluştur
            (Read ve Write izinleri yeterli). Gizli anahtarı bir kez gösterir, hemen kopyala.
          </li>
        </ol>
        <input className="input" placeholder="https://cad.onshape.com/documents/…/w/…/e/…" value={url}
          onChange={(e) => setUrl(e.target.value)} required />
        <input className="input font-mono" placeholder={link ? "Access key (değiştirmeyeceksen boş bırak)" : "Access key"}
          value={accessKey} onChange={(e) => setAccessKey(e.target.value)} required={!link} autoComplete="off" />
        <input className="input font-mono" type="password"
          placeholder={link ? "Secret key (değiştirmeyeceksen boş bırak)" : "Secret key"}
          value={secretKey} onChange={(e) => setSecretKey(e.target.value)} required={!link} autoComplete="off" />
        <p className="text-xs text-slate-400">
          Anahtarlar sunucuda şifrelenerek saklanır, takım üyeleri göremez. Ücretsiz Onshape hesabında yılda
          2.500 API çağrısı hakkı var; site bunu korumak için en fazla {process.env.NEXT_PUBLIC_AUTO_SYNC_MIN_MINUTES ?? 10} dakikada
          bir otomatik günceller.
          {link && ` Şu ana kadar kullanılan: ${link.api_calls_used} çağrı.`}
        </p>
        {msg && <p className="text-sm text-amber-600">{msg}</p>}
        <div className="flex gap-2">
          <button className="btn-primary" disabled={busy}>{busy ? "Kaydediliyor…" : "Kaydet ve bağlan"}</button>
          {link && <button type="button" className="btn text-red-600" onClick={disconnect} disabled={busy}>Bağlantıyı kaldır</button>}
          <button type="button" className="btn ml-auto" onClick={onClose}>Kapat</button>
        </div>
      </form>
    </div>
  );
}
