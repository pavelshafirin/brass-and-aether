// Trees: every species the maps grow (render.js CROWN numbers them 0..12; birch is new), each grown from a seed as a
// real branching structure: a trunk with root flare, scaffold boughs, branches and twigs as tubes, and leaf, needle or
// frond cards from the species' painted atlas where the twigs end. Three levels of detail per variant:
//   LOD 0 (close zoom, up to 6,000 triangles): the whole structure, small sprig cards, roots, moss and ivy
//   LOD 1 (the game camera, up to 700): trunk and boughs only, the crown as a shell of leaf-clump cards
//   LOD 2 (far zoom and the shadow, up to 150): an impostor baked from LOD 0 (three upright views and the top)
// Heights are kept modest (2-3.8 tiles) and trunks slim, crowns starting well above a unit's head, so a wood reads as
// tall without burying what walks beside it.
import { K, THREE, TAU, ENV, Parts, envMat, tube, card, geo, place, clamp, lerp, smooth, rng, lin, mixc, theme, snowUniform, bakeImpostor, countTris } from './common.js';
import { bark, leafAtlas, frondAtlas, twigAtlas, CELLS } from './tex.js';
const V = THREE.Vector3;

// The species. form: how it grows (deciduous / conifer / pine / palm / snag); leaf: its atlas; bark: its bark texture.
// H: height range; r0: trunk radius at the foot; fork: where the trunk divides (share of H); leader: the trunk goes on
// up through the crown; boughs: scaffold count; elev: their angle from upright (radians); depth: levels of branching;
// lenK: each level's length against its parent's; wander: how crooked; up: pull up (+) or down (-) per level; crown:
// [half width, half height] the leaves are held within; leafFrom: the first branching level that carries leaves.
export const SPECIES = {
  broadleaf: { name: 'Lime (lush broadleaf)', form: 'deciduous', leaf: 'broadleaf', bark: 'oak', H: [2.6, 3.1], r0: 0.12, fork: 0.34, leader: true, boughs: [5, 6], elev: [0.55, 0.85], depth: 3, lenK: 0.66, wander: 0.35, up: [0.12, 0.08, 0.02], crown: [1.05, 1.0], leafFrom: 2, themes: ['temperate', 'autumn'] },
  oak: { name: 'Oak', form: 'deciduous', leaf: 'oak', bark: 'oak', H: [2.4, 2.9], r0: 0.16, fork: 0.38, leader: false, boughs: [4, 5], elev: [0.7, 1.0], depth: 3, lenK: 0.68, wander: 0.5, up: [0.08, 0.06, 0.02], crown: [1.15, 0.85], leafFrom: 2, themes: ['temperate', 'autumn'] },
  autumn_oak: { name: 'Oak in autumn', form: 'deciduous', leaf: 'autumn', bark: 'oak', H: [2.4, 2.9], r0: 0.16, fork: 0.38, leader: false, boughs: [4, 5], elev: [0.7, 1.0], depth: 3, lenK: 0.68, wander: 0.5, up: [0.08, 0.06, 0.02], crown: [1.12, 0.82], leafFrom: 2, thin: 0.2, themes: ['autumn', 'temperate'] },
  birch: { name: 'Birch', form: 'deciduous', leaf: 'birch', bark: 'birch', H: [2.9, 3.4], r0: 0.075, fork: 0.42, leader: true, boughs: [5, 6], elev: [0.45, 0.7], depth: 3, lenK: 0.62, wander: 0.3, up: [0.1, -0.06, -0.14], crown: [0.7, 1.05], leafFrom: 1, stems: [1, 2], themes: ['temperate', 'autumn', 'snow'] },
  willow: { name: 'Willow', form: 'deciduous', leaf: 'willow', bark: 'willow', H: [2.2, 2.6], r0: 0.17, fork: 0.32, leader: false, boughs: [5, 6], elev: [0.5, 0.8], depth: 3, lenK: 0.66, wander: 0.4, up: [0.14, 0.04, -0.1], crown: [1.25, 0.8], leafFrom: 1, hang: true, themes: ['temperate'] },
  blossom: { name: 'Cherry in blossom', form: 'deciduous', leaf: 'blossom', bark: 'smooth', H: [1.9, 2.3], r0: 0.11, fork: 0.28, leader: false, boughs: [3, 4], elev: [0.85, 1.1], depth: 3, lenK: 0.66, wander: 0.4, up: [0.08, 0.06, 0.02], crown: [1.1, 0.7], leafFrom: 2, themes: ['temperate'] },
  crimson: { name: 'Crimson ashwood', form: 'deciduous', leaf: 'crimson', bark: 'ash', H: [2.5, 3.0], r0: 0.11, fork: 0.38, leader: true, boughs: [4, 6], elev: [0.5, 0.8], depth: 3, lenK: 0.64, wander: 0.45, up: [0.12, 0.05, 0.0], crown: [0.95, 0.95], leafFrom: 2, thin: 0.25, themes: ['autumn', 'volcanic'] },
  thorn: { name: 'Thorn scrub (umbrella thorn)', form: 'deciduous', leaf: 'thorn', bark: 'thorn', H: [1.6, 2.0], r0: 0.07, fork: 0.2, leader: false, boughs: [2, 3], elev: [0.3, 0.55], depth: 3, lenK: 0.7, wander: 0.35, up: [0.12, 0.02, -0.02], crown: [1.15, 0.28], leafFrom: 2, flatTop: true, stems: [2, 3], kids: 2, themes: ['desert'] },
  bare: { name: 'Bare winter tree', form: 'deciduous', leaf: null, bark: 'willow', H: [2.4, 2.9], r0: 0.12, fork: 0.33, leader: true, boughs: [5, 6], elev: [0.55, 0.85], depth: 4, lenK: 0.64, wander: 0.45, up: [0.1, 0.08, 0.04, 0.02], crown: [1.0, 0.95], twigs: 'bare', themes: ['snow', 'autumn', 'desert'] },
  snag: { name: 'Charred dead tree', form: 'snag', bark: 'char', H: [1.7, 2.5], r0: 0.13, themes: ['volcanic'] },
  spruce: { name: 'Spruce', form: 'conifer', leaf: 'spruce', bark: 'spruce', H: [3.1, 3.7], r0: 0.11, R: [0.78, 0.92], droop: 0.35, themes: ['temperate', 'autumn', 'snow'] },
  snow_spruce: { name: 'Snow-laden spruce', form: 'conifer', leaf: 'spruce', bark: 'spruce', H: [3.0, 3.6], r0: 0.11, R: [0.8, 0.95], droop: 0.55, snowy: true, themes: ['snow'] },
  pine: { name: 'Scots pine', form: 'pine', leaf: 'pine', bark: 'pine', H: [3.2, 3.8], r0: 0.1, themes: ['temperate', 'autumn'] },
  palm: { name: 'Date palm', form: 'palm', bark: 'palm', H: [2.6, 3.3], r0: 0.1, themes: ['desert'] },
  // The elders: the Court's old forest, rare landmarks (and the menu's wood). Many times a house wide at the foot and
  // five or six times a common tree's height, grown from the same branching as the others, with a fluted trunk
  // (giant below), buttresses, moss hanging in veils and creepers. rare: left out of a theme's ordinary set.
  elder_buttress: { name: 'Buttressed elder', form: 'giant', leaf: 'oak', bark: 'oak', H: [18, 21], r0: 1.8, fork: 0.55, leader: false, boughs: [6, 7], elev: [0.95, 1.25], depth: 3, lenK: 0.62, wander: 0.35, up: [0.05, 0.02, -0.02], crown: [9, 4.5], leafFrom: 2, fins: [7, 9], veils: 1, creepers: 4, tint: [0.78, 0.9, 0.8], themes: ['temperate', 'autumn'], rare: true, variants: 2 },
  elder_split: { name: 'Split elder', form: 'giant', leaf: 'broadleaf', bark: 'willow', H: [16, 19], r0: 1.5, fork: 0.5, leader: false, stems: [2, 3], spread: 0.32, boughs: [4, 5], elev: [0.8, 1.15], depth: 3, lenK: 0.62, wander: 0.4, up: [0.06, 0.02, -0.03], crown: [7, 4], leafFrom: 2, fused: 3.6, fins: [5, 6], veils: 0.7, creepers: 6, tint: [0.62, 0.8, 0.78], themes: ['temperate', 'autumn'], rare: true, variants: 2 },
  elder_leaning: { name: 'Leaning weeping elder', form: 'giant', leaf: 'willow', bark: 'oak', H: [14, 17], r0: 1.35, fork: 0.6, leader: false, boughs: [6, 7], elev: [0.7, 1.05], depth: 3, lenK: 0.64, wander: 0.4, up: [0.12, 0.02, -0.12], crown: [8, 3.8], leafFrom: 1, hang: true, shear: [0.55, -0.25], upheave: 5, veils: 0.6, creepers: 3, tint: [0.7, 0.85, 0.72], themes: ['temperate', 'autumn'], rare: true, variants: 2 },
  elder_ghost: { name: 'Dead white giant', form: 'giant', leaf: null, bark: 'bone', H: [16, 19], r0: 1.5, fork: 0.5, leader: false, boughs: [5, 7], elev: [0.9, 1.35], depth: 4, lenK: 0.62, wander: 0.75, up: [0.04, -0.02, -0.04, 0.0], crown: [8, 4.5], twigs: 'bare', fins: [5, 7], twist: 1.4, broken: 0.35, veils: 0.8, creepers: 0, themes: ['temperate', 'autumn', 'snow', 'volcanic'], rare: true, variants: 2 },
};
// the 2D species numbers (render.js CROWN and THEMES.trees) to kinds here
export const SPECIES_BY_NUMBER = ['broadleaf', 'willow', 'oak', 'autumn_oak', 'pine', 'spruce', 'snow_spruce', 'bare', 'snag', 'crimson', 'blossom', 'palm', 'thorn'];
export const VARIANTS = 4;
export const meta = { family: 'trees', kinds: Object.fromEntries(Object.entries(SPECIES).map(([k, s]) => [k, { name: s.name, variants: s.variants || VARIANTS, themes: s.themes, radius: s.form === 'giant' ? s.r0 * 1.6 : 0.25, height: s.H[1], rare: !!s.rare }])) };

