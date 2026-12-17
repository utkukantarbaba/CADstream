import postgres from "postgres";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Small, idempotent schema updates the app applies by itself, so nobody has to paste SQL into
 * Supabase. Uses the Postgres URL that the Supabase→Vercel integration adds to the environment.
 */
const MIGRATIONS = [
  "alter table public.teams add column if not exists logo_url text",
];

function dbUrl() {
  return process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || process.env.DATABASE_URL || null;
}

export async function hasLogoColumn() {
  const { error } = await supabaseAdmin().from("teams").select("logo_url").limit(1);
  return !error;
}

let running: Promise<boolean> | null = null;

/** Runs the migrations once per server instance; returns false when no database URL is available */
export function ensureSchema(): Promise<boolean> {
  running ??= (async () => {
    const url = dbUrl();
    if (!url) return false;
    const sql = postgres(url, { ssl: "require", max: 1, prepare: false, idle_timeout: 5 });
    try {
      for (const m of MIGRATIONS) await sql.unsafe(m);
      // Let the Supabase REST API see new columns right away
      await sql.unsafe("notify pgrst, 'reload schema'");
      return true;
    } finally {
      await sql.end({ timeout: 5 });
    }
  })().catch((e) => {
    running = null;
    throw e;
  });
  return running;
}

/** Waits until the REST API sees the logo column (schema reload takes a moment) */
export async function waitForLogoColumn(tries = 10) {
  for (let i = 0; i < tries; i++) {
    if (await hasLogoColumn()) return true;
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}
