"use client";
import { Box, Camera, Loader2, Rotate3d, ChevronUp, Eye, EyeOff, Folder, Grid2x2, LandPlot, ListTree, MapPin, Maximize2, MousePointer2, Move, PenLine, RotateCcw, Ruler, SquareSplitHorizontal, Video, X } from "lucide-react";
import {
  Bounds,
  Environment,
  Grid,
  Html,
  Lightformer,
  Line,
  OrbitControls,
  OrthographicCamera,
  PerspectiveCamera,
  useBounds,
  useGLTF,
} from "@react-three/drei";
import { Canvas, type ThreeEvent, useThree } from "@react-three/fiber";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Box3, type Group, type Object3D, type PerspectiveCamera as PerspectiveCameraT, Plane, Vector3 } from "three";
import { CadModel, type PartMeasure, partsUnder, samePartName, type TreeNode } from "@/lib/cad-model";
import { buildKindTree, defaultNameShare } from "@/lib/part-groups";
import { type JointSetting, type JointSettings, type JointValue, poseMatrices, type ViewJoint, viewJoints } from "@/lib/joint-pose";
import type { Kinematics } from "@/lib/kinematics";
import { FIELD_L, FIELD_W, FieldScene, ROBOT_SPOT } from "./FieldScene";
import { PartPreview } from "./PartPreview";
import { type Drive, RobotDrive } from "./RobotDrive";
import { ViewerBoundary } from "./ViewerBoundary";
import { type CamView, KIND_COLOR, type Note, type Vec3 } from "@/lib/types";

/** ?still in the URL keeps the camera fixed after the first fit (used for screenshots) */
const STILL = typeof window !== "undefined" && new URLSearchParams(window.location.search).has("still");

type Props = {
  url: string | null;
  pins: Note[];
  selectedNoteId: string | null;
  onSelectNote: (id: string) => void;
  pinMode: boolean;
  onPlacePin: (p: Vec3, partName: string | null) => void;
  /** Filled in by the viewer so the workspace can save and restore views */
  handleRef?: React.RefObject<ViewerHandle | null>;
  /** Placed but not yet posted pin, shown on the model right away */
  pendingPin?: Vec3 | null;
  zUp: boolean;
  onReady?: () => void;
  /** Text shown while there is no model; null shows nothing */
  emptyText?: string | null;
  /** The 3D view failed (no WebGL, or the model could not be read); the viewer shows its own message */
  onFail?: (message: string) => void;
  /** Shown first in the bottom toolbar (the workspace puts its Comment button here) */
  toolbarStart?: React.ReactNode;
  /** Moving joints of the assembly this model was exported from */
  kinematics?: Kinematics | null;
  /** Reads the joints for an older model (owner only, 1 Onshape call); left out when that isn't possible */
  onLoadJoints?: () => Promise<void>;
  /** The team's own joint names and limits */
  jointSettings?: JointSettings | null;
  /** Saves a joint's name and limits (owner only); null puts it back to the Onshape default */
  onSaveJointSetting?: (id: string, setting: JointSetting | null) => Promise<void>;
};

/** "orbit" = clicks only move the camera, nothing gets selected */
type Mode = "select" | "measure" | "orbit" | "move";
type Axis = "x" | "y" | "z";
type Section = { axis: Axis; t: number; flip: boolean } | null;
type ViewName = "iso" | "front" | "back" | "left" | "right" | "top" | "bottom";

const VIEWS: Record<ViewName, [number, number, number]> = {
  iso: [1, 0.8, 1],
  front: [0, 0, 1],
  back: [0, 0, -1],
  right: [1, 0, 0],
  left: [-1, 0, 0],
  top: [0, 1, 0.0001],
  bottom: [0, -1, 0.0001],
};

type FieldShotId = "robot" | "low" | "red" | "blue" | "broadcast" | "top";
const FIELD_SHOTS: { id: FieldShotId; label: string }[] = [
  { id: "robot", label: "Robot close-up" },
  { id: "low", label: "Low, bumper height" },
  { id: "red", label: "Red driver station" },
  { id: "blue", label: "Blue driver station" },
  { id: "broadcast", label: "Broadcast (stands)" },
  { id: "top", label: "Top down" },
];

type ViewApi = {
  view: (v: ViewName) => void;
  fitBox: (box: Box3 | null) => void;
  get: () => CamView;
  set: (v: CamView) => void;
  capture: (scale?: number, clean?: boolean, width?: number) => string;
};

/** What the workspace can ask of the viewer */
export type ViewerHandle = {
  /** Current camera, to save with a note */
  getView: () => CamView | null;
  /** Fly to a saved camera */
  setView: (v: CamView) => void;
  /** PNG of the current 3D view (pins and overlays not included) */
  capture: () => string | null;
  /** The model alone with its edge lines on a transparent background (no floor grid), for project cards; null in field view */
  capturePreview: () => Promise<string | null>;
  /** Select and frame the parts with this name; returns how many were found */
  focusPart: (name: string) => number;
};

/** Loads the glTF and turns it into a pickable CAD model */
function Model({ url, onModel, onClickModel }: {
  url: string;
  onModel: (m: CadModel | null) => void;
  onClickModel: (e: ThreeEvent<MouseEvent>, model: CadModel) => void;
}) {
  const { scene } = useGLTF(url);
  const model = useMemo(() => new CadModel(scene.clone(true)), [scene]);
  const down = useRef<[number, number] | null>(null);
  useEffect(() => {
    onModel(model);
    // Build the raycast structure once the first frame is on screen
    const t = setTimeout(() => model.ensureBvh(), 600);
    return () => {
      clearTimeout(t);
      onModel(null);
    };
  }, [model, onModel]);
  return (
    <primitive
      object={model.root}
      onPointerDown={(e: ThreeEvent<PointerEvent>) => (down.current = [e.clientX, e.clientY])}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        // Ignore the click that ends a drag (orbiting the camera)
        const d = down.current;
        if (d && Math.hypot(e.clientX - d[0], e.clientY - d[1]) > 5) return;
        onClickModel(e, model);
      }}
    />
  );
}

/** Camera helpers that need the Bounds context */
function ViewController({ apiRef, model, ortho, setOrtho }: {
  apiRef: React.RefObject<ViewApi | null>; model: CadModel | null; ortho: boolean; setOrtho: (v: boolean) => void;
}) {
  const bounds = useBounds();
  const camera = useThree((s) => s.camera);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  // A saved view that needs the other camera type: applied once the camera has switched
  const pendingView = useRef<CamView | null>(null);
  const invalidate = useThree((s) => s.invalidate);
  const controls = useThree((s) => s.controls) as unknown as { target: Vector3 } | null;
  const worldBox = useCallback(
    (b: Box3) => b.clone().applyMatrix4(model!.root.matrixWorld),
    [model],
  );
  useEffect(() => {
    apiRef.current = {
      view: (v) => {
        if (!model) return;
        bounds.refresh(worldBox(model.box));
        const { center, distance } = bounds.getSize();
        const dir = new Vector3(...VIEWS[v]).normalize();
        bounds.to({ position: center.clone().addScaledVector(dir, distance).toArray(), target: center.toArray() });
        if (ortho) bounds.fit();
        invalidate();
      },
      fitBox: (box) => {
        if (!model) return;
        const target = controls?.target ?? new Vector3();
        const dir = camera.position.clone().sub(target).normalize();
        bounds.refresh(worldBox(box && !box.isEmpty() ? box : model.box));
        const { center, distance } = bounds.getSize();
        // A single small part would fill the whole screen: leave some room around it
        bounds.to({ position: center.clone().addScaledVector(dir, distance * (box ? 1.8 : 1)).toArray(), target: center.toArray() });
        if (ortho) bounds.fit();
        invalidate();
      },
      get: () => {
        const t = controls?.target ?? new Vector3();
        const r = (n: number) => Math.round(n * 1e5) / 1e5;
        return {
          p: [r(camera.position.x), r(camera.position.y), r(camera.position.z)],
          t: [r(t.x), r(t.y), r(t.z)],
          o: ortho,
          ...(ortho ? { z: r(camera.zoom) } : {}),
        };
      },
      set: (v) => {
        if (v.o !== ortho) {
          pendingView.current = v;
          setOrtho(v.o);
          return;
        }
        if (model) bounds.refresh(worldBox(model.box)); // resets the animation start to the current camera
        bounds.moveTo(v.p).lookAt({ target: v.t });
        if (v.o && v.z) {
          camera.zoom = v.z;
          camera.updateProjectionMatrix();
        }
        invalidate();
      },
      capture: (scale = 1, clean = false, width?: number) => {
        // clean: hide helpers such as the floor grid so only the model is drawn
        const hiddenNow: Object3D[] = [];
        if (clean) {
          scene.traverse((o) => {
            if (o.userData.noCapture && o.visible) {
              o.visible = false;
              hiddenNow.push(o);
            }
          });
        }
        const prev = gl.getPixelRatio();
        const w = gl.domElement.clientWidth;
        // width: an exact picture width in pixels, whatever the screen's pixel density
        const k = width ? Math.max(0.5, Math.min(width, 4096) / Math.max(1, w)) : Math.max(1, Math.min(scale * prev, 4096 / Math.max(1, w)));
        if (k !== prev) gl.setPixelRatio(k);
        gl.render(scene, camera);
        const url = gl.domElement.toDataURL("image/png");
        for (const o of hiddenNow) o.visible = true;
        if (k !== prev) gl.setPixelRatio(prev);
        if (k !== prev || hiddenNow.length) invalidate();
        return url;
      },
    };
  }, [apiRef, bounds, camera, controls, gl, invalidate, model, ortho, scene, setOrtho, worldBox]);
  // Switching between perspective and orthographic: frame the model again
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => {
      const v = pendingView.current;
      pendingView.current = null;
      if (v) apiRef.current?.set(v);
      else apiRef.current?.view("iso");
    }, 30);
    return () => clearTimeout(t);
  }, [ortho, apiRef]);
  return null;
}

