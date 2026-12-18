"use client";

const KEY = "cadstream-setup-v12";
let pending: Promise<void> | null = null;

/**
 * Applies pending database updates (idempotent) once per browser session.
 * Resolves when they are done, or right away when this session already did it; never throws.
 */
export function ensureSchema(): Promise<void> {
  if (typeof window === "undefined" || sessionStorage.getItem(KEY)) return Promise.resolve();
  pending ??= fetch("/api/setup")
    .then((r) => r.json())
    .then((r: { ok?: boolean }) => { if (r.ok) sessionStorage.setItem(KEY, "1"); })
    .catch(() => {});
  return pending;
}
