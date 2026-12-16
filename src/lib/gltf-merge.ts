/* eslint-disable @typescript-eslint/no-explicit-any */
type Gltf = Record<string, any>;

const ARRAYS = [
  "accessors", "bufferViews", "buffers", "meshes", "materials", "nodes",
  "textures", "images", "samplers", "cameras", "skins", "animations",
] as const;

/**
 * Bir ya da birden fazla glTF'yi (kaynakları gömülü) tek sahneli tek dosyada birleştirir.
 * Her dosyanın tüm sahnelerindeki kök düğümler ortak sahneye eklenir; dizinler kaydırılır.
 */
export function mergeGltfs(list: Gltf[]): Gltf {
  const out: Gltf = { asset: { version: "2.0", generator: "CADstream merge" }, scenes: [{ nodes: [] }], scene: 0 };
  for (const k of ARRAYS) out[k] = [];
  const used = new Set<string>();

  for (const g of list) {
    const off: Record<string, number> = {};
    for (const k of ARRAYS) off[k] = out[k].length;
    for (const ext of g.extensionsUsed ?? []) used.add(ext);

    const shift = (v: number | undefined, k: string) => (v === undefined ? undefined : v + off[k]);
    const texInfo = (t: any) => (t ? { ...t, index: t.index + off.textures } : t);

    for (const a of g.accessors ?? []) {
      const n = { ...a, bufferView: shift(a.bufferView, "bufferViews") };
      if (a.sparse) {
        n.sparse = {
          ...a.sparse,
          indices: { ...a.sparse.indices, bufferView: a.sparse.indices.bufferView + off.bufferViews },
          values: { ...a.sparse.values, bufferView: a.sparse.values.bufferView + off.bufferViews },
        };
      }
      out.accessors.push(n);
    }
    for (const v of g.bufferViews ?? []) out.bufferViews.push({ ...v, buffer: v.buffer + off.buffers });
    for (const b of g.buffers ?? []) out.buffers.push({ ...b });
    for (const m of g.meshes ?? []) {
      out.meshes.push({
        ...m,
        primitives: (m.primitives ?? []).map((p: any) => ({
          ...p,
          indices: shift(p.indices, "accessors"),
          material: shift(p.material, "materials"),
          attributes: Object.fromEntries(
            Object.entries(p.attributes ?? {}).map(([k, v]) => [k, (v as number) + off.accessors]),
          ),
          targets: p.targets?.map((t: any) =>
            Object.fromEntries(Object.entries(t).map(([k, v]) => [k, (v as number) + off.accessors])),
          ),
        })),
      });
    }
    for (const m of g.materials ?? []) {
      const pbr = m.pbrMetallicRoughness;
      out.materials.push({
        ...m,
        pbrMetallicRoughness: pbr && {
          ...pbr,
          baseColorTexture: texInfo(pbr.baseColorTexture),
          metallicRoughnessTexture: texInfo(pbr.metallicRoughnessTexture),
        },
        normalTexture: texInfo(m.normalTexture),
        occlusionTexture: texInfo(m.occlusionTexture),
        emissiveTexture: texInfo(m.emissiveTexture),
      });
    }
    for (const n of g.nodes ?? []) {
      out.nodes.push({
        ...n,
        mesh: shift(n.mesh, "meshes"),
        camera: shift(n.camera, "cameras"),
        skin: shift(n.skin, "skins"),
        children: n.children?.map((c: number) => c + off.nodes),
      });
    }
    for (const t of g.textures ?? []) {
      out.textures.push({ ...t, source: shift(t.source, "images"), sampler: shift(t.sampler, "samplers") });
    }
    for (const i of g.images ?? []) out.images.push({ ...i, bufferView: shift(i.bufferView, "bufferViews") });
    for (const s of g.samplers ?? []) out.samplers.push({ ...s });
    for (const c of g.cameras ?? []) out.cameras.push({ ...c });

    // Tüm sahnelerin kök düğümleri (bazı dışa aktarımlar parçaları ayrı sahnelere koyar)
    const roots: number[] = g.scenes?.length
      ? [...new Set<number>(g.scenes.flatMap((sc: any) => sc.nodes ?? []))]
      : (g.nodes ?? [])
          .map((_: unknown, i: number) => i)
          .filter((i: number) => !(g.nodes ?? []).some((n: any) => n.children?.includes(i)));
    out.scenes[0].nodes.push(...roots.map((r) => r + off.nodes));
  }
  for (const k of ARRAYS) if (out[k].length === 0) delete out[k];
  if (used.size) out.extensionsUsed = [...used];
  return out;
}

/** Hızlı teşhis için glTF özet sayıları. */
export function gltfStats(g: Gltf) {
  return {
    scenes: g.scenes?.length ?? 0,
    nodes: g.nodes?.length ?? 0,
    meshes: g.meshes?.length ?? 0,
    accessors: g.accessors?.length ?? 0,
  };
}
