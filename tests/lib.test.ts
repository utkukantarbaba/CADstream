import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "../src/lib/crypto";
import { signHeaders } from "../src/lib/onshape/client";
import { parseOnshapeUrl } from "../src/lib/onshape/url";
import { gunzipSync, gzipSync, zipSync } from "fflate";
import { normalizeModelFile } from "../src/lib/model-file";
import { isAutoSyncDue, type LinkRow } from "../src/lib/sync";

const D = "0123456789abcdef01234567";
const W = "89abcdef0123456789abcdef";
const E = "fedcba9876543210fedcba98";

describe("parseOnshapeUrl", () => {
  it("assembly bağlantısını çözer", () => {
    expect(parseOnshapeUrl(`https://cad.onshape.com/documents/${D}/w/${W}/e/${E}?renderMode=0`)).toEqual({
      documentId: D, workspaceId: W, elementId: E,
    });
  });
  it("versiyon bağlantısını ve çöpü reddeder", () => {
    expect(parseOnshapeUrl(`https://cad.onshape.com/documents/${D}/v/${W}/e/${E}`)).toBeNull();
    expect(parseOnshapeUrl("merhaba")).toBeNull();
  });
});

describe("crypto", () => {
  it("şifreler ve çözer", () => {
    const s = "bir-gizli-anahtar-123";
    const enc = encrypt("abc", s);
    expect(enc).not.toContain("abc");
    expect(decrypt(enc, s)).toBe("abc");
  });
  it("yanlış anahtarla çözmez", () => {
    expect(() => decrypt(encrypt("abc", "anahtar-bir-1234"), "anahtar-iki-1234")).toThrow();
  });
});

describe("signHeaders", () => {
  it("Onshape imza biçimini üretir", () => {
    const h = signHeaders(
      { accessKey: "AK", secretKey: "SK" }, "GET",
      new URL("https://cad.onshape.com/api/v10/documents/x?a=1"), "application/json",
      "Mon, 01 Jan 2026 00:00:00 GMT", "abcdefabcdefabcdef",
    );
    expect(h.Authorization).toMatch(/^On AK:HmacSHA256:[A-Za-z0-9+/]+=*$/);
    expect(h["On-Nonce"]).toBe("abcdefabcdefabcdef");
  });
});

describe("isAutoSyncDue", () => {
  const base: LinkRow = {
    team_id: "t", document_id: D, workspace_id: W, element_id: E,
    has_pending_changes: true, last_change_at: null, last_export_at: null, export_lock_until: null,
  };
  const now = Date.parse("2026-12-16T12:00:00Z");
  it("bekleyen değişiklik ve yeterli süre varsa true", () => {
    expect(isAutoSyncDue({ ...base, last_export_at: "2026-12-15T11:40:00Z" }, now)).toBe(true);
  });
  it("son çekim yeniyse false", () => {
    expect(isAutoSyncDue({ ...base, last_export_at: "2026-12-16T09:00:00Z" }, now)).toBe(false);
  });
  it("kilitliyse veya değişiklik yoksa false", () => {
    expect(isAutoSyncDue({ ...base, export_lock_until: "2026-12-16T12:01:00Z" }, now)).toBe(false);
    expect(isAutoSyncDue({ ...base, has_pending_changes: false }, now)).toBe(false);
  });
});