// ---- materials (one per species and theme; snow comes in on upward faces in the snow theme)
function barkMat(kind, th, sp) {
  const b = bark(kind), snow = theme(th).snow > 0;
  return envMat(`bark:${kind}:${th}`, { map: b.map, roughness: kind === 'smooth' ? 0.7 : 0.95 }, { bump: b.bump, bumpK: 2.2, wind: true, snow, snowU: snowUniform(th), snowLo: 0.55 });
}
function leafMat(atlas, key, th, o = {}) {
  const snow = theme(th).snow > 0;
  return envMat(`leaf:${key}:${th}`, { map: atlas, alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: o.rough || 0.78, color: o.color || 0xffffff },
    { wind: true, noflip: true, snow, snowU: snowUniform(th), snowLo: o.snowLo === undefined ? 0.5 : o.snowLo });
}

// ---- growing. A branch is { pts, rad, depth }; leaf spots are { p, d (twig direction), tip }.
function perp(d) { const a = Math.abs(d.y) < 0.9 ? new V(0, 1, 0) : new V(1, 0, 0); return new V().crossVectors(d, a).normalize(); }
function growDeciduous(S, R, H) {
  const br = [], spots = [], lean = new V((R() - 0.5) * 0.25, 0, (R() - 0.5) * 0.25);
  const nStems = S.stems ? S.stems[0] + Math.floor(R() * (S.stems[1] - S.stems[0] + 1)) : 1;
  const branch = (p0, dir, len, rad, depth, parentUp) => {
    const n = depth === 0 ? 5 : depth < 2 ? 4 : 3, pts = [p0.clone()], rr = [rad], d = dir.clone().normalize();
    let p = p0.clone();
    for (let i = 1; i <= n; i++) {
      d.x += (R() - 0.5) * S.wander; d.z += (R() - 0.5) * S.wander; d.y += (R() - 0.5) * S.wander * 0.6 + (S.up[depth] !== undefined ? S.up[depth] : S.up[S.up.length - 1]);
      if (S.hang && depth >= 1 && i > n / 2) d.y -= 0.18;
      d.normalize();
      p = p.clone().addScaledVector(d, len / n);
      // keep the crown inside its envelope: a branch that would leave it turns back along the surface
      const cx = p.x / S.crown[0], cy = (p.y - H * (1 - S.crown[1] / H * 0.95) ) / S.crown[1], cz = p.z / S.crown[0];
      if (depth > 0 && cx * cx + cz * cz + (S.flatTop ? Math.max(0, cy) * Math.max(0, cy) * 9 : cy * cy) > 1) { d.y -= 0.25; d.x -= p.x * 0.3; d.z -= p.z * 0.3; d.normalize(); }
      if (S.flatTop && p.y > H) p.y = H - R() * 0.06;
      pts.push(p); rr.push(rad * lerp(1, 0.55, i / n));
    }
    br.push({ pts, rad: rr, depth });
    const last = S.depth - 1;
    if (S.leaf && depth >= (S.leafFrom || 1) - (S.hang ? 0 : 0)) for (let i = 1; i <= n; i++) spots.push({ p: pts[i].clone(), d: new V().subVectors(pts[i], pts[i - 1]).normalize(), tip: i === n, depth });
    if (depth >= last) { if (S.twigs) spots.push({ p: pts[n].clone(), d: d.clone(), tip: true, depth, twig: true }); return; }
    const kids = S.kids || (depth === 0 ? 3 : 2 + (R() < 0.4 ? 1 : 0)), a0 = R() * TAU, side = perp(d), side2 = new V().crossVectors(d, side);
    for (let k = 0; k < kids; k++) {
      const az = a0 + k / kids * TAU + (R() - 0.5) * 0.7, sp = 0.45 + R() * 0.45;
      const nd = d.clone().multiplyScalar(Math.cos(sp)).addScaledVector(side, Math.sin(sp) * Math.cos(az)).addScaledVector(side2, Math.sin(sp) * Math.sin(az));
      const at = k === 0 ? n : Math.max(1, n - 1 - (k % 2));
      branch(pts[at], nd, len * (S.lenK + (R() - 0.5) * 0.12), rr[at] * (k === 0 ? 0.72 : 0.6), depth + 1);
    }
  };
  for (let s = 0; s < nStems; s++) {
    // the trunk (or one of several stems from the foot): a gentle bend and lean, flared at the foot
    const sa = s / nStems * TAU + R(), sl = nStems > 1 ? (S.spread || 0.12) + R() * 0.1 : 0, r0 = S.r0 * (nStems > 1 ? 0.75 : 1) * (0.9 + R() * 0.2);
    const top = S.leader ? H * 0.92 : H * S.fork * (1.1 + R() * 0.2), pts = [], rr = [];
    const dirS = new V(Math.cos(sa) * sl, 1, Math.sin(sa) * sl).normalize();
    for (let i = 0; i <= 8; i++) {
      const k = i / 8, y = top * k;
      pts.push(new V(dirS.x * y + lean.x * k * k * top + Math.sin(k * 3 + s * 2) * 0.03, y, dirS.z * y + lean.z * k * k * top + Math.cos(k * 2.3 + s) * 0.03));
      rr.push(r0 * (k < 0.08 ? lerp(1.45, 1.12, k / 0.08) : lerp(1.12, S.leader ? 0.22 : 0.78, (k - 0.08) / 0.92)));
    }
    br.push({ pts, rad: rr, depth: -1, trunk: true });
    if (S.leaf && S.leader && S.leafFrom <= 1) for (let i = 6; i <= 8; i++) spots.push({ p: pts[i].clone(), d: new V(0, 1, 0), tip: i === 8, depth: 1 });
    const nb = S.boughs[0] + Math.floor(R() * (S.boughs[1] - S.boughs[0] + 1)), a0 = R() * TAU, from = S.leader ? S.fork : 0.85;
    for (let i = 0; i < nb; i++) {
      const k = S.leader ? lerp(from, 0.88, i / nb) : lerp(0.75, 1, R()), j = Math.min(8, Math.round(k * 8)), a = a0 + i * 2.39996 + (R() - 0.5) * 0.4;
      const e = lerp(S.elev[0], S.elev[1], R()) + (S.leader ? (k - from) * -0.3 : 0), len = (S.leader ? (1 - (k - from) * 0.8) : 1) * (S.crown[0] * 0.75 + S.crown[1] * 0.35) * (0.8 + R() * 0.35) / (nStems > 1 ? 1.3 : 1);
      branch(pts[j], new V(Math.cos(a) * Math.sin(e), Math.cos(e), Math.sin(a) * Math.sin(e)), len, rr[j] * 0.62, 0);
    }
    if (!S.leader) branch(pts[8], new V(lean.x, 1, lean.z), S.crown[1] * 0.9, rr[8] * 0.7, 0);
  }
  return { br, spots };
}

