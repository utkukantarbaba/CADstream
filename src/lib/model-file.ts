import { gunzipSync, gzipSync, unzipSync } from "fflate";
import { gltfStats, mergeGltfs } from "@/lib/gltf-merge";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Gltf = Record<string, any>;

export type ModelFile = {
  /** gzip ile sıkıştırılmış GLB */
  bytes: Uint8Array;
  ext: "glb.gz";
  mime: string;
  /** Teşhis bilgisi: gelen paketin içeriği ve boyutlar */
  meta: Record<string, unknown>;
};

const MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

const isGlb = (b: Uint8Array) => b[0] === 0x67 && b[1] === 0x6c && b[2] === 0x54 && b[3] === 0x46; // "glTF"
const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b; // "PK"
const isGzip = (b: Uint8Array) => b[0] === 0x1f && b[1] === 0x8b;
const isJson = (b: Uint8Array) => new TextDecoder().decode(b.slice(0, 64)).trimStart().startsWith("{");

type Doc = { gltf: Gltf; buffers: Uint8Array[] };

function decodeDataUri(uri: string): Uint8Array {
  const comma = uri.indexOf(",");
  return new Uint8Array(Buffer.from(uri.slice(comma + 1), "base64"));
}

/** glTF'nin buffer'larını ikili olarak çözer; dokular data URI olarak gömülür. */
function resolveDoc(gltf: Gltf, files: Record<string, Uint8Array>, dir: string): Doc {
  const lookup = (uri: string) => {
    const name = decodeURIComponent(uri);
    const hit =
      files[dir + name] ?? files[name] ?? Object.entries(files).find(([k]) => k.endsWith("/" + name))?.[1];
    if (!hit) throw new Error(`Paket içinde ${uri} bulunamadı`);
    return hit;
  };
  const buffers = (gltf.buffers ?? []).map((b: { uri?: string }) =>
    !b.uri ? new Uint8Array(0) : b.uri.startsWith("data:") ? decodeDataUri(b.uri) : lookup(b.uri),
  );
  for (const img of gltf.images ?? []) {
    if (!img.uri || img.uri.startsWith("data:")) continue;
    const ext = img.uri.split(".").pop()?.toLowerCase() ?? "png";
    img.uri = `data:${MIME[ext] ?? "image/png"};base64,${Buffer.from(lookup(img.uri)).toString("base64")}`;
  }
  return { gltf, buffers };
}

/** GLB'yi JSON + tek ikili buffer'a ayırır. */
function parseGlb(b: Uint8Array): Doc {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let offset = 12;
  let gltf: Gltf | null = null;
  let bin: Uint8Array = new Uint8Array(0);
  while (offset < b.length) {
    const len = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    const chunk = b.subarray(offset + 8, offset + 8 + len);
    if (type === 0x4e4f534a) gltf = JSON.parse(new TextDecoder().decode(chunk));
    if (type === 0x004e4942) bin = chunk;
    offset += 8 + len;
  }
  if (!gltf) throw new Error("GLB içinde JSON yok");
  const buffers = (gltf.buffers ?? []).map((buf: { uri?: string }, i: number) =>
    i === 0 && !buf.uri ? bin : decodeDataUri(buf.uri ?? "data:,"),
  );
  return { gltf, buffers };
}

const pad4 = (n: number) => (n + 3) & ~3;

