// The Court's old forest, and every other tree in the vale, from the environment props (view3d/env: real branching
// trees with bark and leaf cards, and an impostor for the far ones). Seen from the Concord's town it should feel
// watched: tall old trees crowding down to the water, oversized and twisted ones among them, dark between the trunks,
// ferns and fallen wood at their feet. Each species and variant is one InstancedMesh per level of detail; trees move
// between levels as the camera goes (full near, leaf clumps in the middle distance, a two-triangle impostor far off),
// and only the near ones cast shadows.
import * as THREE from 'three';
import { FAMILIES, ENV, build as envBuild } from '../../view3d/env/index.js';
import { prepare } from '../../view3d/env/prepare.js';
import { palisadeX, WATER_Y, STOPS, GROVE_SIZE, COURT_LANDMARKS } from './plan.js';
const PLAN = () => typeof window !== 'undefined' && window.PLAN_BUILT;
// (n-menu-c hook: the Codex's line of sight fades what it leaves out, fade.js)
import { makeFader, fadeMesh, fadePut, FADE_MIN } from './fade.js';
import { SITE, riverX, riverW, treeLineX, PATH_V, ROAD, polyDist, inCourtView, courtViewAt, COURT_WAY, COURT_GLADES, COURT_EYES, COURT_VIEW_OPEN, nearCourtLens, inCoopView, inStage, crestX, RAIL } from './layout.js';

const TAU = Math.PI * 2;
const _pv = new THREE.Vector3();
// the Court's species, by share: old oaks and limes, dark spruce, a few dead and twisted, the fey crimson ash
const COURT = [['oak', 0.32], ['broadleaf', 0.14], ['spruce', 0.24], ['pine', 0.08], ['willow', 0.06], ['bare', 0.145], ['crimson', 0.015]];
const UNDER = [['fern', 0.45], ['bush', 0.25], ['mushrooms', 0.1], ['log', 0.1], ['stump', 0.1]];
const pick = (list, u) => { let a = 0; for (const [k, w] of list) { a += w; if (u <= a) return k; } return list[list.length - 1][0]; };

