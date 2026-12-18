import { type BufferGeometry, InstancedMesh, Matrix4, type Mesh, type Object3D, Vector3 } from "three";

/**
 * A simple height map of the field, used to keep the robot from driving through things.
 * Field frame: origin at the field centre, x along the field, z across it, y up from the carpet (meters).
 * Each cell keeps the highest surface that a robot could drive onto (`low`, under STEP_BAND)
 * and the lowest surface above that (`high`), which blocks a robot taller than it.
 */
export type FieldMap = {
  cell: number;
  nx: number;
  nz: number;
  x0: number;
  z0: number;
  low: Float32Array;
  high: Float32Array;
};

export type Pose = { x: number; z: number; r: number };
export type Ground = { y: number; pitch: number; roll: number };

/** Anything lower than this is floor the robot can drive onto (bumps, ramps, tape); higher is a wall */
const STEP_BAND = 0.3;
/** Highest floor a robot can climb onto (a 2026 BUMP is about 0.17 m) */
export const MAX_CLIMB = 0.22;

/**
 * Build the map from the field model. `toField` turns model world coordinates into the field frame.
 * Meshes for which `skip` returns true (game pieces, the carpet) are left out.
 */
export function buildFieldMap(root: Object3D, toField: Matrix4, size: { l: number; w: number }, skip: (m: Mesh) => boolean, cell = 0.04): FieldMap {
  const x0 = -size.l / 2 - 0.5;
  const z0 = -size.w / 2 - 0.5;
  const nx = Math.ceil((size.l + 1) / cell);
  const nz = Math.ceil((size.w + 1) / cell);
  const low = new Float32Array(nx * nz);
  const high = new Float32Array(nx * nz).fill(Infinity);
  const map: FieldMap = { cell, nx, nz, x0, z0, low, high };

  const m = new Matrix4();
  const inst = new Matrix4();
  const a = new Vector3();
  const b = new Vector3();
  const c = new Vector3();
  const p = new Vector3();
  const put = (x: number, y: number, z: number) => {
    const i = Math.floor((x - x0) / cell);
    const j = Math.floor((z - z0) / cell);
    if (i < 0 || j < 0 || i >= nx || j >= nz) return;
    const k = j * nx + i;
    if (y < STEP_BAND) {
      if (y > low[k]) low[k] = y;
    } else if (y < high[k]) high[k] = y;
  };
  const triangles = (g: BufferGeometry, mat: Matrix4) => {
    const pos = g.getAttribute("position");
    if (!pos) return;
    const idx = g.index;
    const n = idx ? idx.count : pos.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const i0 = idx ? idx.getX(t) : t;
      const i1 = idx ? idx.getX(t + 1) : t + 1;
      const i2 = idx ? idx.getX(t + 2) : t + 2;
      a.fromBufferAttribute(pos, i0).applyMatrix4(mat);
      b.fromBufferAttribute(pos, i1).applyMatrix4(mat);
      c.fromBufferAttribute(pos, i2).applyMatrix4(mat);
      // Sample the triangle densely enough that every cell it covers gets a point
      const len = Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
      const s = Math.min(400, Math.max(1, Math.ceil(len / (cell * 0.7))));
      for (let u = 0; u <= s; u++) {
        for (let v = 0; v <= s - u; v++) {
          const wu = u / s;
          const wv = v / s;
          p.copy(a).multiplyScalar(1 - wu - wv).addScaledVector(b, wu).addScaledVector(c, wv);
          put(p.x, p.y, p.z);
        }
      }
    }
  };

  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || skip(mesh)) return;
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    if (o instanceof InstancedMesh) {
      // Small repeated hardware (bolts, rivets) does not matter for driving
      const sz = g.boundingBox!.getSize(new Vector3());
      if (Math.max(sz.x, sz.y, sz.z) < 0.15) return;
      for (let k = 0; k < o.count; k++) {
        o.getMatrixAt(k, inst);
        m.multiplyMatrices(toField, o.matrixWorld).multiply(inst);
        triangles(g, m);
      }
    } else {
      m.multiplyMatrices(toField, o.matrixWorld);
      triangles(g, m);
    }
  });
  return map;
}

