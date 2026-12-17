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
