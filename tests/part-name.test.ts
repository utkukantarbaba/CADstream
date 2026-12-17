import { describe, expect, it } from "vitest";
import { samePartName } from "@/lib/cad-model";

describe("samePartName", () => {
  it("matches a name saved before dots were kept", () => {
    expect(samePartName('24t Custom HTD 5mm Pulley (0.375" Wide)', '24t Custom HTD 5mm Pulley (0375" Wide)')).toBe(true);
  });
  it("does not match a different part", () => {
    expect(samePartName('24t Pulley (0.375")', '16t Pulley (0.375")')).toBe(false);
  });
});
