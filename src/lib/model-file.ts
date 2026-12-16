import { gunzipSync, unzipSync } from "fflate";

export type ModelFile = { bytes: Uint8Array; ext: "glb" | "gltf"; mime: string };

const MIME: Record<string, string> = {
  bin: "application/octet-stream",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

function isGlb(b: Uint8Array) {
  return b[0] === 0x67 && b[1] === 0x6c && b[2] === 0x54 && b[3] === 0x46; // "glTF"
}
function isZip(b: Uint8Array) {
  return b[0] === 0x50 && b[1] === 0x4b; // "PK"
}
function isGzip(b: Uint8Array) {
  return b[0] === 0x1f && b[1] === 0x8b;
}
function isJson(b: Uint8Array) {
  return new TextDecoder().decode(b.slice(0, 64)).trimStart().startsWith("{");
}

function toBase64(b: Uint8Array) {
  return Buffer.from(b).toString("base64");
}

/** .gltf içindeki göreli dosya adreslerini (bin, doku) ZIP'teki dosyalardan data URI'ye çevirir. */
function embedResources(gltfText: string, files: Record<string, Uint8Array>, dir: string) {
  const gltf = JSON.parse(gltfText) as {
    buffers?: { uri?: string }[];
    images?: { uri?: string; mimeType?: string }[];
  };
  const lookup = (uri: string) => {
    const name = decodeURIComponent(uri);
    return files[dir + name] ?? files[name] ?? Object.entries(files).find(([k]) => k.endsWith("/" + name))?.[1];
  };
  for (const list of [gltf.buffers ?? [], gltf.images ?? []]) {
    for (const item of list) {
      if (!item.uri || item.uri.startsWith("data:")) continue;
      const data = lookup(item.uri);
      if (!data) throw new Error(`ZIP içinde ${item.uri} bulunamadı`);
      const ext = item.uri.split(".").pop()?.toLowerCase() ?? "bin";
      item.uri = `data:${MIME[ext] ?? "application/octet-stream"};base64,${toBase64(data)}`;
    }
  }
  return new TextEncoder().encode(JSON.stringify(gltf));
}

/**
 * Onshape'in döndürdüğü dışa aktarım dosyasını tarayıcıda açılabilen tek dosyaya çevirir.
 * GLB, tek parça glTF, gzip ya da (gltf + bin içeren) ZIP olabilir.
 */
export function normalizeModelFile(input: Uint8Array): ModelFile {
  let bytes = input;
  if (isGzip(bytes)) bytes = gunzipSync(bytes);
  if (isGlb(bytes)) return { bytes, ext: "glb", mime: "model/gltf-binary" };
  if (isJson(bytes)) return { bytes, ext: "gltf", mime: "model/gltf+json" };
  if (isZip(bytes)) {
    const files = unzipSync(bytes);
    const names = Object.keys(files).filter((n) => !n.startsWith("__MACOSX"));
    const glb = names.find((n) => n.toLowerCase().endsWith(".glb"));
    if (glb) return { bytes: files[glb], ext: "glb", mime: "model/gltf-binary" };
    const gltf = names.find((n) => n.toLowerCase().endsWith(".gltf"));
    if (gltf) {
      const dir = gltf.includes("/") ? gltf.slice(0, gltf.lastIndexOf("/") + 1) : "";
      const text = new TextDecoder().decode(files[gltf]);
      return { bytes: embedResources(text, files, dir), ext: "gltf", mime: "model/gltf+json" };
    }
    throw new Error(`ZIP içinde glTF yok (${names.slice(0, 5).join(", ")})`);
  }
  const head = Array.from(bytes.slice(0, 8))
    .map((x) => x.toString(16).padStart(2, "0"))
    .join(" ");
  const text = new TextDecoder().decode(bytes.slice(0, 120)).replace(/[^\x20-\x7e]/g, ".");
  throw new Error(`Beklenmeyen dosya biçimi (ilk baytlar: ${head} | ${text})`);
}
