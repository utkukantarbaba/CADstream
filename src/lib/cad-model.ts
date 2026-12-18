import {
  Box3,
  BufferAttribute,
  type InterleavedBufferAttribute,
  BufferGeometry,
  type Color,
  DoubleSide,
  EdgesGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  type Material,
  Matrix3,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  type Plane,
  type Side,
  Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { acceleratedRaycast, computeBoundsTree, type MeshBVH } from "three-mesh-bvh";

/** A run of one part's triangles inside one merged mesh */
export type Seg = { part: number; v0: number; v1: number; i0: number; i1: number };
export type Part = { id: number; name: string; path: string[]; segs: { m: number; seg: number }[]; box: Box3; tris: number; top: number };
/** A direct child of the assembly's root node (a top-level part or sub-assembly instance) */
export type TopNode = { name: string; t: [number, number, number]; r: number[] };
/** Pairs of points [on A, on B] in model space */
export type PartMeasure = { center: [Vector3, Vector3]; min: [Vector3, Vector3]; max: [Vector3, Vector3] };
export type TreeNode = { key: string; name: string; children: TreeNode[]; parts: number[] };

type MergedMesh = {
  render: Mesh;
  pick: Mesh;
  full: Uint32Array; // original index, never modified
  segs: Seg[]; // ordered by v0 / i0
  renderIndex: BufferAttribute;
  overlay: Mesh;
  overlayIndex: BufferAttribute;
};

const noRaycast = () => {};

/**
 * CAD assemblies have thousands of meshes. To draw them fast, meshes that share a material are merged
 * into one geometry, but each part's vertex and triangle range is remembered so it can still be picked,
 * highlighted, hidden, isolated and outlined on its own.
 */
export class CadModel {
  root = new Group();
  parts: Part[] = [];
  tree: TreeNode = { key: "", name: "", children: [], parts: [] };
  box = new Box3();
  private meshes: MergedMesh[] = [];
  private hidden = new Set<number>();
  private selected = new Set<number>();
  private edges: LineSegments | null = null;
  private edgeArrays: (Float32Array | null)[] = [];
  private edgeAttr: BufferAttribute | null = null;
  private clip: Plane[] = [];
  private bvhReady = false;
  /** Top-level instances of the assembly; parts point to theirs with `top` */
  tops: TopNode[] = [];
  // Moving joints: the untouched vertex data, and the parts that are currently moved
  private base: { pos: Float32Array; nrm: Float32Array | null }[] | null = null;
  private baseBoxes: Box3[] = [];
  private baseEdges: (Float32Array | null)[] = [];
  private posed = new Map<number, Matrix4>();
  private bvhStale = new Set<number>();
  private highlight = new MeshStandardMaterial({
    color: "#4aff28",
    emissive: "#1d9a0a",
    emissiveIntensity: 0.6,
    roughness: 0.5,
    metalness: 0.1,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  constructor(scene: Object3D) {
    scene.updateMatrixWorld(true);
    const rootInv = new Matrix4().copy(scene.matrixWorld).invert();
    const partOf = new Map<Object3D, number>();
    const groups = new Map<string, { material: Material; items: { g: BufferGeometry; part: number }[] }>();
    // The assembly root: follow single wrapper nodes down from the scene
    let asmRoot: Object3D = scene;
    while (asmRoot.children.length === 1 && !(asmRoot.children[0] as Mesh).isMesh) asmRoot = asmRoot.children[0];
    const topOf = new Map<Object3D, number>();
    const topIndex = (o: Object3D): number => {
      let n: Object3D = o;
      while (n.parent && n.parent !== asmRoot) n = n.parent;
      if (n.parent !== asmRoot) return -1;
      let i = topOf.get(n);
      if (i === undefined) {
        i = this.tops.length;
        topOf.set(n, i);
        const mw = new Matrix4().multiplyMatrices(rootInv, n.matrixWorld);
        const t = new Vector3().setFromMatrixPosition(mw);
        const e = mw.elements;
        const r = [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => e[j * 4 + i]));
        this.tops.push({ name: fixUtf8(rawName(n)), t: [t.x, t.y, t.z], r });
      }
      return i;
    };

    scene.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh || Array.isArray(mesh.material)) return;
      const partObj = partObjectOf(mesh);
      let part = partOf.get(partObj);
      if (part === undefined) {
        part = this.parts.length;
        partOf.set(partObj, part);
        this.parts.push({ id: part, name: cleanName(rawName(partObj) || rawName(mesh)) || `Part ${part + 1}`, path: pathOf(partObj, scene), segs: [], box: new Box3(), tris: 0, top: topIndex(partObj) });
      }
      const g = mesh.geometry.clone();
      for (const name of Object.keys(g.attributes)) if (name !== "position" && name !== "normal") g.deleteAttribute(name);
      // Quantized or interleaved data (common in compressed .glb files) can't be merged with plain floats
      for (const name of ["position", "normal"]) {
        const a = g.getAttribute(name);
        if (a && !(a instanceof BufferAttribute && a.array instanceof Float32Array && !a.normalized)) g.setAttribute(name, asFloat3(a));
      }
      g.applyMatrix4(new Matrix4().multiplyMatrices(rootInv, mesh.matrixWorld));
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.index) {
        const n = g.attributes.position.count;
        g.setIndex(new BufferAttribute(Uint32Array.from({ length: n }, (_, i) => i), 1));
      }
      const mat = mesh.material as Material & { color?: Color };
      const key = mat.color ? mat.color.getHexString() + (mat.transparent ? "t" : "") : mat.uuid;
      const entry = groups.get(key) ?? { material: mat, items: [] };
      entry.items.push({ g, part });
      groups.set(key, entry);
    });

    for (const { material, items } of groups.values()) {
      const merged = mergeGeometries(items.map((i) => i.g), false);
      if (!merged || !merged.index) continue;
      const m = this.meshes.length;
      const segs: Seg[] = [];
      let v = 0;
      let i = 0;
      for (const it of items) {
        const vc = it.g.attributes.position.count;
        const ic = it.g.index!.count;
        const part = this.parts[it.part];
        part.segs.push({ m, seg: segs.length });
        part.tris += ic / 3;
        segs.push({ part: it.part, v0: v, v1: v + vc, i0: i, i1: i + ic });
        v += vc;
        i += ic;
        it.g.dispose();
      }
      const full = new Uint32Array(merged.index.array);
      const pos = merged.attributes.position;

      // Part bounding boxes
      const p = new Vector3();
      for (const s of segs) {
        const b = this.parts[s.part].box;
        for (let k = s.v0; k < s.v1; k++) b.expandByPoint(p.fromBufferAttribute(pos, k));
      }

      const mat = material.clone() as Material & { side: Side; roughness?: number; metalness?: number };
      mat.side = DoubleSide;
      mat.polygonOffset = true; // lets edge lines sit on top of faces
      mat.polygonOffsetFactor = 1;
      mat.polygonOffsetUnits = 1;
      if (mat.roughness !== undefined) mat.roughness = 0.45;
      if (mat.metalness !== undefined) mat.metalness = 0.2;

      const renderIndex = new BufferAttribute(full.slice(), 1);
      const renderGeo = new BufferGeometry();
      renderGeo.setAttribute("position", pos);
      renderGeo.setAttribute("normal", merged.attributes.normal);
      renderGeo.setIndex(renderIndex);
      const render = new Mesh(renderGeo, mat);
      render.raycast = noRaycast;

      const pickGeo = new BufferGeometry();
      pickGeo.setAttribute("position", pos);
      pickGeo.setIndex(new BufferAttribute(full.slice(), 1));
      const pick = new Mesh(pickGeo, new MeshStandardMaterial({ side: DoubleSide }));
      pick.visible = false;
      pick.userData.cadMesh = m;

      const overlayIndex = new BufferAttribute(new Uint32Array(0), 1);
      const overlayGeo = new BufferGeometry();
      overlayGeo.setAttribute("position", pos);
      overlayGeo.setAttribute("normal", merged.attributes.normal);
      overlayGeo.setIndex(overlayIndex);
      const overlay = new Mesh(overlayGeo, this.highlight);
      overlay.raycast = noRaycast;
      overlay.visible = false;
      overlay.renderOrder = 1;

      this.root.add(render, pick, overlay);
      this.meshes.push({ render, pick, full, segs, renderIndex, overlay, overlayIndex });
    }
    for (const part of this.parts) this.box.union(part.box);
    this.tree = buildTree(this.parts);
  }

  /** Builds the raycast acceleration structure; call once after the first frame */
  ensureBvh() {
    if (this.bvhReady) return;
    this.bvhReady = true;
    for (const mm of this.meshes) {
      const g = mm.pick.geometry as BufferGeometry & { boundsTree?: MeshBVH };
      g.boundsTree = computeBoundsTree.call(g) as MeshBVH;
      mm.pick.raycast = acceleratedRaycast;
    }
  }

  get pickMeshes() {
    return this.meshes.map((m) => m.pick);
  }

  /** Part under a raycast hit on one of the pick meshes */
  partAt(object: Object3D, vertex: number): number | null {
    const m = object.userData.cadMesh as number | undefined;
    if (m === undefined) return null;
    const segs = this.meshes[m].segs;
    let lo = 0;
    let hi = segs.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (vertex < segs[mid].v0) hi = mid - 1;
      else if (vertex >= segs[mid].v1) lo = mid + 1;
      else return segs[mid].part;
    }
    return null;
  }

  isHidden(part: number) {
    return this.hidden.has(part);
  }

  setHidden(hidden: Set<number>) {
    this.hidden = new Set(hidden);
    for (const mm of this.meshes) {
      const out = mm.renderIndex.array as Uint32Array;
      let n = 0;
      for (const s of mm.segs) {
        if (this.hidden.has(s.part)) continue;
        out.set(mm.full.subarray(s.i0, s.i1), n);
        n += s.i1 - s.i0;
      }
      mm.render.geometry.setDrawRange(0, n);
      mm.renderIndex.needsUpdate = true;
      mm.render.visible = n > 0;
    }
    this.refreshOverlay();
    this.refreshEdges();
  }

  setSelected(selected: Set<number>) {
    this.selected = new Set(selected);
    this.refreshOverlay();
  }

  private refreshOverlay() {
    for (const mm of this.meshes) {
      let n = 0;
      for (const s of mm.segs) if (this.selected.has(s.part) && !this.hidden.has(s.part)) n += s.i1 - s.i0;
      if (n === 0) {
        mm.overlay.visible = false;
        continue;
      }
      if ((mm.overlayIndex.array as Uint32Array).length < n) {
        mm.overlayIndex = new BufferAttribute(new Uint32Array(n), 1);
        mm.overlay.geometry.setIndex(mm.overlayIndex);
      }
      const out = mm.overlayIndex.array as Uint32Array;
      let k = 0;
      for (const s of mm.segs) {
        if (!this.selected.has(s.part) || this.hidden.has(s.part)) continue;
        out.set(mm.full.subarray(s.i0, s.i1), k);
        k += s.i1 - s.i0;
      }
      mm.overlay.geometry.setDrawRange(0, n);
      mm.overlayIndex.needsUpdate = true;
      mm.overlay.visible = true;
    }
  }

  /**
   * A standalone copy of one part (its own small geometry per material, model space), for the part preview.
   * Only that part's vertices are copied, so it is cheap even on a large robot.
   */
  partMeshes(id: number): { geometry: BufferGeometry; material: Material }[] {
    const part = this.parts[id];
    if (!part) return [];
    return part.segs.map(({ m, seg }) => {
      const mm = this.meshes[m];
      const s = mm.segs[seg];
      const src = mm.render.geometry;
      const g = new BufferGeometry();
      for (const name of ["position", "normal"] as const) {
        const a = src.attributes[name] as BufferAttribute | undefined;
        if (a) g.setAttribute(name, new BufferAttribute((a.array as Float32Array).slice(s.v0 * 3, s.v1 * 3), 3));
      }
      const idx = new Uint32Array(s.i1 - s.i0);
      for (let k = 0; k < idx.length; k++) idx[k] = mm.full[s.i0 + k] - s.v0;
      g.setIndex(new BufferAttribute(idx, 1));
      const material = (mm.render.material as Material).clone();
      material.clippingPlanes = null;
      return { geometry: g, material };
    });
  }

  /** One geometry with all of a part's triangles (model space) */
  private partGeometry(id: number): BufferGeometry | null {
    const ms = this.partMeshes(id);
    if (!ms.length) return null;
    for (const m of ms) m.material.dispose();
    const g = ms.length === 1 ? ms[0].geometry : mergeGeometries(ms.map((m) => m.geometry), false);
    if (ms.length > 1) for (const m of ms) m.geometry.dispose();
    return g;
  }

  /**
   * Distances between two parts, in model space: bounding-box centres, the closest points on their surfaces
   * and the two vertices farthest apart.
   */
  measureParts(a: number, b: number): PartMeasure | null {
    const ga = this.partGeometry(a);
    const gb = this.partGeometry(b);
    if (!ga || !gb) return null;
    try {
      const ca = this.parts[a].box.getCenter(new Vector3());
      const cb = this.parts[b].box.getCenter(new Vector3());
      // Closest points: BVH of part A against the triangles of part B
      const bvh = computeBoundsTree.call(ga) as MeshBVH;
      const t1 = { point: new Vector3(), distance: 0, faceIndex: 0 };
      const t2 = { point: new Vector3(), distance: 0, faceIndex: 0 };
      bvh.closestPointToGeometry(gb, new Matrix4(), t1, t2);
      // Farthest vertices (sampled on very large parts)
      const pa = ga.attributes.position;
      const pb = gb.attributes.position;
      const stepA = Math.max(1, Math.floor(pa.count / 3000));
      const stepB = Math.max(1, Math.floor(pb.count / 3000));
      let best = -1;
      const fa = new Vector3();
      const fb = new Vector3();
      const va = new Vector3();
      const vb = new Vector3();
      for (let i = 0; i < pa.count; i += stepA) {
        va.fromBufferAttribute(pa, i);
        for (let j = 0; j < pb.count; j += stepB) {
          vb.fromBufferAttribute(pb, j);
          const d = va.distanceToSquared(vb);
          if (d > best) {
            best = d;
            fa.copy(va);
            fb.copy(vb);
          }
        }
      }
      return { center: [ca, cb], min: [t1.point.clone(), t2.point.clone()], max: [fa, fb] };
    } finally {
      ga.dispose();
      gb.dispose();
    }
  }

  /** Box of some parts in model space */
  boxOf(parts: Iterable<number>) {
    const b = new Box3();
    for (const p of parts) b.union(this.parts[p].box);
    return b;
  }

  get edgesReady() {
    return this.edges !== null;
  }

  /** Computes CAD-style feature edges part by part without freezing the page */
  async buildEdges(onProgress?: (fraction: number) => void) {
    if (this.edges) return;
    const arrays: (Float32Array | null)[] = new Array(this.parts.length).fill(null);
    const tmp = new BufferGeometry();
    let done = 0;
    let lastYield = performance.now();
    for (const part of this.parts) {
      const chunks: Float32Array[] = [];
      for (const { m, seg } of part.segs) {
        const mm = this.meshes[m];
        const s = mm.segs[seg];
        // Edges are worked out on the exported pose; moved parts get theirs transformed afterwards
        const b = this.base?.[m];
        tmp.setAttribute("position", b ? new BufferAttribute(b.pos, 3) : mm.pick.geometry.attributes.position);
        tmp.setIndex(new BufferAttribute(mm.full.subarray(s.i0, s.i1), 1));
        const eg = new EdgesGeometry(tmp, 30);
        chunks.push(eg.attributes.position.array as Float32Array);
        eg.dispose();
      }
      const len = chunks.reduce((a, c) => a + c.length, 0);
      const arr = new Float32Array(len);
      let o = 0;
      for (const c of chunks) {
        arr.set(c, o);
        o += c.length;
      }
      arrays[part.id] = arr;
      done++;
      if (performance.now() - lastYield > 40) {
        onProgress?.(done / this.parts.length);
        await new Promise((r) => setTimeout(r, 0));
        lastYield = performance.now();
      }
    }
    this.baseEdges = arrays;
    this.edgeArrays = arrays.map((a, id) => {
      const M = this.posed.get(id);
      return a && M ? transformed(a, M) : a;
    });
    const total = arrays.reduce((a, c) => a + (c?.length ?? 0), 0);
    this.edgeAttr = new BufferAttribute(new Float32Array(total), 3);
    const geo = new BufferGeometry();
    geo.setAttribute("position", this.edgeAttr);
    const mat = new LineBasicMaterial({ color: "#16171a", transparent: true, opacity: 0.6, clippingPlanes: this.clip });
    this.edges = new LineSegments(geo, mat);
    this.edges.raycast = noRaycast;
    this.edges.frustumCulled = false;
    this.root.add(this.edges);
    this.refreshEdges();
  }

  setEdgesVisible(v: boolean) {
    if (this.edges) this.edges.visible = v;
  }

  private refreshEdges() {
    if (!this.edges || !this.edgeAttr) return;
    const out = this.edgeAttr.array as Float32Array;
    let n = 0;
    for (const part of this.parts) {
      const a = this.edgeArrays[part.id];
      if (!a || this.hidden.has(part.id)) continue;
      out.set(a, n);
      n += a.length;
    }
    this.edges.geometry.setDrawRange(0, n / 3);
    this.edgeAttr.needsUpdate = true;
  }

  /**
   * Moves parts as rigid bodies (moving joints). Each entry is a part's transform from its exported place,
   * in model space; parts left out go back to where they were exported.
   */
  setPose(mats: Map<number, Matrix4>) {
    if (!this.base) {
      if (mats.size === 0) return;
      this.base = this.meshes.map((mm) => {
        const g = mm.render.geometry;
        const n = g.attributes.normal as BufferAttribute | undefined;
        return { pos: (g.attributes.position.array as Float32Array).slice(), nrm: n ? (n.array as Float32Array).slice() : null };
      });
      this.baseBoxes = this.parts.map((p) => p.box.clone());
    }
    const base = this.base;
    const touched = new Set<number>([...this.posed.keys(), ...mats.keys()]);
    const dirty = new Set<number>();
    const nm = new Matrix3();
    for (const id of touched) {
      const part = this.parts[id];
      if (!part) continue;
      const M = mats.get(id) ?? IDENTITY;
      const e = M.elements;
      nm.getNormalMatrix(M);
      const n = nm.elements;
      for (const { m, seg } of part.segs) {
        const mm = this.meshes[m];
        const s = mm.segs[seg];
        const g = mm.render.geometry;
        const pos = g.attributes.position.array as Float32Array;
        const bp = base[m].pos;
        for (let k = s.v0 * 3; k < s.v1 * 3; k += 3) {
          const x = bp[k], y = bp[k + 1], z = bp[k + 2];
          pos[k] = e[0] * x + e[4] * y + e[8] * z + e[12];
          pos[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
          pos[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        }
        const bn = base[m].nrm;
        const nrm = g.attributes.normal?.array as Float32Array | undefined;
        if (bn && nrm) {
          for (let k = s.v0 * 3; k < s.v1 * 3; k += 3) {
            const x = bn[k], y = bn[k + 1], z = bn[k + 2];
            nrm[k] = n[0] * x + n[3] * y + n[6] * z;
            nrm[k + 1] = n[1] * x + n[4] * y + n[7] * z;
            nrm[k + 2] = n[2] * x + n[5] * y + n[8] * z;
          }
        }
        dirty.add(m);
      }
      part.box = this.baseBoxes[id].clone().applyMatrix4(M);
      const be = this.baseEdges[id];
      if (be) this.edgeArrays[id] = mats.has(id) ? transformed(be, M) : be;
    }
    for (const m of dirty) {
      const mm = this.meshes[m];
      const g = mm.render.geometry;
      g.attributes.position.needsUpdate = true;
      if (g.attributes.normal) g.attributes.normal.needsUpdate = true;
      // The merged mesh's bounding sphere is from the exported pose: don't let moved parts get culled
      mm.render.frustumCulled = false;
      mm.overlay.frustumCulled = false;
      this.bvhStale.add(m);
    }
    this.posed = new Map(mats);
    this.refreshEdges();
    // Clicking needs the raycast structure to follow; refit once the motion settles
    clearTimeout(this.refitTimer);
    this.refitTimer = setTimeout(() => this.refitBvh(), 250);
  }

  private refitTimer: ReturnType<typeof setTimeout> | undefined;

  private refitBvh() {
    for (const m of this.bvhStale) {
      const g = this.meshes[m].pick.geometry as BufferGeometry & { boundsTree?: MeshBVH };
      g.boundsTree?.refit();
      g.computeBoundingSphere();
      g.computeBoundingBox();
    }
    this.bvhStale.clear();
  }

  /** Section view: the same clipping planes on faces, highlight and edges */
  setClipping(planes: Plane[]) {
    this.clip = planes;
    for (const mm of this.meshes) (mm.render.material as Material).clippingPlanes = planes;
    this.highlight.clippingPlanes = planes;
    if (this.edges) (this.edges.material as Material).clippingPlanes = planes;
  }
}

const IDENTITY = new Matrix4();

function transformed(a: Float32Array, M: Matrix4): Float32Array {
  const out = new Float32Array(a.length);
  const e = M.elements;
  for (let k = 0; k < a.length; k += 3) {
    const x = a[k], y = a[k + 1], z = a[k + 2];
    out[k] = e[0] * x + e[4] * y + e[8] * z + e[12];
    out[k + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    out[k + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
  }
  return out;
}

/** Multi-primitive glTF meshes are split into sibling meshes under one node: treat that node as the part */
function partObjectOf(mesh: Mesh): Object3D {
  const p = mesh.parent;
  if (p && (p as Group).isGroup && p.children.length > 1) {
    const base = p.children[0].name;
    if (base && p.children.every((c) => (c as Mesh).isMesh && c.name.startsWith(base))) return p;
  }
  return mesh;
}

/** Plain float copy of a 3-component vertex attribute (reads quantized, normalized or interleaved data) */
function asFloat3(a: BufferAttribute | InterleavedBufferAttribute): BufferAttribute {
  const out = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) {
    out[i * 3] = a.getX(i);
    out[i * 3 + 1] = a.getY(i);
    out[i * 3 + 2] = a.getZ(i);
  }
  return new BufferAttribute(out, 3);
}

/** The node name as written in the file. three.js strips "." ":" "/" "[" "]" from Object3D.name (0.375" became 0375"). */
function rawName(o: Object3D): string {
  const n = o.userData?.name;
  return typeof n === "string" && n ? n : o.name;
}

/** Compares part names loosely, so notes saved with the older stripped names still find their part */
export function samePartName(a: string, b: string) {
  const k = (s: string) => s.replace(/[[\].:/]/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  return a === b || k(a) === k(b);
}

function cleanName(n: string) {
  return fixUtf8(n).replace(/_/g, " ").replace(/^occurrence of /i, "").replace(/\s+/g, " ").trim();
}

/** Undo UTF-8 text that was read as Latin-1 (e.g. "MAÄ°N" back to "MAİN") */
function fixUtf8(n: string) {
  if (!/[ÃÄÅÂ]/.test(n) || /[^\u0000-\u00ff]/.test(n)) return n;
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(n, (c) => c.charCodeAt(0)));
  } catch {
    return n;
  }
}

function pathOf(obj: Object3D, scene: Object3D): string[] {
  const out: string[] = [];
  let o = obj.parent;
  while (o && o !== scene) {
    const n = cleanName(rawName(o));
    if (n) out.unshift(n);
    o = o.parent;
  }
  return out;
}

function buildTree(parts: Part[]): TreeNode {
  const root: TreeNode = { key: "", name: "", children: [], parts: [] };
  for (const p of parts) {
    let node = root;
    for (const seg of p.path) {
      let child = node.children.find((c) => c.name === seg);
      if (!child) {
        child = { key: `${node.key}/${seg}`, name: seg, children: [], parts: [] };
        node.children.push(child);
      }
      node = child;
    }
    node.parts.push(p.id);
  }
  // A single wrapper folder (the top assembly) adds nothing: unwrap it
  let top = root;
  while (top.parts.length === 0 && top.children.length === 1) top = top.children[0];
  return top;
}

export function partsUnder(node: TreeNode): number[] {
  const out = [...node.parts];
  for (const c of node.children) out.push(...partsUnder(c));
  return out;
}
