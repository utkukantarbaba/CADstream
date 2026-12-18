"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "cadstream-cookie-notice-v1";

/**
 * First-visit notice. CadOn only stores what is needed to keep people signed in
 * (no analytics or advertising), so this informs and records the choice instead of
 * offering optional categories that don't exist.
 */
export function CookieNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (!localStorage.getItem(KEY)) setShow(true);
    } catch {
      /* storage blocked: nothing to remember, nothing to show */
    }
  }, []);
  if (!show) return null;

  function accept() {
    try {
      localStorage.setItem(KEY, new Date().toISOString());
    } catch {}
    setShow(false);
  }

  return (
    <div role="dialog" aria-live="polite" aria-label="Cookie notice"
      className="fixed inset-x-3 bottom-3 z-[60] sm:inset-x-auto sm:bottom-4 sm:left-4 sm:max-w-md">
      <div className="flex items-center gap-3 rounded-xl border border-white/15 bg-neutral-900/95 py-2 pl-3.5 pr-2 text-xs text-neutral-300 shadow-xl shadow-black/30 backdrop-blur">
        <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--accent)]" aria-hidden />
        <p className="min-w-0 flex-1 leading-snug">
          CadOn uses browser storage to keep you signed in, remember settings and count visits (no IP addresses). No ads or third-party tracking.{" "}
          <Link href="/privacy" className="whitespace-nowrap font-medium text-neutral-200 underline underline-offset-2 hover:text-white">Privacy</Link>
        </p>
        <button onClick={accept} className="btn-primary shrink-0 px-3 py-1 text-xs">OK</button>
      </div>
    </div>
  );
}
