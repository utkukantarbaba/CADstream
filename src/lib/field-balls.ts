import { InstancedMesh, Matrix3, Matrix4, type Object3D, Vector3 } from "three";
import { type FieldMap, MAX_CLIMB } from "./field-physics";

/** FUEL is a 5.91 in (0.15 m) foam ball */
const R = 0.075;
const FRICTION = 1.6; // how fast a rolling ball slows down (1/s)
const MAX_SPEED = 4; // m/s

type Ref = { mesh: InstancedMesh; i: number; base: Matrix4; inv: Matrix3 };
export type Ball = { x: number; z: number; y: number; x0: number; z0: number; y0: number; vx: number; vz: number; awake: boolean; refs: Ref[]; drawn: [number, number, number] };
/** The robot as the balls see it: centre and heading in the field frame, half sizes */
export type RobotBody = { x: number; z: number; r: number; hx: number; hz: number };

/**
 * Find the floor balls in the field model. `toField` turns model world coordinates into the field frame
 * (x along the field, z across, y up). A ball split into several meshes (one per material) is one ball.
 */
export function findBalls(root: Object3D, toField: Matrix4, isBall: (m: InstancedMesh) => boolean): Ball[] {
  // The halves of one ball are separate meshes with the same instance placement: group by that placement
  const groups = new Map<string, { pts: Vector3[]; refs: Ref[] }>();
  const inst = new Matrix4();
  const a = new Matrix4();
  const o3 = new Vector3();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof InstancedMesh) || !isBall(o)) return;
    o.frustumCulled = false; // balls move away from where the mesh's bounds were computed
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    const c = o.geometry.boundingBox!.getCenter(new Vector3());
    a.multiplyMatrices(toField, o.matrixWorld);
    const inv = new Matrix3().setFromMatrix4(a).invert();
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, inst);
      o3.setFromMatrixPosition(inst).applyMatrix4(a);
      const key = `${Math.round(o3.x * 200)},${Math.round(o3.y * 200)},${Math.round(o3.z * 200)}`;
      let g = groups.get(key);
      if (!g) {
        g = { pts: [], refs: [] };
        groups.set(key, g);
      }
      g.pts.push(c.clone().applyMatrix4(inst).applyMatrix4(a));
      g.refs.push({ mesh: o, i, base: inst.clone(), inv });
    }
  });
  const byPos = new Map<string, Ball>();
  for (const [key, g] of groups) {
    const p = g.pts.reduce((s, q) => s.add(q), new Vector3()).divideScalar(g.pts.length);
    if (p.y > 0.3) continue; // only balls lying on the carpet can be pushed
    byPos.set(key, { x: p.x, z: p.z, y: p.y, x0: p.x, z0: p.z, y0: p.y, vx: 0, vz: 0, awake: false, refs: g.refs, drawn: [p.x, p.y, p.z] });
  }
  return [...byPos.values()];
}

const cellOf = (map: FieldMap, x: number, z: number) => {
  const i = Math.floor((x - map.x0) / map.cell);
  const j = Math.floor((z - map.z0) / map.cell);
  if (i < 0 || j < 0 || i >= map.nx || j >= map.nz) return -1;
  return j * map.nx + i;
};
const solid = (map: FieldMap, x: number, z: number) => {
  const k = cellOf(map, x, z);
  return k < 0 || map.low[k] > MAX_CLIMB || map.high[k] < 2 * R;
};

/** Move each ball touching the robot out of it by the shortest way, and give it the robot's speed */
function push(balls: Ball[], map: FieldMap, robot: RobotBody, dt: number) {
  const cos = Math.cos(robot.r);
  const sin = Math.sin(robot.r);
  const ex = robot.hx + R;
  const ez = robot.hz + R;
  const reach = Math.hypot(ex, ez);
  for (const b of balls) {
    const dx = b.x - robot.x;
    const dz = b.z - robot.z;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    // Into the robot's own frame (inverse of three's rotation about y)
    const lx = dx * cos - dz * sin;
    const lz = dx * sin + dz * cos;
    if (Math.abs(lx) >= ex || Math.abs(lz) >= ez) continue;
    let nx = lx;
    let nz = lz;
    if (ex - Math.abs(lx) < ez - Math.abs(lz)) nx = Math.sign(lx || 1) * ex;
    else nz = Math.sign(lz || 1) * ez;
    const wx = robot.x + nx * cos + nz * sin;
    const wz = robot.z - nx * sin + nz * cos;
    if (dt > 0) {
      b.vx = ((wx - b.x) / dt) * 0.9;
      b.vz = ((wz - b.z) / dt) * 0.9;
    }
    if (!solid(map, wx, wz)) {
      b.x = wx;
      b.z = wz;
    }
    b.awake = true;
  }
}

/**
 * One step of the ball simulation: the robot pushes balls out of its way, balls roll, slow down,
 * bounce off walls and push each other. `robot.from` is where the robot was at the last step, so a fast
 * robot sweeps through in small moves and no ball ends up inside it or behind it.
 * Returns true while anything is still moving.
 */