// leaf spots to cards. LOD 0: small sprig cards round every spot; LOD 1: the spots gathered into clumps on a grid,
// one big clump card each, facing out of the crown so the crown reads full from any side.
function crownOf(spots) {
  const bb = new THREE.Box3(); for (const s of spots) bb.expandByPoint(s.p);
  const c = bb.getCenter(new V()), sz = bb.getSize(new V());
  return { c, r: new V(Math.max(0.3, sz.x / 2), Math.max(0.3, sz.y / 2), Math.max(0.3, sz.z / 2)), min: bb.min.y, max: bb.max.y };
}
// the shading normal of a leaf at p: out of the crown's ellipsoid, tipped toward the sky
function crownNormal(cr, p, upK = 0.35) {
  const n = new V((p.x - cr.c.x) / cr.r.x, (p.y - cr.c.y) / cr.r.y + upK, (p.z - cr.c.z) / cr.r.z);
  return n.lengthSq() < 1e-6 ? new V(0, 1, 0) : n.normalize();
}
// how deep in the crown a point is (0 centre .. 1 surface), for occlusion
function crownDepth(cr, p) { return clamp(Math.hypot((p.x - cr.c.x) / cr.r.x, (p.y - cr.c.y) / cr.r.y, (p.z - cr.c.z) / cr.r.z)); }
function leafCards(parts, mat, spots, cr, R, o) {
  const tintA = o.tint || [1, 1, 1], tintB = o.tint2 || tintA;
  for (const s of spots) {
    const n = crownNormal(cr, s.p, o.upK), up = s.d.clone().lerp(n, o.outK || 0.35).normalize();
    if (o.hang) up.set((R() - 0.5) * 0.15, -1, (R() - 0.5) * 0.15).normalize();
    let ax = new V().crossVectors(up, new V(R() - 0.5, R() - 0.5, R() - 0.5)).normalize();
    if (o.faceOut) {
      // a clump card faces out of the crown and up toward the sky (and the game camera), turned a little at random
      const fn = n.clone().add(new V((R() - 0.5) * 0.5, 0.8 + R() * 0.3, (R() - 0.5) * 0.5)).normalize();
      ax = new V().crossVectors(new V(0, 1, 0), fn); if (ax.lengthSq() < 1e-4) ax.set(1, 0, 0); ax.normalize().applyAxisAngle(fn, (R() - 0.5) * 1.2);
      up.crossVectors(fn, ax).normalize();
    }
    const sz = o.size * (0.8 + R() * 0.4), w = sz * (o.aspect || 1) * 0.5, h = sz * 0.5;
    const c = s.p.clone().addScaledVector(up, h * (o.hang ? 1 : 0.85));
    const cell = CELLS[o.cells[(R() * o.cells.length) | 0]];
    const g = card(c, ax.multiplyScalar(w), up.clone().multiplyScalar(h), o.hang ? [cell[0], cell[3], cell[2], cell[1]] : cell, n, o.bend || 0);
    const dep = crownDepth(cr, c), yk = clamp((c.y - cr.min) / Math.max(0.1, cr.max - cr.min));
    const ao = lerp(0.42, 1.0, smooth(dep)) * lerp(0.82, 1.06, yk) * (0.9 + R() * 0.2), t = mixc(tintA, tintB, R());
    parts.add(mat, g, { color: [t[0] * ao, t[1] * ao, t[2] * ao], wind: (p) => [o.sway * Math.pow(clamp(p.y / o.H), 2), 1] });
  }
}
// gather spots into grid cells of size q (for LOD 1 clumps), keeping the outermost spot of each cell
function cluster(spots, q, cr) {
  const m = new Map();
  for (const s of spots) {
    const k = `${Math.floor(s.p.x / q)},${Math.floor(s.p.y / q)},${Math.floor(s.p.z / q)}`, cur = m.get(k);
    if (!cur || crownDepth(cr, s.p) > crownDepth(cr, cur.p)) m.set(k, s);
  }
  return [...m.values()];
}

// bark tubes: segments by thickness and LOD; levels finer than `maxDepth` are left out
function barkTubes(parts, mat, br, S, lod, H, o = {}) {
  const maxDepth = lod === 0 ? 9 : o.lod1Depth === undefined ? 0 : o.lod1Depth, r0 = S.r0;
  for (const b of br) {
    if (b.depth > maxDepth) continue;
    const t = b.rad[0] / r0, seg = lod === 0 ? (b.trunk ? 12 : t > 0.35 ? 7 : t > 0.15 ? 5 : 3) : (b.trunk ? 7 : t > 0.35 ? 5 : 3);
    let pts = b.pts, rad = b.rad;
    if (lod > 0 && pts.length > 4) { const keep = b.trunk ? [0, 1, 3, 5, 8] : [0, Math.floor(pts.length / 2), pts.length - 1]; pts = keep.map((i) => pts[Math.min(i, pts.length - 1)]); rad = keep.map((i) => b.rad[Math.min(i, b.rad.length - 1)]); }
    const g = tube(pts.map((p) => p.toArray()), rad, { seg, uRep: b.trunk ? 2 : 1, cap: lod === 0 && b.depth >= 0 && b.rad[b.rad.length - 1] > 0.02 });
    parts.add(mat, g, { color: o.color || ((p) => barkShade(p, H, o)), wind: (p) => [S.sway * Math.pow(clamp(p.y / H), 2.2), 0] });
  }
}
// bark colour: darker at the foot, moss on the north and the foot when mossy, warmer up a pine
function barkShade(p, H, o) {
  const y = p.y / H, ao = lerp(0.7, 1.0, smooth(y * 6)) * (o.crownShade ? lerp(1, 0.75, smooth((y - 0.45) * 3)) : 1);
  let c = [ao, ao, ao];
  if (o.moss) { const m = smooth((0.35 - y) * 5) * 0.8 * smooth((-p.z + 0.02) * 30 + 0.3); c = mixc(c, [0.34 * ao, 0.44 * ao, 0.18 * ao], m); }
  if (o.warmTop) { const w = smooth((y - 0.45) * 3); c = [c[0] * lerp(0.62, 1.1, w), c[1] * lerp(0.6, 0.95, w), c[2] * lerp(0.6, 0.8, w)]; }
  return c;
}
// roots: a few running out from the foot and diving into the ground
function roots(parts, mat, S, R, H, n = 5) {
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + R() * 0.8, c = Math.cos(a), s = Math.sin(a), L = S.r0 * (2.4 + R() * 2.2), r = S.r0;
    const pts = [[c * r * 0.4, r * 2.2, s * r * 0.4], [c * r * 1.2, r * 0.7, s * r * 1.2], [c * L * 0.7, 0.03, s * L * 0.7], [c * L, -0.05, s * L]];
    parts.add(mat, tube(pts, [r * 0.5, r * 0.42, r * 0.2, r * 0.06], { seg: 6 }), { color: (p) => barkShade(p, H, { moss: true }) });
  }
}

