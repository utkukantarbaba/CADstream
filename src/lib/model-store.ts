import { AwsClient } from "aws4fetch";
import { supabaseAdmin } from "@/lib/supabase/admin";

/**
 * Where robot model files live. With the R2_* settings present, new files go to Cloudflare R2
 * (free downloads, so Supabase's monthly egress is not used up); without them, Supabase Storage as before.
 * A snapshot's storage_path says where its file is: "r2:<key>" for R2, a plain path for Supabase.
 * Old Supabase files keep working after the switch.
 */
const BUCKET = "models"; // Supabase bucket
export const R2_PREFIX = "r2:";

type R2 = { client: AwsClient; base: string };
let r2Cache: R2 | null | undefined;

function r2(): R2 | null {
  if (r2Cache !== undefined) return r2Cache;
  const account = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET;
  r2Cache = account && accessKeyId && secretAccessKey && bucket
    ? { client: new AwsClient({ accessKeyId, secretAccessKey, service: "s3", region: "auto" }), base: `https://${account}.r2.cloudflarestorage.com/${bucket}` }
    : null;
  return r2Cache;
}

/** True when new model files go to R2 */
export function r2Enabled() {
  return r2() !== null;
}

const isR2 = (storagePath: string) => storagePath.startsWith(R2_PREFIX);
const keyOf = (storagePath: string) => storagePath.slice(R2_PREFIX.length);
const urlOf = (r: R2, key: string) => `${r.base}/${key.split("/").map(encodeURIComponent).join("/")}`;

async function presign(r: R2, key: string, method: "GET" | "PUT", seconds: number) {
  const url = new URL(urlOf(r, key));
  url.searchParams.set("X-Amz-Expires", String(Math.min(seconds, 7 * 24 * 3600)));
  const signed = await r.client.sign(new Request(url, { method }), { aws: { signQuery: true } });
  return signed.url;
}

/** Store a model file; returns the storage_path to save on the snapshot */
export async function putModel(path: string, bytes: Uint8Array, contentType: string): Promise<string> {
  const r = r2();
  if (r) {
    // A presigned URL and a plain fetch with the bytes as the body. aws4fetch hands fetch a Request
    // object; Next.js' patched fetch turns that body into a stream, which goes out chunked without
    // Content-Length, and R2 refuses it (411 MissingContentLength).
    const url = await presign(r, path, "PUT", 15 * 60);
    const body = new Uint8Array(bytes.buffer as ArrayBuffer, bytes.byteOffset, bytes.byteLength);
    const res = await fetch(url, {
      method: "PUT",
      body,
      headers: { "Content-Type": contentType, "Content-Length": String(body.byteLength) },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`Storage error: R2 ${res.status} ${await res.text().catch(() => "")}`.trim());
    return R2_PREFIX + path;
  }
  const up = await supabaseAdmin().storage.from(BUCKET).upload(path, bytes, { contentType, upsert: true });
  if (up.error) throw new Error(`Storage error: ${up.error.message}`);
  return path;
}

/** A time-limited download link for a model file */
export async function modelUrl(storagePath: string, seconds = 60 * 60): Promise<string> {
  if (isR2(storagePath)) {
    const r = r2();
    if (!r) throw new Error("This model is on R2, but the R2 settings are missing on the server");
    return presign(r, keyOf(storagePath), "GET", seconds);
  }
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).createSignedUrl(storagePath, seconds);
  if (error || !data) throw new Error(error?.message ?? "Could not get a download link");
  return data.signedUrl;
}

/** Delete model files (both kinds) */
export async function removeModels(storagePaths: string[]) {
  const onR2 = storagePaths.filter(isR2);
  const onSupabase = storagePaths.filter((p) => !isR2(p));
  if (onSupabase.length) {
    const { error } = await supabaseAdmin().storage.from(BUCKET).remove(onSupabase);
    if (error) throw new Error(error.message);
  }
  const r = r2();
  if (onR2.length && r) {
    await Promise.all(onR2.map(async (p) => {
      const res = await r.client.fetch(urlOf(r, keyOf(p)), { method: "DELETE" });
      if (!res.ok && res.status !== 404) throw new Error(`R2 delete ${res.status}`);
    }));
  }
}

/** Where the browser should send a hand-uploaded file: an R2 upload URL, or a Supabase upload token */
export async function uploadTarget(path: string): Promise<{ path: string; url?: string; token?: string }> {
  const r = r2();
  if (r) return { path: R2_PREFIX + path, url: await presign(r, path, "PUT", 15 * 60) };
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "Could not prepare the upload");
  return { path, token: data.token };
}

/** First bytes and total size of a stored file, to check an upload (null if it is not there) */
export async function headOf(storagePath: string, n = 4): Promise<{ head: Uint8Array; size: number } | null> {
  if (isR2(storagePath)) {
    const r = r2();
    if (!r) return null;
    const res = await r.client.fetch(urlOf(r, keyOf(storagePath)), { headers: { Range: `bytes=0-${n - 1}` } });
    if (!res.ok) return null;
    const total = Number(res.headers.get("content-range")?.split("/")[1] ?? res.headers.get("content-length") ?? 0);
    return { head: new Uint8Array(await res.arrayBuffer()).slice(0, n), size: total };
  }
  const { data, error } = await supabaseAdmin().storage.from(BUCKET).download(storagePath);
  if (error || !data) return null;
  return { head: new Uint8Array(await data.slice(0, n).arrayBuffer()), size: data.size };
}
