import { createHmac, randomBytes } from "node:crypto";

export const ONSHAPE_BASE = process.env.ONSHAPE_BASE_URL ?? "https://cad.onshape.com";
const API_VERSION = process.env.ONSHAPE_API_VERSION ?? "v10";

export type OnshapeKeys = { accessKey: string; secretKey: string };

export class OnshapeError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/** Onshape HMAC-SHA256 istek imzası (API anahtarları için önerilen yöntem). */
export function signHeaders(
  keys: OnshapeKeys,
  method: string,
  url: URL,
  contentType: string,
  date = new Date().toUTCString(),
  nonce = randomBytes(16).toString("hex"),
): Record<string, string> {
  const query = url.search.startsWith("?") ? url.search.slice(1) : url.search;
  const str = (
    [method, nonce, date, contentType, url.pathname, query].join("\n") + "\n"
  ).toLowerCase();
  const signature = createHmac("sha256", keys.secretKey).update(str, "utf8").digest("base64");
  return {
    Date: date,
    "On-Nonce": nonce,
    Authorization: `On ${keys.accessKey}:HmacSHA256:${signature}`,
    "Content-Type": contentType,
  };
}

/**
 * Onshape API çağrısı. Her başarılı çağrı yıllık kotadan düşer, bu yüzden
 * `onCall` ile sayılır. Yönlendirmelerde (307) yeni adres yeniden imzalanır.
 */
export async function onshapeFetch(
  keys: OnshapeKeys,
  method: "GET" | "POST" | "DELETE",
  path: string,
  opts: { body?: unknown; accept?: string; onCall?: () => void } = {},
): Promise<Response> {
  const contentType = "application/json";
  let url = new URL(
    path.startsWith("http") ? path : `${ONSHAPE_BASE}/api/${API_VERSION}${path}`,
  );
  for (let hop = 0; hop < 3; hop++) {
    const res = await fetch(url, {
      method,
      headers: {
        ...signHeaders(keys, method, url, contentType),
        Accept: opts.accept ?? "application/json;charset=UTF-8; qs=0.09",
      },
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      redirect: "manual",
      cache: "no-store",
      signal: AbortSignal.timeout(100_000),
    });
    if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
      url = new URL(res.headers.get("location")!, url);
      continue;
    }
    if (res.ok) opts.onCall?.();
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new OnshapeError(
        `Onshape ${method} ${url.pathname} -> ${res.status}: ${text.slice(0, 300)}`,
        res.status,
      );
    }
    return res;
  }
  throw new OnshapeError("Çok fazla yönlendirme", 508);
}

export async function onshapeJson<T>(
  keys: OnshapeKeys,
  method: "GET" | "POST" | "DELETE",
  path: string,
  opts: { body?: unknown; onCall?: () => void } = {},
): Promise<T> {
  const res = await onshapeFetch(keys, method, path, opts);
  return (await res.json()) as T;
}
