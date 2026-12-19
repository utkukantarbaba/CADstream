"use client";
import { EXPORT_COST, MANUAL_PER_DAY, usageOf, YEARLY_BUDGET } from "@/lib/quota-core";
import { useEffect, useState } from "react";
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
  // Keys saved on the user's account (Onshape shows the secret only once, so we reuse it across projects)
  const [saved, setSaved] = useState<{ saved: boolean; hint: string | null } | null>(null);
  // keep = this project's current keys, saved = account keys, new = type new keys
  const [mode, setMode] = useState<"keep" | "saved" | "new">(link ? "keep" : "new");
  const [saveToAccount, setSaveToAccount] = useState(true);

  useEffect(() => {
    let live = true;
    apiFetch("/api/me/onshape-keys")
      .then((r: { saved: boolean; hint: string | null }) => {
        if (!live) return;
        setSaved(r);
        if (r.saved && !link) setMode("saved");
      })
      .catch(() => live && setSaved({ saved: false, hint: null }));
    return () => {
      live = false;
    };
  }, [link]);

  async function forgetSaved() {
    if (!window.confirm("Remove the Onshape keys saved on your account? Projects that are already connected keep working.")) return;
    try {
      await apiFetch("/api/me/onshape-keys", { method: "DELETE" });
      setSaved({ saved: false, hint: null });
      if (mode === "saved") setMode(link ? "keep" : "new");
    } catch (err) {
      setMsg((err as Error).message);
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await apiFetch(`/api/teams/${team.id}/onshape`, {
        method: "POST",
        body: JSON.stringify(
          mode === "new"
            ? { url, accessKey, secretKey, saveToAccount }
            : { url, useSavedKeys: mode === "saved" },
        ),
      });
      setMsg(r.webhookWarning ?? `Connected: ${r.documentName}. The first snapshot will arrive in a few minutes.`);
      setAccessKey("");
      setSecretKey("");
      if (mode === "new" && saveToAccount) {
        setSaved({ saved: true, hint: accessKey.trim().length > 4 ? `…${accessKey.trim().slice(-4)}` : null });
      }
      if (link || mode === "new") setMode(link ? "keep" : "saved");
    } catch (err) {
      setMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    if (!window.confirm("Remove the Onshape connection? Old snapshots and notes are kept.")) return;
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/40 p-4 backdrop-blur-sm" onClick={onClose}>
      <form onSubmit={save} onClick={(e) => e.stopPropagation()} className="card w-full max-w-lg space-y-3 p-6">
        <h2 className="text-lg font-semibold">Onshape connection</h2>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-neutral-500">
          <li>In Onshape, open your robot&apos;s <b>assembly</b> tab and copy the link from the address bar.</li>
          <li>
            Open the{" "}
            <a className="font-medium text-[var(--accent-ink)] underline" href="https://dev-portal.onshape.com/keys" target="_blank" rel="noreferrer">
              Onshape Developer Portal → API keys
            </a>{" "}
            (sign in with your Onshape account), press <b>Create new API key</b> and tick read and write access to your
            documents. CadOn uses write only to start 3D exports and set up change alerts in Onshape. It never edits
            your parts. Copy both keys right away: the secret key is shown only once.
          </li>
          <li>
            Paste the link and both keys below and press <b>Save and connect</b>. The first 3D export takes about a minute.
            One key pair works for all your documents: save it to your account once and reuse it for every project.
          </li>
        </ol>
        <input className="input" placeholder="https://cad.onshape.com/documents/…/w/…/e/…" value={url}
          onChange={(e) => setUrl(e.target.value)} required />
        {(link || saved?.saved) && (
          <div className="space-y-1.5 text-sm">
            {link && (
              <label className="flex items-center gap-2">
                <input type="radio" name="keys" checked={mode === "keep"} onChange={() => setMode("keep")} />
                Keep this project&apos;s current keys
              </label>
            )}
            {saved?.saved && (
              <label className="flex items-center gap-2">
                <input type="radio" name="keys" checked={mode === "saved"} onChange={() => setMode("saved")} />
                <span>
                  Use the keys saved on my account{saved.hint && <span className="font-mono text-neutral-500"> ({saved.hint})</span>}
                </span>
                <button type="button" className="ml-auto text-xs text-neutral-400 underline hover:text-red-600" onClick={forgetSaved}>
                  Forget
                </button>
              </label>
            )}
            <label className="flex items-center gap-2">
              <input type="radio" name="keys" checked={mode === "new"} onChange={() => setMode("new")} />
              Enter new keys
            </label>
          </div>
        )}
        {mode === "new" && (
          <>
            <input className="input font-mono" placeholder="Access key"
              value={accessKey} onChange={(e) => setAccessKey(e.target.value)} required autoComplete="off" />
            <input className="input font-mono" type="password" placeholder="Secret key"
              value={secretKey} onChange={(e) => setSecretKey(e.target.value)} required autoComplete="off" />
            <label className="flex items-center gap-2 text-sm text-neutral-600">
              <input type="checkbox" checked={saveToAccount} onChange={(e) => setSaveToAccount(e.target.checked)} />
              Save these keys to my account so I can connect other projects without the secret key
            </label>
          </>
        )}
        <p className="text-xs text-neutral-400">
          Keys are stored encrypted on the server and are never shown to members. A free Onshape account gets
          2,500 API calls per year. CadOn plans to use at most {YEARLY_BUDGET} of them per project and spreads them
          over the year: one model update costs about {EXPORT_COST} calls, auto-updates run at most once a day and pause
          if the project is ahead of pace, and Update now is limited to {MANUAL_PER_DAY} a day. Uploading a .glb file by
          hand uses no calls. Use your own team&apos;s keys: every Onshape account has its own quota, and all projects
          using the same keys share it.
          {link && ` Used this year: ${usageOf(link).used} of ${YEARLY_BUDGET}.`}
        </p>
        {msg && <p className="text-sm text-amber-600">{msg}</p>}
        <div className="flex gap-2">
          <button className="btn-solid" disabled={busy}>{busy ? "Saving…" : "Save and connect"}</button>
          {link && <button type="button" className="btn text-red-600" onClick={disconnect} disabled={busy}>Disconnect</button>}
          <button type="button" className="btn ml-auto" onClick={onClose}>Close</button>
        </div>
      </form>
    </div>
  );
}
