"use client";
import { Line } from "@react-three/drei";
import type { Box3 } from "three";

/** Generic FRC-size field (about 16.5 m × 8.1 m) drawn around the robot. Units are meters, Y up. */
const L = 16.54;
const W = 8.07;
const WALL = 0.5;
const STATION_H = 1.98;
const TAPE = "#e9e9e9";

function Tape({ points }: { points: [number, number, number][] }) {
  return <Line points={points} color={TAPE} lineWidth={2} />;
}

export function FieldScene({ robot }: { robot: Box3 | null }) {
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