let inCourtViewOff = false;
export function makeForest(ctx, stage, o = {}) {
  const { heightAt, mask, low } = ctx, R = mk(o.seed || 23), group = new THREE.Group(); group.name = 'forest';
  const trees = [], under = [];
  const segDist = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * k, z - az - dz * k); };
  const M = SITE.moonwell, G = SITE.grove;
  // the Court's stops look into the wood from inside it: no trunk stands between a stop's eye and its subject, nor so
  // near the eye that its crown fills the frame (the war-glade's view was a wall of leaves); the lane is narrow by the
  // eye and widens a little toward the subject, so the wood still frames each view at its sides
  const SIGHT = Object.values(STOPS.court).filter((s) => s.at).map((s) => { const a = s.az * Math.PI / 180; return [s.at[0] + Math.sin(a) * s.d, s.at[2] + Math.cos(a) * s.d, s.at[0], s.at[2]]; });
  const inSight = (x, z, r) => SIGHT.some(([cx, cz, sx, sz]) => Math.hypot(x - cx, z - cz) < 4.2 + r || segDist(x, z, cx, cz, sx, sz) < 2.6 + r);
  // the clearings the pages look into: the Grove, the moonwell and the line of sight to it, the wolves' rock, the
  // Bloom before the Grove where the Codex shows a Court unit, the Sprigs' path and the road to the bridge
  const clear = (x, z, r = 0) => inStage(x, z, r) || Math.hypot(x - G.x, z - G.z) < 9 + r || COURT_LANDMARKS.some((q) => Math.hypot(x - q.x, z - q.z) < q.r + 1.6 + r) || Math.hypot(x - M.x, z - M.z) < 6.5 + r || segDist(x, z, M.x, M.z, M.x - 10, M.z + 9) < 4.8 + r
    || Math.hypot(x - SITE.wolves.x, z - SITE.wolves.z) < 3.5 + r || Math.hypot(x - SITE.showV.x, z - SITE.showV.z) < 3.5 + r || polyDist(PATH_V, x, z).d < 1.6 + r
    || (PLAN() && !PLAN().clear(x, z, 0.8 + r)) || Math.abs(x - palisadeX(z)) < 1.6 + r || (!inCourtViewOff && inCourtView(x, z, r)) || polyDist(COURT_WAY, x, z).d < 1.8 + r || COURT_GLADES.some(([gx, gz, gr]) => Math.hypot(x - gx, z - gz) < gr + r) || COURT_EYES.some(([ex, ez]) => Math.hypot(x - ex, z - ez) < 1.6 + r) || (r <= 0 && nearCourtLens(x, z))
    // (the Court's home sees its Moonwell: nothing tall on the way)
    || (COURT_VIEW_OPEN && segDist(x, z, SITE.courtEye.x, SITE.courtEye.z, M.x, M.z) < 1.4 + r) || inCoopView(x, z, r) || Math.hypot(x - SITE.shrine.x, z - SITE.shrine.z) < 3.4 + r || Math.hypot(x - SITE.behemoth.x, z - SITE.behemoth.z) < 3.6 + r || SITE.shrooms.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 1.6 + r) || inSight(x, z, r) || (o.clear && o.clear(x, z, r));
  const bank = (z) => riverX(z) + riverW(z);
  const clearBut = (x, z) => { const c = inCourtView; try { inCourtViewOff = true; return clear(x, z); } finally { inCourtViewOff = false; } };
  // the old forest: from just above the water up into the eastern hills, packed close near the bank and looser
  // further in; a few giants, oversized and twisted, stand forward at the water's edge
  for (let z = -150; z < 118; z += 1.9) for (let x = 0; x < 110; x += 1.9) {
    const jx = x + (R() - 0.5) * 1.7, jz = z + (R() - 0.5) * 1.7, b = bank(jz), e = jx - b;
    if (e < 0.9 + R() * 1.6) continue;
    const deep = e > 30 ? (e > 52 ? 0.45 : 0.8) : 1;          // thinner further in: only the canopy shows there (but no sky between it)
    if (R() > deep) continue;
    // (in the Court's glade a tree stands here and there, well apart: an open wood, not a lawn)
    const cv = courtViewAt(jx, jz), lone = cv.u > 13 && cv.u < 36 && cv.v < cv.half && cv.v > cv.half * 0.4 && R() < 0.1;
    if ((clear(jx, jz) && !(lone && !clearBut(jx, jz))) || mask.at(jx, jz)[0] > 0.1) continue;
    const edge = e < 9, giant = !lone && (edge ? R() < 0.16 : R() < 0.05);
    let kind = pick(COURT, R());
    if (e < 4 && R() < 0.45) kind = R() < 0.5 ? 'willow' : 'bare';
    // (the strip of wood along the water opposite the Concord's guns and trench is shelled and burnt: dead trees there,
    // a hash and not R, so the wood behind keeps its draws)
    { const bh = Math.sin(jx * 12.9898 + jz * 78.233) * 43758.5453; if (Math.abs(jz) < 20 && e < 7.5 + 2.5 * Math.sin(jz * 0.45) && bh - Math.floor(bh) < 0.7) kind = 'bare'; }
    // (no bigger than this: the props' leaf cards are sized for their own scale, and drawn much larger they read as
    // flat shards; the true giants are models of their own, watchers.js)
    const s = (giant ? 1.75 + R() * 0.4 : 1.2 + R() * 0.45) * (1 + 0.18 * Math.min(1, Math.max(0, (e - 10) / 25)));   // (older and taller further in)
    // (owner, 31 Dec: the wood repeated visibly. A wood grows in stands, not as a shuffled deck: across it a slow field
    // of the stand's age (young growth, smaller and closer, then old timber) and of the species that took each patch
    // first (oak, spruce, broadleaf), a lean that drifts with the ground and the weather, and small gaps where an old
    // tree fell, its trunk lying in the ferns. Decided by hashes of the place, not R, so every draw after is unchanged.)
    const fh = (a, b) => { const v = Math.sin(jx * a + jz * b) * 43758.5453; return v - Math.floor(v); };
    const age = 0.5 + 0.28 * Math.sin(jx * 0.11 + jz * 0.05 + 1.3) + 0.22 * Math.sin(jx * -0.04 + jz * 0.13 + 4.1);   // 0..1
    const stand = 0.5 + 0.3 * Math.sin(jx * 0.07 - jz * 0.09 + 2.2) + 0.2 * Math.sin(jx * 0.17 + jz * 0.06);
    const gap = !giant && e > 6 && 0.5 + 0.5 * Math.sin(jx * 0.31 + jz * 0.23) * Math.sin(jx * -0.19 + jz * 0.29 + 1.7) > 0.9;
    if (!giant && kind !== 'bare' && kind !== 'willow' && e > 5 && fh(3.1, 7.7) < 0.42) kind = stand < 0.36 ? 'spruce' : stand > 0.68 ? 'oak' : 'broadleaf';
    const sAged = giant ? s : s * (0.88 + 0.26 * age) * (0.94 + 0.12 * fh(9.3, 2.9));   // (mean as before: a lower canopy showed more of the wood's mist between the crowns, toward milky)
    const drift = 0.05 * Math.sin(jz * 0.09 + jx * 0.03);
    trees.push({ kind, v: (R() * 2) | 0, x: jx, z: jz, rot: R() * TAU, s: sAged, lean: (giant || kind === 'bare' ? (R() - 0.5) * 0.25 : (R() - 0.5) * 0.06) + (kind === 'bare' ? 0 : drift + (fh(5.7, 1.3) - 0.5) * 0.06) });
    if (gap) { const t = trees.pop(); if (fh(2.3, 8.1) < 0.6) under.push({ kind: 'log', v: 0, x: jx, z: jz, rot: t.rot, s: 1.7 + fh(4.4, 6.6) * 0.7 }); }
    if (e < 34 && R() < 0.9) for (let i = 0, n = edge ? 3 : e < 18 ? 2 : 1; i < n; i++) {
      const ux = jx + (R() - 0.5) * 3, uz = jz + (R() - 0.5) * 3; if (ux - bank(uz) < 0.8 || (clear(ux, uz, -0.5) && !(courtViewAt(ux, uz).u > 10 && courtViewAt(ux, uz).v > courtViewAt(ux, uz).half * 0.45 && !clearBut(ux, uz) && R() < 0.5))) continue;
      under.push({ kind: pick(UNDER, R()), v: 0, x: ux, z: uz, rot: R() * TAU, s: 1.3 + R() * 0.9 });
    }
  }
  // (the lane above keeps trunks out; a crown is wider than it, and over the first half of the way the camera is still
  // at crown height, so a big tree a few tiles off the line filled the Court's training ring and loom with leaves: taken
  // out afterwards, by its size, so the draws above, and every tree after them, stay where they were)
  { const near = (x, z, w) => SIGHT.some(([cx, cz, sx, sz]) => { const dx = sx - cx, dz = sz - cz, k = Math.max(0, Math.min(1, ((x - cx) * dx + (z - cz) * dz) / (dx * dx + dz * dz)));
      return k < 0.6 && Math.hypot(x - cx - dx * k, z - cz - dz * k) < w; });
    for (let i = trees.length - 1; i >= 0; i--) if (near(trees[i].x, trees[i].z, 1.0 + 1.5 * trees[i].s)) trees.splice(i, 1);
    for (let i = under.length - 1; i >= 0; i--) if (under[i].kind === 'bush' && near(under[i].x, under[i].z, 1.6 + 0.9 * under[i].s)) under.splice(i, 1); }
  // the glade's floor: ferns in drifts toward its sides, a bush, a fallen log or a stump now and then, toadstools
  { const e = SITE.courtEye, t = SITE.courtLook, L = Math.hypot(t.x - e.x, t.z - e.z), ux = (t.x - e.x) / L, uz = (t.z - e.z) / L;
    for (let i = 0; i < (COURT_VIEW_OPEN ? 160 : 0); i++) { const u = 9 + R() * 26, half = 1.6 + u * 0.5, v = (R() < 0.5 ? -1 : 1) * half * Math.pow(R(), 0.45), x = e.x + ux * u - uz * v, z = e.z + uz * u + ux * v;
      if (x - bank(z) < 1.5 || clearBut(x, z) || (Math.abs(v) < half * 0.4 && R() < 0.75)) continue;
      under.push({ kind: pick([['fern', 0.55], ['bush', 0.18], ['mushrooms', 0.1], ['log', 0.08], ['stump', 0.09]], R()), v: 0, x, z, rot: R() * TAU, s: 1.1 + R() * 0.8 }); } }
  // the Court's own glades and the Moonwell's: ferns and wild flowers in drifts round their edges (each drift one kind,
  // a few plants close together, as they spread), toadstools, a fallen log or a stump; the trodden middle left bare
  // (what stands between a page's camera and its subject is left out by update())
  for (const [gx, gz, gr] of COURT_GLADES.concat([[M.x, M.z, 5.2]])) {
    for (let d = 0; d < Math.round(gr * 2.2); d++) {
      const a = R() * TAU, rr = gr * (0.62 + R() * 0.5), cx = gx + Math.cos(a) * rr, cz = gz + Math.sin(a) * rr, kind = pick([['fern', 0.42], ['flowers', 0.3], ['mushrooms', 0.1], ['log', 0.08], ['stump', 0.1]], R());
      const n = kind === 'fern' ? 3 + (R() * 4 | 0) : kind === 'flowers' ? 4 + (R() * 5 | 0) : 1;
      for (let k = 0; k < n; k++) { const x = cx + (R() - 0.5) * (n > 1 ? 1.8 : 0), z = cz + (R() - 0.5) * (n > 1 ? 1.8 : 0);
        if (Math.hypot(x - gx, z - gz) < gr * 0.5 || x - bank(z) < 1.5 || nearCourtLens(x, z)) continue;
        under.push({ kind, v: kind === 'flowers' ? (R() * 2) | 0 : 0, x, z, rot: R() * TAU, s: kind === 'flowers' ? 0.9 + R() * 0.5 : kind === 'fern' ? 1.0 + R() * 0.7 : 1.0 + R() * 0.4 }); } } }
  // reeds and rushes in the mud at the water's margin, both banks, thinning out by the quay and the bridge
  // (in beds, not a fringe: where the ground lies just at the water, in the backwater and on the bars, in clumps where
  // the patch noise is high, none on the bare cut banks)
  for (let i = 0; i < 9000; i++) { const z = -110 + R() * 200, side = R() < 0.5 ? -1 : 1, x = riverX(z) + side * (riverW(z) - 1.5 + R() * 5.5), h = heightAt(x, z);
    if (h < WATER_Y - 0.25 || h > WATER_Y + 0.35 || Math.abs(z - SITE.bridge.z) < 5) continue;
    const bed = Math.sin(z * 0.23 + side * 2) * Math.sin(z * 0.071 + x * 0.05) + (side < 0 && z > 48 && z < 66 ? 0.8 : 0);
    if (bed < 0.15) continue;
    for (let k = 0; k < 3; k++) under.push({ kind: 'reeds', v: 0, x: x + (R() - 0.5) * 0.9, z: z + (R() - 0.5) * 0.9, rot: R() * TAU, s: 0.8 + R() * 0.7 });
  }
  // gorse and scrub on the moor's edge and the broken ground of the west bank's hills (fields.js), in clumps
  for (const [x, z, sc] of o.scrub || []) under.push({ kind: 'bush', v: 0, x, z, rot: R() * TAU, s: 0.7 + sc * 0.6 });
  // the elders (view3d/env's giant species) where watchers.js put them: a few in front at the water, more deep inside
  for (const g of o.giants || []) trees.push({ kind: g.kind, v: (g.x * 7 | 0) & 1, x: g.x, z: g.z, rot: g.yaw, s: g.s, lean: 0, elder: true });
  // the rest of the vale's trees (land.js places them: the ridge, the valley floor, the north hill)
  // (on the Concord's side of the river the valley floor is dead land: what stood there is dead, standing bare and white,
  // or kept on the ridge in the town's gardens and on the north hill, which its works have not reached yet)
  const deadSide = (x, z) => x < riverX(z) - riverW(z) && x > crestX(z) + 2 && z > -106;
  for (const [k, x, z, s, a] of o.extra || []) if (!inStage(x, z, 1)) { const dead = deadSide(x, z) && R() < 0.85;
    trees.push({ kind: dead ? 'bare' : k >= 5 ? (k % 2 ? 'oak' : 'broadleaf') : (['oak', 'broadleaf', 'spruce', 'broadleaf', 'oak'][k] || 'oak'), v: (R() * 2) | 0, x, z, rot: a, s: s * (dead ? 1.25 : 1.1), lean: dead ? (R() - 0.5) * 0.3 : 0 }); }
  // The wood that stood on the Concord's bank, felled: stumps in their hundreds across the floor under the cliff, thick
  // toward the water where the felling stopped and a few dead trees still stand; felled trunks lying where they were
  // dropped and a few waiting by the line to go; the road, the line, the knoll and the cart tracks kept clear.
  { const railD = (x, z) => polyDist(RAIL, x, z).d, roadD = (x, z) => polyDist(ROAD.map((p) => [p[0], p[1]]), x, z).d;
    for (let i = 0; i < 640; i++) { const z = -104 + R() * 176, f = crestX(z) + 5, e = riverX(z) - riverW(z) - 0.6, x = e - Math.pow(R(), 1.6) * (e - f);
      if (railD(x, z) < 2.2 || roadD(x, z) < 2.4 || (PLAN() && !PLAN().clear(x, z, 1)) || Math.hypot(x - SITE.knoll.x, z - SITE.knoll.z) < 6.5 || Math.abs(z - SITE.bridge.z) < 4 && x > -9 || inStage(x, z, 1)) continue;
      const k = R(); under.push({ kind: k < 0.8 ? 'stump' : 'log', v: 0, x, z, rot: R() * TAU, s: k < 0.8 ? 0.9 + R() * 0.7 : 1.0 + R() * 0.5 }); }
    // the last of the dead wood at the water: a ragged line of bare trees, some leaning
    for (let z = -100; z < 70; z += 3.5 + R() * 4) { const x = riverX(z) - riverW(z) - 1.2 - R() * 3.5; if (Math.abs(z - SITE.bridge.z) < 6 || roadD(x, z) < 3 || Math.hypot(x - SITE.knoll.x, z - SITE.knoll.z) < 7 || R() < 0.35) continue;
      trees.push({ kind: 'bare', v: (R() * 2) | 0, x, z, rot: R() * TAU, s: 1.1 + R() * 0.5, lean: (R() - 0.5) * 0.35 }); } };

  // a few thorn and birch trees grown up out of the gorse on the west bank's slopes, leaning out of the hill, in ones
  // and twos (seeded from the bank's own shape, so they stand where the ground is broken)
  for (let n = 0, tries = 0; n < 26 && tries < 4000; tries++) { const x = -26 + R() * 18, z = -60 + R() * 145, h = (a, b) => heightAt(a, b), sl = Math.hypot(h(x + 0.5, z) - h(x - 0.5, z), h(x, z + 0.5) - h(x, z - 0.5));
    if (sl < 0.35 || sl > 1.4 || (o.clear && o.clear(x, z, 1))) continue; n++;
    for (let k = 0; k < (R() < 0.4 ? 2 : 1); k++) trees.push({ kind: R() < 0.55 ? 'oak' : 'birch', v: (R() * 2) | 0, x: x + k * 1.1, z: z + k * 0.7, rot: R() * TAU, s: 0.55 + R() * 0.3, lean: 0.12 + R() * 0.12 }); }
  // The Court's tall things (plan.js COURT_LANDMARKS, the Heart Grove) seen from the home view over the crowns: a
  // crown that would rise above the line from the home view's eye to the upper half of one of them is grown smaller
  // (a younger tree; an elder or a tree that would be a sapling is left out), in a lane as wide as the thing is, so
  // the wood stays closed and only lower in front of them. After every tree is placed: nothing else moves.
  { const E = STOPS.concord.home.p, TH = { oak: 2.9, broadleaf: 3.1, spruce: 3.7, pine: 3.8, willow: 2.6, bare: 2.9, crimson: 3.0, birch: 3.4 };
    const LM = [{ x: G.x, z: G.z, h: 4.9 * GROVE_SIZE, w: 1.85 * GROVE_SIZE }, ...COURT_LANDMARKS.map((q) => ({ x: q.x, z: q.z, h: (q.kind === 'eyrie' ? 4.1 : 3.3) * q.size, w: (q.kind === 'eyrie' ? 1.4 : 0.85) * q.size }))];
    for (let i = trees.length - 1; i >= 0; i--) { const t = trees[i];
      for (const q of LM) { const dx = q.x - E[0], dz = q.z - E[2], k = ((t.x - E[0]) * dx + (t.z - E[2]) * dz) / (dx * dx + dz * dz); if (k <= 0 || k >= 1) continue;
        const cr = t.elder ? 5 * t.s : 0.8 + 1.2 * t.s, w = Math.hypot(t.x - E[0] - dx * k, t.z - E[2] - dz * k); if (w > cr + 0.5 + q.w * k) continue;
        const g = heightAt(t.x, t.z), room = E[1] + (heightAt(q.x, q.z) + q.h * 0.5 - E[1]) * k - g, full = (t.elder ? 21 : TH[t.kind] || 3.2) * t.s;
        if (full <= room) continue;
        const s2 = t.s * room / full; if (t.elder || s2 < 0.75) { trees.splice(i, 1); break; } t.s = s2; } } }
  // sets: one per family, kind and variant, each with its levels of detail
  const sets = new Map();
  const addTo = (fam, t) => { const key = fam + '|' + t.kind + '|' + t.v; let s = sets.get(key); if (!s) sets.set(key, s = { fam, kind: t.kind, v: t.v, items: [] }); s.items.push(t); };
  for (const t of trees) addTo('trees', t);
  for (const u of under) addTo('undergrowth', u);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e3 = new THREE.Euler(), P = new THREE.Vector3(), Sv = new THREE.Vector3();
  const timing = {};
  // Every shape the wood needs is made ready in view3d/env's workers (geometry, painted textures and impostors, the
  // textures kept in this browser between visits), not one by one on the page. The plan above is all the rest of the
  // vale needs (where the trees stand, glades cleared), so the town is built while the workers work; dress() then puts
  // the wood up a set at a time, a frame between sets and between texture uploads, so the page is never held for long.
  const items = []; for (const s of sets.values()) for (const lod of (s.fam === 'trees' ? [0, 1, 2] : [0, 1])) items.push({ family: s.fam, o: { kind: s.kind, variant: s.v, lod, theme: 'temperate', seed: 1 } });
  const t0p = performance.now();
  // (eight workers where the machine has the cores: the far trees' impostors are baked on a first visit, and they are
  // most of the wait)
  const prepared = prepare('temperate', { items, maxTex: ctx.q === 'high' ? 1024 : 512, workers: Math.max(2, Math.min(8, (navigator.hardwareConcurrency || 4) - 2)) })
    .then((st) => { console.log('boot forest prepared ' + JSON.stringify({ ms: Math.round(performance.now() - t0p), split: Object.fromEntries(Object.entries(st.ms).map(([k, v]) => [k, Math.round(v)])), painted: st.painted, cache: st.fromCache, files: st.fromFiles, baked: st.baked, bakedKeys: st.bakedKeys })); })
    .catch((e) => { console.warn('forest: prepare failed, building on the page', e); });
  // (a yield to the page's other work and its painting, not a whole frame: a frame each would stretch the dressing over
  // hundreds of frames)
  const frameGap = () => new Promise((r) => setTimeout(r, 0));
  const uploaded = new Set();
  async function dress() {
    await prepared;
    let ta = performance.now();
    const slice = async () => { if (performance.now() - ta > 40) { await frameGap(); ta = performance.now(); } };
    // (far off, a tree kind's second variant is drawn with its first's impostor: at that distance the two are alike, and
    // each impostor is a draw call of its own. s.far: the set whose far trees this one's impostor also draws)
    for (const s of sets.values()) if (s.fam === 'trees' && s.v === 0) { const o = sets.get('trees|' + s.kind + '|1'); if (o) { s.far = o; o.farTo = s; } }
    for (const s of sets.values()) {
      // (a second variant has no impostor of its own: its far trees are drawn with its first's, s.farTo)
      const levels = s.fam === 'trees' ? (s.farTo ? [0, 1] : [0, 1, 2]) : [0, 1];
      s.levels = [];
      for (const lod of levels) {
        await slice();
        const t0 = performance.now();
        const parts = envBuild(s.fam, { kind: s.kind, variant: s.v, theme: 'temperate', lod, seed: 1 });
        timing[s.kind + s.v + ':' + lod] = Math.round(performance.now() - t0);
        // the impostor's pictures want mipmaps: without them the far wood shimmers into noise
        if (lod === 2) for (const p of parts) for (const t of [p.material.map, p.material.userData && p.material.userData.nrm]) if (t && t.isTexture && !t.generateMipmaps) { t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; }
        if (lod === 2) for (const p of parts) nearestView(p.material);
        // each texture sent to the graphics card on its own, a slice of time each (unless the card is held for the worker
        // that compiles the kit's programs, stage.hold: main.js warmUp sends them all once it has done)
        for (const p of parts) for (const t of Object.values(p.material).concat(Object.values(p.material.userData || {}))) if (t && t.isTexture && !uploaded.has(t) && !stage.hold) { uploaded.add(t); await slice(); stage.renderer.initTexture(t); }
        s.levels.push(parts.map((p, pi) => {
          const im = new THREE.InstancedMesh(p.geometry, p.material, s.items.length + (lod === 2 && s.far ? s.far.items.length : 0)); im.name = s.kind + s.v + ':' + lod + ':' + pi;
          im.castShadow = false; im.receiveShadow = true; if (p.depthMaterial) im.customDepthMaterial = p.depthMaterial;
          im.frustumCulled = false; im.userData.noAO = !!p.cutout; im.userData.cast = p.castShadow; im.count = 0; group.add(im);
          if (ctx.patch) ctx.patch(im);
          darken(im.material, s.kind);
          if (lod < 2) fadeMesh(im);   // (n-menu-c hook, fade.js)
          return im;
        }));
      }
      // a shadow-casting copy of the middle level, for the trees near the camera's target
      if (s.fam === 'trees') s.cast = s.levels[1].map((im) => { const c = new THREE.InstancedMesh(im.geometry, im.material, s.items.length); c.castShadow = im.userData.cast; c.receiveShadow = true; c.customDepthMaterial = im.customDepthMaterial; c.frustumCulled = false; fadeMesh(c); c.userData.noAO = im.userData.noAO; c.count = 0; group.add(c); return c; });
      s.mats = s.items.map((t) => m4.compose(P.set(t.x, heightAt(t.x, t.z) - 0.12 * t.s, t.z), q.setFromEuler(e3.set(t.lean, t.rot, t.lean * 0.6)), Sv.set(t.s, t.s * (0.92 + (t.s % 0.16)), t.s)).clone());
      s.tri = s.levels.map((ims) => ims.reduce((a, im) => a + (im.geometry.index ? im.geometry.index.count : im.geometry.attributes.position.count) / 3, 0));
      s.ready = true;
    }
    lastKey = '';
    console.log('boot forest dressed ' + Math.round(performance.now() - t0p) + ' ms');
  }
  stage.scene.add(group);
  // levels of detail by distance (tiles; the trees here are drawn up to three times their map size)
  const LD = { trees: [14, 44], undergrowth: [9, 22] }, SHADOW_R = o.shadowR || 20;
  // (ferns, flowers, toadstools and reeds cast no shadow: under the canopy their shadow is lost in the dapple, and each
  // kind's shadow was a draw call of its own)
  const SOFT = new Set(['fern', 'flowers', 'mushrooms', 'reeds']);
  let lastKey = '', st = { tris: 0, calls: 0 };
  const FADER = makeFader();   // (n-menu-c hook, fade.js)
  // (full trees cast shadows only where the camera looks: a set whose nearest full tree is far from the target, beside
  // the camera at the edge of the frame, would add a shadow draw per part for shadows nobody sees well)
  function update(camera, target, t) {
    ENV.uTime.value = t; ENV.uNight.value = stage.look ? stage.look.night : 0.6;
    const cp = camera.position, key = cp.x.toFixed(1) + ',' + cp.y.toFixed(1) + ',' + cp.z.toFixed(1) + ',' + (target ? target.x.toFixed(0) + target.z.toFixed(0) : '') + (cone ? 'c' + cone.c.x.toFixed(1) + cone.c.z.toFixed(1) : '');
    // (n-menu-c hook: and while anything is still fading, fade.js)
    if (key === lastKey && !FADER.busy) return; lastKey = key; FADER.begin(); const fnow = t;
    let tris = 0, calls = 0;
    // In a close-up (the Codex) nothing grows between the camera and what it looks at: trees and ferns on that line
    // are left out, so a unit at the forest's edge is seen and not the fern in front of the lens.
    const near = target && Math.hypot(cp.x - target.x, cp.z - target.z) < 16, ax = cp.x, az = cp.z, bx = target ? target.x : 0, bz = target ? target.z : 0;
    // (and while the Codex shows a kind, its whole line of sight: a cone in plan from the lens to the subject's
    // sphere and a little past it, keepClear; a tree's crown counted, since from a stage's camera crowns are in view)
    const inCone = (it) => { if (!cone) return false; const dx = cone.c.x - cone.p.x, dz = cone.c.z - cone.p.z, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L;
      const qx = it.x - cone.p.x, qz = it.z - cone.p.z, u = qx * ux + qz * uz, rr = it.fam === 'trees' ? (it.elder ? 6 : 1.4) * it.s : 0.6 * it.s;
      // (and a tree the lens stands in or under, whichever way it is from the line: rr is a crown's rough reach, and an
      // oak's spreads to more than twice its scale. The Behemoth turned a quarter had the lens in the crown of an oak
      // standing beside it, level with the camera and just off the cone, and its picture was a screen of leaves at
      // 2560 x 1440 (dev/codexstage.js --orbit, vis 0.13))
      // (not one wholly behind the lens: beside and behind it a wider rule left out trees whose smoke or lanterns then
      // hung in the air in the picture, tools/orphans.js)
      if (it.fam === 'trees' && u > -0.5 * it.s && Math.hypot(qx, qz) < (it.elder ? 7 : 2.2) * it.s + 0.5 && cone.p.y > heightAt(it.x, it.z) - 1) return true;
      if (u < -rr || u > L + cone.r * 2 + rr) return false; if (Math.abs(qx * uz - qz * ux) < cone.r * Math.max(0.15, Math.min(1, u / L)) + 0.4 + rr) return true;
      // (and a tree in the near half of the way anywhere in the picture: beside the cone a bough at the edge of the view,
      // a third of the way from the lens, hung its leaves over the Moonwell's and the Ironclad's pictures when the view was
      // turned (tools/nearlens.js); seen that close a crown fills a corner, and the Codex's picture is the kind's alone)
      // (and the wood's floor in the near half of the way, in the picture: a clump of toadstools or a fern a pace or two
      // from the lens, at the foot of the picture, was a blown-white blur bigger than the Veilblade's head when the view
      // was raised over her at dusk)
      if (it.fam !== 'trees') { if (u > L * 0.5 || u < 0) return false; _pv.set(it.x, heightAt(it.x, it.z) + 0.4 * it.s, it.z).project(camera); const m = rr / Math.max(1, u) * 2; return _pv.z < 1 && Math.abs(_pv.x) < 1 + m && Math.abs(_pv.y) < 1 + m; }
      if (u > L * 0.55) return false;
      for (const k of [0.3, 0.7, 1.1]) { _pv.set(it.x, heightAt(it.x, it.z) + it.s * (it.elder ? 10 : 4.5) * k, it.z).project(camera);
        const m = rr / Math.max(1, u) * 2; if (_pv.z < 1 && Math.abs(_pv.x) < 1 + m && Math.abs(_pv.y) < 1 + m) return true; }
      return false; };
    const inWay = (it) => { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1.08, ((it.x - ax) * dx + (it.z - az) * dz) / L));
      return Math.hypot(ax + dx * u - it.x, az + dz * u - it.z) < (it.fam === 'trees' ? 0.5 + it.s * 0.2 : 0.7 + it.s * 0.25); };
    for (const s of sets.values()) s.n2 = 0;
    for (const s of sets.values()) {
      if (!s.ready) continue;
      const L = LD[s.fam], cnt = [0, 0, 0], cc = { n: 0 }; let t0 = 1e9;   // t0: the nearest full tree of the set to what the camera looks at
      s.items.forEach((it, i) => {
        const d = Math.hypot(cp.x - it.x, cp.y - heightAt(it.x, it.z), cp.z - it.z) / Math.max(1, it.s * 0.8) / (it.elder ? 5 : 1);   // (an elder is six times a tree's size)
        let l = d < L[0] ? 0 : d < L[1] ? 1 : 2;
        if (l === 2 && s.fam !== 'trees') return;              // (ground cover is not drawn far off)
        // (n-menu-c hook: what the line of sight leaves out fades over a quarter of a second, fade.js; a far tree is whole,
        // and so is what hangs on it, fade.js shownOf)
        if (it.gone) return; it.fam = s.fam; const f = l === 2 ? (it._fv = 1) : FADER.step(it, (near && inWay(it)) || inCone(it), fnow); if (f < FADE_MIN) return;
        if (l === 1 && s.cast && target && Math.hypot(it.x - target.x, it.z - target.z) < SHADOW_R) { for (const im of s.cast) fadePut(im, cc.n, s.mats[i], f); cc.n++; return; }
        if (l === 0 && target) t0 = Math.min(t0, Math.hypot(it.x - target.x, it.z - target.z));
        if (l === 2) { const tg = s.farTo || s; if (!tg.ready) return; for (const im of tg.levels[2]) im.setMatrixAt(tg.n2, s.mats[i]); tg.n2++; return; }
        for (const im of s.levels[l]) fadePut(im, cnt[l], s.mats[i], f);
        cnt[l]++;
      });
      s.levels.forEach((ims, l) => l < 2 && ims.forEach((im) => { im.count = cnt[l]; im.visible = cnt[l] > 0; im.castShadow = l === 0 && im.userData.cast && t0 < 14 && !SOFT.has(s.kind); im.instanceMatrix.needsUpdate = true; if (cnt[l]) { tris += s.tri[l] / ims.length * cnt[l]; calls++; } }));
      if (s.cast) for (const im of s.cast) { im.count = cc.n; im.visible = cc.n > 0; im.instanceMatrix.needsUpdate = true; if (cc.n) { tris += s.tri[1] / s.cast.length * cc.n; calls++; } }
    }
    for (const s of sets.values()) if (s.ready && s.levels[2]) { const n = s.n2; for (const im of s.levels[2]) { im.count = n; im.visible = n > 0; im.castShadow = false; im.instanceMatrix.needsUpdate = true; if (n) { tris += s.tri[2] / s.levels[2].length * n; calls++; } } }
    st = { tris: Math.round(tris), calls }; FADER.end();
  }
  // the land's old list form ([kind, x, z, scale, yaw]) for what grows at the trees' feet (court.js)
  const place = trees.map((t) => [0, t.x, t.z, t.s / 1.6, t.rot]);
  window.FOREST = { timing };
  // clear a glade: trees and ground cover within r of (x, z) are no longer drawn (a building's home, muster.js)
  let cone = null;
  // the Codex's line of sight ({ p, c, r }: lens, subject, its radius; null: none): muster.js
  function keepClear(c) { if ((c && cone && c.c.distanceTo(cone.c) < 0.05 && c.p.distanceTo(cone.p) < 0.05) || (!c && !cone)) return; cone = c; lastKey = ''; }
  function clearAround(x, z, r) { for (const s of sets.values()) for (const it of s.items) if (Math.hypot(it.x - x, it.z - z) < r) it.gone = true; lastKey = ''; }
  return { group, update, clearAround, keepClear, timing, trees, under, place, count: trees.length, dress, prepared, stats: () => Object.assign({ trees: trees.length, under: under.length, sets: sets.size }, st) };
}
// The Court's wood at dusk is darker and bluer than the props' daylight palette: leaves and bark are dimmed once per
// material (they are shared by every tree of a species), the fey crimson most of all so it smoulders, not shouts.
// The impostor mixes its two nearest baked views by a per-pixel dither. These trees are drawn two or three times
// their map size, so the two views' outlines differ enough that the mix reads as noise: show the nearer view whole.
function nearestView(m) {
  if (m.userData.nv) return; m.userData.nv = true;
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = function (sh, r) { prev.call(this, sh, r); sh.fragmentShader = sh.fragmentShader.replace('float fi = dz < vImpF.z ? vImpF.y : vImpF.x;', 'float fi = vImpF.z > 0.5 ? vImpF.y : vImpF.x;'); };
  m.customProgramCacheKey = () => key + '|nv';
}
const done = new Set();
function darken(m, kind) {
  if (!m || done.has(m)) return; done.add(m);
  const leaf = m.alphaTest > 0 || m.transparent, k = kind === 'crimson' ? [0.22, 0.09, 0.15] : leaf ? [0.36, 0.44, 0.42] : [0.5, 0.48, 0.5];
  m.color.setRGB(m.color.r * k[0], m.color.g * k[1], m.color.b * k[2]);
}
function mk(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
