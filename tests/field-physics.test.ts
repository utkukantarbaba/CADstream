import { BoxGeometry, Matrix4, Mesh, MeshBasicMaterial, Object3D } from "three";
import { describe, expect, it } from "vitest";
import { buildFieldMap, groundAt, moveTo } from "../src/lib/field-physics";

// A 10 m x 6 m test field with a 1 m tall wall block at x = 2 and a 0.15 m bump at x = -2
function field() {
  const root = new Object3D();
  const wall = new Mesh(new BoxGeometry(0.5, 1, 4), new MeshBasicMaterial());
  wall.position.set(2, 0.5, 0);
  const bump = new Mesh(new BoxGeometry(1, 0.15, 4), new MeshBasicMaterial());
  bump.position.set(-2, 0.075, 0);
  root.add(wall, bump);
  return buildFieldMap(root, new Matrix4(), { l: 10, w: 6 }, () => false);
}
const body = { sx: 0.7, sz: 0.7, h: 0.6 };

describe("field physics", () => {
  const map = field();
  it("stops the robot at a wall", () => {
    const end = moveTo(map, body, { x: 0, z: 0, r: 0 }, { x: 4, z: 0, r: 0 });
    expect(end.x).toBeLessThan(2 - 0.25 - 0.3);
    expect(end.x).toBeGreaterThan(1);
  });
  it("lets the robot climb onto a bump", () => {
    const end = moveTo(map, body, { x: 0, z: 0, r: 0 }, { x: -2, z: 0, r: 0 });
    expect(end.x).toBeCloseTo(-2, 1);
    expect(groundAt(map, body, end)?.y).toBeGreaterThan(0.1);
  });
  it("slides along a wall instead of sticking", () => {
    const end = moveTo(map, body, { x: 1.2, z: -2.5, r: 0 }, { x: 3, z: 2.5, r: 0 });
    expect(end.z).toBeGreaterThan(-1); // got past the wall's corner sideways
  });
});
