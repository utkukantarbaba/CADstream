"use client";
import { Grid, Line, useGLTF } from "@react-three/drei";
import { Suspense, useMemo } from "react";
import { type Box3, type Material, type Mesh, MeshStandardMaterial, Vector3 } from "three";

const CARPET_MAT = new MeshStandardMaterial();

/** Official 2026 field (FIRST's Onshape CAD, simplified and compressed once; Z up, origin at field centre) */
const FIELD_URL = "/field/rebuilt-2026-hd.glb";
/** Where the robot is placed on the field, x along the field and z across it (meters, from the centre) */
export const ROBOT_SPOT: [number, number] = [0, 2.6];

function RealField() {
  const { scene } = useGLTF(FIELD_URL);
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
          c.roughness = 1;
          c.polygonOffset = true; // tape and lines lying on the carpet win the depth test (no flicker)
          c.polygonOffsetFactor = 2;
          c.polygonOffsetUnits = 2;
        } else {
          const { r, g, b } = c.color;
          if (r > 0.9 && g < 0.1 && b < 0.1) c.color.set("#c8202f"); // red alliance
          else if (b > 0.9 && r < 0.1 && g < 0.1) c.color.set("#1d5fc4"); // blue alliance
          if (c.transparent) c.depthWrite = false; // clear panels no longer hide what is behind them
        }
        fixed.set(key, c);
        mat = c;
      }
      m.material = mat;
    });
    return s;
  }, [scene]);
  return <primitive object={field} rotation-x={-Math.PI / 2} />;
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
export function FieldScene({ robot }: { robot: Box3 | null }) {
  if (!robot) return null;
  const cx = (robot.min.x + robot.max.x) / 2;
  const cz = (robot.min.z + robot.max.z) / 2;
  return (
    <Suspense fallback={<SimpleField robot={robot} />}>
      {/* The robot stands on open carpet next to the centre, not inside the game pieces */}
      <group position={[cx - ROBOT_SPOT[0], robot.min.y, cz - ROBOT_SPOT[1]]}>
        <RealField />
        {/* Carpet under the field model, so no gaps show through its simplified edges */}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.03}>
          <planeGeometry args={[L + 0.4, W + 0.4]} />
          <meshStandardMaterial color="#55595e" roughness={1} />
        </mesh>
        {/* Arena floor that fades into the background instead of ending at a hard edge */}
        <mesh rotation-x={-Math.PI / 2} position-y={-0.08}>
          <circleGeometry args={[60, 64]} />
          <meshStandardMaterial color="#2b2d31" roughness={1} />
        </mesh>
        <Grid position={[0, -0.07, 0]} infiniteGrid cellSize={1} cellThickness={0.5} cellColor="#3a3d42" sectionSize={5} sectionThickness={0.8} sectionColor="#484b51" fadeDistance={45} fadeStrength={2} followCamera={false} />
        <fog attach="fog" args={["#26282c", 30, 70]} />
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
