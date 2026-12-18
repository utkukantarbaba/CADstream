/**
 * Moving joints of an Onshape assembly (revolute, slider and cylindrical mates), so the viewer can move them.
 *
 * The server reads the assembly definition (1 Onshape call) and turns it into a small `Kinematics` object
 * that is saved with the snapshot. Coordinates stay in Onshape's frame (metres, Z up); the viewer works out
 * how they line up with the exported glTF by matching the top-level instances.
 *
 * Model: sub-assemblies move as one piece (as in Onshape, unless they are flexible). Parts joined by fastened
 * mates or mate groups form rigid groups. The group with a fixed part (or the largest group) stays still;
 * every movable mate moves the side that is farther from it. Mates that would close a loop are left out.
 */

export type V3 = [number, number, number];
export type JointType = "revolute" | "slider" | "cylindrical";

/** A top-level instance of the assembly, as it appears in the exported file: position and rotation (row-major 3x3) */
export type KInstance = { name: string; asm: boolean; t: V3; r?: number[] };

export type KJoint = {
  id: string;
  name: string;
  type: JointType;
  /** A point on the axis and the axis direction (Onshape frame) */
  origin: V3;
  axis: V3;
  /** Indices into `instances` that this joint moves */
  moving: number[];
  /** Joint this one rides on (-1 = sits on the still base) */
  parent: number;
  /** Limits from Onshape when known (radians or metres, relative to the exported pose) */
  min?: number;
  max?: number;
};

export type Kinematics = { v: 1; instances: KInstance[]; joints: KJoint[] };

/* eslint-disable @typescript-eslint/no-explicit-any */
type Def = Record<string, any>;

const MOVABLE: Record<string, JointType> = { REVOLUTE: "revolute", SLIDER: "slider", CYLINDRICAL: "cylindrical" };

/** Row-major 4x4 transform times a point (w = 1) or a direction (w = 0) */
function apply(m: number[], v: V3, w: 0 | 1): V3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3] * w,
    m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7] * w,
    m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11] * w,
  ];
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const r6 = (v: V3): V3 => v.map((x) => Math.round(x * 1e6) / 1e6) as V3;

/**
 * Builds the joint list from GET /assemblies/d/../e/..?includeMateFeatures=true.
 * Returns null when the assembly has no movable mates.
 */
