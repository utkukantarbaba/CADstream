import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function serviceKey() {
  const k = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  if (!k) throw new Error("SUPABASE_SERVICE_ROLE_KEY tanımlı değil");
  return k;
}

let admin: SupabaseClient | null = null;

/** Sadece sunucuda: RLS'yi atlayan service role istemcisi. */
export function supabaseAdmin(): SupabaseClient {
  if (typeof window !== "undefined") throw new Error("supabaseAdmin sadece sunucuda kullanılır");
  if (!admin) {
    admin = createClient(
      (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL)!,
      serviceKey(),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
  }
  return admin;
}
