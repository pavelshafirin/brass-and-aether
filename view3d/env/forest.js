// The forest test: about 300 trees of the theme's species (in the shares the 2D painter grows them by height) packed
// on a tile grid with jitter, with undergrowth along the edges, each kind and variant one InstancedMesh per level of
// detail (far levels share builds across variants; every impostor in one batched mesh), every tree put in the level
// its distance from the camera calls for. This is how WORLD is expected to draw woods; it is also what the frame cost is measured on.
import { THREE, rng, impostorBatch } from './common.js';
import { LOD_DIST } from './lod.js';
// the theme's trees by height (render.js THEMES[theme].trees(L, u), species numbers mapped to kinds), plus birch
export const THEME_TREES = {
  temperate: [['broadleaf', 0.3], ['oak', 0.25], ['willow', 0.08], ['birch', 0.12], ['blossom', 0.05], ['pine', 0.1], ['spruce', 0.1]],
  autumn: [['autumn_oak', 0.4], ['crimson', 0.2], ['broadleaf', 0.08], ['birch', 0.08], ['bare', 0.1], ['pine', 0.14]],
  snow: [['snow_spruce', 0.6], ['spruce', 0.12], ['bare', 0.2], ['birch', 0.08]],
  desert: [['palm', 0.4], ['thorn', 0.45], ['bare', 0.15]],
  volcanic: [['snag', 0.55], ['crimson', 0.45]],
};
export const THEME_UNDER = {
  temperate: [['bush', 0.3], ['fern', 0.25], ['grass', 0.2], ['flowers', 0.1], ['log', 0.05], ['stump', 0.05], ['mushrooms', 0.05]],
  autumn: [['bush', 0.35], ['fern', 0.2], ['grass', 0.2], ['log', 0.1], ['stump', 0.08], ['mushrooms', 0.07]],
  snow: [['bush', 0.3], ['drift', 0.35], ['grass', 0.15], ['log', 0.1], ['stump', 0.1]],
  desert: [['bush', 0.35], ['grass', 0.35], ['cactus', 0.2], ['stump', 0.1]],
  volcanic: [['bush', 0.3], ['grass', 0.3], ['log', 0.2], ['stump', 0.2]],
};
function pick(list, u) { let a = 0; for (const [k, w] of list) { a += w; if (u <= a) return k; } return list[list.length - 1][0]; }
export function forestPlan(FAMILIES, th, renderer, group, o = {}) {
  const R = rng(o.seed || 5), n = o.n || 300, trees = [], under = [];
  // a wood: a blob of tiles 26 wide, trees one to a tile with jitter, ragged edges
  const side = Math.ceil(Math.sqrt(n / 0.78)), cx = -side / 2, cz = -side / 2 - 6;
  for (let j = 0; j < side && trees.length < n; j++) for (let i = 0; i < side && trees.length < n; i++) {
    const x = cx + i + 0.5 + (R() - 0.5) * 0.7, z = cz + j + 0.5 + (R() - 0.5) * 0.7, d = Math.hypot((x - cx - side / 2) / side * 2, (z - cz - side / 2) / side * 2);
    if (d > 0.95 + (R() - 0.5) * 0.2) continue;
    trees.push({ kind: pick(THEME_TREES[th], R()), v: (R() * 4) | 0, x, z, rot: R() * Math.PI * 2, s: 0.88 + R() * 0.24, edge: d > 0.75 });
  }
  if (FAMILIES.undergrowth) for (const t of trees) {
    const k = t.edge ? 3 : 1;
    for (let i = 0; i < k; i++) if (R() < 0.6) { const kind = pick(THEME_UNDER[th], R()), meta = FAMILIES.undergrowth.meta.kinds[kind]; if (!meta) continue; under.push({ fam: 'undergrowth', kind, v: (R() * (meta.variants || 3)) | 0, x: t.x + (R() - 0.5) * 1.8, z: t.z + (R() - 0.5) * 1.8 + (t.edge ? 0.6 : 0), rot: R() * 6.28, s: 0.8 + R() * 0.4 }); }
  }
  // one InstancedMesh per distinct build (kind and variant, but far levels have fewer variants: those share one) and
  // part; and, with o.batch (the default), every impostor of the wood in a single InstancedMesh (impostorBatch)
  const all = [...trees.map((t) => Object.assign({ fam: 'trees' }, t)), ...under], batch = o.batch !== false;
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), Sv = new THREE.Vector3();
  const groups = [new Map(), new Map(), new Map()], impParts = [];
  const isImp = (p) => batch && p.material.userData.spec && p.material.userData.spec.f && p.material.userData.spec.f.imp;
  for (const t of all) {
    t.m = m4.compose(P.set(t.x, 0, t.z), q.setFromAxisAngle(up, t.rot), Sv.set(t.s, t.s, t.s)).clone();
    t.g = [0, 1, 2].map((lod) => {
      const parts = (o.build || ((f, x) => FAMILIES[f].build(null, x)))(t.fam, { kind: t.kind, variant: t.v, theme: th, lod, renderer });
      if (!groups[lod].has(parts)) groups[lod].set(parts, { parts, n: 0, ims: null });
      for (const p of parts) if (isImp(p)) impParts.push(p);
      const G = groups[lod].get(parts); G.n++; return G;
    });
  }
  for (const G of groups.flatMap((g) => [...g.values()])) G.ims = G.parts.filter((p) => !isImp(p)).map((p) => {
    const im = new THREE.InstancedMesh(p.geometry, p.material, G.n);
    im.castShadow = p.castShadow; im.receiveShadow = true; if (p.depthMaterial) im.customDepthMaterial = p.depthMaterial;
    im.frustumCulled = false; im.userData.noAO = p.cutout; im.count = 0; group.add(im); return im;
  });
  let imp = null;
  if (impParts.length) { const B = impostorBatch('forest:' + th, impParts); imp = B.mesh(all.length); imp.receiveShadow = true; imp.frustumCulled = false; imp.count = 0; group.add(imp); }
  let lastKey = '';
  return {
    count: trees.length, under: under.length,
    update(camera) {
      const key = camera.position.toArray().map((v) => v.toFixed(2)).join(',');
      if (key === lastKey) return; lastKey = key;
      for (const g of groups) for (const G of g.values()) G.c = 0;
      let ni = 0;
      for (const t of all) {
        const d = Math.hypot(camera.position.x - t.x, camera.position.y, camera.position.z - t.z), l = d < LOD_DIST[0] ? 0 : d < LOD_DIST[1] ? 1 : 2, G = t.g[l];
        for (const im of G.ims) im.setMatrixAt(G.c, t.m);
        G.c++;
        if (imp) for (const p of G.parts) if (isImp(p)) imp.put(ni++, t.m, p);
      }
      for (const g of groups) for (const G of g.values()) for (const im of G.ims) { im.count = G.c; im.instanceMatrix.needsUpdate = true; }
      if (imp) { imp.count = ni; imp.instanceMatrix.needsUpdate = true; }
    },
    stats() { const by = {}; for (const t of all) by[t.kind] = (by[t.kind] || 0) + 1; return { trees: trees.length, under: under.length, meshes: groups.map((g) => [...g.values()].reduce((a, G) => a + G.ims.length, 0)), impostorRows: imp ? imp.material.userData.U.uImp.value.w : 0, by }; },
  };
}