export function buildKinematics(def: Def): Kinematics | null {
  const root = def?.rootAssembly;
  if (!root || !Array.isArray(root.instances)) return null;
  const occ = new Map<string, Def>();
  for (const o of root.occurrences ?? []) if (Array.isArray(o.path)) occ.set(o.path.join("/"), o);

  const instances: KInstance[] = [];
  const index = new Map<string, number>();
  for (const ins of root.instances) {
    if (ins.suppressed) continue;
    const tf: number[] = occ.get(ins.id)?.transform ?? firstUnder(occ, ins.id) ?? IDENTITY;
    index.set(ins.id, instances.length);
    const r = [tf[0], tf[1], tf[2], tf[4], tf[5], tf[6], tf[8], tf[9], tf[10]].map((x) => Math.round(x * 1e5) / 1e5);
    instances.push({ name: String(ins.name ?? ""), asm: ins.type === "Assembly", t: r6([tf[3], tf[7], tf[11]]), r });
  }
  if (instances.length === 0) return null;
  const top = (path: unknown): number | undefined => (Array.isArray(path) && path.length ? index.get(path[0]) : undefined);

  // Rigid groups (union-find over top-level instances)
  const up = instances.map((_, i) => i);
  const find = (i: number): number => (up[i] === i ? i : (up[i] = find(up[i])));
  const join = (a: number, b: number) => {
    const x = find(a);
    const y = find(b);
    if (x !== y) up[y] = x;
  };

  type Edge = { feature: Def; type: JointType; a: number; b: number };
  const edges: Edge[] = [];
  for (const f of root.features ?? []) {
    if (f.suppressed) continue;
    const d = f.featureData ?? {};
    if (f.featureType === "mateGroup") {
      const ids = (d.occurrences ?? []).map((o: Def) => top(o.occurrence)).filter((x: number | undefined) => x !== undefined);
      for (const x of ids) join(ids[0], x);
      continue;
    }
    if (f.featureType !== "mate") continue;
    const ents = d.matedEntities ?? [];
    if (ents.length < 2) continue;
    const a = top(ents[0].matedOccurrence);
    const b = top(ents[1].matedOccurrence);
    if (a === undefined || b === undefined || a === b) continue;
    const type = MOVABLE[d.mateType];
    if (d.mateType === "FASTENED") join(a, b);
    else if (type) edges.push({ feature: f, type, a, b });
  }

  // Fixed parts anchor their group
  const fixed = new Set<number>();
  for (const o of root.occurrences ?? []) {
    const i = top(o.path);
    if (o.fixed && i !== undefined) fixed.add(find(i));
  }

  const groups = new Map<number, number[]>();
  instances.forEach((_, i) => {
    const g = find(i);
    groups.set(g, [...(groups.get(g) ?? []), i]);
  });
  const usable = edges
    .map((e) => ({ ...e, ga: find(e.a), gb: find(e.b) }))
    .filter((e) => e.ga !== e.gb);
  if (usable.length === 0) return null;

  const adj = new Map<number, typeof usable>();
  for (const e of usable) {
    adj.set(e.ga, [...(adj.get(e.ga) ?? []), e]);
    adj.set(e.gb, [...(adj.get(e.gb) ?? []), e]);
  }

  // Bases: fixed groups first, then the largest group of each still unvisited component
  const order = [...groups.keys()].sort(
    (x, y) => Number(fixed.has(y)) - Number(fixed.has(x)) || groups.get(y)!.length - groups.get(x)!.length,
  );
  const seen = new Set<number>();
  type Tree = { edge: (typeof usable)[number]; child: number; parent: number };
  const tree: Tree[] = [];
  for (const base of order) {
    if (seen.has(base)) continue;
    seen.add(base);
    const queue: { g: number; joint: number }[] = [{ g: base, joint: -1 }];
    while (queue.length) {
      const { g, joint } = queue.shift()!;
      for (const e of adj.get(g) ?? []) {
        const other = e.ga === g ? e.gb : e.ga;
        if (seen.has(other)) continue; // already reached: this mate closes a loop
        seen.add(other);
        tree.push({ edge: e, child: other, parent: joint });
        queue.push({ g: other, joint: tree.length - 1 });
      }
    }
  }

  // Instances each joint moves: its child group and everything hanging from it
  const kids = new Map<number, number[]>();
  tree.forEach((t, j) => kids.set(t.parent, [...(kids.get(t.parent) ?? []), j]));
  const movingOf = (j: number): number[] => [
    ...groups.get(tree[j].child)!,
    ...(kids.get(j) ?? []).flatMap(movingOf),
  ];

  const joints: KJoint[] = [];
  tree.forEach((t, j) => {
    const d = t.edge.feature.featureData;
    // Use the mated entity on the moving side (both frames share the axis)
    const ents: Def[] = d.matedEntities;
    const ent = top(ents[0].matedOccurrence) !== undefined && find(top(ents[0].matedOccurrence)!) === t.child ? ents[0] : ents[1];
    const cs = ent.matedCS ?? {};
    const tf: number[] = occ.get((ent.matedOccurrence ?? []).join("/"))?.transform ?? IDENTITY;
    const origin = apply(tf, (cs.origin ?? [0, 0, 0]) as V3, 1);
    const axis = apply(tf, (cs.zAxis ?? [0, 0, 1]) as V3, 0);
    const len = Math.hypot(...axis) || 1;
    const joint: KJoint = {
      id: String(t.edge.feature.id ?? d.id ?? j),
      name: String(d.name ?? `Joint ${j + 1}`),
      type: t.edge.type,
      origin: r6(origin),
      axis: r6(axis.map((x) => x / len) as V3),
      moving: [...new Set(movingOf(j))].sort((x, y) => x - y),
      parent: t.parent,
    };
    joints.push(joint);
  });
  return { v: 1, instances, joints };
}

