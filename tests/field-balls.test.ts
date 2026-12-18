import { InstancedMesh, Matrix4, MeshBasicMaterial, Object3D, SphereGeometry } from "three";
import { describe, expect, it } from "vitest";
import { findBalls, stepBalls } from "../src/lib/field-balls";
import { buildFieldMap } from "../src/lib/field-physics";

// Two balls, each made of two half-sphere meshes that share instance placements
function scene() {
  const root = new Object3D();
  const mat = new MeshBasicMaterial();
  mat.userData.fuel = true;
  for (const [t0, t1] of [[0, Math.PI / 2], [Math.PI / 2, Math.PI / 2]]) {
    const m = new InstancedMesh(new SphereGeometry(0.075, 8, 4, 0, Math.PI * 2, t0, t1), mat, 2);
    m.setMatrixAt(0, new Matrix4().makeTranslation(0, 0.075, 0));
    m.setMatrixAt(1, new Matrix4().makeTranslation(1, 0.075, 0));
    root.add(m);
  }
  return root;
}

describe("field balls", () => {
  const root = scene();
  const balls = findBalls(root, new Matrix4(), (m) => Boolean((m.material as MeshBasicMaterial).userData.fuel));
  const map = buildFieldMap(new Object3D(), new Matrix4(), { l: 10, w: 6 }, () => false);
  it("treats the halves of a ball as one ball", () => {
    expect(balls).toHaveLength(2);
    expect(balls[0].refs).toHaveLength(2);
    expect(balls[0].y).toBeCloseTo(0.075, 2);
  });
  it("pushes a ball out of the robot", () => {
    stepBalls(balls, map, { x: 0.3, z: 0, r: 0, hx: 0.4, hz: 0.4 }, 1 / 60);
    expect(Math.abs(balls[0].x - 0.3)).toBeGreaterThanOrEqual(0.4);
  });
});
