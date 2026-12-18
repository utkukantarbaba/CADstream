"use client";
import { useRef, useState } from "react";
import { apiFetch } from "@/lib/supabase/browser";
import { initialsOf } from "@/components/ProfileMenu";

/** Project logo, or the project's initials on a dark tile when it has none */
export function TeamLogo({ name, url, size = 40, className = "" }: { name: string; url?: string | null; size?: number; className?: string }) {
  const style = { width: size, height: size, fontSize: Math.max(10, size * 0.36) };
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={url} alt={`${name} logo`} width={size} height={size} style={style}
        className={`shrink-0 rounded-lg bg-white object-contain ${className}`} />
    );
  }
  return (
    <span style={style}
      className={`flex shrink-0 items-center justify-center rounded-lg bg-neutral-800 font-bold text-[var(--accent)] ${className}`}>
      {initialsOf(name) || "?"}
    </span>
  );
}

/** Reads an image file and turns it into a square, at most 256 px, WebP (PNG fallback) data URL */
export async function toSquareDataUrl(file: File, cover = false): Promise<string> {
  const bmp = await createImageBitmap(file);
  const side = Math.min(256, cover ? Math.min(bmp.width, bmp.height) : Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = c.height = side;
  const g = c.getContext("2d")!;
  // cover: fill the square and crop the edges (photos); otherwise fit inside (logos)
  const k = side / (cover ? Math.min(bmp.width, bmp.height) : Math.max(bmp.width, bmp.height));
  const w = bmp.width * k, h = bmp.height * k;
  g.drawImage(bmp, (side - w) / 2, (side - h) / 2, w, h);
  const webp = c.toDataURL("image/webp", 0.9);
  return webp.startsWith("data:image/webp") ? webp : c.toDataURL("image/png");
}

/** Owner-only logo picker: click the logo to upload, with a remove link.
 *  Used for project logos (teamId) and community photos (endpoint). */
export function LogoEditor({ teamId, endpoint, name, url, onChange, size = 48, what = "project logo" }: {
  teamId?: string; endpoint?: string; name: string; url: string | null; onChange: (url: string | null) => void;
  size?: number; what?: string;
}) {
  const api = endpoint ?? `/api/teams/${teamId}/logo`;
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setErr(null);
    if (!file.type.startsWith("image/")) return setErr("Choose an image file");
    if (file.size > 10 * 1024 * 1024) return setErr("Image is larger than 10 MB");
    setBusy(true);
    try {
      const image = await toSquareDataUrl(file);
      const r = await apiFetch(api, { method: "POST", body: JSON.stringify({ image }) });
      onChange(r.logo_url);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setBusy(true);
    try {
      await apiFetch(api, { method: "DELETE" });
      onChange(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="shrink-0">
      <button type="button" onClick={() => input.current?.click()} disabled={busy}
        title={url ? `Change ${what}` : `Add a ${what}`}
        className="group relative block rounded-lg ring-1 ring-white/15">
        <TeamLogo name={name} url={url} size={size} />
        <span className="absolute inset-0 flex items-center justify-center rounded-lg bg-black/60 text-[10px] font-semibold text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
          {busy ? "…" : url ? "Change" : what.includes("photo") ? "+ Photo" : "+ Logo"}
        </span>
      </button>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden
        onChange={(e) => pick(e.target.files?.[0])} />
      {url && !busy && (
        <button type="button" onClick={remove} style={{ width: size }} className="mt-1 block text-center text-[10px] text-neutral-400 hover:text-white">remove</button>
      )}
      {!url && !busy && what.includes("photo") && (
        <button type="button" onClick={() => input.current?.click()} style={{ width: size }} className="mt-1 block text-center text-[10px] text-neutral-400 hover:text-white">add photo</button>
      )}
      {err && <p className="mt-1 max-w-56 text-[11px] text-red-300">{err}</p>}
    </div>
  );
}
