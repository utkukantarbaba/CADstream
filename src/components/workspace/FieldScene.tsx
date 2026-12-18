"use client";
import { Grid, Line, useGLTF } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import { BackSide, type Box3, CanvasTexture, InstancedMesh, Color, Fog, type Material, Matrix4, type Mesh, MeshStandardMaterial, type Object3D, ShaderMaterial, SRGBColorSpace, Vector3 } from "three";
import { type Ball, drawBalls, findBalls, resetBalls, type RobotBody, stepBalls } from "@/lib/field-balls";
import { buildFieldMap, type FieldMap } from "@/lib/field-physics";

/**
 * Shared state of the field simulation: the collision map (null until it is built, shortly after the
 * field shows), where the robot is (field frame, `at` = when it last moved) and a way to reset the balls
 */
export const fieldPhysics: {
  map: FieldMap | null;
  robot: (RobotBody & { from: { x: number; z: number; r: number }; at: number }) | null;
  resetBalls: (() => void) | null;
} = { map: null, robot: null, resetBalls: null };

const CARPET_MAT = new MeshStandardMaterial();

/** Official 2026 field (FIRST's Onshape CAD, simplified and compressed once; Z up, origin at field centre) */
const FIELD_URL = "/field/rebuilt-2026-hd.glb";
/** Where the robot is placed on the field, x along the field and z across it (meters, from the centre) */
export const ROBOT_SPOT: [number, number] = [0, 2.6];

function RealField({ lite }: { lite: boolean }) {
  const { scene } = useGLTF(FIELD_URL);
  const invalidate = useThree((s) => s.invalidate);
  const balls = useRef<Ball[]>([]);
  const field = useMemo(() => {
    const s = scene.clone(true);
    s.updateMatrixWorld(true);
    const fixed = new Map<Material, Material>();
    const size = new Vector3();
    s.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      m.raycast = () => {}; // the field never takes clicks meant for the robot
      if (Array.isArray(m.material)) return;
      // The carpet is the one big flat piece (model is Z up): field-sized in x and y, thin in z
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
      m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld).getSize(size);
      const isCarpet = size.x > 14 && size.y > 6 && size.z < 0.3;
      const src = m.material as MeshStandardMaterial;
      const key = isCarpet ? CARPET_MAT : src;
      let mat = fixed.get(key);
      if (!mat) {
        const c = src.clone();
        c.envMapIntensity = 0.55; // CAD colors read too bright under the studio light
        if (isCarpet) {
          c.color.set("#55595e");
          c.userData.noCollide = true;
          c.roughness = 1;
          c.polygonOffset = true; // tape and lines lying on the carpet win the depth test (no flicker)
          c.polygonOffsetFactor = 2;
          c.polygonOffsetUnits = 2;
        } else {
          const { r, g, b } = c.color;
          if (r > 0.9 && g < 0.1 && b < 0.1) c.color.set("#c8202f"); // red alliance
          else if (b > 0.9 && r < 0.1 && g < 0.1) c.color.set("#1d5fc4"); // blue alliance
          else if (Math.abs(r - 0.98) < 0.02 && Math.abs(g - 0.8) < 0.02 && Math.abs(b - 0.26) < 0.02) {
            c.color.set("#f6c400"); // FUEL: bright yellow foam ball (the CAD color shows washed out)
            c.userData.noCollide = true; // game pieces are pushed, not driven around
            c.userData.fuel = true;
            c.roughness = 0.85;
            c.metalness = 0;
            c.envMapIntensity = 0.35;
          }
          if (c.transparent) c.depthWrite = false; // clear panels no longer hide what is behind them
        }
        fixed.set(key, c);
        mat = c;
      }
      m.material = mat;
    });
    return s;
  }, [scene]);
  useEffect(() => {
    // Build the collision map once the field is in place, without holding up the first frame
    let cancelled = false;
    const t = setTimeout(() => {
      if (cancelled) return;
      field.updateMatrixWorld(true);
      const toField = new Matrix4().makeRotationX(-Math.PI / 2).multiply(field.matrixWorld.clone().invert());
      const skip = (m: Mesh) => Boolean((m.material as Material).userData?.noCollide);
      fieldPhysics.map = buildFieldMap(field as Object3D, toField, { l: FIELD_L, w: FIELD_W }, skip);
      const found = findBalls(field as Object3D, toField, (m) => Boolean((m.material as Material).userData?.fuel));
      balls.current = found;
      fieldPhysics.resetBalls = () => {
        resetBalls(found);
        invalidate();
      };
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
      fieldPhysics.map = null;
      fieldPhysics.robot = null;
      fieldPhysics.resetBalls = null;
      balls.current = [];
    };
  }, [field, invalidate]);

  // Play mode leaves out the field's small repeated hardware (tens of thousands of bolts)
  useEffect(() => {
    const size = new Vector3();
    field.traverse((o) => {
      if (!(o instanceof InstancedMesh) || (o.material as Material).userData?.fuel) return;
      if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
      o.geometry.boundingBox!.getSize(size);
      if (Math.max(size.x, size.y, size.z) < 0.15) o.visible = !lite;
    });
    invalidate();
  }, [field, lite, invalidate]);

  // The robot pushes FUEL; balls roll on, bounce and push each other
  const seen = useRef(0);
  useFrame((_, dt) => {
    const map = fieldPhysics.map;
    const list = balls.current;
    if (!map || list.length === 0) return;
    const robot = fieldPhysics.robot;
    const moved = robot && robot.at !== seen.current;
    if (robot) seen.current = robot.at;
    if (!moved && !list.some((b) => b.awake)) return;
    const busy = stepBalls(list, map, moved ? robot : null, Math.min(dt, 0.1));
    drawBalls(list);
    if (busy) invalidate();
  });
  return <primitive object={field} rotation-x={-Math.PI / 2} />;
}