/** Robot footprint (meters, before turning) and height */
export type Body = { sx: number; sz: number; h: number };

const at = (map: FieldMap, x: number, z: number) => {
  const i = Math.floor((x - map.x0) / map.cell);
  const j = Math.floor((z - map.z0) / map.cell);
  if (i < 0 || j < 0 || i >= map.nx || j >= map.nz) return -1;
  return j * map.nx + i;
};

/**
 * Where the robot sits at this pose, or null if it would be inside a wall, the hub or anything else.
 * `x`/`z` are the robot centre in the field frame, `r` its heading.
 */
export function groundAt(map: FieldMap, body: Body, pose: Pose): Ground | null {
  const cos = Math.cos(pose.r);
  const sin = Math.sin(pose.r);
  const hx = body.sx / 2 - 0.01;
  const hz = body.sz / 2 - 0.01;
  const step = map.cell * 0.9;
  let top = 0;
  let front = 0, back = 0, left = 0, right = 0;
  let minHigh = Infinity;
  for (let lx = -hx; lx <= hx + 1e-6; lx += step) {
    for (let lz = -hz; lz <= hz + 1e-6; lz += step) {
      // Turn the local point by the heading (same as three's rotation about y)
      const x = pose.x + lx * cos + lz * sin;
      const z = pose.z - lx * sin + lz * cos;
      const k = at(map, x, z);
      if (k < 0) return null; // off the map
      const y = map.low[k];
      if (y > MAX_CLIMB) return null;
      if (map.high[k] < minHigh) minHigh = map.high[k];
      if (y > top) top = y;
      // Forward is the robot's -z
      if (lz < -hz / 2 && y > front) front = y;
      if (lz > hz / 2 && y > back) back = y;
      if (lx < -hx / 2 && y > left) left = y;
      if (lx > hx / 2 && y > right) right = y;
    }
  }
  if (minHigh < top + body.h) return null; // something hangs lower than the top of the robot
  const pitch = Math.atan2(front - back, body.sz * 0.75);
  const roll = Math.atan2(right - left, body.sx * 0.75);
  return { y: Math.max((front + back) / 2, (left + right) / 2), pitch, roll };
}

/**
 * Move from `from` toward `to` in small steps, stopping at walls and sliding along them.
 * Returns the furthest free pose (or `from` when nothing is free).
 */
export function moveTo(map: FieldMap, body: Body, from: Pose, to: Pose): Pose {
  // A robot that starts inside something may move freely until it is out
  if (!groundAt(map, body, from)) return to;
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const dr = to.r - from.r;
  const n = Math.max(1, Math.ceil(Math.max(Math.hypot(dx, dz) / 0.03, Math.abs(dr) / 0.05)));
  const sx = dx / n;
  const sz = dz / n;
  const sr = dr / n;
  let cur = from;
  for (let i = 1; i <= n; i++) {
    // Each step starts where the last one ended, so the robot can never hop over a thin wall
    const tries = [
      { x: cur.x + sx, z: cur.z + sz, r: cur.r + sr },
      { x: cur.x + sx, z: cur.z, r: cur.r + sr }, // slide along a wall
      { x: cur.x, z: cur.z + sz, r: cur.r + sr },
      { x: cur.x + sx, z: cur.z, r: cur.r }, // move without turning when turning would hit
      { x: cur.x, z: cur.z + sz, r: cur.r },
    ];
    const ok = tries.find((t) => (t.x !== cur.x || t.z !== cur.z || t.r !== cur.r) && groundAt(map, body, t));
    if (!ok) break;
    cur = ok;
  }
  return cur;
}
