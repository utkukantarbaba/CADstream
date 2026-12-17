"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

const KEY = "cadstream-cookie-notice-v1";

/**
 * First-visit notice. CADstream only stores what is needed to keep people signed in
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
      className="fixed inset-x-3 bottom-3 z-[60] sm:inset-x-auto sm:bottom-5 sm:left-5 sm:max-w-sm">
      <div className="rounded-2xl border border-white/20 bg-neutral-900/95 p-5 text-sm text-neutral-300 shadow-2xl shadow-black/40 backdrop-blur">
        <div className="flex items-center gap-2 font-semibold text-white">
          <span className="h-2 w-2 rounded-full bg-[var(--accent)]" />
          Cookies and storage
        </div>
        <p className="mt-2 leading-relaxed">
          CADstream uses browser storage to keep you signed in, remember settings like this one and count page
          visits for our own statistics (no IP addresses). No advertising or third-party tracking.
        </p>
        <div className="mt-4 flex items-center gap-3">
          <button onClick={accept} className="btn-primary py-1.5">Accept</button>
          <Link href="/privacy" className="text-sm font-medium text-neutral-300 underline-offset-4 hover:text-white hover:underline">
            Privacy policy
          </Link>
        </div>
      </div>
    </div>
  );
}
