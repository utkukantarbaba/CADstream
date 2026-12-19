import { decrypt, encrypt } from "@/lib/crypto";
import { ensureSchema } from "@/lib/migrate";
import type { OnshapeKeys } from "@/lib/onshape/client";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Onshape API keys saved on a user's CadOn account. Onshape shows the secret key only once,
 * so the user enters it here one time and reuses it for every project they connect.
 * The secret is encrypted on the server and is never sent back to the browser.
 */

export type SavedKeyInfo = { saved: boolean; hint: string | null; updatedAt: string | null };

/** Last 4 characters of the access key, so the user can tell which key is saved */
export function keyHint(accessKey: string) {
  const k = accessKey.trim();
  return k.length > 4 ? `…${k.slice(-4)}` : null;
}

export async function savedKeyInfo(userId: string): Promise<SavedKeyInfo> {
  await ensureSchema().catch(() => false);
  const { data } = await supabaseAdmin()
    .from("user_onshape_keys")
    .select("access_key_hint, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  return { saved: !!data, hint: data?.access_key_hint ?? null, updatedAt: data?.updated_at ?? null };
}

export async function loadUserKeys(userId: string): Promise<OnshapeKeys | null> {
  await ensureSchema().catch(() => false);
  const { data } = await supabaseAdmin()
    .from("user_onshape_keys")
    .select("access_key_enc, secret_key_enc")
    .eq("user_id", userId)
    .maybeSingle();
  if (!data) return null;
  return { accessKey: decrypt(data.access_key_enc), secretKey: decrypt(data.secret_key_enc) };
}

export async function saveUserKeys(userId: string, keys: OnshapeKeys) {
  await ensureSchema().catch(() => false);
  const { error } = await supabaseAdmin().from("user_onshape_keys").upsert({
    user_id: userId,
    access_key_enc: encrypt(keys.accessKey),
    secret_key_enc: encrypt(keys.secretKey),
    access_key_hint: keyHint(keys.accessKey),
    updated_at: new Date().toISOString(),
  });
  if (error) throw error;
}

export async function deleteUserKeys(userId: string) {
  await ensureSchema().catch(() => false);
  const { error } = await supabaseAdmin().from("user_onshape_keys").delete().eq("user_id", userId);
  if (error) throw error;
}