// ---- conifers: a straight leader with whorls of boughs, each bough a stem under a few flat needle cards that droop
// toward the tip. LOD 1 keeps fewer whorls and bigger cards.
function buildConifer(S, R, H, lod, th) {
  const parts = new Parts(), bm = barkMat(S.bark, th), lm = leafMat(leafAtlas('spruce'), 'spruce' + (S.snowy ? 'S' : ''), th, { snowLo: S.snowy ? 0.6 : 0.85, rough: 0.85 });
  const r0 = S.r0 * (0.9 + R() * 0.2), Rm = lerp(S.R[0], S.R[1], R()), y0 = 0.32 + R() * 0.08, lean = [(R() - 0.5) * 0.06, (R() - 0.5) * 0.06];
  const tpts = [], trad = [];
  for (let i = 0; i <= 8; i++) { const k = i / 8; tpts.push([lean[0] * k * H, H * k, lean[1] * k * H]); trad.push(r0 * (k < 0.06 ? lerp(1.5, 1.1, k / 0.06) : lerp(1.1, 0.08, k))); }
  parts.add(bm, tube(tpts, trad, { seg: lod ? 6 : 10, uRep: 2 }), { color: (p) => barkShade(p, H, { crownShade: true }), wind: (p) => [0.05 * Math.pow(p.y / H, 2), 0] });
  if (!lod) roots(parts, bm, S, R, H, 4);
  const cr = { c: new V(0, (y0 + H) / 2, 0), r: new V(Rm, (H - y0) / 2, Rm), min: y0, max: H };
  const step = lod ? 0.26 : 0.14, spots = [];
  let wi = 0;
  for (let y = y0; y < H - 0.12; y += step * (0.85 + R() * 0.3), wi++) {
    const k = (y - y0) / (H - y0), Rc = Rm * Math.pow(1 - k, 0.85) * (0.85 + R() * 0.25) + 0.08, nb = lod ? 5 : 6 + (R() * 3 | 0), a0 = wi * 2.39996 + R();
    for (let b = 0; b < nb; b++) {
      const a = a0 + b / nb * TAU + (R() - 0.5) * 0.5, dx = Math.cos(a), dz = Math.sin(a), L = Rc * (0.85 + R() * 0.3);
      const droop = S.droop * (0.6 + R() * 0.6) * (1 - k * 0.5);
      const pts = [], P = (u) => [lean[0] * y + dx * L * u, y + 0.04 * u - droop * L * u * u + (u > 0.85 ? 0.05 * (u - 0.85) * 6 : 0), lean[1] * y + dz * L * u];
      for (let i = 0; i <= 3; i++) pts.push(P(i / 3));
      if (!lod) parts.add(bm, tube(pts, [0.03 * (1 - k * 0.5), 0.022, 0.014, 0.006], { seg: 3 }), { color: [0.6, 0.6, 0.6], wind: (p) => [0.06 * Math.pow(p.y / H, 2) + 0.03 * Math.hypot(p.x, p.z), 0] });
      // the needle cards: laid along the bough, nearly flat, each a little across the last
      const nc = lod ? (L > 0.45 ? 2 : 1) : (L > 0.5 ? 4 : L > 0.25 ? 3 : 2);
      for (let c = 0; c < nc; c++) {
        const u0 = c / nc, u1 = (c + 1) / nc + 0.25, pa = new V(...P(Math.min(1, u0))), pb = new V(...P(Math.min(1, u1)));
        const along = new V().subVectors(pb, pa), len = along.length() * (lod ? 1.25 : 1.15); along.normalize();
        const side = new V(-dz, 0, dx).multiplyScalar((R() - 0.5) * 0.4).add(new V(0, 0, 0)), across = new V().crossVectors(new V(0, 1, 0), along).normalize();
        const tilt = (R() - 0.5) * 0.5, upv = new V(0, 1, 0).applyAxisAngle(along, tilt);
        const ax = across.applyAxisAngle(along, tilt).multiplyScalar(len * (lod ? 0.62 : 0.55) * (1.05 - u0 * 0.3));
        const ctr = pa.clone().addScaledVector(along, len * 0.42).add(side.multiplyScalar(0.05)).add(new V(0, 0.03, 0));
        const n = upv.clone().lerp(crownNormal(cr, ctr, 0.2), 0.45).normalize();
        const cell = CELLS[lod ? 2 + (R() * 2 | 0) : (R() * 2 | 0)];
        const g = card(ctr, ax, along.clone().multiplyScalar(len * 0.5), cell, n, 0.06);
        const dep = Math.hypot(ctr.x, ctr.z) / Math.max(0.1, Rc), ao = lerp(0.5, 1.02, smooth(dep)) * lerp(0.8, 1.05, k) * (0.9 + R() * 0.18) * (lod ? 0.84 : 1);
        parts.add(lm, g, { color: [ao, ao, ao], wind: (p) => [0.05 * Math.pow(p.y / H, 2) + 0.04 * Math.hypot(p.x, p.z), 0.6] });
      }
      // the hanging side shoots under the bough (spruce twigs droop like a skirt), which fill the cone from the side
      if (!lod || L > 0.4) {
        const pm = new V(...P(0.6)), hang = new V(dx * 0.35, -1, dz * 0.35).normalize(), ax = new V(-dz, 0, dx).multiplyScalar(L * 0.32);
        const g = card(pm.clone().addScaledVector(hang, L * 0.18), ax, hang.clone().multiplyScalar(-L * 0.2), CELLS[lod ? 2 : 1], crownNormal(cr, pm, 0.1), 0);
        parts.add(lm, g, { color: [0.75, 0.75, 0.75], wind: (p) => [0.05 * Math.pow(p.y / H, 2) + 0.04 * Math.hypot(p.x, p.z), 0.6] });
      }
    }
  }
  // the leader's tip: a last spire of needles
  const tip = new V(lean[0] * H, H - 0.2, lean[1] * H);
  for (let i = 0; i < (lod ? 2 : 3); i++) { const a = i / 3 * Math.PI, ax = new V(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.14); parts.add(lm, card(tip, ax, new V(0, 0.26, 0), CELLS[0], new V(0, 1, 0)), { color: [1.0, 1.0, 1.0], wind: (p) => [0.05, 0.5] }); }
  void spots;
  return parts;
}

