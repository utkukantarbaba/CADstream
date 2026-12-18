import { Box3, Matrix4, Vector3 } from "three";
import type { CadModel } from "@/lib/cad-model";
import { FRAMES, type JointType, type Kinematics, matchInstances, nameKey } from "@/lib/kinematics";

/** A joint the viewer can move, in model space */
export type ViewJoint = {
  id: string;
  name: string;
  type: JointType;
  origin: Vector3;
  axis: Vector3;
  parts: number[];
  /** Index into the same list, or -1 */
  parent: number;
  /** Turning range (radians) and sliding range (metres) */
  angle: [number, number];
  travel: [number, number];
};

/** Joint position: a = angle (radians), d = distance along the axis (metres) */
export type JointValue = { a: number; d: number };

/**
 * Lines the assembly's joints up with the loaded model. Joints whose moving parts can't be found in the file
 * are left out, and so is everything when the file clearly doesn't match the assembly.
 */
export function viewJoints(model: CadModel, kin: Kinematics | null | undefined): ViewJoint[] {
  if (!kin || kin.v !== 1 || !kin.joints?.length || model.tops.length === 0) return [];
  const tops = model.tops.map((t) => ({ key: nameKey(t.name), exact: t.name.trim().toLowerCase(), t: t.t, r: t.r }));
  const { frame, nodeOf } = matchInstances(kin, tops);
  const matched = nodeOf.filter((n) => n >= 0).length;
  if (matched < Math.min(kin.instances.length, model.tops.length) * 0.5) return [];
  const fr = FRAMES[frame];
  const partsOfTop = new Map<number, number[]>();
  for (const p of model.parts) if (p.top >= 0) partsOfTop.set(p.top, [...(partsOfTop.get(p.top) ?? []), p.id]);

  const keep = new Map<number, number>(); // kinematics joint -> index in the result
  const out: ViewJoint[] = [];
  kin.joints.forEach((j, ji) => {
    const parts = j.moving.flatMap((i) => (nodeOf[i] >= 0 ? partsOfTop.get(nodeOf[i]) ?? [] : []));
    if (parts.length === 0) return;
    // Parents come first; a parent that was left out hands over to its own parent
    let p = j.parent;
    while (p >= 0 && !keep.has(p)) p = kin.joints[p].parent;
    const axis = new Vector3(...fr(j.axis)).normalize();
    const box = new Box3();
    for (const id of parts) box.union(model.parts[id].box);
    // Sliding range: as far as the moving parts are long along the axis, at least 10 cm
    const size = box.isEmpty() ? 0.1 : Math.abs(box.getSize(new Vector3()).dot(axis));
    const reach = Math.max(0.1, Math.min(1.5, size));
    keep.set(ji, out.length);
    out.push({
      id: j.id,
      name: j.name,
      type: j.type,
      origin: new Vector3(...fr(j.origin)),
      axis,
      parts,
      parent: p >= 0 ? keep.get(p)! : -1,
      angle: [j.min ?? -Math.PI, j.max ?? Math.PI],
      travel: j.type === "revolute" ? [0, 0] : [j.min ?? -reach, j.max ?? reach],
    });
  });
  return out;
}

/** Transform of one joint on its own, about its exported axis */
export function jointMatrix(j: ViewJoint, v: JointValue): Matrix4 {
  const m = new Matrix4();
  if (j.type !== "slider" && v.a) {
    m.makeTranslation(j.origin.x, j.origin.y, j.origin.z)
      .multiply(new Matrix4().makeRotationAxis(j.axis, v.a))
      .multiply(new Matrix4().makeTranslation(-j.origin.x, -j.origin.y, -j.origin.z));
  }
  if (j.type !== "revolute" && v.d) {
    m.premultiply(new Matrix4().makeTranslation(j.axis.x * v.d, j.axis.y * v.d, j.axis.z * v.d));
  }
  return m;
}

/**
 * Part transforms for a set of joint positions. A joint riding on another one moves with it:
 * its parts get parent × child.
 */
export function poseMatrices(joints: ViewJoint[], values: Record<string, JointValue>): Map<number, Matrix4> {
  const total: Matrix4[] = [];
  const out = new Map<number, Matrix4>();
  joints.forEach((j, i) => {
    const local = jointMatrix(j, values[j.id] ?? { a: 0, d: 0 });
    total[i] = j.parent >= 0 ? total[j.parent].clone().multiply(local) : local;
  });
  // Parents come before children, so a child's matrix overwrites its parent's for its own parts
  joints.forEach((j, i) => {
    for (const p of j.parts) out.set(p, total[i]);
  });
  for (const [p, m] of out) if (m.equals(IDENTITY)) out.delete(p);
  return out;
}

const IDENTITY = new Matrix4();