/** Pushes viewer state into the model and redraws (the canvas only renders on demand) */
function SceneSync({ model, hidden, selected, edges, planes, pose }: {
  model: CadModel | null; hidden: Set<number>; selected: Set<number>; edges: boolean; planes: Plane[]; pose: unknown;
}) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, [pose, invalidate]);
  useEffect(() => {
    model?.setHidden(hidden);
    invalidate();
  }, [model, hidden, invalidate]);
  useEffect(() => {
    model?.setSelected(selected);
    invalidate();
  }, [model, selected, invalidate]);
  useEffect(() => {
    model?.setEdgesVisible(edges);
    invalidate();
  }, [model, edges, invalidate]);
  useEffect(() => {
    model?.setClipping(planes);
    invalidate();
  }, [model, planes, invalidate]);
  return null;
}

function Measure({ points }: { points: Vector3[] }) {
  if (points.length === 0) return null;
  const mid = points.length === 2 ? points[0].clone().add(points[1]).multiplyScalar(0.5) : null;
  const mm = points.length === 2 ? points[0].distanceTo(points[1]) * 1000 : 0;
  return (
    <>
      {points.length === 2 && <Line points={points} color="#4aff28" lineWidth={2.5} depthTest={false} renderOrder={10} />}
      {points.map((p, i) => (
        <Html key={i} position={p} center zIndexRange={[30, 0]}>
          <span className="pointer-events-none block h-3 w-3 rounded-full border-2 border-neutral-950 bg-[var(--accent)]" />
        </Html>
      ))}
      {mid && (
        <Html position={mid} center zIndexRange={[31, 0]}>
          <span className="pointer-events-none whitespace-nowrap rounded-md bg-neutral-950 px-2 py-1 font-mono text-xs font-semibold text-[var(--accent)] shadow-lg">
            {mm >= 1000 ? `${(mm / 1000).toFixed(3)} m` : `${mm.toFixed(1)} mm`}
          </span>
        </Html>
      )}
    </>
  );
}

/** Onshape axes: glTF is Y-up, Onshape is Z-up (X = x, Y = -z, Z = y) unless the model is shown Z-up */
function axes(v: Vector3, zUp: boolean): [number, number, number] {
  return zUp ? [v.x, v.y, v.z] : [v.x, -v.z, v.y];
}
const fmt = (m: number) => (Math.abs(m) >= 1 ? `${m.toFixed(3)} m` : `${(m * 1000).toFixed(1)} mm`);

function Dist({ label, color, a, b, zUp, strong = false }: { label: string; color: string; a: Vector3; b: Vector3; zUp: boolean; strong?: boolean }) {
  const d = axes(b.clone().sub(a), zUp);
  return (
    <div className="grid grid-cols-[auto_1fr] items-baseline gap-x-3">
      <span className="flex items-center gap-1.5 text-neutral-400"><span className="h-0.5 w-3" style={{ background: color }} />{label}</span>
      <span className={`text-right font-mono ${strong ? "text-base font-semibold text-[var(--accent)]" : "text-white"}`}>{fmt(a.distanceTo(b))}</span>
      <span className="col-span-2 mt-0.5 grid grid-cols-3 gap-1 text-right font-mono text-[11px] text-neutral-400">
        {(["X", "Y", "Z"] as const).map((ax, i) => (
          <span key={ax} className="rounded bg-white/5 px-1.5 py-0.5"><span className="text-neutral-500">Δ{ax} </span>{fmt(Math.abs(d[i]))}</span>
        ))}
      </span>
    </div>
  );
}

