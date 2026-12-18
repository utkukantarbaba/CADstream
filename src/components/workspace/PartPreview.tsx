"use client";
import { Bounds, OrbitControls } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { EdgesGeometry } from "three";
import type { CadModel } from "@/lib/cad-model";
import { ViewerBoundary } from "./ViewerBoundary";

/** The selected part on its own, in a small view you can rotate and zoom */
export function PartPreview({ model, part, big = false, onOpen }: {
  model: CadModel; part: number; big?: boolean;
  /** Called on a click (not a drag) on the small preview */
  onOpen?: () => void;
}) {
  const down = useRef<[number, number] | null>(null);
  const meshes = useMemo(() => model.partMeshes(part), [model, part]);
  const edges = useMemo(() => meshes.map((m) => new EdgesGeometry(m.geometry, 30)), [meshes]);
  useEffect(() => () => {
    for (const m of meshes) {
      m.geometry.dispose();
      m.material.dispose();
    }
    for (const e of edges) e.dispose();
  }, [meshes, edges]);

  return (
    <div className={`relative overflow-hidden rounded-lg bg-[radial-gradient(ellipse_at_top,#55585e_0%,#2b2d31_100%)] ${big ? "h-full" : "h-48 cursor-zoom-in"}`}
      onPointerDown={(e) => { down.current = [e.clientX, e.clientY]; }}
      onPointerUp={(e) => {
        const d = down.current;
        if (onOpen && d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) < 5) onOpen();
      }}>
      <ViewerBoundary compact resetKey={String(part)}>
      <Canvas dpr={[1, 2]} frameloop="demand" camera={{ position: [1, 0.8, 1], fov: 40, near: 0.0001, far: 100 }}>
        <ambientLight intensity={0.6} />
        <directionalLight position={[3, 5, 4]} intensity={1.6} />
        <directionalLight position={[-4, 2, -3]} intensity={0.6} />
        <hemisphereLight args={["#ffffff", "#555555", 0.6]} />
        <Bounds fit clip observe margin={1.3} key={part}>
          <group>
            {meshes.map((m, i) => (
              <group key={i}>
                <mesh geometry={m.geometry} material={m.material} />
                <lineSegments geometry={edges[i]}>
                  <lineBasicMaterial color="#1a1a1a" />
                </lineSegments>
              </group>
            ))}
          </group>
        </Bounds>
        <OrbitControls makeDefault />
      </Canvas>
      </ViewerBoundary>
      <span className="pointer-events-none absolute bottom-1.5 left-2 text-[10px] text-neutral-400">
        {big ? "Drag to rotate · right-drag to pan · scroll to zoom" : "Click to enlarge · drag to rotate"}
      </span>
    </div>
  );
}
