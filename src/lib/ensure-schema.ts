"use client";

const KEY = "cadstream-setup-v19";
/** The page goes on without an answer after this long; the update itself keeps running on the server */
const MAX_WAIT_MS = 3000;
let pending: Promise<void> | null = null;

/**
 * Applies pending database updates (idempotent) once per browser session.
 * Resolves when they are done, right away when this session already did it, or after a short wait
 * when the server does not answer; never throws.
 */
export function ensureSchema(): Promise<void> {
  if (typeof window === "undefined" || sessionStorage.getItem(KEY)) return Promise.resolve();
  pending ??= Promise.race([
    fetch("/api/setup")
      .then((r) => r.json())
      .then((r: { ok?: boolean }) => { if (r.ok) sessionStorage.setItem(KEY, "1"); })
      .catch(() => {}),
    new Promise<void>((done) => setTimeout(done, MAX_WAIT_MS)),
  ]);
  return pending;
}