// ---- Scots pine: a tall clean bole, orange higher up, and a flat irregular crown of crooked boughs ending in tufts
function buildPine(S, R, H, lod, th) {
  const parts = new Parts(), bm = barkMat('pine', th), lm = leafMat(leafAtlas('pine'), 'pine', th, { rough: 0.8 });
  const r0 = S.r0 * (0.9 + R() * 0.25), lean = new V((R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.4), top = H * 0.86;
  const tp = (k) => new V(lean.x * k * k + Math.sin(k * 4 + R()) * 0.04, top * k, lean.z * k * k + Math.cos(k * 3) * 0.04);
  const tpts = [], trad = [];
  for (let i = 0; i <= 8; i++) { const k = i / 8; tpts.push(tp(k)); trad.push(r0 * (k < 0.06 ? lerp(1.5, 1.1, k / 0.06) : lerp(1.1, 0.35, k))); }
  const br = [{ pts: tpts, rad: trad, depth: -1, trunk: true }], spots = [];
  const nb = 7 + (R() * 3 | 0), a0 = R() * TAU;
  for (let i = 0; i < nb; i++) {
    const k = lerp(0.55, 1, i / nb), p0 = tp(k), a = a0 + i * 2.39996, e = lerp(0.9, 0.45, i / nb) + (R() - 0.5) * 0.3, len = (0.8 + R() * 0.4) * (1.2 - k * 0.45);
    let d = new V(Math.cos(a) * Math.sin(e), Math.cos(e), Math.sin(a) * Math.sin(e)), p = p0.clone();
    const pts = [p.clone()], rad = [r0 * 0.45];
    for (let j = 1; j <= 3; j++) { d.x += (R() - 0.5) * 0.6; d.z += (R() - 0.5) * 0.6; d.y += (R() - 0.5) * 0.4 + 0.05; d.normalize(); p = p.clone().addScaledVector(d, len / 3); pts.push(p); rad.push(r0 * 0.45 * (1 - j * 0.22)); }
    br.push({ pts, rad, depth: 0 });
    // shoots off the bough, each ending in a tuft
    for (let j = 1; j <= 3; j++) for (let q = 0; q < (lod ? 1 : 3); q++) {
      const sd = new V(d.x + (R() - 0.5) * 1.2, 0.5 + R() * 0.4, d.z + (R() - 0.5) * 1.2).normalize(), sl = 0.18 + R() * 0.2, s1 = pts[j].clone().addScaledVector(sd, sl);
      if (!lod) br.push({ pts: [pts[j], s1], rad: [rad[j] * 0.5, rad[j] * 0.3], depth: 1 });
      spots.push({ p: s1, d: sd, tip: true });
    }
  }
  const cr = crownOf(spots);
  barkTubes(parts, bm, br, Object.assign({ sway: 0.06 }, S), lod, H, { warmTop: true, lod1Depth: 0 });
  if (!lod) roots(parts, bm, S, R, H, 4);
  // tufts: several cards about each tip, more and smaller close up
  const ts = [];
  // (at LOD 1 three big clumps a tip, spread wider, so the crown is as full as the close-up one)
  for (const s of spots) for (let q = 0; q < (lod ? 3 : 6); q++) ts.push({ p: s.p.clone().add(new V((R() - 0.5) * (lod ? 0.34 : 0.22), (R() - 0.5) * 0.14, (R() - 0.5) * (lod ? 0.34 : 0.22))), d: new V((R() - 0.5) * 0.8, 1, (R() - 0.5) * 0.8).normalize(), tip: true });
  leafCards(parts, lm, ts, cr, R, { size: lod ? 0.86 : 0.48, cells: lod ? [2, 3] : [0, 1], upK: 0.6, outK: 0.5, sway: 0.07, H, faceOut: !!lod });
  return parts;
}

// ---- date palm: a ringed trunk curving up, a crown of arching pinnate fronds (stiff young ones up, old ones down),
// a skirt of dead fronds hanging under them and clusters of dates
function buildPalm(S, R, H, lod, th) {
  const parts = new Parts(), bm = barkMat('palm', th), fm = leafMat(frondAtlas(), 'frond', th, { rough: 0.6 });
  const r0 = S.r0 * (0.9 + R() * 0.2), bend = new V((R() - 0.5) * 0.9, 0, (R() - 0.5) * 0.9), top = H * 0.82;
  const tp = (k) => new V(bend.x * k * k, top * k, bend.z * k * k);
  const tpts = [], trad = [];
  for (let i = 0; i <= 10; i++) { const k = i / 10; tpts.push(tp(k).toArray()); trad.push(r0 * (k < 0.05 ? 1.5 : lerp(1.1, 0.95, k)) * (1 + 0.06 * Math.sin(k * 40))); }
  parts.add(bm, tube(tpts, trad, { seg: lod ? 7 : 12, uRep: 1 }), { color: (p) => [lerp(0.75, 1, p.y / H), lerp(0.75, 1, p.y / H), lerp(0.75, 1, p.y / H)], wind: (p) => [0.07 * Math.pow(p.y / H, 2), 0] });
  const T0 = tp(1), dT = new V().subVectors(tp(1), tp(0.9)).normalize();
  // the crown's knot of leaf bases
  parts.add(bm, place(new THREE.CylinderGeometry(r0 * 0.7, r0 * 1.25, 0.32, lod ? 7 : 12, 2, true), { p: [T0.x, T0.y + 0.1, T0.z] }), { color: [0.75, 0.7, 0.6], wind: 0.07 });
  const nF = lod ? 12 : 18, a0 = R() * TAU, rows = lod ? 3 : 7;
  const frond = (a, e, L, cell, dead) => {
    // a frond: a ribbon along an arch with a shallow V across it (leaflets angle up from the rib)
    const pos = [], nor = [], uv = [], idx = [], d0 = new V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), side = new V(-Math.sin(a), 0, Math.cos(a));
    const c = CELLS[cell];
    for (let i = 0; i <= rows; i++) {
      const u = i / rows, droop = dead ? u * 1.6 : u * u * (0.9 + R() * 0.3), dir = d0.clone(); dir.y -= droop * (dead ? 1.2 : 1.0);
      const p = T0.clone().addScaledVector(d0, L * u).add(new V(0, -L * u * u * (dead ? 0.9 : 0.55 + (0.3 - e) * 0.4), 0));
      const w = (dead ? 0.22 : 0.42) * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.95)), fold = dead ? -0.05 : 0.18;
      const up = new V().crossVectors(side, new V().subVectors(p, T0).normalize()).normalize(); if (up.y < 0) up.negate();
      for (let j = 0; j < 3; j++) {
        const s = j - 1, q = p.clone().addScaledVector(side, s * w).addScaledVector(up, Math.abs(s) * w * fold);
        pos.push(q.x, q.y, q.z); const n = up.clone().lerp(new V(0, 1, 0), 0.4).normalize(); nor.push(n.x, n.y, n.z);
        uv.push(lerp(c[0], c[2], j / 2), lerp(c[1], c[3], u));
      }
    }
    for (let i = 0; i < rows; i++) for (let j = 0; j < 2; j++) { const A = i * 3 + j; idx.push(A, A + 1, A + 3, A + 1, A + 4, A + 3); }
    parts.add(fm, geo(pos, nor, uv, idx), { color: (p) => { const k = clamp(0.75 + (p.y - T0.y) * 0.4); return [k, k, k]; }, wind: (p) => [0.07 + 0.05 * p.distanceTo(T0), 0.8] });
  };
  for (let i = 0; i < nF; i++) { const a = a0 + i * 2.39996, e = lerp(0.95, -0.15, (i % 5) / 4) + (R() - 0.5) * 0.25; frond(a, e, 1.35 + R() * 0.4, (R() * 2 | 0) === 0 ? 0 : 1); }
  for (let i = 0; i < (lod ? 3 : 6); i++) frond(a0 + i * 1.1 + 0.4, -0.9, 0.7 + R() * 0.2, 2, true);
  if (!lod) for (let i = 0; i < 3; i++) {                     // date clusters under the crown
    const a = a0 + i * 2.1, c = T0.clone().add(new V(Math.cos(a) * 0.2, -0.22, Math.sin(a) * 0.2));
    for (let j = 0; j < 14; j++) parts.add(envMat('dates', { color: 0x8a5426, roughness: 0.45 }, { wind: true }), place(new THREE.SphereGeometry(0.022, 6, 4), { p: [c.x + (R() - 0.5) * 0.1, c.y - R() * 0.18, c.z + (R() - 0.5) * 0.1], s: [1, 1.4, 1] }), { color: [lerp(0.8, 1.1, R()), lerp(0.7, 1, R()), 0.9], wind: 0.07 });
  }
  return parts;
}