/** Color where the floor meets the sky: fog, floor and the bottom of the sky dome all use it, so there is no seam */
const HORIZON = "#2a2c30";

const FLOOR = 90;
/** Floor material whose color goes from near-carpet gray at the field edge to the horizon color 20 m out */
function fadeFloor() {
  const n = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(n, n);
  const from = [0x4a, 0x4d, 0x52]; // sRGB
  const to = [0x2a, 0x2c, 0x30]; // HORIZON
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * FLOOR;
      const y = ((j + 0.5) / n - 0.5) * FLOOR;
      const dx = Math.max(0, Math.abs(x) - FIELD_L / 2);
      const dy = Math.max(0, Math.abs(y) - FIELD_W / 2);
      const t = Math.min(1, Math.hypot(dx, dy) / 20);
      const e = t * t * (3 - 2 * t);
      const k = (j * n + i) * 4;
      for (let ch = 0; ch < 3; ch++) img.data[k + ch] = from[ch] + (to[ch] - from[ch]) * e;
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return new MeshStandardMaterial({ map, roughness: 1, envMapIntensity: 0 });
}

/** Fog plus a soft sky dome while the field is shown, so the arena floor blends into the background */
function Atmosphere() {
  const get = useThree((s) => s.get);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const { scene } = get();
    const before = scene.fog;
    scene.fog = new Fog(HORIZON, 22, 75);
    invalidate();
    return () => {
      scene.fog = before;
      invalidate();
    };
  }, [get, invalidate]);
  const sky = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { bottom: { value: new Color(HORIZON) }, top: { value: new Color("#55595f") } },
        vertexShader: "varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader:
          "uniform vec3 bottom; uniform vec3 top; varying vec3 vP; void main() { float t = smoothstep(0.0, 0.55, vP.y); gl_FragColor = vec4(mix(bottom, top, t), 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
      }),
    [],
  );
  useEffect(() => () => sky.dispose(), [sky]);
  return (
    <mesh material={sky} renderOrder={-1} raycast={() => {}}>
      <sphereGeometry args={[150, 32, 16]} />
    </mesh>
  );
}

/** Generic FRC-size field (about 16.5 m × 8.1 m) drawn around the robot. Units are meters, Y up. */
export const FIELD_L = 16.54;
const L = FIELD_L;
export const FIELD_W = 8.07;
const W = FIELD_W;
const WALL = 0.5;
const STATION_H = 1.98;
const TAPE = "#e9e9e9";

function Tape({ points }: { points: [number, number, number][] }) {
  return <Line points={points} color={TAPE} lineWidth={2} />;
}