function firstUnder(occ: Map<string, Def>, id: string): number[] | undefined {
  for (const [k, o] of occ) if (k.startsWith(id + "/")) return o.transform;
  return undefined;
}

/** Loose name key: "0.375\" Hex <2>" and "occurrence of 0375\" Hex" give the same key */
export function nameKey(s: string): string {
  return s
    .replace(/^occurrence of /i, "")
    .replace(/\s*<\d+>\s*$/, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}

/** Ways the exported file may have turned Onshape's Z-up frame; the viewer keeps whichever fits */
export const FRAMES: ((v: V3) => V3)[] = [
  ([x, y, z]) => [x, z, -y], // Y up (what the export asks for)
  ([x, y, z]) => [x, y, z],
  ([x, y, z]) => [x, -z, y],
];

export type Top = { key: string; exact: string; t: V3; r?: number[] };

/** How far apart two rotations are, trying both ways the export may have changed the frame (C·R·C⁻¹ or C·R) */
function rotationGap(fr: (v: V3) => V3, r: number[] | undefined, top: number[] | undefined): number {
  if (!r || !top) return 0;
  const col = (m: number[], j: number): V3 => [m[j], m[3 + j], m[6 + j]];
  // Columns of C·R are C applied to the columns of R; C·R·C⁻¹ also permutes the columns the same way C does
  const cr = [0, 1, 2].map((j) => fr(col(r, j)));
  const perm = fr([0, 1, 2].map((j) => j + 10) as V3); // which column goes where, with sign
  const crc = [0, 1, 2].map((j) => {
    const p = perm[j];
    const src = cr[Math.abs(p) - 10];
    return (p < 0 ? src.map((x) => -x) : src) as V3;
  });
  const gap = (cols: V3[]) => cols.reduce((a, c, j) => a + Math.hypot(...c.map((x, i) => x - top[i * 3 + j])), 0);
  return Math.min(gap(cr), gap(crc));
}

/**
 * Pairs the file's top-level nodes with the assembly's instances: same name (sub-assemblies by their
 * instance name, parts by part name) and the closest position. Returns the frame that fits best and,
 * for each instance, the matched node (or -1).
 */
export function matchInstances(kin: Kinematics, tops: Top[]): { frame: number; nodeOf: number[] } {
  let best = { frame: 0, nodeOf: kin.instances.map(() => -1), score: -1 };
  FRAMES.forEach((fr, frame) => {
    const used = new Set<number>();
    let score = 0;
    const nodeOf = kin.instances.map((ins) => {
      const key = nameKey(ins.name);
      const exact = ins.name.trim().toLowerCase();
      const t = fr(ins.t);
      let pick = -1;
      let pickD = Infinity;
      // Sub-assemblies keep their instance name in the file ("SDS MK4i <3>"); use it when it is there
      const exactOnly = ins.asm && tops.some((n, i) => !used.has(i) && n.exact === exact);
      tops.forEach((n, i) => {
        if (used.has(i)) return;
        const nameOk = exactOnly ? n.exact === exact : n.key === key;
        if (!nameOk) return;
        const d = Math.hypot(n.t[0] - t[0], n.t[1] - t[1], n.t[2] - t[2]) + 0.01 * rotationGap(fr, ins.r, n.r);
        if (d < pickD - 1e-9) {
          pick = i;
          pickD = d;
        }
      });
      if (pick >= 0) {
        used.add(pick);
        if (pickD < 2e-3) score++;
      }
      return pick;
    });
    if (score > best.score) best = { frame, nodeOf, score };
  });
  return { frame: best.frame, nodeOf: best.nodeOf };
}