// ---- the charred snag: a broken black trunk split at the top, stubs of burnt boughs, embers in its cracks at night
function buildSnag(S, R, H, lod, th) {
  const parts = new Parts(), bm = barkMat('char', th), r0 = S.r0 * (0.85 + R() * 0.3), lean = new V((R() - 0.5) * 0.3, 0, (R() - 0.5) * 0.3);
  const tp = (k) => new V(lean.x * k * k + Math.sin(k * 5) * 0.03, H * k, lean.z * k * k);
  const seg = lod ? 7 : 12, tpts = [], trad = [];
  for (let i = 0; i <= 7; i++) { const k = i / 7; tpts.push(tp(k)); trad.push(r0 * (k < 0.06 ? 1.5 : lerp(1.1, 0.6, k))); }
  const g = tube(tpts.map((p) => p.toArray()), trad, { seg, uRep: 2 });
  // the broken top: the last ring's points pulled to ragged heights, like a trunk snapped and burnt
  const P = g.attributes.position, last = 7 * (seg + 1);
  for (let k = 0; k <= seg; k++) { const j = last + k, f = hash2(k % seg, 3); P.setY(j, P.getY(j) - f * 0.45 * H * 0.25); }
  P.needsUpdate = true; g.computeVertexNormals();
  const scorch = (p) => { const y = p.y / H, c = lerp(0.55, 1, smooth(y * 4)); return [c, c * 0.96, c * 0.94]; };
  parts.add(bm, g, { color: scorch });
  if (!lod) roots(parts, bm, S, R, H, 4);
  const nb = 2 + (R() * 3 | 0);
  for (let i = 0; i < nb; i++) {
    const k = lerp(0.45, 0.85, R()), a = R() * TAU, e = 0.6 + R() * 0.6, p0 = tp(k), L = 0.25 + R() * 0.5;
    const d = new V(Math.cos(a) * Math.sin(e), Math.cos(e), Math.sin(a) * Math.sin(e));
    const pts = [p0, p0.clone().addScaledVector(d, L * 0.6), p0.clone().addScaledVector(d, L).add(new V(0, -0.05, 0))];
    parts.add(bm, tube(pts.map((p) => p.toArray()), [r0 * 0.4, r0 * 0.3, r0 * 0.18], { seg: lod ? 4 : 6, cap: true }), { color: scorch });
    if (!lod && R() < 0.6) { const t2 = pts[2].clone().add(new V(d.x * 0.25, 0.2, d.z * 0.25)); parts.add(bm, tube([pts[2].toArray(), t2.toArray()], [r0 * 0.15, r0 * 0.05], { seg: 4 }), { color: scorch }); }
  }
  // embers: thin glowing seams in the cracks near the foot (volcanic ground still smoulders)
  if (th === 'volcanic' && !lod) {
    const gm = envMat('ember', { color: 0x1a0a04, emissive: 0xff5a1a, emissiveIntensity: 1.4, roughness: 0.9 }, { glow: true, day: 0.5, night: 2.2 });
    for (let i = 0; i < 4; i++) {
      const a = R() * TAU, y0 = 0.08 + R() * H * 0.35, r = r0 * 1.12;
      const pts = []; for (let j = 0; j < 4; j++) pts.push([Math.cos(a + j * 0.05) * r, y0 + j * 0.06, Math.sin(a + j * 0.05) * r]);
      parts.add(gm, tube(pts, [0.008, 0.012, 0.01, 0.004], { seg: 3 }), { color: [1, 1, 1] });
    }
  }
  return parts;
}
const hash2 = (a, b) => K.hash(a * 7 + 3, b * 13 + 5);

// ---- deciduous trees (and the bare winter tree)
function buildDeciduous(S, R, H, lod, th, kind, variant) {
  if (kind === 'birch' && th === 'snow') S = Object.assign({}, S, { leaf: null, twigs: 'bare', depth: 4 });             // winter birch: bare
  if (th === 'autumn' && (kind === 'birch' || kind === 'broadleaf')) S = Object.assign({}, S, { leaf: 'birch_autumn' });  // turned yellow
  const parts = new Parts(), bm = barkMat(S.bark, th), { br, spots } = growDeciduous(S, R, H);
  const mossy = variant % 4 === 2 && !['blossom', 'thorn'].includes(kind) && th !== 'desert' && th !== 'volcanic';
  S = Object.assign({ sway: kind === 'birch' || kind === 'willow' ? 0.1 : 0.06 }, S);
  barkTubes(parts, bm, br, S, lod, H, { moss: mossy, crownShade: true, lod1Depth: S.twigs || S.hang || S.flatTop ? 1 : 0 });
  if (!lod) roots(parts, bm, S, R, H, kind === 'birch' ? 3 : 5);
  if (S.twigs) {
    // the bare tree: twig sprays at every branch tip (with frost or snow lying on them by the theme)
    const tm = leafMat(twigAtlas(kind === 'snag' ? 'char' : 'bare'), 'twig', th, { snowLo: 0.3 });
    const tips = spots.filter((s) => s.twig), cr = crownOf(tips.length ? tips : [{ p: new V(0, H * 0.7, 0) }]);
    const use = lod ? cluster(tips, 0.45, cr) : tips;
    leafCards(parts, tm, use, cr, R, { size: lod ? 0.85 : 0.5, cells: lod ? [2, 3] : [0, 1, 2, 3], upK: 0.5, outK: 0.2, sway: S.sway, H, faceOut: !!lod });
    return parts;
  }
  if (!S.leaf) return parts;
  const cr = crownOf(spots), atlas = leafAtlas(S.leaf);
  // a tint per tree (autumn trees turn at their own pace; the others vary a little in green)
  const autumnTint = [[1.08, 1.0, 0.9], [1.0, 0.86, 0.8], [1.1, 1.08, 0.86], [0.95, 0.78, 0.78]][variant % 4];
  // (the volcanic ashwood mostly scorched dark, one variant in four ember-bright: scenery.js plants that one sparingly,
  // as an accent; even reds read from above as one flat red mass)
  const crimsonTint = th === 'volcanic' ? [[0.78, 0.68, 0.66], [0.6, 0.5, 0.5], [1.3, 1.0, 0.72], [0.5, 0.46, 0.5]] : [[1, 1, 1], [0.8, 0.74, 0.76], [1.12, 0.96, 0.88], [0.68, 0.66, 0.7]];
  const tint = kind === 'autumn_oak' ? autumnTint : kind === 'crimson' ? crimsonTint[variant % 4] : [[1, 1, 1], [1.04, 1.02, 0.94], [0.94, 0.98, 0.98], [1.02, 1.0, 0.92]][variant % 4];
  const lm = leafMat(atlas, S.leaf, th, { rough: kind === 'blossom' ? 0.65 : 0.75 });
  // thin the inside and the underside, where no leaf would get the light
  if (S.flatTop) for (let i = spots.length - 1; i >= 0; i--) if (spots[i].p.y < H * 0.62) spots.splice(i, 1);
  let sp = spots.filter((s) => { const d = crownDepth(cr, s.p); return !(d < 0.45 && R() < 0.75) && !(s.p.y < cr.c.y - cr.r.y * 0.3 && d < 0.8 && R() < 0.6) && R() > (S.thin || 0); });
  if (lod === 0) {
    const cards = [];
    for (const s of sp) for (let k = 0; k < (S.hang ? 3 : s.tip ? 6 : 3); k++) cards.push({ p: s.p.clone().add(new V((R() - 0.5) * 0.4, (R() - 0.3) * 0.3, (R() - 0.5) * 0.4)), d: s.d, tip: s.tip });
    while (cards.length > (S.flatTop ? 700 : 1700)) cards.splice((R() * cards.length) | 0, 1);
    leafCards(parts, lm, cards, cr, R, { size: S.hang ? 1.15 : kind === 'thorn' ? 0.42 : 0.5, aspect: S.hang ? 0.55 : 1, cells: [0, 1], upK: S.flatTop ? 1.2 : 0.35, outK: 0.4, sway: S.sway, H, hang: S.hang, tint, bend: S.hang ? 0 : 0.08 });
    if (variant % 4 === 3 && ['broadleaf', 'oak', 'autumn_oak', 'willow'].includes(kind) && th !== 'snow') ivy(parts, th, br, R, H);
  } else {
    const q = S.hang ? 0.4 : kind === 'thorn' ? 0.34 : 0.42, cl = cluster(sp, q, cr);
    while (cl.length > 210) cl.splice((R() * cl.length) | 0, 1);
    leafCards(parts, lm, cl, cr, R, { size: S.hang ? 1.25 : kind === 'thorn' ? 0.78 : 0.92, aspect: S.hang ? 0.55 : 1, cells: S.hang ? [2, 3] : [2, 3], upK: S.flatTop ? 1.2 : 0.35, outK: S.hang ? 0 : 0.6, sway: S.sway, H, hang: S.hang, faceOut: !S.hang, tint });
  }
  return parts;
}
// ivy climbing the trunk: small dark heart-leaf cards hugging the bark up to the first fork
function ivy(parts, th, br, R, H) {
  const trunk = br.find((b) => b.trunk); if (!trunk) return;
  const m = leafMat(leafAtlas('broadleaf'), 'broadleaf', th);
  const a0 = R() * TAU;
  for (let i = 0; i < 40; i++) {
    const k = Math.min(trunk.pts.length - 2, Math.floor(R() * R() * (trunk.pts.length - 1))), u = R(), p = trunk.pts[k].clone().lerp(trunk.pts[k + 1], u), r = lerp(trunk.rad[k], trunk.rad[k + 1], u) * 1.08;
    const a = a0 + (R() - 0.5) * 2.2, n = new V(Math.cos(a), 0.2, Math.sin(a)).normalize(), c = p.clone().add(new V(Math.cos(a) * r, 0, Math.sin(a) * r));
    const ax = new V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.09), ay = new V(0, 0.12, 0);
    parts.add(m, card(c, ax, ay, CELLS[(R() * 2) | 0], n), { color: [0.55, 0.62, 0.5], wind: 0 });
  }
}

