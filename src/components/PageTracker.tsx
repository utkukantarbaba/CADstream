"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { supabase } from "@/lib/supabase/browser";

const KEY = "cadstream-visitor";

/** Sends one anonymous page view per page change (see /privacy) */
export function PageTracker() {
  const path = usePathname();
  useEffect(() => {
    if (!path || path.startsWith("/admin")) return;
    let visitor = localStorage.getItem(KEY);
    if (!visitor) {
      visitor = crypto.randomUUID();
      localStorage.setItem(KEY, visitor);
    }
    const v = visitor;
    (async () => {
      const { data } = await supabase().auth.getSession();
      const token = data.session?.access_token;
      await fetch("/api/track", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ path, visitor: v, referrer: document.referrer || undefined }),
      });
    })().catch(() => {});
  }, [path]);
  return null;
}

/** Counts minutes the signed-in user is actively using the site (tab visible and some input in the last 2 minutes) */
export function ActiveTime() {
  useEffect(() => {
    let last = Date.now();
    const mark = () => { last = Date.now(); };
    const events = ["pointerdown", "keydown", "wheel", "pointermove"] as const;
    for (const e of events) window.addEventListener(e, mark, { passive: true });
    const id = setInterval(async () => {
      if (document.visibilityState !== "visible" || Date.now() - last > 120_000) return;
      const sb = supabase();
      const { data } = await sb.auth.getSession();
      if (data.session) await sb.rpc("add_active_time", { p_seconds: 60 });
    }, 60_000);
    return () => {
      clearInterval(id);
      for (const e of events) window.removeEventListener(e, mark);
    };
  }, []);
  return null;
}
