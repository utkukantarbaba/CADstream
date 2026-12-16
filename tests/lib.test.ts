import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "../src/lib/crypto";
import { signHeaders } from "../src/lib/onshape/client";
import { parseOnshapeUrl } from "../src/lib/onshape/url";
import { detectModelFormat, isAutoSyncDue, type LinkRow } from "../src/lib/sync";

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
    expect(isAutoSyncDue({ ...base, last_export_at: "2026-12-16T11:40:00Z" }, now)).toBe(true);
  });
  it("son çekim yeniyse false", () => {
    expect(isAutoSyncDue({ ...base, last_export_at: "2026-12-16T11:58:00Z" }, now)).toBe(false);
  });
  it("kilitliyse veya değişiklik yoksa false", () => {
    expect(isAutoSyncDue({ ...base, export_lock_until: "2026-12-16T12:01:00Z" }, now)).toBe(false);
    expect(isAutoSyncDue({ ...base, has_pending_changes: false }, now)).toBe(false);
  });
});

describe("detectModelFormat", () => {
  it("GLB ve glTF tanır", () => {
    expect(detectModelFormat(new TextEncoder().encode("glTF\x02\x00"))?.ext).toBe("glb");
    expect(detectModelFormat(new TextEncoder().encode('  {"asset":{}}'))?.ext).toBe("gltf");
    expect(detectModelFormat(new TextEncoder().encode("PK\x03\x04"))).toBeNull();
  });
});
