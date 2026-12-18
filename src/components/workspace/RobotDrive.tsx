"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { type Box3, Plane, Raycaster, Vector2, Vector3 } from "three";
import { groundAt, moveTo } from "@/lib/field-physics";
import { FIELD_L, FIELD_W, ROBOT_SPOT, fieldPhysics } from "./FieldScene";

/**
 * Where the robot has been moved on the field: x/z in meters from its start spot, r = heading (radians),
 * and how it sits on the floor there: y = lift (on a bump), p = pitch, q = roll.
 */
export type Drive = { x: number; z: number; r: number; y?: number; p?: number; q?: number };

/**
 * Keys, as in common FRC driving simulators (swerve, camera relative):
 * W A S D move, J L or Left Right turn, Up Down also move, Shift slow
 */
const KEYS: Record<string, string> = {
  KeyW: "fwd", ArrowUp: "fwd", KeyS: "back", ArrowDown: "back", KeyA: "strafeL", KeyD: "strafeR",
  KeyJ: "turnL", ArrowLeft: "turnL", KeyL: "turnR", ArrowRight: "turnR", ShiftLeft: "slow", ShiftRight: "slow",
};

const SPEED = 3.5; // m/s, top speed
const TURN = 3.2; // rad/s
const ACCEL = 7; // how fast speed follows the keys (1/s)

/**
 * Move the robot around the field: drag it with the mouse, or drive it like a swerve robot with the keys.
 * With `chase` on, the camera follows behind the robot (third person).
 */
