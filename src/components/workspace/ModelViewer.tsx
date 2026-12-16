"use client";
import { Bounds, Html, OrbitControls, useGLTF } from "@react-three/drei";
import { Canvas, type ThreeEvent } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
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
import { KIND_COLOR, type Note, type Vec3 } from "@/lib/types";

type Props = {
  url: string | null;
  pins: Note[];
  selectedNoteId: string | null;
  onSelectNote: (id: string) => void;
  pinMode: boolean;
  onPlacePin: (p: Vec3) => void;
  zUp: boolean;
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
    const mat = material.clone() as Material & { side: Side };
    mat.side = DoubleSide;
    out.add(new Mesh(merged, mat));
  }
  return out.children.length ? out : scene;
}

function Model({ url, pinMode, onPlacePin }: { url: string; pinMode: boolean; onPlacePin: (p: Vec3) => void }) {
  const { scene } = useGLTF(url);
  // Her görüntü için ayrı, birleştirilmiş kopya: orijinal önbellekteki sahne bozulmasın
  const cloned = useMemo(() => optimize(scene.clone(true)), [scene]);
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

function Pins({ pins, selectedNoteId, onSelectNote }: Pick<Props, "pins" | "selectedNoteId" | "onSelectNote">) {
  return (
    <>
      {pins.map((n, i) =>
        n.position ? (
          <Html key={n.id} position={[n.position.x, n.position.y, n.position.z]} center zIndexRange={[20, 0]}>
            <button
              onClick={() => onSelectNote(n.id)}
              title={n.body.slice(0, 80)}
              className="flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-slate-950 shadow"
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
    <div className={`relative h-full w-full ${props.pinMode ? "cursor-crosshair" : ""}`}>
      {!props.url && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-slate-400">
          Henüz model yok. Takım sahibi Onshape bağlantısını kurduğunda robot burada görünecek.
        </div>
      )}
      <Canvas
        camera={{ position: [1.5, 1.2, 1.5], fov: 45, near: 0.001, far: 1000 }}
        dpr={[1, 1.5]}
        frameloop="demand"
      >
        <color attach="background" args={["#0b1020"]} />
        <ambientLight intensity={0.6} />
        <directionalLight position={[5, 8, 5]} intensity={1.6} />
        <directionalLight position={[-5, -3, -4]} intensity={0.5} />
        <hemisphereLight args={["#dbeafe", "#1e293b", 0.5]} />
        {props.url && (
          <Suspense
            fallback={
              <Html center>
                <span className="whitespace-nowrap text-slate-300">Model yükleniyor…</span>
              </Html>
            }
          >
            <Bounds fit clip observe margin={1.2} key={props.url}>
              <group ref={groupRef} rotation={props.zUp ? [-Math.PI / 2, 0, 0] : [0, 0, 0]}>
                <Model url={props.url} pinMode={props.pinMode} onPlacePin={props.onPlacePin} />
                <Pins pins={props.pins} selectedNoteId={props.selectedNoteId} onSelectNote={props.onSelectNote} />
              </group>
            </Bounds>
          </Suspense>
        )}
        <gridHelper args={[10, 50, "#334155", "#1e293b"]} />
        <OrbitControls makeDefault />
      </Canvas>
      {props.pinMode && (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded bg-sky-600 px-3 py-1 text-sm">
          Notu iğnelemek için modelde bir noktaya tıkla
        </div>
      )}
    </div>
  );
}