// ---- the elders. The crown is grown like any broadleaf's (growDeciduous, at this size); the trunk is redrawn as a
// fluted column (ridges that deepen toward the foot, a slow twist on the dead giant), and round it: plank buttresses
// running out over the ground, roots heaved up on the far side of a leaning one, moss hanging in veils from the
// lower boughs, creepers spiralling up. LOD 1 keeps the same masses with fewer segments and clumped leaves.
function fluted(b, S, R, lod, H) {
  const seg = lod ? 14 : 30, n = b.pts.length, ph = R() * TAU, nf = 7 + ((R() * 4) | 0), tw = S.twist || 0;
  const g = tube(b.pts.map((p) => p.toArray()), b.rad, { seg, uRep: Math.max(2, Math.round(TAU * b.rad[0] / 1.3)) });     // (a bark tile about 1.3 tiles wide)
  const P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < n; i++) {
    const y = b.pts[i].y / H, deep = lerp(0.28, 0.08, smooth(y * 2.2));
    for (let k = 0; k <= seg; k++) {
      const j = i * (seg + 1) + k, a = k / seg * TAU + tw * y * TAU * 0.25;
      const f = (Math.sin(a * nf + ph) * 0.5 + Math.sin(a * 3 + ph * 2) * 0.3 + (hash2(i, k % seg) - 0.5) * 0.25) * deep * b.rad[i];
      P.setXYZ(j, P.getX(j) + N.getX(j) * f, P.getY(j), P.getZ(j) + N.getZ(j) * f);
    }
  }
  g.computeVertexNormals();
  return g;
}
function buttress(parts, bm, S, R, H, lod, r) {
  const nf = S.fins[0] + ((R() * (S.fins[1] - S.fins[0] + 1)) | 0), a0 = R() * TAU;
  for (let i = 0; i < nf; i++) {
    const a = a0 + i / nf * TAU + (R() - 0.5) * 0.5, h = r * (2.2 + R() * 1.6), L = r * (2.0 + R() * 1.6), t = r * (0.16 + R() * 0.1);
    const sh = new THREE.Shape(); sh.moveTo(0, -0.4); sh.lineTo(0, h); sh.quadraticCurveTo(L * 0.18, h * 0.3, L, -0.4); sh.lineTo(0, -0.4);
    const g = new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: true, bevelThickness: t * 0.45, bevelSize: t * 0.45, bevelSegments: lod ? 1 : 3, curveSegments: lod ? 5 : 12 });
    g.translate(0, 0, -t / 2);
    const P = g.attributes.position, U = g.attributes.uv, wig = (R() - 0.5) * 0.6;
    // (bark laid on as on the trunk: a tile about 1.3 wide, its fissures running up and down the fin)
    for (let j = 0; j < P.count; j++) { const x = P.getX(j); P.setZ(j, P.getZ(j) + Math.sin(x / L * 2.5) * wig * x / L * r); U.setXY(j, (x + P.getZ(j)) / 1.3, P.getY(j) / 2.6); }
    g.computeVertexNormals();
    g.rotateY(-a); g.translate(Math.cos(a) * r * 0.55, 0, Math.sin(a) * r * 0.55);
    parts.add(bm, g, { color: (p) => barkShade(p, H, { moss: !S.bark || S.bark !== 'bone' }) });
  }
}
function veils(parts, th, br, R, H, lod, k) {
  const m = leafMat(leafAtlas('willow'), 'mossveil:' + (k > 0.75 ? 'grey' : 'green'), th, { color: k > 0.75 ? 0xb8bca8 : 0x9aa884, rough: 0.9, snowLo: 0.7 });
  const hosts = br.filter((b) => b.depth >= 0 && b.depth <= 1), n = Math.round((lod ? 40 : 130) * k);
  for (let i = 0; i < n && hosts.length; i++) {
    const b = hosts[(R() * hosts.length) | 0], j = 1 + ((R() * (b.pts.length - 1)) | 0), p = b.pts[Math.min(j, b.pts.length - 1)];
    const h = ((lod ? 2.2 : 1.6) + R() * (lod ? 2.2 : 1.8)) * H / 13, w = h * (0.45 + R() * 0.2), a = R() * TAU;
    const cell = CELLS[lod ? 2 + ((R() * 2) | 0) : (R() * 2) | 0], c = p.clone().add(new V(0, -h * 0.5, 0));
    const g = card(c, new V(Math.cos(a) * w * 0.5, 0, Math.sin(a) * w * 0.5), new V(0, h * 0.5, 0), [cell[0], cell[3], cell[2], cell[1]], new V(Math.sin(a), 0.3, -Math.cos(a)).normalize());
    parts.add(m, g, { color: [0.9, 0.95, 0.85].map((x) => x * (0.75 + R() * 0.3)), wind: (q) => [0.05 * clamp((p.y - q.y) / h), 1] });
  }
}
function creepers(parts, th, trunk, R, H, lod, n) {
  const sm = barkMat('willow', th), lm = leafMat(leafAtlas('broadleaf'), 'creeper', th, { color: 0x6f8a55 });
  const radAt = (y) => { let i = 0; while (i < trunk.pts.length - 2 && trunk.pts[i + 1].y < y) i++; const u = clamp((y - trunk.pts[i].y) / Math.max(1e-3, trunk.pts[i + 1].y - trunk.pts[i].y)); return [trunk.pts[i].clone().lerp(trunk.pts[i + 1], u), lerp(trunk.rad[i], trunk.rad[i + 1], u)]; };
  for (let c = 0; c < n; c++) {
    const a0 = R() * TAU, top = H * (0.25 + R() * 0.3), turns = 0.5 + R() * 0.8, pts = [], rr = [];
    for (let i = 0; i <= 14; i++) { const t = i / 14, y = top * t, [ctr, r] = radAt(y), a = a0 + t * turns * TAU; pts.push([ctr.x + Math.cos(a) * r * 1.06, y, ctr.z + Math.sin(a) * r * 1.06]); rr.push(lerp(0.09, 0.03, t)); }
    if (!lod) parts.add(sm, tube(pts, rr, { seg: 5 }), { color: [0.7, 0.7, 0.65] });
    for (let i = 1; i < pts.length; i += lod ? 2 : 1) for (let q = 0; q < (lod ? 1 : 3); q++) {
      const p = new V(...pts[i]), out = new V(p.x, 0, p.z).normalize(), sz = lod ? 0.9 : 0.45, ax = new V(-out.z, 0, out.x).multiplyScalar(sz * 0.5).applyAxisAngle(out, (R() - 0.5) * 1.5);
      parts.add(lm, card(p.clone().addScaledVector(out, 0.05).add(new V(0, (R() - 0.5) * 0.3, 0)), ax, new V(0, sz * 0.5, 0), CELLS[lod ? 2 : (R() * 2) | 0], out.clone().add(new V(0, 0.4, 0)).normalize()), { color: [0.75, 0.8, 0.7], wind: 0.01 });
    }
  }
}
function buildGiant(S, R, H, lod, th, kind, variant) {
  const parts = new Parts(), bm = barkMat(S.bark, th), { br, spots } = growDeciduous(S, R, H);
  // the lean: everything sheared over by height (and bowed back up near the top)
  if (S.shear) { const a = (R() - 0.5) * 0.6, dx = Math.cos(a), dz = Math.sin(a), f = (p) => { const k = S.shear[0] * p.y + S.shear[1] * p.y * p.y / H; p.x += dx * k; p.z += dz * k; }; for (const b of br) b.pts.forEach(f); for (const s2 of spots) f(s2.p); S = Object.assign({}, S, { leanDir: [dx, dz] }); }
  const trunks = br.filter((b) => b.trunk), rest = br.filter((b) => !b.trunk);
  // the dead giant loses limbs: some boughs end in a snapped stub
  // (branches are listed parent first, and a child starts on one of its parent's points: what grew from a lost
  // piece is found by position and dropped with it, twigs included)
  const gone = new Set(), key = (p) => p.x.toFixed(4) + ',' + p.y.toFixed(4) + ',' + p.z.toFixed(4);
  let live = rest;
  if (S.broken) {
    live = [];
    for (const b of rest) {
      if (gone.has(key(b.pts[0]))) { for (const p of b.pts) gone.add(key(p)); continue; }
      if (b.depth === 0 && R() < S.broken) { const m = Math.max(2, Math.ceil(b.pts.length * 0.5)); for (const p of b.pts.slice(m)) gone.add(key(p)); b.pts = b.pts.slice(0, m); b.rad = b.rad.slice(0, m); }
      live.push(b);
    }
    for (let i = spots.length - 1; i >= 0; i--) if (gone.has(key(spots[i].p))) spots.splice(i, 1);
  }
  for (const t of trunks) {
    // the foot swells out to meet the buttresses; the split elder's stems rise out of one fused bole
    t.rad = t.rad.map((r, i) => r * (i === 0 ? 1.35 : i === 1 ? 1.12 : 1));
    parts.add(bm, fluted(t, S, R, lod, H), { color: (p) => barkShade(p, H, { moss: S.bark !== 'bone', crownShade: true }) });
  }
  if (S.fused) {
    const r = S.r0 * 1.55, pts = [new V(0, -0.3, 0), new V(0, S.fused * 0.5, 0), new V(0, S.fused, 0), new V(0, S.fused * 1.25, 0)];
    parts.add(bm, fluted({ pts, rad: [r * 1.15, r, r * 0.85, r * 0.45] }, S, R, lod, H), { color: (p) => barkShade(p, H, { moss: true }) });
  }
  barkTubes(parts, bm, live, Object.assign({ sway: 0.025 }, S), lod, H, { moss: S.bark !== 'bone', crownShade: true, lod1Depth: 1 });
  const r0 = trunks[0].rad[0];
  if (S.fins) buttress(parts, bm, S, R, H, lod, S.fused ? S.r0 * 1.55 : r0 * 0.8);
  roots(parts, bm, Object.assign({}, S, { r0: S.r0 * 0.9 }), R, H, lod ? 4 : 7);
  if (S.upheave && S.leanDir) {
    // the leaning giant's roots torn half out of the ground on the side it leans away from
    const [dx, dz] = S.leanDir;
    for (let i = 0; i < S.upheave; i++) {
      const a = Math.atan2(-dz, -dx) + (i / (S.upheave - 1) - 0.5) * 2.2, c = Math.cos(a), s2 = Math.sin(a), L = S.r0 * (3 + R() * 2), r = S.r0 * (0.28 + R() * 0.12);
      const pts = [[c * S.r0 * 0.5, S.r0 * 1.2, s2 * S.r0 * 0.5], [c * L * 0.4, S.r0 * (1.1 + R() * 0.6), s2 * L * 0.4], [c * L * 0.75, S.r0 * 0.5, s2 * L * 0.75], [c * L, -0.2, s2 * L]];
      parts.add(bm, tube(pts, [r, r * 0.8, r * 0.5, r * 0.2], { seg: lod ? 6 : 10 }), { color: (p) => barkShade(p, H, { moss: true }) });
    }
  }
  if (S.veils) veils(parts, th, live, R, H, lod, S.veils);
  if (S.creepers && (!lod || S.creepers > 3)) creepers(parts, th, trunks[0], R, H, lod, lod ? 2 : S.creepers);
  const sway = 0.04, gk = S.crown[0] / 6.5;           // (cards grow with the crown)
  if (S.twigs) {
    const tm = leafMat(twigAtlas('bare'), 'twig', th, { snowLo: 0.3 });
    const tips = spots.filter((s2) => s2.twig), cr = crownOf(tips.length ? tips : [{ p: new V(0, H * 0.7, 0) }]);
    const use = lod ? cluster(tips, 0.8 * gk, cr) : tips;
    leafCards(parts, tm, use, cr, R, { size: (lod ? 2.0 : 1.2) * gk, cells: lod ? [2, 3] : [0, 1, 2, 3], upK: 0.5, outK: 0.2, sway, H, faceOut: !!lod, tint: [0.85, 0.85, 0.82] });
    return parts;
  }
  const cr = crownOf(spots), lm = leafMat(leafAtlas(th === 'autumn' && S.leaf !== 'willow' ? 'autumn' : S.leaf), S.leaf + (th === 'autumn' && S.leaf !== 'willow' ? ':autumn' : ''), th, { rough: 0.8 });
  const sp = S.hang ? spots : spots.filter((s2) => { const d = crownDepth(cr, s2.p); return !(d < 0.5 && R() < 0.8); });
  if (lod === 0) {
    const cards = [];
    for (const s2 of sp) for (let k = 0; k < (S.hang ? 4 : 4); k++) cards.push({ p: s2.p.clone().add(new V((R() - 0.5) * 1.2 * gk, (R() - 0.3) * 0.8 * gk, (R() - 0.5) * 1.2 * gk)), d: s2.d, tip: s2.tip });
    while (cards.length > 2600) cards.splice((R() * cards.length) | 0, 1);
    leafCards(parts, lm, cards, cr, R, { size: (S.hang ? 2.6 : 1.4) * gk, aspect: S.hang ? 0.5 : 1, cells: [0, 1], upK: 0.35, outK: 0.4, sway, H, hang: S.hang, tint: S.tint, bend: S.hang ? 0 : 0.08 });
  } else {
    const cl = cluster(sp, (S.hang ? 0.6 : 1.05) * gk, cr);
    while (cl.length > 320) cl.splice((R() * cl.length) | 0, 1);
    leafCards(parts, lm, cl, cr, R, { size: (S.hang ? 3.0 : 2.5) * gk, aspect: S.hang ? 0.5 : 1, cells: [2, 3], upK: 0.35, outK: S.hang ? 0 : 0.6, sway, H, hang: S.hang, faceOut: !S.hang, tint: S.tint });
  }
  return parts;
}

