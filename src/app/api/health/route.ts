import { connection } from "next/server";

/** Which settings the server can see (names only, never values), to diagnose a broken deploy */
export async function GET() {
  await connection();
  const has = (...names: string[]) => names.some((n) => !!process.env[n]);
  return Response.json({
    supabaseUrl: has("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL"),
    supabasePublicKey: has("NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEY"),
    supabaseServiceKey: has("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEY"),
    postgres: has("POSTGRES_URL", "POSTGRES_URL_NON_POOLING"),
    builtWithKey: !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    // Model files go to Cloudflare R2 when all four are set
    r2: ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"].every((n) => !!process.env[n]),
  }, { headers: { "Cache-Control": "no-store" } });
}