/** Tüm buffer'ları tek BIN parçasında toplayıp GLB üretir. */
export function toGlb(gltf: Gltf, buffers: Uint8Array[]): Uint8Array {
  const starts: number[] = [];
  let total = 0;
  for (const b of buffers) {
    starts.push(total);
    total = pad4(total + b.length);
  }
  const bin = new Uint8Array(total);
  buffers.forEach((b, i) => bin.set(b, starts[i]));
  const json: Gltf = {
    ...gltf,
    buffers: [{ byteLength: total }],
    bufferViews: (gltf.bufferViews ?? []).map((v: any) => ({
      ...v,
      buffer: 0,
      byteOffset: (v.byteOffset ?? 0) + starts[v.buffer],
    })),
  };
  let jsonBytes = new TextEncoder().encode(JSON.stringify(json));
  const jsonLen = pad4(jsonBytes.length);
  if (jsonLen !== jsonBytes.length) {
    const padded = new Uint8Array(jsonLen).fill(0x20);
    padded.set(jsonBytes);
    jsonBytes = padded;
  }
  const length = 12 + 8 + jsonLen + 8 + total;
  const out = new Uint8Array(length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); // glTF
  dv.setUint32(4, 2, true);
  dv.setUint32(8, length, true);
  dv.setUint32(12, jsonLen, true);
  dv.setUint32(16, 0x4e4f534a, true); // JSON
  out.set(jsonBytes, 20);
  dv.setUint32(20 + jsonLen, total, true);
  dv.setUint32(24 + jsonLen, 0x004e4942, true); // BIN
  out.set(bin, 28 + jsonLen);
  return out;
}

/** Birden çok belgeyi birleştirir; buffer sırası mergeGltfs'in buffer sırasıyla aynıdır. */
function mergeDocs(docs: Doc[]) {
  return { gltf: mergeGltfs(docs.map((d) => d.gltf)), buffers: docs.flatMap((d) => d.buffers) };
}

/**
 * Onshape'in döndürdüğü dışa aktarım dosyasını (GLB, glTF, gzip ya da glTF'ler içeren ZIP)
 * tarayıcıda açılabilen tek bir sıkıştırılmış GLB'ye çevirir.
 */
export function normalizeModelFile(input: Uint8Array): ModelFile {
  let bytes = input;
  const meta: Record<string, unknown> = { inputBytes: input.length };
  if (isGzip(bytes)) bytes = gunzipSync(bytes);

  let docs: Doc[];
  if (isGlb(bytes)) docs = [parseGlb(bytes)];
  else if (isJson(bytes)) docs = [resolveDoc(JSON.parse(new TextDecoder().decode(bytes)), {}, "")];
  else if (isZip(bytes)) {
    const files = unzipSync(bytes);
    const names = Object.keys(files).filter((n) => !n.startsWith("__MACOSX"));
    meta.zipFiles = names.length;
    meta.zip = names.slice(0, 40).map((n) => ({ name: n, size: files[n].length }));
    const gltfNames = names.filter((n) => n.toLowerCase().endsWith(".gltf"));
    const glbNames = names.filter((n) => n.toLowerCase().endsWith(".glb"));
    docs = [
      ...gltfNames.map((n) => {
        const dir = n.includes("/") ? n.slice(0, n.lastIndexOf("/") + 1) : "";
        return resolveDoc(JSON.parse(new TextDecoder().decode(files[n])), files, dir);
      }),
      ...glbNames.map((n) => parseGlb(files[n])),
    ];
    if (docs.length === 0) throw new Error(`ZIP içinde glTF yok (${names.slice(0, 5).join(", ")})`);
  } else {
    const head = Array.from(bytes.slice(0, 8))
      .map((x) => x.toString(16).padStart(2, "0"))
      .join(" ");
    const text = new TextDecoder().decode(bytes.slice(0, 120)).replace(/[^\x20-\x7e]/g, ".");
    throw new Error(`Beklenmeyen dosya biçimi (ilk baytlar: ${head} | ${text})`);
  }

  const merged = mergeDocs(docs);
  const glb = toGlb(merged.gltf, merged.buffers);
  const gz = gzipSync(glb, { level: 6 });
  Object.assign(meta, { docs: docs.length, stats: gltfStats(merged.gltf), glbBytes: glb.length, gzBytes: gz.length });
  return { bytes: gz, ext: "glb.gz", mime: "application/gzip", meta };
}
