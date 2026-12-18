import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/admin", () => ({ supabaseAdmin: () => { throw new Error("no supabase in tests"); } }));

describe("model store on R2", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  it("signs a download link for an r2: path", async () => {
    vi.stubEnv("R2_ACCOUNT_ID", "acc123");
    vi.stubEnv("R2_ACCESS_KEY_ID", "AKIDEXAMPLE");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret");
    vi.stubEnv("R2_BUCKET", "cadon-models");
    const m = await import("../src/lib/model-store");
    expect(m.r2Enabled()).toBe(true);
    const url = new URL(await m.modelUrl("r2:team/snap.glb.gz", 3600));
    expect(url.host).toBe("acc123.r2.cloudflarestorage.com");
    expect(url.pathname).toBe("/cadon-models/team/snap.glb.gz");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("3600");
    expect(url.searchParams.get("X-Amz-Signature")).toMatch(/^[0-9a-f]{64}$/);
  });
  it("gives an R2 upload URL and an r2: path when R2 is set", async () => {
    vi.stubEnv("R2_ACCOUNT_ID", "acc123");
    vi.stubEnv("R2_ACCESS_KEY_ID", "AKIDEXAMPLE");
    vi.stubEnv("R2_SECRET_ACCESS_KEY", "secret");
    vi.stubEnv("R2_BUCKET", "cadon-models");
    const m = await import("../src/lib/model-store");
    const t = await m.uploadTarget("team/upload-1.glb");
    expect(t.path).toBe("r2:team/upload-1.glb");
    expect(t.url).toContain("X-Amz-Signature");
  });
  it("is off without the settings", async () => {
    const m = await import("../src/lib/model-store");
    expect(m.r2Enabled()).toBe(false);
  });
});
