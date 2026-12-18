import { describe, expect, it } from "vitest";
import { buildKinematics, matchInstances, nameKey } from "@/lib/kinematics";

const T = (x: number, y: number, z: number) => [1, 0, 0, x, 0, 1, 0, y, 0, 0, 1, z, 0, 0, 0, 1];
const cs = (origin = [0, 0, 0], zAxis = [0, 0, 1]) => ({ origin, xAxis: [1, 0, 0], yAxis: [0, 1, 0], zAxis });
const mate = (id: string, mateType: string, a: string[], b: string[], csA = cs(), csB = cs()) => ({
  id, suppressed: false, featureType: "mate",
  featureData: { name: `${mateType} ${id}`, mateType, matedEntities: [{ matedOccurrence: a, matedCS: csA }, { matedOccurrence: b, matedCS: csB }] },
});

// Frame <- shooter (fastened) ; shooter -> hood (revolute) ; hood -> roller (revolute) ; frame -> elevator (slider)
const def = {
  rootAssembly: {
    instances: [
      { id: "F", name: "Frame <1>", type: "Part" },
      { id: "S", name: "Shooter plate <1>", type: "Part" },
      { id: "H", name: "Hood <1>", type: "Part" },
      { id: "R", name: "Roller <1>", type: "Part" },
      { id: "E", name: "Elevator <1>", type: "Assembly" },
      { id: "X", name: "Gone <1>", type: "Part", suppressed: true },
    ],
    occurrences: [
      { path: ["F"], transform: T(0, 0, 0), fixed: true },
      { path: ["S"], transform: T(0.1, 0, 0.3) },
      { path: ["H"], transform: T(0.2, 0, 0.5) },
      { path: ["R"], transform: T(0.25, 0, 0.6) },
      { path: ["E"], transform: T(-0.2, 0, 0.1) },
      { path: ["E", "E1"], transform: T(-0.2, 0, 0.1) },
    ],
    features: [
      mate("m1", "FASTENED", ["S"], ["F"]),
      mate("m2", "REVOLUTE", ["S"], ["H"], cs(), cs([0.01, 0, 0], [0, 1, 0])),
      mate("m3", "REVOLUTE", ["R"], ["H"], cs([0, 0, 0.02], [0, 1, 0])),
      mate("m4", "SLIDER", ["F"], ["E", "E1"], cs(), cs([0, 0, 0], [0, 0, 2])),
      mate("m5", "PLANAR", ["F"], ["H"]),
    ],
  },
  subAssemblies: [],
};

describe("buildKinematics", () => {
  const k = buildKinematics(def)!;
  it("keeps unsuppressed instances with their positions", () => {
    expect(k.instances.map((i) => i.name)).toEqual(["Frame <1>", "Shooter plate <1>", "Hood <1>", "Roller <1>", "Elevator <1>"]);
    expect(k.instances[2].t).toEqual([0.2, 0, 0.5]);
    expect(k.instances[4].asm).toBe(true);
  });
  it("moves the side away from the fixed group, children ride on parents", () => {
    const byName = Object.fromEntries(k.joints.map((j, i) => [j.name, { ...j, i }]));
    expect(Object.keys(byName).sort()).toEqual(["REVOLUTE m2", "REVOLUTE m3", "SLIDER m4"]);
    const hood = byName["REVOLUTE m2"];
    expect(hood.moving).toEqual([2, 3]); // hood + roller
    expect(hood.parent).toBe(-1);
    expect(hood.origin).toEqual([0.21, 0, 0.5]); // hood occurrence * matedCS origin
    expect(hood.axis).toEqual([0, 1, 0]);
    const roller = byName["REVOLUTE m3"];
    expect(roller.moving).toEqual([3]);
    expect(roller.parent).toBe(hood.i);
    const slide = byName["SLIDER m4"];
    expect(slide.moving).toEqual([4]);
    expect(slide.axis).toEqual([0, 0, 1]); // normalised
  });
  it("returns null without movable mates", () => {
    expect(buildKinematics({ rootAssembly: { ...def.rootAssembly, features: [def.rootAssembly.features[0]] } })).toBeNull();
    expect(buildKinematics({})).toBeNull();
  });
  it("leaves out a mate that closes a loop", () => {
    const loop = { rootAssembly: { ...def.rootAssembly, features: [...def.rootAssembly.features, mate("m6", "REVOLUTE", ["F"], ["R"])] } };
    expect(buildKinematics(loop)!.joints).toHaveLength(3);
  });
});

describe("matchInstances", () => {
  it("pairs parts by name and position and finds the Y-up frame", () => {
    const k = buildKinematics(def)!;
    const tops = [
      { name: "occurrence of Hood", t: [0.2, 0.5, 0] },
      { name: "occurrence of Frame", t: [0, 0, 0] },
      { name: "occurrence of Roller", t: [0.25, 0.6, 0] },
      { name: "occurrence of Shooter plate", t: [0.1, 0.3, 0] },
      { name: "Elevator <1>", t: [0, 0, 0] },
    ].map((t) => ({ key: nameKey(t.name), exact: t.name.toLowerCase(), t: t.t as [number, number, number] }));
    const { frame, nodeOf } = matchInstances(k, tops);
    expect(frame).toBe(0);
    expect(nodeOf).toEqual([1, 3, 0, 2, 4]);
  });
  it("name keys ignore occurrence prefix, instance number and punctuation", () => {
    expect(nameKey('occurrence of 24t Pulley (0.375" Wide)')).toBe(nameKey('24t Pulley (0375" Wide) <3>'));
  });
});
