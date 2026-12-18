import type { Part, TreeNode } from "@/lib/cad-model";

/** Onshape's default part names ("Part 1", "Part 23"): the team never renamed them */
export const DEFAULT_NAME = /^part\s*\d+$/i;

/** Kinds of robot parts, matched on the part name (first match wins) */
const KINDS: [string, RegExp][] = [
  ["Swerve modules", /\b(mk[345]i?n?|sds|swerve|thrifty ?swerve|wheel mount)\b/i],
  ["Motors and electronics", /\b(motor|neo|falcon|kraken|vortex|cim|minion|spark\s*(max|flex)|talon|victor|pdh|pdp|mpm|roborio|rio|battery|encoder|cancoder|canrange\w*|pigeon|navx|sensor|camera|limelight|photon|breaker|radio|canivore|wago|wire|led|rsl|signal light)\b/i],
  ["Bearings and bushings", /bearing|bushing/i],
  ["Fasteners", /\b(bhcs|shcs|fhcs|screw|bolt|nut|nylock|nyloc|rivet|washer|shim|standoff|dowel|pin|insert|clip|e-clip|zip ?tie)\b/i],
  ["Wheels", /wheel|tread|caster|omni|mecanum/i],
  ["Pulleys and belts", /pulley|belt|\bhtd\b|gt2|gt3|timing/i],
  ["Gears and sprockets", /gear|sprocket|chain|pinion|planetary|versaplanetary|maxplanetary|ultraplanetary/i],
  ["Shafts and spacers", /shaft|hex stock|round stock|spacer|collar|axle|hub\b/i],
  ["Tubes and extrusions", /tube|tubing|extrusion|\bangle\b|channel|\brail\b/i],
  ["Bumpers", /bumper/i],
];

const CUSTOM = "Custom parts (not renamed)";
const OTHER = "Other parts";

export function kindOf(name: string): string {
  if (DEFAULT_NAME.test(name.trim())) return CUSTOM;
  for (const [k, re] of KINDS) if (re.test(name)) return k;
  return OTHER;
}

/** Share of parts that still carry Onshape's default name */
export function defaultNameShare(parts: Part[]): number {
  if (parts.length === 0) return 0;
  return parts.filter((p) => DEFAULT_NAME.test(p.name.trim())).length / parts.length;
}

/**
 * The parts sorted by kind (wheels, fasteners, motors…), each kind split by part name.
 * Helps with flat assemblies where every part sits at the top level.
 */
export function buildKindTree(parts: Part[]): TreeNode {
  const byKind = new Map<string, Map<string, number[]>>();
  for (const p of parts) {
    const k = kindOf(p.name);
    const names = byKind.get(k) ?? new Map<string, number[]>();
    names.set(p.name, [...(names.get(p.name) ?? []), p.id]);
    byKind.set(k, names);
  }
  const order = [...KINDS.map(([k]) => k), OTHER, CUSTOM];
  const root: TreeNode = { key: "kind", name: "", children: [], parts: [] };
  for (const k of order) {
    const names = byKind.get(k);
    if (!names) continue;
    const node: TreeNode = { key: `kind/${k}`, name: k, children: [], parts: [] };
    const sorted = [...names.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
    for (const [name, ids] of sorted) {
      if (ids.length === 1) node.parts.push(ids[0]);
      else node.children.push({ key: `kind/${k}/${name}`, name, children: [], parts: ids });
    }
    root.children.push(node);
  }
  return root;
}
