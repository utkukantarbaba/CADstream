"use client";
import { Bounds, Environment, Html, Lightformer, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import {
  BufferAttribute,
  type BufferGeometry,
  type Color,
  DoubleSide,
  Group,
  type Material,
  Matrix4,
  Mesh,
  type Object3D,
  type Side,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { acceleratedRaycast, computeBoundsTree, type MeshBVH } from "three-mesh-bvh";
import { KIND_COLOR, type Note, type Vec3 } from "@/lib/types";

/** ?still in the URL keeps the camera fixed after the first fit (used for screenshots) */
const STILL = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("still");

type Props = {
  url: string | null;
  pins: Note[];
  selectedNoteId: string | null;
  onSelectNote: (id: string) => void;
  pinMode: boolean;
  onPlacePin: (p: Vec3) => void;
  /** Placed but not yet posted pin, shown on the model right away */
  pendingPin?: Vec3 | null;
  zUp: boolean;
  onReady?: () => void;
  /** Text shown while there is no model; null shows nothing */
  emptyText?: string | null;
};

/**
 * Yüzlerce parçalı CAD modelini hızlı çizmek için aynı malzemeyi kullanan tüm yüzeyleri
 * tek geometride birleştirir (binlerce çizim çağrısı -> birkaç tane). Eskiz çizgileri ve
 * noktalar atlanır; yalnızca katı yüzeyler gösterilir.
 */
function optimize(scene: Object3D): Object3D {
  scene.updateMatrixWorld(true);
  const rootInv = new Matrix4().copy(scene.matrixWorld).invert();
  const groups = new Map<string, { material: Material; geoms: BufferGeometry[] }>();
  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const g = mesh.geometry.clone();
    g.applyMatrix4(new Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld));
    for (const name of Object.keys(g.attributes)) {
      if (name !== "position" && name !== "normal") g.deleteAttribute(name);
    }
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.index) {
      const n = g.attributes.position.count;
      g.setIndex(new BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
    }
    const geo = g;
    const mat = mesh.material as Material & { color?: Color };
    const key = mat.color ? mat.color.getHexString() + (mat.transparent ? "t" : "") : mat.uuid;
    const entry = groups.get(key) ?? { material: mat, geoms: [] };
    entry.geoms.push(geo);
    groups.set(key, entry);
  });
  const out = new Group();
  for (const { material, geoms } of groups.values()) {
    const merged = mergeGeometries(geoms, false);
    if (!merged) continue;
    const mat = material.clone() as Material & { side: Side; roughness?: number; metalness?: number };
    mat.side = DoubleSide;
    // Onshape'teki gibi hafif parlak, metalimsi görünüm
    if (mat.roughness !== undefined) mat.roughness = 0.45;
    if (mat.metalness !== undefined) mat.metalness = 0.2;
    out.add(new Mesh(merged, mat));
  }
  return out.children.length ? out : scene;
}

function Model({
  url,
  pinMode,
  onPlacePin,
  onReady,
}: {
  url: string;
  pinMode: boolean;
  onPlacePin: (p: Vec3) => void;
  onReady?: () => void;
}) {
  const { scene } = useGLTF(url);
  // Her görüntü için ayrı, birleştirilmiş kopya: orijinal önbellekteki sahne bozulmasın
  const cloned = useMemo(() => optimize(scene.clone(true)), [scene]);
  useEffect(() => {
    onReady?.();
  }, [cloned, onReady]);
  // Large assemblies have millions of triangles; a plain raycast freezes the page for
  // seconds on every click. Build a BVH once, the first time pin mode is turned on.
  useEffect(() => {
    if (!pinMode) return;
    cloned.traverse((o) => {
      const m = o as Mesh;
      const g = m.geometry as BufferGeometry & { boundsTree?: MeshBVH };
      if (!m.isMesh || g.boundsTree) return;
      g.boundsTree = computeBoundsTree.call(g) as MeshBVH;
      m.raycast = acceleratedRaycast;
    });
  }, [pinMode, cloned]);
  return (
    <primitive
      object={cloned}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (!pinMode) return;
        e.stopPropagation();
        // İğneyi modelin yerel koordinatında sakla (döndürme/yeniden yüklemede yerinde kalsın)
        const parent = cloned.parent as Group | null;
        const local = parent ? parent.worldToLocal(e.point.clone()) : e.point;
        onPlacePin({ x: local.x, y: local.y, z: local.z });
      }}
    />
  );
}