export function stepBalls(balls: Ball[], map: FieldMap, robot: (RobotBody & { from?: { x: number; z: number; r: number } }) | null, dt: number): boolean {
  let any = false;
  const from = robot?.from ?? robot;
  // Small steps: the robot moves at most 2 cm and a ball at most 3 cm per step, so nothing tunnels
  let fastest = 0;
  for (const b of balls) if (b.awake) fastest = Math.max(fastest, Math.hypot(b.vx, b.vz));
  const robotMove = robot && from ? Math.max(Math.hypot(robot.x - from.x, robot.z - from.z) / 0.02, Math.abs(robot.r - from.r) / 0.03) : 0;
  const n = Math.min(24, Math.max(1, Math.ceil(robotMove), Math.ceil((fastest * dt) / 0.03)));
  const h = dt / n;
  const keep = Math.exp(-FRICTION * h);
  for (let s = 1; s <= n; s++) {
    if (robot && from) {
      const t = s / n;
      push(balls, map, { x: from.x + (robot.x - from.x) * t, z: from.z + (robot.z - from.z) * t, r: from.r + (robot.r - from.r) * t, hx: robot.hx, hz: robot.hz }, h);
    }
    // Roll, slow down, bounce off walls
    for (const b of balls) {
      if (!b.awake) continue;
      const sp = Math.hypot(b.vx, b.vz);
      if (sp > MAX_SPEED) {
        b.vx *= MAX_SPEED / sp;
        b.vz *= MAX_SPEED / sp;
      }
      const nx = b.x + b.vx * h;
      const nz = b.z + b.vz * h;
      if (solid(map, nx, b.z)) b.vx *= -0.4;
      else b.x = nx;
      if (solid(map, b.x, nz)) b.vz *= -0.4;
      else b.z = nz;
      b.vx *= keep;
      b.vz *= keep;
    }
  }
  // Balls push each other apart (grid so each ball only checks its neighbours)
  const size = 2 * R;
  const grid = new Map<number, Ball[]>();
  const key = (x: number, z: number) => Math.floor(x / size) * 4096 + Math.floor(z / size);
  for (const b of balls) {
    const k = key(b.x, b.z);
    const list = grid.get(k);
    if (list) list.push(b);
    else grid.set(k, [b]);
  }
  for (const b of balls) {
    if (!b.awake) continue;
    const gx = Math.floor(b.x / size);
    const gz = Math.floor(b.z / size);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (const o of grid.get((gx + i) * 4096 + gz + j) ?? []) {
          if (o === b) continue;
          const dx = o.x - b.x;
          const dz = o.z - b.z;
          const d = Math.hypot(dx, dz);
          if (d >= size || d < 1e-6) continue;
          const push = (size - d) / 2;
          const ux = dx / d;
          const uz = dz / d;
          if (!solid(map, o.x + ux * push, o.z + uz * push)) {
            o.x += ux * push;
            o.z += uz * push;
          }
          if (!solid(map, b.x - ux * push, b.z - uz * push)) {
            b.x -= ux * push;
            b.z -= uz * push;
          }
          // Share the speed along the line between them
          const rel = (b.vx - o.vx) * ux + (b.vz - o.vz) * uz;
          if (rel > 0) {
            o.vx += rel * ux * 0.8;
            o.vz += rel * uz * 0.8;
            b.vx -= rel * ux * 0.8;
            b.vz -= rel * uz * 0.8;
          }
          o.awake = true;
        }
      }
    }
  }
  // Ride over bumps, go to sleep when stopped
  for (const b of balls) {
    if (!b.awake) continue;
    const k = cellOf(map, b.x, b.z);
    b.y = b.y0 + (k >= 0 ? map.low[k] : 0);
    if (Math.hypot(b.vx, b.vz) < 0.02) {
      b.vx = b.vz = 0;
      b.awake = false;
    } else any = true;
  }
  return any;
}

/** Copy ball positions into their meshes (only balls that moved since the last call) */
export function drawBalls(balls: Ball[]) {
  const m = new Matrix4();
  const d = new Vector3();
  const meshes = new Set<InstancedMesh>();
  for (const b of balls) {
    if (b.drawn[0] === b.x && b.drawn[1] === b.y && b.drawn[2] === b.z) continue;
    b.drawn = [b.x, b.y, b.z];
    for (const r of b.refs) {
      d.set(b.x - b.x0, b.y - b.y0, b.z - b.z0).applyMatrix3(r.inv);
      m.copy(r.base);
      m.elements[12] += d.x;
      m.elements[13] += d.y;
      m.elements[14] += d.z;
      r.mesh.setMatrixAt(r.i, m);
      meshes.add(r.mesh);
    }
  }
  for (const mesh of meshes) mesh.instanceMatrix.needsUpdate = true;
}

/** Put every ball back where it started */
export function resetBalls(balls: Ball[]) {
  for (const b of balls) {
    b.x = b.x0;
    b.z = b.z0;
    b.y = b.y0;
    b.vx = b.vz = 0;
    b.awake = false;
  }
  drawBalls(balls);
}