function MeasurePanel({ kind, setKind, points, parts, result, zUp, onClose }: {
  kind: "parts" | "points"; setKind: (k: "parts" | "points") => void; points: Vector3[]; parts: string[];
  result: PartMeasure | null; zUp: boolean; onClose: () => void;
}) {
  const tab = (k: "parts" | "points", label: string) => (
    <button className={`rounded-md px-2 py-0.5 ${kind === k ? "bg-[var(--accent)] font-semibold text-neutral-950" : "text-neutral-300 hover:bg-white/10"}`} onClick={() => setKind(k)}>{label}</button>
  );
  return (
    <div className="absolute left-1/2 top-3 z-20 w-[22rem] max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded-xl bg-neutral-950/90 p-3 text-xs text-neutral-300 shadow-xl ring-1 ring-white/10 backdrop-blur">
      <div className="flex items-center gap-1">
        <span className="mr-1 font-semibold text-white">Measure</span>
        {tab("parts", "Part to part")}
        {tab("points", "Point to point")}
        <button className="ml-auto rounded-md px-1.5 text-neutral-400 hover:text-white" onClick={onClose} aria-label="Close measure"><X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /></button>
      </div>
      <div className="mt-2.5 space-y-2">
        {kind === "points" ? (
          points.length === 2 ? <Dist label="Distance" color="#4aff28" a={points[0]} b={points[1]} zUp={zUp} strong />
            : <p className="text-neutral-400">{points.length === 1 ? "Click the second point." : "Click two points on the model."}</p>
        ) : (
          <>
            <div className="space-y-0.5">
              <div className="truncate"><span className="text-neutral-500">A </span><span className="text-white">{parts[0] ?? "click the first part"}</span></div>
              <div className="truncate"><span className="text-neutral-500">B </span><span className="text-white">{parts[1] ?? (parts[0] ? "click the second part" : "")}</span></div>
            </div>
            {result && (
              <div className="space-y-2 border-t border-white/10 pt-2">
                <Dist label="Min distance" color="#4aff28" a={result.min[0]} b={result.min[1]} zUp={zUp} strong />
                <Dist label="Center distance" color="#ffffff" a={result.center[0]} b={result.center[1]} zUp={zUp} />
                <Dist label="Max distance" color="#ff9f1c" a={result.max[0]} b={result.max[1]} zUp={zUp} />
                <p className="text-[10px] text-neutral-500">Centers are bounding-box centers. ΔX/Y/Z use Onshape axes. Click another part to start over.</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function PartMeasureLines({ m }: { m: PartMeasure }) {
  const pairs: [Vector3[], string, boolean][] = [[m.min, "#4aff28", false], [m.center, "#ffffff", true], [m.max, "#ff9f1c", true]];
  return (
    <>
      {pairs.map(([pts, color, dashed]) => (
        <group key={color}>
          {pts[0].distanceTo(pts[1]) > 1e-6 && (
            <Line points={pts} color={color} lineWidth={2} dashed={dashed} dashSize={0.01} gapSize={0.006} depthTest={false} renderOrder={10} />
          )}
          {pts.map((p, i) => (
            <Html key={i} position={p} center zIndexRange={[30, 0]}>
              <span className="pointer-events-none block h-2.5 w-2.5 rounded-full border-2 border-neutral-950" style={{ background: color }} />
            </Html>
          ))}
        </group>
      ))}
    </>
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
                transform: selectedNoteId === n.id ? "scale(1.35)" : undefined,
                boxShadow: selectedNoteId === n.id ? "0 0 0 4px rgba(74,255,40,0.45), 0 2px 8px rgba(0,0,0,0.4)" : undefined,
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

const btn = "flex h-8 shrink-0 items-center whitespace-nowrap gap-1.5 rounded-lg px-2.5 text-xs font-medium text-neutral-200 transition hover:bg-white/10 hover:text-white disabled:opacity-40";
const btnOn = "bg-white/15 text-white shadow-[inset_0_-2px_0_var(--accent)] hover:bg-white/20";

export default function ModelViewer(props: Props) {
  const groupRef = useRef<Group>(null);
  const viewApi = useRef<ViewApi | null>(null);
  const [model, setModel] = useState<CadModel | null>(null);
  const [mode, setMode] = useState<Mode>("select");
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [edges, setEdges] = useState(false);
  const [edgeProgress, setEdgeProgress] = useState<number | null>(null);
  const [section, setSection] = useState<Section>(null);
  const [measure, setMeasure] = useState<Vector3[]>([]);
  // Measure between two points, or between two parts (centre, closest and farthest distance)
  const [measureKind, setMeasureKind] = useState<"parts" | "points">("parts");
  const [measureParts, setMeasureParts] = useState<number[]>([]);
  const [ortho, setOrtho] = useState(false);
  const [panel, setPanel] = useState(false);
  // Laptop-sized views: side panels get slimmer so the robot keeps room in the middle
  const boxRef = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const el = boxRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 1100));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [showPins, setShowPins] = useState(true);
  // Show the robot on a competition field
  const [field, setField] = useState(false);
  // Robot position on the field (Move mode)
  const [drive, setDrive] = useState<Drive>({ x: 0, z: 0, r: 0 });
  const [shotsOpen, setShotsOpen] = useState(false);
  // 3D preview of the selected part (remembered between visits)
  const [preview, setPreview] = useState(() => typeof window === "undefined" || localStorage.getItem("cadstream-part-preview") !== "off");
  // Part shown large, on its own, over the 3D view
  const [bigPart, setBigPart] = useState<number | null>(null);
  const bigOpen = useRef(false);
  useEffect(() => {
    bigOpen.current = bigPart !== null;
  }, [bigPart]);
  const togglePreview = useCallback(() => {
    setPreview((v) => {
      localStorage.setItem("cadstream-part-preview", v ? "off" : "on");
      return !v;
    });
  }, []);
  const [viewsOpen, setViewsOpen] = useState(false);
  // Moving joints (revolute / slider mates from Onshape)
  const [jointsOpen, setJointsOpen] = useState(false);
  const [jointValues, setJointValues] = useState<Record<string, JointValue>>({});
  const [hoverJoint, setHoverJoint] = useState<ViewJoint | null>(null);
  const joints = useMemo(() => (model ? viewJoints(model, props.kinematics, props.jointSettings) : []), [model, props.kinematics, props.jointSettings]);
  useEffect(() => {
    model?.setPose(poseMatrices(joints, jointValues));
  }, [model, joints, jointValues]);

  // New model: reset everything that refers to its parts
  const onModel = useCallback((m: CadModel | null) => {
    setModel(m);
    setSelected(new Set());
    setHidden(new Set());
    setMeasure([]);
    setEdges(false);
    setDrive({ x: 0, z: 0, r: 0 });
    setBigPart(null);
    setJointValues({});
    setHoverJoint(null);
  }, []);

  const worldBox = useMemo(() => {
    if (!model) return null;
    return model.box.clone().applyMatrix4(model.root.matrixWorld);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, props.zUp]);

  const driveCenter = useMemo(() => worldBox?.getCenter(new Vector3()) ?? null, [worldBox]);
  // Camera angles on the field, relative to the robot (r) or the field centre (f); field long axis is x
  const fieldShot = (id: FieldShotId) => {
    if (!worldBox || !driveCenter) return;
    const y = worldBox.min.y;
    const h = Math.max(0.3, worldBox.max.y - y);
    const r = new Vector3(driveCenter.x + drive.x, y + h * 0.45, driveCenter.z + drive.z);
    const f = new Vector3(driveCenter.x - ROBOT_SPOT[0], y, driveCenter.z - ROBOT_SPOT[1]);
    const at = (o: Vector3, x: number, yy: number, z: number) => [o.x + x, o.y + yy, o.z + z] as [number, number, number];
    const shots: Record<FieldShotId, CamView> = {
      robot: { p: at(r, -2.6, 1.6, 2.6), t: r.toArray() as [number, number, number], o: false },
      low: { p: at(r, -1.6, 0.25, 1.2), t: at(r, 0, 0.05, 0), o: false },
      red: { p: at(f, -FIELD_L / 2 - 0.4, 3.1, 0), t: r.toArray() as [number, number, number], o: false },
      blue: { p: at(f, FIELD_L / 2 + 0.4, 3.1, 0), t: r.toArray() as [number, number, number], o: false },
      broadcast: { p: at(f, 0, 6.5, FIELD_W / 2 + 7), t: at(f, 0, 0, 0), o: false },
      top: { p: at(f, 0, 16, 0.3), t: at(f, 0, 0, 0), o: false },
    };
    viewApi.current?.set(shots[id]);
  };
  const takePhoto = () => {
    const url = viewApi.current?.capture(2);
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = `cadon-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.png`;
    a.click();
  };

  const planes = useMemo(() => {
    if (!section || !worldBox) return [];
    const i = { x: 0, y: 1, z: 2 }[section.axis];
    const min = worldBox.min.getComponent(i);
    const max = worldBox.max.getComponent(i);
    const c = min + (max - min) * section.t;
    const n = new Vector3().setComponent(i, section.flip ? 1 : -1);
    return [new Plane(n, section.flip ? -c : c)];
  }, [section, worldBox]);

  const onClickModel = useCallback(
    (e: ThreeEvent<MouseEvent>, m: CadModel) => {
      // First hit on a visible, not cut away part
      const hit = e.intersections.find((h) => {
        if (h.object.userData.cadMesh === undefined || !h.face) return false;
        const part = m.partAt(h.object, h.face.a);
        if (part === null || m.isHidden(part)) return false;
        return planes.every((p) => p.distanceToPoint(h.point) >= 0);
      });
      if (!hit || !hit.face) return;
      e.stopPropagation();
      const local = groupRef.current ? groupRef.current.worldToLocal(hit.point.clone()) : hit.point.clone();
      if (props.pinMode) {
        const part = m.partAt(hit.object, hit.face.a);
        props.onPlacePin({ x: local.x, y: local.y, z: local.z }, part === null ? null : m.parts[part].name);
        return;
      }
      if (mode === "measure" && measureKind === "points") {
        setMeasure((pts) => (pts.length >= 2 ? [local] : [...pts, local]));
        return;
      }
      if (mode === "measure") {
        const part = m.partAt(hit.object, hit.face.a)!;
        setMeasureParts((cur) => (cur.length >= 2 ? [part] : cur[0] === part ? cur : [...cur, part]));
        return;
      }
      if (mode === "orbit" || mode === "move") return;
      const part = m.partAt(hit.object, hit.face.a)!;
      const multi = e.nativeEvent.shiftKey || e.nativeEvent.metaKey || e.nativeEvent.ctrlKey;
      setSelected((cur) => {
        const next = new Set(multi ? cur : []);
        if (multi && cur.has(part)) next.delete(part);
        else next.add(part);
        return next;
      });
    },
    [mode, measureKind, planes, props],
  );

  const hideSelected = useCallback(() => {
    if (selected.size === 0) return;
    setHidden((h) => new Set([...h, ...selected]));
    setSelected(new Set());
  }, [selected]);
  const isolate = useCallback(
    (ids: Iterable<number>) => {
      if (!model) return;
      const keep = new Set(ids);
      if (keep.size === 0) return;
      setHidden(new Set(model.parts.map((p) => p.id).filter((id) => !keep.has(id))));
      setTimeout(() => viewApi.current?.fitBox(model.boxOf(keep)), 30);
    },
    [model],
  );
  const showAll = useCallback(() => setHidden(new Set()), []);
  const fit = useCallback(() => {
    if (!model) return;
    viewApi.current?.fitBox(selected.size ? model.boxOf(selected) : null);
  }, [model, selected]);

  // Edge lines are on by default; the Edges button turns them off and on
  const buildingEdges = useRef(false);
  const showEdges = useCallback(async (m: CadModel) => {
    if (!m.edgesReady) {
      if (buildingEdges.current) return;
      buildingEdges.current = true;
      setEdgeProgress(0);
      try {
        await m.buildEdges((f) => setEdgeProgress(f));
      } finally {
        buildingEdges.current = false;
        setEdgeProgress(null);
      }
    }
    setEdges(true);
  }, []);
  const toggleEdges = useCallback(async () => {
    if (!model) return;
    if (edges) setEdges(false);
    else await showEdges(model);
  }, [model, edges, showEdges]);
  useEffect(() => {
    if (!model) return;
    // Give the first frame time to appear before drawing edges
    const t = setTimeout(() => void showEdges(model), 400);
    return () => clearTimeout(t);
  }, [model, showEdges]);

  // Keyboard: Esc clears, H hide, I isolate, A show all, F fit, M measure, E edges
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, textarea, select, [contenteditable=true]")) return;
      const k = e.key.toLowerCase();
      if (k === "escape") setMeasureParts([]);
      if (k === "escape" && bigOpen.current) {
        setBigPart(null); // Esc first closes the large part view only
      } else if (k === "escape") {
        setSelected(new Set());
        setMeasure([]);
        setMode("select");
      } else if (k === "h") hideSelected();
      else if (k === "i") isolate(selected);
      else if (k === "a") showAll();
      else if (k === "f") fit();
      else if (k === "m") setMode((m) => (m === "measure" ? "select" : "measure"));
      else if (k === "e") void toggleEdges();
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hideSelected, isolate, selected, showAll, fit, toggleEdges]);

  // Whether the user has edge lines on, so a preview capture can put them back as they were
  const edgesOn = useRef(edges);
  useEffect(() => {
    edgesOn.current = edges;
  }, [edges]);

  // Expose save/restore view, screenshots and part focus to the workspace
  const { handleRef } = props;
  useEffect(() => {
    if (!handleRef) return;
    handleRef.current = {
      getView: () => (model ? viewApi.current?.get() ?? null : null),
      setView: (v) => viewApi.current?.set(v),
      capture: () => (model ? viewApi.current?.capture() ?? null : null),
      capturePreview: async () => {
        if (!model || field) return null;
        // Edge lines are built in the background after the model appears (can take a minute on big robots); wait for them
        for (let i = 0; i < 1200 && !model.edgesReady; i++) await new Promise((r) => setTimeout(r, 500));
        if (!model.edgesReady) return null;
        model.setEdgesVisible(true);
        const url = viewApi.current?.capture(1, true, 1600) ?? null;
        model.setEdgesVisible(edgesOn.current);
        return url;
      },
      focusPart: (name) => {
        if (!model) return 0;
        const ids = model.parts.filter((p) => samePartName(p.name, name)).map((p) => p.id);
        if (ids.length) setSelected(new Set(ids));
        return ids.length;
      },
    };
  }, [handleRef, model, field]);

  const sel = selected.size === 1 && model ? model.parts[[...selected][0]] : null;
  const selSize = sel ? sel.box.getSize(new Vector3()).multiplyScalar(1000) : null;
  const partMeasure = useMemo<PartMeasure | null>(
    () => (model && measureParts.length === 2 ? model.measureParts(measureParts[0], measureParts[1]) : null),
    [model, measureParts],
  );
  // Parts being measured are highlighted like a selection
  const shownSelected = useMemo(
    () => (hoverJoint ? new Set(hoverJoint.parts) : mode === "measure" && measureKind === "parts" ? new Set(measureParts) : selected),
    [hoverJoint, mode, measureKind, measureParts, selected],
  );

  return (
    <div ref={boxRef}
      className={`relative h-full w-full overflow-hidden bg-[radial-gradient(120%_90%_at_50%_20%,#6a6e75_0%,#3d4045_45%,#202226_80%,#16171a_100%)] ${props.pinMode || mode === "measure" ? "cursor-crosshair" : ""}`}
    >
      {!props.url && props.emptyText !== null && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-neutral-300">
          {props.emptyText ?? "No model yet. The robot will appear here once the owner connects Onshape."}
        </div>
      )}
      <ViewerBoundary resetKey={props.url}
        onError={(e) => (props.onFail ? props.onFail(e.message) : props.onReady?.())}
        onRetry={() => { if (props.url) useGLTF.clear(props.url); }}>
      <Canvas dpr={[1, 2]} frameloop="demand" gl={{ alpha: true, antialias: true }}
        onCreated={({ gl }) => { gl.localClippingEnabled = true; }}
        onPointerMissed={(e) => {
          if (e.type === "click" && mode === "select" && !props.pinMode) setSelected(new Set());
        }}>
        {ortho
          ? <OrthographicCamera key="o" makeDefault position={[1.5, 1.2, 1.5]} zoom={200} near={-1000} far={1000} />
          : <PerspectiveCamera key="p" makeDefault position={[1.5, 1.2, 1.5]} fov={45} near={0.001} far={1000} />}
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
            <Bounds fit clip={!field} observe={!STILL} margin={1.2} key={props.url}>
              {/* Outer groups move and turn the robot around its own centre on the field */}
              <group position={[(driveCenter?.x ?? 0) + drive.x, drive.y ?? 0, (driveCenter?.z ?? 0) + drive.z]} rotation-y={drive.r}>
                {/* Tilt on a bump, around the robot's own bottom centre */}
                <group position-y={worldBox?.min.y ?? 0} rotation={[drive.p ?? 0, 0, drive.q ?? 0]}>
                <group position={[-(driveCenter?.x ?? 0), -(worldBox?.min.y ?? 0), -(driveCenter?.z ?? 0)]}>
                  <group ref={groupRef} rotation={props.zUp ? [-Math.PI / 2, 0, 0] : [0, 0, 0]}>
                    <Model url={props.url} onModel={onModel} onClickModel={onClickModel} />
                    <ModelReady model={model} onReady={props.onReady} />
                    <Pins pins={showPins ? props.pins : []} selectedNoteId={props.selectedNoteId} onSelectNote={props.onSelectNote} pendingPin={props.pendingPin} />
                    {mode === "measure" && measureKind === "points" && <Measure points={measure} />}
                    {mode === "measure" && partMeasure && <PartMeasureLines m={partMeasure} />}
                  </group>
                </group>
                </group>
              </group>
              <ViewController apiRef={viewApi} model={model} ortho={ortho} setOrtho={setOrtho} />
            </Bounds>
          </Suspense>
        )}
        <SceneSync model={model} hidden={hidden} selected={shownSelected} edges={edges} planes={planes} pose={jointValues} />
        {!field && <Grid userData={{ noCapture: true }} position={[0, -0.0005, 0]} infiniteGrid cellSize={0.1} cellThickness={0.6} cellColor="#4b4e54" sectionSize={1} sectionThickness={1} sectionColor="#64686f" fadeDistance={14} fadeStrength={1.6} followCamera={false} />}
        {field && <FieldScene robot={worldBox} />}
        <RobotDrive active={field && mode === "move"} keysActive={field && mode === "move"} box={worldBox} drive={drive} setDrive={setDrive} />
        <OrbitControls makeDefault zoomToCursor={field} />
        <FieldCamera active={field} />
      </Canvas>
      </ViewerBoundary>

      {props.pinMode && (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full bg-[var(--accent)] px-4 py-1.5 text-sm font-medium text-[var(--accent-fg)] shadow-lg">
          Click a point on the model to pin your note
        </div>
      )}
      {!props.pinMode && props.pendingPin && (
        <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 flex items-center gap-1.5 rounded-full bg-white/95 px-4 py-1.5 text-sm font-medium text-neutral-800 shadow-lg">
          <MapPin className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Pin placed. Write your note in the Notes panel and press Post.
        </div>
      )}

      {model && (
        <>
          {panel && (
            <PartsPanel model={model} selected={selected} hidden={hidden} narrow={narrow} onClose={() => setPanel(false)}
              onSelect={(ids, add) => setSelected((cur) => new Set(add ? [...cur, ...ids] : ids))}
              onToggleHidden={(ids, hide) => setHidden((h) => {
                const n = new Set(h);
                for (const id of ids) {
                  if (hide) n.add(id);
                  else n.delete(id);
                }
                return n;
              })}
              onZoom={(ids) => viewApi.current?.fitBox(model.boxOf(ids))} />
          )}

          {jointsOpen && (
            <JointsPanel joints={joints} values={jointValues} setValues={setJointValues} settings={props.jointSettings ?? null} onSave={props.onSaveJointSetting} narrow={narrow}
              onLoad={props.kinematics ? undefined : props.onLoadJoints}
              noneFound={!!props.kinematics}
              onHover={setHoverJoint}
              onClose={() => { setJointsOpen(false); setHoverJoint(null); }} />
          )}

          {/* One part, large */}
          {bigPart !== null && model.parts[bigPart] && (
            <div className="absolute inset-0 z-40 flex flex-col bg-neutral-950/80 p-3 backdrop-blur-sm" onKeyDown={(e) => e.key === "Escape" && setBigPart(null)}>
              <div className="mb-2 flex items-center gap-3 text-white">
                <div className="min-w-0">
                  <div className="truncate font-semibold">{model.parts[bigPart].name}</div>
                  {model.parts[bigPart].path.length > 0 && <div className="truncate text-xs text-neutral-400">{model.parts[bigPart].path.join(" › ")}</div>}
                </div>
                <button className="ml-auto rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20" onClick={() => setBigPart(null)}><span className="flex items-center gap-1.5"><X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Close</span></button>
              </div>
              <div className="min-h-0 flex-1"><PartPreview model={model} part={bigPart} big /></div>
            </div>
          )}

          {/* Selected part */}
          {selected.size > 0 && (
            <div className={`absolute right-3 top-14 z-10 ${narrow ? "w-60" : "w-72"} rounded-xl bg-neutral-950/85 p-3 text-xs text-neutral-300 shadow-xl ring-1 ring-white/10 backdrop-blur`}>
              {sel ? (
                <>
                  <div className="flex items-start gap-2">
                    <div className="min-w-0 flex-1 truncate text-sm font-semibold text-white" title={sel.name}>{sel.name}</div>
                    <button className="shrink-0 rounded-md px-1.5 py-0.5 text-[11px] text-neutral-400 hover:bg-white/10 hover:text-white" onClick={togglePreview}
                      title={preview ? "Hide the part preview" : "Show the part on its own"}>{preview ? "Hide 3D" : "Show 3D"}</button>
                    <button className="shrink-0 rounded-md px-1.5 py-0.5 text-neutral-400 hover:bg-white/10 hover:text-white" onClick={() => setSelected(new Set())} aria-label="Close"><X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /></button>
                  </div>
                  {preview && bigPart === null && !(narrow && (panel || jointsOpen)) && <div className="mt-2"><PartPreview model={model} part={sel.id} onOpen={() => setBigPart(sel.id)} /></div>}
                  {sel.path.length > 0 && <div className="mt-0.5 truncate text-neutral-400" title={sel.path.join(" › ")}>{sel.path.join(" › ")}</div>}
                  {selSize && (
                    <div className="mt-2 font-mono text-[11px] text-neutral-400">
                      {selSize.x.toFixed(1)} × {selSize.y.toFixed(1)} × {selSize.z.toFixed(1)} mm
                    </div>
                  )}
                </>
              ) : (
                <div className="text-sm font-semibold text-white">{selected.size} parts selected</div>
              )}
              <div className="mt-3 flex flex-wrap gap-1.5">
                <button className="rounded-md bg-white/10 px-2 py-1 hover:bg-white/20" onClick={() => viewApi.current?.fitBox(model.boxOf(selected))}>Zoom to</button>
                <button className="rounded-md bg-white/10 px-2 py-1 hover:bg-white/20" onClick={() => isolate(selected)} title="I">Isolate</button>
                <button className="rounded-md bg-white/10 px-2 py-1 hover:bg-white/20" onClick={hideSelected} title="H">Hide</button>
                {!sel && <button className="ml-auto rounded-md px-2 py-1 text-neutral-400 hover:text-white" onClick={() => setSelected(new Set())} aria-label="Close"><X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /></button>}
              </div>
            </div>
          )}

          {/* Section controls */}
          {section && (
            <div className="absolute bottom-16 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-neutral-950/85 px-3 py-2 text-xs text-neutral-200 shadow-xl ring-1 ring-white/10 backdrop-blur">
              <span className="font-semibold text-white">Section</span>
              {(["x", "y", "z"] as Axis[]).map((a) => (
                <button key={a} className={`h-6 w-6 rounded-md font-mono uppercase ${section.axis === a ? "bg-[var(--accent)] text-neutral-950" : "bg-white/10 hover:bg-white/20"}`}
                  onClick={() => setSection({ ...section, axis: a })}>{a}</button>
              ))}
              <input type="range" min={0} max={1} step={0.002} value={section.t} className="w-40 accent-[#4aff28]"
                onChange={(e) => setSection({ ...section, t: Number(e.target.value) })} aria-label="Section position" />
              <button className="rounded-md bg-white/10 px-2 py-1 hover:bg-white/20" onClick={() => setSection({ ...section, flip: !section.flip })} title="Show the other side">Flip</button>
              <button className="rounded-md px-1.5 py-1 text-neutral-400 hover:text-white" onClick={() => setSection(null)} aria-label="Close section"><X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /></button>
            </div>
          )}

          {mode === "measure" && (
            <MeasurePanel kind={measureKind} zUp={props.zUp}
              setKind={(k) => { setMeasureKind(k); setMeasure([]); setMeasureParts([]); }}
              points={measure} parts={measureParts.map((id) => model.parts[id]?.name ?? "?")} result={partMeasure}
              onClose={() => { setMode("select"); setMeasure([]); setMeasureParts([]); }} />
          )}
          {edgeProgress !== null && (
            <div className="absolute left-1/2 top-3 z-10 -translate-x-1/2 rounded-full bg-white/95 px-4 py-1.5 text-sm font-medium text-neutral-700 shadow-lg">
              Drawing edges… {Math.round(edgeProgress * 100)}%
            </div>
          )}

          {shotsOpen && field && (
            <div className="absolute bottom-16 left-1/2 z-20 grid w-80 -translate-x-1/2 grid-cols-2 gap-1 rounded-xl bg-neutral-950/95 p-1.5 shadow-xl ring-1 ring-white/10">
              {FIELD_SHOTS.map((v) => (
                <button key={v.id} className="rounded-md px-2 py-1.5 text-left text-xs text-neutral-200 hover:bg-white/10"
                  onClick={() => { fieldShot(v.id); setShotsOpen(false); }}>{v.label}</button>
              ))}
            </div>
          )}
          {viewsOpen && (
            <div className="absolute bottom-16 left-1/2 z-20 grid w-64 -translate-x-1/2 grid-cols-4 gap-1 rounded-xl bg-neutral-950/95 p-1.5 shadow-xl ring-1 ring-white/10">
              {(Object.keys(VIEWS) as ViewName[]).map((v) => (
                <button key={v} className="rounded-md px-2 py-1.5 text-xs capitalize text-neutral-200 hover:bg-white/10"
                  onClick={() => { viewApi.current?.view(v); setViewsOpen(false); }}>{v === "iso" ? "Iso" : v}</button>
              ))}
            </div>
          )}
          {/* Toolbar */}
          <div className="absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-0.5 overflow-x-auto rounded-xl bg-neutral-950/75 p-1 shadow-[0_10px_30px_-8px_rgba(0,0,0,0.6)] ring-1 ring-white/10 backdrop-blur-md">
            {props.toolbarStart && <>{props.toolbarStart}<span className="mx-0.5 h-5 w-px bg-white/15" /></>}
            <button className={`${btn} ${panel ? btnOn : ""}`} onClick={() => { setPanel(!panel); setJointsOpen(false); setHoverJoint(null); }} title="Part list"><ListTree className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Parts</button>
            <span className="mx-0.5 h-5 w-px bg-white/15" />
            <button className={`${btn} ${mode === "select" && !props.pinMode ? btnOn : ""}`} onClick={() => {
                // Pressing Select again turns it off and clears the selection
                if (mode === "select") { setMode("orbit"); setSelected(new Set()); } else setMode("select");
              }} title="Select parts (Shift for several). Press again to turn off."><MousePointer2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Select</button>
            <button className={`${btn} ${mode === "measure" ? btnOn : ""}`} onClick={() => { setMode(mode === "measure" ? "select" : "measure"); setMeasure([]); setMeasureParts([]); }} title="Measure distance (M)"><Ruler className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Measure</button>
            <button className={`${btn} ${section ? btnOn : ""}`} onClick={() => setSection(section ? null : { axis: "x", t: 0.5, flip: false })} title="Section view"><SquareSplitHorizontal className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Section</button>
            <span className="mx-0.5 h-5 w-px bg-white/15" />
            <button className={`${btn} ${viewsOpen ? btnOn : ""}`} onClick={() => setViewsOpen(!viewsOpen)} title="Standard views"><Box className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Views <ChevronUp className="h-3 w-3" strokeWidth={1.75} aria-hidden /></button>
            <button className={btn} onClick={fit} title="Fit to view (F)"><Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Fit</button>
            <button className={`${btn} ${ortho ? btnOn : ""}`} onClick={() => setOrtho(!ortho)} title="Orthographic camera"><Grid2x2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Ortho</button>
            {props.pins.length > 0 && (
              <button className={`${btn} ${showPins ? btnOn : ""}`} onClick={() => setShowPins(!showPins)} title="Show or hide note pins on the model"><MapPin className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Pins</button>
            )}
            {(joints.length > 0 || props.onLoadJoints || props.kinematics) && (
              <button className={`${btn} ${jointsOpen ? btnOn : ""}`} onClick={() => { setJointsOpen(!jointsOpen); setPanel(false); setHoverJoint(null); }}
                title="Move the parts that can move in Onshape (revolute and slider mates)"><Rotate3d className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Joints{joints.length > 0 ? ` (${joints.length})` : ""}</button>
            )}
            <button className={`${btn} ${edges ? btnOn : ""}`} onClick={() => void toggleEdges()} disabled={edgeProgress !== null} title="Show part edges (E)"><PenLine className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Edges</button>
            <button className={`${btn} ${field ? btnOn : ""}`} title="Show the robot on a competition field"
              onClick={() => {
                const on = !field;
                setField(on);
                if (!on) {
                  setDrive({ x: 0, z: 0, r: 0 });
                  if (mode === "move") setMode("select");
                }
                // Start close behind the robot with the field around it; back to the robot when turned off
                if (on) setTimeout(() => fieldShot("robot"), 30);
                else if (model) setTimeout(() => viewApi.current?.fitBox(null), 30);
                setShotsOpen(false);
              }}><LandPlot className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Field</button>
            {field && (
              <>
                <button className={`${btn} ${shotsOpen ? btnOn : ""}`} onClick={() => setShotsOpen(!shotsOpen)} title="Camera angles on the field">
                  <Video className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Angles <ChevronUp className="h-3 w-3" strokeWidth={1.75} aria-hidden />
                </button>
                <button className={`${btn} ${mode === "move" ? btnOn : ""}`} onClick={() => setMode(mode === "move" ? "select" : "move")}
                  title="Drag the robot on the field, or nudge it with the arrow keys"><Move className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Move robot</button>
                {(drive.x !== 0 || drive.z !== 0 || drive.r !== 0) && (
                  <button className={btn} onClick={() => setDrive({ x: 0, z: 0, r: 0 })} title="Put the robot back at its start spot" aria-label="Reset robot position"><RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /></button>
                )}
              </>
            )}
            <button className={btn} onClick={takePhoto} title="Save a high-resolution picture of the 3D view"><Camera className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Photo</button>
            {hidden.size > 0 && (
              <>
                <span className="mx-0.5 h-5 w-px bg-white/15" />
                <button className={btn} onClick={showAll} title="Show all parts (A)"><Eye className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> Show all ({hidden.size} hidden)</button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const DEG = 180 / Math.PI;

/** Sliders for every moving joint; hovering a row highlights what it moves */
function JointsPanel({ joints, values, setValues, settings, onSave, onLoad, noneFound, narrow, onHover, onClose }: {
  joints: ViewJoint[];
  narrow: boolean;
  settings: JointSettings | null;
  onSave?: (id: string, setting: JointSetting | null) => Promise<void>;
  values: Record<string, JointValue>;
  setValues: React.Dispatch<React.SetStateAction<Record<string, JointValue>>>;
  onLoad?: () => Promise<void>;
  noneFound: boolean;
  onHover: (j: ViewJoint | null) => void;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const set = (id: string, v: Partial<JointValue>) =>
    setValues((cur) => ({ ...cur, [id]: { ...(cur[id] ?? { a: 0, d: 0 }), ...v } }));
  const moved = joints.some((j) => values[j.id]?.a || values[j.id]?.d);
  return (
    <div className={`absolute bottom-16 left-3 top-14 z-10 flex ${narrow ? "w-64" : "w-80"} flex-col overflow-hidden rounded-xl bg-neutral-950/90 text-xs text-neutral-300 shadow-xl ring-1 ring-white/10 backdrop-blur`}
      onMouseLeave={() => onHover(null)}>
      <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
        <Rotate3d className="h-3.5 w-3.5 text-neutral-400" strokeWidth={1.75} aria-hidden />
        <span className="font-semibold text-white">Joints</span>
        {moved && <button className="ml-auto flex items-center gap-1 rounded-md px-1.5 py-0.5 text-neutral-400 hover:bg-white/10 hover:text-white" onClick={() => setValues({})}
          title="Put every joint back where it is in Onshape"><RotateCcw className="h-3 w-3" strokeWidth={1.75} aria-hidden /> Reset all</button>}
        <button className={`${moved ? "" : "ml-auto"} px-1 text-neutral-400 hover:text-white`} onClick={onClose} aria-label="Close joints"><X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /></button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-2">
        {joints.length === 0 && (
          onLoad ? (
            <div className="space-y-2 p-1">
              <p>This model was saved before CadOn read joints. Read the revolute and slider mates from Onshape for it (1 API call). Later updates bring them along by themselves.</p>
              <button className="btn-solid flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs disabled:opacity-60" disabled={loading}
                onClick={async () => {
                  setLoading(true);
                  setError(null);
                  try { await onLoad(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setLoading(false); }
                }}>{loading && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />} Load joints</button>
              {error && <p className="text-red-400">{error}</p>}
            </div>
          ) : (
            <p className="p-1 text-neutral-400">
              {noneFound
                ? "No moving joints found. Parts move here when they have a revolute, slider or cylindrical mate in the main assembly."
                : "Joints come with the next Onshape update of this model."}
            </p>
          )
        )}
        {joints.map((j) => {
          const raw = values[j.id] ?? { a: 0, d: 0 };
          // Keep the sliders inside the range, also right after the limits were narrowed
          const v = { a: Math.min(j.angle[1], Math.max(j.angle[0], raw.a)), d: Math.min(j.travel[1], Math.max(j.travel[0], raw.d)) };
          return (
            <div key={j.id} className={`mb-1 rounded-lg p-2 ${editing === j.id ? "bg-white/5 ring-1 ring-white/10" : "hover:bg-white/5"}`} onMouseEnter={() => onHover(j)}>
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-neutral-100" title={j.label}>{j.label}</span>
                  <span className="block truncate text-[10px] text-neutral-500">{j.name} · {j.type}{j.custom ? " · limits set" : ""}</span>
                </span>
                {onSave && editing !== j.id && (
                  <button className="shrink-0 rounded px-1 text-[10.5px] text-neutral-500 hover:bg-white/10 hover:text-white" onClick={() => setEditing(j.id)}
                    title="Name this joint and set how far it can move">Edit</button>
                )}
                {(v.a !== 0 || v.d !== 0) && (
                  <button className="shrink-0 px-0.5 text-neutral-500 hover:text-white" onClick={() => set(j.id, { a: 0, d: 0 })} title="Back to the Onshape position" aria-label={`Reset ${j.name}`}>
                    <RotateCcw className="h-3 w-3" strokeWidth={1.75} aria-hidden />
                  </button>
                )}
              </div>
              {j.type !== "slider" && (
                <label className="mt-1.5 flex items-center gap-2">
                  <input type="range" className="min-w-0 flex-1 accent-[#4aff28]" min={j.angle[0] * DEG} max={j.angle[1] * DEG} step={0.5}
                    value={v.a * DEG} onChange={(e) => set(j.id, { a: Number(e.target.value) / DEG })} aria-label={`${j.name} angle`} />
                  <span className="w-14 shrink-0 text-right font-mono text-[11px] text-neutral-400">{(v.a * DEG).toFixed(1)}°</span>
                </label>
              )}
              {j.type !== "revolute" && (
                <label className="mt-1.5 flex items-center gap-2">
                  <input type="range" className="min-w-0 flex-1 accent-[#4aff28]" min={j.travel[0] * 1000} max={j.travel[1] * 1000} step={0.5}
                    value={v.d * 1000} onChange={(e) => set(j.id, { d: Number(e.target.value) / 1000 })} aria-label={`${j.name} distance`} />
                  <span className="w-14 shrink-0 text-right font-mono text-[11px] text-neutral-400">{(v.d * 1000).toFixed(1)} mm</span>
                </label>
              )}
              {onSave && editing === j.id && (
                <JointEditor joint={j} value={v} setting={settings?.[j.id] ?? null} onSave={onSave} onDone={() => setEditing(null)} />
              )}
            </div>
          );
        })}
      </div>
      {joints.length > 0 && <p className="border-t border-white/10 px-3 py-1.5 text-[10px] text-neutral-500">Hover a joint to see what it moves · only on this screen, Onshape is not changed{onSave ? " · Edit to name it and stop it where it hits the robot" : ""}</p>}
    </div>
  );
}

/** Owner tools for one joint: a readable name, and limits taken from where the slider is now */
function JointEditor({ joint: j, value, setting, onSave, onDone }: {
  joint: ViewJoint;
  value: JointValue;
  setting: JointSetting | null;
  onSave: (id: string, setting: JointSetting | null) => Promise<void>;
  onDone: () => void;
}) {
  const [label, setLabel] = useState(setting?.label ?? "");
  const [a, setA] = useState<[number, number] | undefined>(setting?.a);
  const [d, setD] = useState<[number, number] | undefined>(setting?.d);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const turns = j.type !== "slider";
  const slides = j.type !== "revolute";
  const curA = a ?? j.angle;
  const curD = d ?? j.travel;
  const fmtA = (r: [number, number]) => `${(r[0] * DEG).toFixed(0)}° to ${(r[1] * DEG).toFixed(0)}°`;
  const fmtD = (r: [number, number]) => `${(r[0] * 1000).toFixed(0)} to ${(r[1] * 1000).toFixed(0)} mm`;
  const small = "rounded-md bg-white/10 px-2 py-1 text-[11px] text-neutral-200 hover:bg-white/20 disabled:opacity-40";
  async function save(next: JointSetting | null) {
    setBusy(true);
    setErr(null);
    try {
      await onSave(j.id, next);
      onDone();
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-2 space-y-2 border-t border-white/10 pt-2">
      <label className="block">
        <span className="text-[10px] uppercase tracking-wide text-neutral-500">Name</span>
        <input className="mt-0.5 w-full rounded-md bg-white/10 px-2 py-1 text-xs text-white outline-none placeholder:text-neutral-500 focus:ring-1 focus:ring-[var(--accent)]"
          maxLength={60} placeholder={j.label} value={label} onChange={(e) => setLabel(e.target.value)} />
      </label>
      {turns && (
        <div>
          <div className="text-[10px] uppercase tracking-wide text-neutral-500">Turns {fmtA(curA)}</div>
          <div className="mt-1 flex flex-wrap gap-1">
            <button className={small} disabled={value.a > 0} onClick={() => setA([Math.min(value.a, 0), curA[1]])} title="Move the slider to where the part should stop, then press">Stop here (low)</button>
            <button className={small} disabled={value.a < 0} onClick={() => setA([curA[0], Math.max(value.a, 0)])} title="Move the slider to where the part should stop, then press">Stop here (high)</button>
            {a && <button className={small} onClick={() => setA(undefined)}>Full turn</button>}
          </div>
        </div>
      )}
      {slides && (
        <div>
          <div className="text-[10px] uppercase tracking-wide text-neutral-500">Slides {fmtD(curD)}</div>
          <div className="mt-1 flex flex-wrap gap-1">
            <button className={small} disabled={value.d > 0} onClick={() => setD([Math.min(value.d, 0), curD[1]])}>Stop here (low)</button>
            <button className={small} disabled={value.d < 0} onClick={() => setD([curD[0], Math.max(value.d, 0)])}>Stop here (high)</button>
            {d && <button className={small} onClick={() => setD(undefined)}>Default range</button>}
          </div>
        </div>
      )}
      <p className="text-[10px] leading-snug text-neutral-500">Drag the slider to where the part touches the robot, then press Stop here. Everyone on the project sees the same limits.</p>
      {err && <p className="text-red-400">{err}</p>}
      <div className="flex gap-1.5">
        <button className="btn-solid rounded-md px-2.5 py-1 text-[11px] disabled:opacity-60" disabled={busy}
          onClick={() => save(label.trim() || a || d ? { ...(label.trim() ? { label: label.trim() } : {}), ...(a ? { a } : {}), ...(d ? { d } : {}) } : null)}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button className={small} onClick={onDone} disabled={busy}>Cancel</button>
        {setting && <button className="ml-auto rounded-md px-2 py-1 text-[11px] text-neutral-400 hover:text-white" disabled={busy} onClick={() => save(null)} title="Back to the Onshape name and full range">Reset</button>}
      </div>
    </div>
  );
}

function ModelReady({ model, onReady }: { model: CadModel | null; onReady?: () => void }) {
  useEffect(() => {
    if (model) onReady?.();
  }, [model, onReady]);
  return null;
}

/** Searchable tree of subassemblies and parts */
function PartsPanel({ model, selected, hidden, narrow, onClose, onSelect, onToggleHidden, onZoom }: {
  model: CadModel;
  narrow: boolean;
  selected: Set<number>;
  hidden: Set<number>;
  onClose: () => void;
  onSelect: (ids: number[], add: boolean) => void;
  onToggleHidden: (ids: number[], hide: boolean) => void;
  onZoom: (ids: number[]) => void;
}) {
  const [q, setQ] = useState("");
  // Flat assemblies (every part at the top level) read better sorted by kind: wheels, fasteners, motors…
  // (a top-level instance that holds parts with different names is a sub-assembly)
  const flat = useMemo(() => {
    const names = new Map<number, Set<string>>();
    for (const p of model.parts) names.set(p.top, (names.get(p.top) ?? new Set()).add(p.name));
    return [...names.values()].filter((n) => n.size > 1).length < Math.max(1, names.size * 0.05);
  }, [model]);
  const [byKind, setByKind] = useState(flat);
  const kindTree = useMemo(() => buildKindTree(model.parts), [model]);
  const unnamed = useMemo(() => defaultNameShare(model.parts), [model]);
  const matches = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return null;
    return model.parts.filter((p) => p.name.toLowerCase().includes(s) || p.path.some((x) => x.toLowerCase().includes(s))).slice(0, 300);
  }, [q, model]);
  return (
    <div className={`absolute bottom-16 left-3 top-14 z-10 flex ${narrow ? "w-60" : "w-72"} flex-col overflow-hidden rounded-xl bg-neutral-950/90 text-xs text-neutral-300 shadow-xl ring-1 ring-white/10 backdrop-blur`}>
      <div className="flex items-center gap-2 border-b border-white/10 p-2">
        <input className="min-w-0 flex-1 rounded-md bg-white/10 px-2 py-1.5 text-xs text-white outline-none placeholder:text-neutral-500 focus:ring-1 focus:ring-[var(--accent)]"
          placeholder={`Search ${model.parts.length} parts…`} value={q} onChange={(e) => setQ(e.target.value)} />
        <button className="px-1 text-neutral-400 hover:text-white" onClick={onClose} aria-label="Close part list"><X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /></button>
      </div>
      {!matches && (
        <div className="flex items-center gap-1 border-b border-white/10 px-2 py-1.5">
          <span className="mr-1 text-[10px] uppercase tracking-wide text-neutral-500">Group</span>
          {([[true, "By kind"], [false, "As in Onshape"]] as const).map(([v, label]) => (
            <button key={label} onClick={() => setByKind(v)}
              className={`rounded-md px-2 py-0.5 text-[11px] ${byKind === v ? "bg-white/15 text-white" : "text-neutral-400 hover:bg-white/10 hover:text-white"}`}>{label}</button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto p-1">
        {matches ? (
          matches.length === 0 ? <p className="p-3 text-neutral-500">No parts match.</p> : matches.map((p) => (
            <PartRow key={p.id} id={p.id} name={p.name} sub={p.path.at(-1)} model={model} selected={selected} hidden={hidden}
              onSelect={onSelect} onToggleHidden={onToggleHidden} onZoom={onZoom} depth={0} />
          ))
        ) : (
          <TreeBranch key={byKind ? "kind" : "tree"} node={byKind ? kindTree : model.tree} depth={0} model={model} selected={selected} hidden={hidden}
            onSelect={onSelect} onToggleHidden={onToggleHidden} onZoom={onZoom} open />
        )}
      </div>
      {unnamed >= 0.15 && !matches && (
        <p className="border-t border-white/10 px-2 py-1.5 text-[10.5px] leading-snug text-neutral-400">
          {Math.round(unnamed * 100)}% of parts still have default names like &ldquo;Part 1&rdquo;. Rename them in Onshape
          (for example &ldquo;Intake side plate&rdquo;) and the names show up here after the next update.
        </p>
      )}
      <p className="border-t border-white/10 px-2 py-1.5 text-[10px] text-neutral-500">Click to select · Shift+click to add · double-click to zoom</p>
    </div>
  );
}

type RowProps = {
  model: CadModel; selected: Set<number>; hidden: Set<number>; depth: number;
  onSelect: (ids: number[], add: boolean) => void; onToggleHidden: (ids: number[], hide: boolean) => void; onZoom: (ids: number[]) => void;
};

function TreeBranch({ node, open: initial = false, ...r }: RowProps & { node: TreeNode; open?: boolean }) {
  const [open, setOpen] = useState(initial);
  const ids = useMemo(() => partsUnder(node), [node]);
  const allHidden = ids.every((id) => r.hidden.has(id));
  const isRoot = node.name === "" || initial;
  return (
    <div>
      {!isRoot || node.name ? (
        <div className="group flex items-center gap-1 rounded-md py-1 pr-1 hover:bg-white/5" style={{ paddingLeft: 4 + r.depth * 12 }}>
          <button className="w-4 text-neutral-500" onClick={() => setOpen(!open)} aria-label={open ? "Collapse" : "Expand"}>{open ? "▾" : "▸"}</button>
          <button className={`min-w-0 flex-1 truncate text-left font-medium ${allHidden ? "text-neutral-600" : "text-neutral-200"}`}
            onClick={(e) => r.onSelect(ids, e.shiftKey)} onDoubleClick={() => r.onZoom(ids)} title={node.name}>
            <Folder className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-neutral-500" strokeWidth={1.75} aria-hidden /> {node.name} <span className="text-neutral-500">({ids.length})</span>
          </button>
          <button className="px-1 text-neutral-500 opacity-0 hover:text-white group-hover:opacity-100" onClick={() => r.onToggleHidden(ids, !allHidden)} title={allHidden ? "Show" : "Hide"}>{allHidden ? <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> : <Eye className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />}</button>
        </div>
      ) : null}
      {open && (
        <div>
          {node.children.map((c) => <TreeBranch key={c.key} node={c} {...r} depth={r.depth + (node.name ? 1 : 0)} />)}
          {node.parts.map((id) => (
            <PartRow key={id} id={id} name={r.model.parts[id].name} {...r} depth={r.depth + (node.name ? 1 : 0)} />
          ))}
        </div>
      )}
    </div>
  );
}

function PartRow({ id, name, sub, ...r }: RowProps & { id: number; name: string; sub?: string }) {
  const isSel = r.selected.has(id);
  const isHidden = r.hidden.has(id);
  return (
    <div className={`group flex items-center gap-1 rounded-md py-1 pr-1 ${isSel ? "bg-[var(--accent)]/20 text-white" : "hover:bg-white/5"}`} style={{ paddingLeft: 20 + r.depth * 12 }}>
      <button className={`min-w-0 flex-1 truncate text-left ${isHidden ? "text-neutral-600 line-through" : ""}`}
        onClick={(e) => r.onSelect([id], e.shiftKey)} onDoubleClick={() => r.onZoom([id])} title={name}>
        {name}{sub && <span className="ml-1 text-neutral-500">· {sub}</span>}
      </button>
      <button className={`px-1 text-neutral-500 hover:text-white ${isHidden ? "" : "opacity-0 group-hover:opacity-100"}`} onClick={() => r.onToggleHidden([id], !isHidden)} title={isHidden ? "Show" : "Hide"}>{isHidden ? <EyeOff className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden /> : <Eye className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />}</button>
    </div>
  );
}

/** On the field: zoom toward the mouse, allow zooming far out and in close, and keep the whole field in the clip range */
function FieldCamera({ active }: { active: boolean }) {
  const get = useThree((s) => s.get);
  const hasControls = useThree((s) => !!s.controls);
  const cam = useThree((s) => s.camera);
  useEffect(() => {
    const { camera, controls: c, invalidate } = get();
    const controls = c as unknown as { minDistance: number; maxDistance: number; zoomSpeed: number } | null;
    if (!active || !controls) return;
    const prev = { min: controls.minDistance, max: controls.maxDistance, speed: controls.zoomSpeed, near: camera.near, far: camera.far };
    controls.minDistance = 0.05;
    controls.maxDistance = 60;
    controls.zoomSpeed = 1.6;
    if ((camera as PerspectiveCameraT).isPerspectiveCamera) { camera.near = 0.03; camera.far = 250; camera.updateProjectionMatrix(); }
    invalidate();
    // Orbit zoom slows down and stops near its pivot point. On the field, keep flying forward toward
    // the mouse once the pivot is close, so you can zoom all the way into any spot of the field.
    const el = get().gl.domElement;
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY >= 0) return;
      const st = get();
      const ctl = st.controls as unknown as { target: Vector3; update: () => void } | null;
      if (!ctl || !(st.camera as PerspectiveCameraT).isPerspectiveCamera) return;
      const dist = st.camera.position.distanceTo(ctl.target);
      if (dist > 0.6) return;
      const r = el.getBoundingClientRect();
      const ndc = new Vector3(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1, 0.5);
      const dir = ndc.unproject(st.camera).sub(st.camera.position).normalize();
      const stepLen = Math.min(0.4, 0.12 * (Math.abs(e.deltaY) / 100));
      const move = dir.multiplyScalar(stepLen);
      // Stay above the carpet
      if (st.camera.position.y + move.y < 0.04) return;
      st.camera.position.add(move);
      ctl.target.add(move);
      ctl.update();
      st.invalidate();
    };
    el.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      el.removeEventListener("wheel", onWheel);
      controls.minDistance = prev.min; controls.maxDistance = prev.max; controls.zoomSpeed = prev.speed;
      camera.near = prev.near; camera.far = prev.far; camera.updateProjectionMatrix(); invalidate();
    };
  }, [active, hasControls, cam, get]);
  return null;
}