describe("normalizeModelFile", () => {
  const enc = (t: string) => new TextEncoder().encode(t);
  const triangle = (name: string, x: number) => {
    const pos = new Float32Array([x, 0, 0, x + 1, 0, 0, x, 1, 0]);
    return {
      json: {
        asset: { version: "2.0" },
        scenes: [{ nodes: [0] }],
        nodes: [{ name, mesh: 0 }],
        meshes: [{ primitives: [{ attributes: { POSITION: 0 } }] }],
        accessors: [{ bufferView: 0, componentType: 5126, count: 3, type: "VEC3", min: [x, 0, 0], max: [x + 1, 1, 0] }],
        bufferViews: [{ buffer: 0, byteLength: 36 }],
        buffers: [{ uri: name + ".bin", byteLength: 36 }],
      },
      bin: new Uint8Array(pos.buffer),
    };
  };
  const toGltf = (bytes: Uint8Array) => {
    const glb = gunzipSync(bytes);
    const dv = new DataView(glb.buffer, glb.byteOffset);
    const jsonLen = dv.getUint32(12, true);
    return { glb, json: JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen))) };
  };

  it("ZIP'teki birden çok glTF'yi tek sıkıştırılmış GLB'de birleştirir", async () => {
    const a = triangle("a", 0);
    const b = triangle("b", 5);
    const zip = zipSync({
      "x/a.gltf": enc(JSON.stringify(a.json)), "x/a.bin": a.bin,
      "x/b.gltf": enc(JSON.stringify(b.json)), "x/b.bin": b.bin,
    });
    const r = normalizeModelFile(zip);
    expect(r.ext).toBe("glb.gz");
    expect(r.meta.docs).toBe(2);
    const { glb, json } = toGltf(r.bytes);
    expect(new TextDecoder().decode(glb.subarray(0, 4))).toBe("glTF");
    expect(json.buffers).toEqual([{ byteLength: 72 }]);
    expect(json.bufferViews[1]).toMatchObject({ buffer: 0, byteOffset: 36 });
    expect(json.scenes[0].nodes).toEqual([0, 1]);

    // three.js ile gerçekten açılabildiğini doğrula
    const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
    const ab = glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength);
    const gltf = await new GLTFLoader().parseAsync(ab, "");
    const meshes: string[] = [];
    gltf.scene.traverse((o) => { if ((o as { isMesh?: boolean }).isMesh) meshes.push(o.name); });
    expect(meshes).toHaveLength(2);
  });

  it("gömülü buffer'lı tek glTF'yi de çevirir", () => {
    const a = triangle("a", 0);
    a.json.buffers[0].uri = "data:application/octet-stream;base64," + Buffer.from(a.bin).toString("base64");
    const r = normalizeModelFile(gzipSync(enc(JSON.stringify(a.json))));
    expect(toGltf(r.bytes).json.nodes).toHaveLength(1);
  });

  it("tanımadığı içerikte ilk baytları söyler", () => {
    expect(() => normalizeModelFile(enc("hello world"))).toThrow(/first bytes: 68 65/);
  });
});

describe("mergeGltfs", () => {
  it("dizinleri kaydırıp tüm kök düğümleri tek sahnede toplar", async () => {
    const { mergeGltfs } = await import("../src/lib/gltf-merge");
    const part = (name: string) => ({
      asset: { version: "2.0" },
      scenes: [{ nodes: [0] }, { nodes: [1] }],
      nodes: [{ name, mesh: 0 }, { name: name + "2", mesh: 0, translation: [1, 0, 0] }],
      meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: 0 }] }],
      materials: [{ pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1] } }],
      accessors: [{ bufferView: 0, count: 3 }, { bufferView: 1, count: 3 }],
      bufferViews: [{ buffer: 0, byteLength: 36 }, { buffer: 0, byteLength: 6 }],
      buffers: [{ uri: "data:application/octet-stream;base64,AA==", byteLength: 42 }],
    });
    const m = mergeGltfs([part("a"), part("b")]);
    expect(m.scenes).toHaveLength(1);
    expect(m.scenes[0].nodes).toEqual([0, 1, 2, 3]);
    expect(m.nodes[2].mesh).toBe(1);
    expect(m.meshes[1].primitives[0].attributes.POSITION).toBe(2);
    expect(m.meshes[1].primitives[0].indices).toBe(3);
    expect(m.meshes[1].primitives[0].material).toBe(1);
    expect(m.bufferViews[2].buffer).toBe(1);
    expect(m.accessors[3].bufferView).toBe(3);
  });
});

import { usageOf, YEARLY_BUDGET } from "@/lib/quota-core";
describe("Onshape API budget", () => {
  const day = 86_400_000;
  const start = Date.parse("2026-01-01T00:00:00Z");
  it("paces automatic updates over the year", () => {
    const u = usageOf({ calls_year: 100, calls_year_start: "2026-01-01" }, start + 10 * day);
    expect(u.paced).toBe(Math.round(120 + YEARLY_BUDGET * (10 / 365)));
    expect(u.autoOk).toBe(true);
    const late = usageOf({ calls_year: 1000, calls_year_start: "2026-01-01" }, start + 30 * day);
    expect(late.autoOk).toBe(false);
    expect(late.manualOk).toBe(true);
  });
  it("stops at the yearly budget and resets after a year", () => {
    expect(usageOf({ calls_year: YEARLY_BUDGET - 2, calls_year_start: "2026-01-01" }, start + 300 * day).manualOk).toBe(false);
    expect(usageOf({ calls_year: YEARLY_BUDGET, calls_year_start: "2026-01-01" }, start + 366 * day).used).toBe(0);
  });
});