function Pins({ pins, selectedNoteId, onSelectNote, pendingPin }: Pick<Props, "pins" | "selectedNoteId" | "onSelectNote" | "pendingPin">) {
  return (
    <>
      {pendingPin && (
        <Html position={[pendingPin.x, pendingPin.y, pendingPin.z]} center zIndexRange={[25, 0]}>
          <div className="pointer-events-none relative flex h-7 w-7 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-[var(--accent)] opacity-60" />
            <span className="relative flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[var(--accent)] text-xs font-bold text-neutral-950 shadow">+</span>
          </div>
        </Html>
      )}
      {pins.map((n, i) =>
        n.position ? (
          <Html key={n.id} position={[n.position.x, n.position.y, n.position.z]} center zIndexRange={[20, 0]}>
            <button
              onClick={() => onSelectNote(n.id)}
              title={n.body.slice(0, 80)}
              className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-neutral-950 shadow"
              style={{
                background: KIND_COLOR[n.kind],
                transform: selectedNoteId === n.id ? "scale(1.4)" : undefined,
                opacity: n.resolved ? 0.45 : 1,
              }}
            >
              {i + 1}
            </button>
          </Html>
        ) : null,
      )}
    </>
  );
}

export default function ModelViewer(props: Props) {
  const groupRef = useRef<Group>(null);
  return (
    <div
      className={`relative h-full w-full bg-[radial-gradient(ellipse_at_top,#62656b_0%,#3a3c41_50%,#1c1d20_100%)] ${props.pinMode ? "cursor-crosshair" : ""}`}
    >
      {!props.url && props.emptyText !== null && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-neutral-300">
          {props.emptyText ?? "No model yet. The robot will appear here once the owner connects Onshape."}
        </div>
      )}
      <Canvas
        camera={{ position: [1.5, 1.2, 1.5], fov: 45, near: 0.001, far: 1000 }}
        dpr={[1, 1.5]}
        frameloop="demand"
        gl={{ alpha: true, antialias: true }}
      >
        <ambientLight intensity={0.35} />
        <directionalLight position={[5, 8, 5]} intensity={1.4} />
        <directionalLight position={[-6, 4, -4]} intensity={0.6} color="#ffffff" />
        <hemisphereLight args={["#ffffff", "#6b6b6b", 0.7]} />
        {/* Stüdyo ışığı yansımaları (dışarıdan dosya indirmez) */}
        <Environment resolution={128}>
          <Lightformer intensity={2} position={[0, 5, -9]} scale={[10, 10, 1]} />
          <Lightformer intensity={1.5} position={[-5, 1, -1]} rotation-y={Math.PI / 2} scale={[20, 2, 1]} />
          <Lightformer intensity={1.5} position={[5, 1, 1]} rotation-y={-Math.PI / 2} scale={[20, 2, 1]} />
          <Lightformer intensity={1} position={[0, 8, 0]} rotation-x={Math.PI / 2} scale={[10, 10, 1]} />
        </Environment>
        {props.url && (
          <Suspense fallback={null}>
            <Bounds fit clip observe={!STILL} margin={1.2} key={props.url}>
              <group ref={groupRef} rotation={props.zUp ? [-Math.PI / 2, 0, 0] : [0, 0, 0]}>
                <Model url={props.url} pinMode={props.pinMode} onPlacePin={props.onPlacePin} onReady={props.onReady} />
                <Pins pins={props.pins} selectedNoteId={props.selectedNoteId} onSelectNote={props.onSelectNote} pendingPin={props.pendingPin} />
              </group>
            </Bounds>
          </Suspense>
        )}
        <gridHelper args={[10, 50, "#6d7076", "#4a4c51"]} />
        <OrbitControls makeDefault />
      </Canvas>
      {props.pinMode && (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-[var(--accent-fg)] shadow-lg">
          Click a point on the model to pin your note
        </div>
      )}
      {!props.pinMode && props.pendingPin && (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-white/95 px-4 py-1.5 text-sm font-medium text-neutral-800 shadow-lg">
          📍 Pin placed. Write your note on the right and press Post.
        </div>
      )}
    </div>
  );
}