// ---- the entry point
const built = new Map();
export function reset() { built.clear(); }
export function build(Kit, o = {}) {
  const kind = o.kind || 'broadleaf', S0 = SPECIES[kind]; if (!S0) throw new Error('unknown tree ' + kind);
  // far away two shapes per species are enough (half the impostors to bake, half the draw calls)
  const lod = o.lod === undefined ? 1 : o.lod, variant = (o.variant || 0) % (lod >= 2 ? 2 : S0.variants || VARIANTS), th = o.theme || 'temperate', seed = o.seed === undefined ? 1 : o.seed;
  const key = [kind, lod, variant, th, seed].join('|');
  if (built.has(key)) return built.get(key);
  let out;
  if (lod >= 2) {
    const src = build(Kit, Object.assign({}, o, { lod: 0 }));
    const H = Math.max(...src.map((p) => (p.geometry.computeBoundingBox(), p.geometry.boundingBox.max.y)));
    const im = bakeImpostor(src, { renderer: o.renderer, key, snow: theme(th).snow > 0, snowU: snowUniform(th), snowLo: S0.form === 'conifer' ? 0.78 : 0.6, size: S0.form === 'giant' ? 160 : undefined, topAt: S0.form === 'conifer' ? H * 0.5 : S0.form === 'palm' ? H * 0.8 : H * 0.66, sway: 0.04 });
    out = [im];
  } else {
    const R = rng(seed * 7919 + variant * 104729 + kind.length * 31 + kind.charCodeAt(0) * 3), S = SPECIES[kind];
    const H = lerp(S.H[0], S.H[1], (variant + 0.5) / (S.variants || VARIANTS) * 0.8 + R() * 0.2);
    const parts = S.form === 'conifer' ? buildConifer(S, R, H, lod, th) : S.form === 'pine' ? buildPine(S, R, H, lod, th) : S.form === 'palm' ? buildPalm(S, R, H, lod, th) : S.form === 'snag' ? buildSnag(S, R, H, lod, th) : S.form === 'giant' ? buildGiant(S, R, H, lod, th, kind, variant) : buildDeciduous(S, R, H, lod, th, kind, variant);
    out = parts.finish();
  }
  built.set(key, out);
  return out;
}
export { countTris };