export function RobotDrive({ active, keysActive, chase, fitsTrench, box, drive, setDrive, apply }: {
  active: boolean; keysActive: boolean; chase: boolean; box: Box3 | null; drive: Drive; setDrive: (d: Drive) => void;
  /** Treat the robot as short enough to drive under the TRENCH (22.25 in) */
  fitsTrench: boolean;
  /** Move the robot on screen right away, without a React render */
  apply: (d: Drive) => void;
}) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean; target: Vector3; update: () => void } | null;
  const keys = useRef(new Set<string>());
  const vel = useRef({ x: 0, z: 0, w: 0 });
  const chaseRef = useRef(chase);
  const chaseDist = useRef(1);
  const wasMoving = useRef(false);
  const live = useRef(drive);
  useEffect(() => {
    live.current = drive;
  }, [drive]);

  // Keep the robot inside the field walls (used until the collision map is ready)
  const clamp = (d: Drive): Drive => {
    if (!box) return d;
    const half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
    const lx = FIELD_L / 2 - half - 0.3; // keep clear of the walls
    const lz = FIELD_W / 2 - half - 0.3;
    const fx = Math.min(lx, Math.max(-lx, ROBOT_SPOT[0] + d.x));
    const fz = Math.min(lz, Math.max(-lz, ROBOT_SPOT[1] + d.z));
    return { x: fx - ROBOT_SPOT[0], z: fz - ROBOT_SPOT[1], r: d.r };
  };

  // Move from `from` toward `to`, stopping at anything solid and climbing onto bumps
  const place = (from: Drive, to: Drive): Drive => {
    const map = fieldPhysics.map;
    if (!box || !map) return clamp(to);
    const tall = box.max.y - box.min.y;
    const body = { sx: box.max.x - box.min.x, sz: box.max.z - box.min.z, h: fitsTrench ? Math.min(tall, 0.55) : tall };
    const f = { x: from.x + ROBOT_SPOT[0], z: from.z + ROBOT_SPOT[1], r: from.r };
    const t = { x: to.x + ROBOT_SPOT[0], z: to.z + ROBOT_SPOT[1], r: to.r };
    const got = moveTo(map, body, f, t);
    const g = groundAt(map, body, got);
    fieldPhysics.robot = { x: got.x, z: got.z, r: got.r, hx: body.sx / 2, hz: body.sz / 2, from: { x: f.x, z: f.z, r: f.r }, at: performance.now() };
    return { x: got.x - ROBOT_SPOT[0], z: got.z - ROBOT_SPOT[1], r: got.r, y: g?.y ?? 0, p: g?.pitch ?? 0, q: g?.roll ?? 0 };
  };

  // Mouse drag on the robot
  useEffect(() => {
    if (!active || !box) return;
    const el = gl.domElement;
    const ray = new Raycaster();
    const floor = new Plane(new Vector3(0, 1, 0), -box.min.y);
    const center = box.getCenter(new Vector3());
    const size = box.getSize(new Vector3());
    let grab: Vector3 | null = null;
    const hit = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
      return ray;
    };
    const down = (e: PointerEvent) => {
      if (e.button !== 0) return;
      const d = live.current;
      const now = box.clone().translate(new Vector3(d.x, 0, d.z));
      const reach = Math.max(size.x, size.z) / 2;
      now.expandByVector(new Vector3(reach - size.x / 2, 0, reach - size.z / 2)); // covers any heading
      const rc = hit(e);
      if (!rc.ray.intersectsBox(now)) return;
      const p = rc.ray.intersectPlane(floor, new Vector3());
      if (!p) return;
      grab = p.sub(new Vector3(center.x + d.x, 0, center.z + d.z));
      if (controls) controls.enabled = false;
      el.setPointerCapture(e.pointerId);
      e.stopPropagation();
    };
    const move = (e: PointerEvent) => {
      if (!grab) return;
      const p = hit(e).ray.intersectPlane(floor, new Vector3());
      if (!p) return;
      const next = place(live.current, { x: p.x - grab.x - center.x, z: p.z - grab.z - center.z, r: live.current.r });
      live.current = next;
      apply(next);
      invalidate();
    };
    const up = () => {
      if (!grab) return;
      grab = null;
      setDrive(live.current);
      if (controls && !chaseRef.current) controls.enabled = true;
    };
    el.addEventListener("pointerdown", down, { capture: true });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down, { capture: true });
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (controls && !chaseRef.current) controls.enabled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, box, camera, gl, controls, invalidate, setDrive]);

  // WASD and arrow keys
  useEffect(() => {
    if (!keysActive) return;
    const on = (e: KeyboardEvent) => {
      const k = KEYS[e.code];
      if (!k || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true]")) return;
      e.preventDefault();
      keys.current.add(k);
      invalidate();
    };
    const off = (e: KeyboardEvent) => {
      const k = KEYS[e.code];
      if (k) keys.current.delete(k);
    };
    const clear = () => keys.current.clear();
    window.addEventListener("keydown", on);
    window.addEventListener("keyup", off);
    window.addEventListener("blur", clear);
    const held = keys.current;
    return () => {
      window.removeEventListener("keydown", on);
      window.removeEventListener("keyup", off);
      window.removeEventListener("blur", clear);
      held.clear();
    };
  }, [keysActive, invalidate]);

  // Third person camera: orbiting is off while it follows; the wheel sets how far behind it stays
  const get = useThree((s) => s.get);
  useEffect(() => {
    chaseRef.current = chase;
    const controls = get().controls as unknown as { enabled: boolean; target: Vector3; update: () => void } | null;
    if (!controls) return;
    if (chase) {
      controls.enabled = false;
      invalidate();
      const el = gl.domElement;
      const wheel = (e: WheelEvent) => {
        e.preventDefault();
        chaseDist.current = Math.min(4, Math.max(0.5, chaseDist.current * (e.deltaY > 0 ? 1.1 : 1 / 1.1)));
        invalidate();
      };
      el.addEventListener("wheel", wheel, { passive: false });
      return () => el.removeEventListener("wheel", wheel);
    }
    // Back to orbiting, around the robot
    if (box) {
      const d = live.current;
      controls.target.copy(box.getCenter(new Vector3())).add(new Vector3(d.x, d.y ?? 0, d.z));
    }
    controls.enabled = true;
    controls.update();
    invalidate();
  }, [chase, controls, get, box, gl, invalidate]);

  const camGoal = new Vector3();
  const look = new Vector3();
  useFrame((_, dt) => {
    if (!keysActive) return;
    const k = keys.current;
    const step = Math.min(dt, 0.05);
    const v = vel.current;
    let busy = false;

    // Swerve style: W A S D move relative to where the camera looks, J L turn
    const fwd = (k.has("fwd") ? 1 : 0) - (k.has("back") ? 1 : 0);
    const side = (k.has("strafeR") ? 1 : 0) - (k.has("strafeL") ? 1 : 0);
    const turn = (k.has("turnL") ? 1 : 0) - (k.has("turnR") ? 1 : 0);
    const top = SPEED * (k.has("slow") ? 0.35 : 1);
    let fx = -Math.sin(live.current.r);
    let fz = -Math.cos(live.current.r);
    camera.getWorldDirection(look);
    if (Math.hypot(look.x, look.z) > 0.05) {
      const n = Math.hypot(look.x, look.z);
      fx = look.x / n;
      fz = look.z / n;
    }
    let tx = fwd * fx - side * fz;
    let tz = fwd * fz + side * fx;
    const tl = Math.hypot(tx, tz);
    if (tl > 1) {
      tx /= tl;
      tz /= tl;
    }
    const a = Math.min(1, ACCEL * step);
    v.x += (tx * top - v.x) * a;
    v.z += (tz * top - v.z) * a;
    v.w += (turn * TURN * (k.has("slow") ? 0.5 : 1) - v.w) * Math.min(1, ACCEL * 1.5 * step);
    const moving = Math.hypot(v.x, v.z) > 0.01 || Math.abs(v.w) > 0.01;
    if (moving) {
      const cur = live.current;
      const next = place(cur, { x: cur.x + v.x * step, z: cur.z + v.z * step, r: cur.r + v.w * step });
      // Speed into a wall is lost, so the robot does not stick to it
      v.x = (next.x - cur.x) / step;
      v.z = (next.z - cur.z) / step;
      live.current = next;
      apply(next);
      wasMoving.current = true;
      busy = true;
    } else {
      v.x = v.z = v.w = 0;
      if (wasMoving.current) {
        wasMoving.current = false;
        setDrive(live.current); // let the rest of the page know where the robot stopped
      }
    }

    // Follow camera, behind the robot and a bit above
    if (chase && box) {
      const d = live.current;
      const size = box.getSize(new Vector3());
      const c = box.getCenter(new Vector3()).add(new Vector3(d.x, d.y ?? 0, d.z));
      const back = Math.max(2, Math.max(size.x, size.z) * 2.6) * chaseDist.current;
      camGoal.set(c.x + Math.sin(d.r) * back, box.min.y + (d.y ?? 0) + size.y + back * 0.35, c.z + Math.cos(d.r) * back);
      const f = 1 - Math.exp(-step * 8);
      if (camera.position.distanceTo(camGoal) > 0.002) {
        camera.position.lerp(camGoal, f);
        busy = true;
      }
      camera.lookAt(c.x, box.min.y + (d.y ?? 0) + size.y * 0.6, c.z);
      if (controls) controls.target.set(c.x, c.y, c.z);
    }
    if (busy || k.size > 0) invalidate();
  });
  return null;
}
