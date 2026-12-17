"use client";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { type Box3, Plane, Raycaster, Vector2, Vector3 } from "three";
import { FIELD_L, FIELD_W, ROBOT_SPOT } from "./FieldScene";

/** Where the robot has been moved on the field: x/z in meters from its start spot, r = heading (radians) */
export type Drive = { x: number; z: number; r: number };

const SPEED = 2.5; // m/s
const TURN = 2.2; // rad/s

/**
 * Move the robot around the field: drag it with the mouse, or drive with the arrow keys
 * (up/down = forward/back, left/right = turn).
 */
export function RobotDrive({ active, box, drive, setDrive }: {
  active: boolean; box: Box3 | null; drive: Drive; setDrive: (d: Drive) => void;
}) {
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const keys = useRef(new Set<string>());
  const live = useRef(drive);
  useEffect(() => {
    live.current = drive;
  }, [drive]);

  // Keep the robot inside the field walls
  const clamp = (d: Drive): Drive => {
    if (!box) return d;
    const half = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
    const lx = FIELD_L / 2 - half - 0.3; // keep clear of the walls
    const lz = FIELD_W / 2 - half - 0.3;
    const fx = Math.min(lx, Math.max(-lx, ROBOT_SPOT[0] + d.x));
    const fz = Math.min(lz, Math.max(-lz, ROBOT_SPOT[1] + d.z));
    return { x: fx - ROBOT_SPOT[0], z: fz - ROBOT_SPOT[1], r: d.r };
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
      setDrive(clamp({ x: p.x - grab.x - center.x, z: p.z - grab.z - center.z, r: live.current.r }));
      invalidate();
    };
    const up = () => {
      if (!grab) return;
      grab = null;
      if (controls) controls.enabled = true;
    };
    el.addEventListener("pointerdown", down, { capture: true });
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down, { capture: true });
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (controls) controls.enabled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, box, camera, gl, controls, invalidate, setDrive]);

  // Arrow keys
  useEffect(() => {
    if (!active) return;
    const on = (e: KeyboardEvent) => {
      if (!e.key.startsWith("Arrow")) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select")) return;
      e.preventDefault();
      keys.current.add(e.key);
      invalidate();
    };
    const off = (e: KeyboardEvent) => keys.current.delete(e.key);
    window.addEventListener("keydown", on);
    window.addEventListener("keyup", off);
    const held = keys.current;
    return () => {
      window.removeEventListener("keydown", on);
      window.removeEventListener("keyup", off);
      held.clear();
    };
  }, [active, invalidate]);

  useFrame((_, dt) => {
    const k = keys.current;
    if (!active || k.size === 0) return;
    const step = Math.min(dt, 0.05);
    let { x, z, r } = live.current;
    const fwd = (k.has("ArrowUp") ? 1 : 0) - (k.has("ArrowDown") ? 1 : 0);
    r += ((k.has("ArrowLeft") ? 1 : 0) - (k.has("ArrowRight") ? 1 : 0)) * TURN * step;
    // Forward is the robot's -Z (Onshape's front view looks along it)
    x += -Math.sin(r) * fwd * SPEED * step;
    z += -Math.cos(r) * fwd * SPEED * step;
    const next = clamp({ x, z, r });
    live.current = next;
    setDrive(next);
    invalidate();
  });
  return null;
}
