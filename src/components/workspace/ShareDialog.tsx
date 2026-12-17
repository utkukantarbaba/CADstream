"use client";
import { useState } from "react";
import { apiFetch } from "@/lib/supabase/browser";

/** Owner turns the public read-only link on or off */
export function ShareDialog({ teamId, token, onClose, onChange }: {
  teamId: string; token: string | null; onClose: () => void; onChange: (token: string | null) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const url = token ? `${window.location.origin}/view/${token}` : null;

  async function set(enable: boolean) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await apiFetch(`/api/teams/${teamId}/share`, { method: enable ? "POST" : "DELETE" });
      onChange(r.token ?? null);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={onClose}>
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-start justify-between">
          <h2 className="text-lg font-semibold">Read-only link</h2>
          <button className="text-neutral-400 hover:text-neutral-800" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <p className="mt-1 text-sm text-neutral-600">
          Anyone with the link can look at the latest robot and read the open notes, without an account. They cannot write,
          see members or press Update. Good for mentors, sponsors and judges.
        </p>
        {url ? (
          <>
            <div className="mt-4 flex gap-2">
              <input className="input flex-1 font-mono text-xs" readOnly value={url} onFocus={(e) => e.target.select()} />
              <button className="btn-primary py-1.5" onClick={() => { void navigator.clipboard.writeText(url); setMsg("Link copied."); }}>Copy</button>
            </div>
            <div className="mt-4 flex items-center justify-between text-sm">
              <a href={url} target="_blank" rel="noreferrer" className="font-medium text-[var(--accent-ink)] hover:underline">Open it ↗</a>
              <button className="text-red-600 hover:underline disabled:opacity-50" disabled={busy} onClick={() => set(false)}>Turn off link</button>
            </div>
          </>
        ) : (
          <button className="btn-primary mt-4 w-full justify-center" disabled={busy} onClick={() => set(true)}>
            {busy ? "Creating…" : "Create read-only link"}
          </button>
        )}
        {msg && <p className="mt-3 text-xs text-neutral-500">{msg}</p>}
      </div>
    </div>
  );
}