/** The real field; the simple field shows while it downloads */
export function FieldScene({ robot, lite = false }: { robot: Box3 | null; lite?: boolean }) {
  const floor = useMemo(() => fadeFloor(), []);
  useEffect(() => () => { floor.map?.dispose(); floor.dispose(); }, [floor]);
  if (!robot) return null;
  const cx = (robot.min.x + robot.max.x) / 2;
  const cz = (robot.min.z + robot.max.z) / 2;
  return (
    <Suspense fallback={<SimpleField robot={robot} />}>
      {/* The robot stands on open carpet next to the centre, not inside the game pieces */}
      <group position={[cx - ROBOT_SPOT[0], robot.min.y, cz - ROBOT_SPOT[1]]}>
        <RealField lite={lite} />
        {/* Carpet under the field model, so no gaps show through its simplified edges */}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.03}>
          <planeGeometry args={[L + 0.1, W + 0.1]} />
          <meshStandardMaterial color="#55595e" roughness={1} />
        </mesh>
        {/* Arena floor: carpet gray at the field edge, fading smoothly into the horizon color */}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.08} material={floor} raycast={() => {}}>
          <planeGeometry args={[FLOOR, FLOOR]} />
        </mesh>
        <mesh rotation-x={-Math.PI / 2} position-y={-0.09} raycast={() => {}}>
          <circleGeometry args={[180, 96]} />
          <meshStandardMaterial color={HORIZON} roughness={1} envMapIntensity={0} />
        </mesh>
        <Grid position={[0, -0.07, 0]} infiniteGrid cellSize={1} cellThickness={0.5} cellColor="#3a3d42" sectionSize={5} sectionThickness={0.8} sectionColor="#484b51" fadeDistance={40} fadeStrength={3} followCamera={false} />
        <Atmosphere />
      </group>
    </Suspense>
  );
}

function SimpleField({ robot }: { robot: Box3 | null }) {
  if (!robot) return null;
  const cx = (robot.min.x + robot.max.x) / 2;
  const cz = (robot.min.z + robot.max.z) / 2;
  const y = robot.min.y - 0.002; // carpet just under the wheels
  const t = 0.003; // tape height above the carpet
  return (
    <group position={[cx, y, cz]}>
      {/* Carpet */}
      <mesh rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[L, W]} />
        <meshStandardMaterial color="#5a5e63" roughness={0.95} />
      </mesh>
      {/* Area outside the field */}
      <mesh rotation-x={-Math.PI / 2} position-y={-0.01}>
        <planeGeometry args={[L + 8, W + 8]} />
        <meshStandardMaterial color="#2e3034" roughness={1} />
      </mesh>
      {/* Tape: centre line, starting lines, outline */}
      <Tape points={[[0, t, -W / 2], [0, t, W / 2]]} />
      <Tape points={[[-L / 2 + 3.0, t, -W / 2], [-L / 2 + 3.0, t, W / 2]]} />
      <Tape points={[[L / 2 - 3.0, t, -W / 2], [L / 2 - 3.0, t, W / 2]]} />
      <Tape points={[[-L / 2, t, -W / 2], [L / 2, t, -W / 2], [L / 2, t, W / 2], [-L / 2, t, W / 2], [-L / 2, t, -W / 2]]} />
      {/* Side rails: aluminum base with clear polycarbonate */}
      {[-1, 1].map((s) => (
        <group key={s} position={[0, 0, s * (W / 2 + 0.03)]}>
          <mesh position-y={0.06}>
            <boxGeometry args={[L, 0.12, 0.06]} />
            <meshStandardMaterial color="#8d939a" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position-y={WALL / 2}>
            <boxGeometry args={[L, WALL, 0.02]} />
            <meshStandardMaterial color="#cfe3f0" transparent opacity={0.18} roughness={0.1} />
          </mesh>
        </group>
      ))}
      {/* Alliance walls: red and blue driver stations */}
      {([[-1, "#c62828"], [1, "#1565c0"]] as const).map(([s, color]) => (
        <group key={color} position={[s * (L / 2 + 0.05), 0, 0]}>
          <mesh position-y={0.5}>
            <boxGeometry args={[0.1, 1.0, W]} />
            <meshStandardMaterial color={color} roughness={0.6} />
          </mesh>
          <mesh position-y={1.0 + (STATION_H - 1.0) / 2}>
            <boxGeometry args={[0.04, STATION_H - 1.0, W]} />
            <meshStandardMaterial color="#cfe3f0" transparent opacity={0.18} roughness={0.1} />
          </mesh>
          {[-1, 0, 1].map((k) => (
            <mesh key={k} position={[s * -0.08, 1.05, k * (W / 3)]}>
              <boxGeometry args={[0.04, 0.12, 1.2]} />
              <meshStandardMaterial color="#1b1c1f" />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}
