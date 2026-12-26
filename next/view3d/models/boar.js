// The Thornback Boar (view3d/DESIGN.md section 9): outline S of view3d/anim/boar_outline.html, a real wild boar's
// wedge drawn for plan view (the weight in the shoulders, neck and head, the hindquarters small and narrow, the head a
// long wedge broad at the cheeks, the tusks out beside the snout, a bristle crest down the spine). One coat lofted
// along the four-legged rig's rest skeleton (the trunk and head as one chain; the jaw, the tusks, the ears, the legs,
// the tail and the crest as chains of their own: models/boar_art.js), painted in code on 512 pages (the body, the
// head and the gear). Over it the barding: shingled plates of bark over each shoulder, flaring out at their lower
// edges, with thorns standing out of them sideways and back, and the owner's colour on the saddle cloth over the
// hindquarters (its hems hang from the rig's fringe bones) and the girth strap behind the shoulders.
import * as QUAD from '../anim/quadruped.js';
import * as A from './boar_art.js';

const P = QUAD.PRESETS.boar, { BONE, SK, CHAINS, ISLANDS } = A, PI = Math.PI;

// ------------------------------------------------------------------ clips, from the rig
// The game plays 'walk' by the distance walked at the speed in data.json (3.2 tiles/s): the rig's trot; the charge is
// the gallop at twice that ('gallop', the fastest of meta.gaits), and 'skid' the braking turn after it. 'attack' is the
// gore (the head down, then hooked up through the target, the blow at phase 0), 'ready' the lowered head held.
const SPEED = 3.2;
// The attack as the engine plays it (MODELS.md: its `hit` lands on the shot, 'ready' is held for the rest of the
// cooldown): the rig's attack loop played once from its ready phase round to it again (`from`: the rig phase the
// clip starts at), the blow at `hit` = 1 - from, in `k` of the cooldown, so the crouch shows between blows.
const CL = {
  idle: { rig: 'idle', seed: 0 }, idle_v1: { rig: 'idle', seed: 1 }, idle_v2: { rig: 'idle', seed: 2 },
  walk: { rig: QUAD.gaitFor(SPEED, P) }, walkslow: { rig: 'walk' }, gallop: { rig: 'gallop' }, skid: { rig: 'skid' },
  attack: { rig: 'attackGore', from: QUAD.clipInfo('attackGore', P).ready, k: 0.75 }, ready: { rig: 'attackGore', hold: QUAD.clipInfo('attackGore', P).ready },
  hit: { rig: 'hit', seed: 0 }, hit_v1: { rig: 'hit', seed: 2 }, death: { rig: 'death', seed: 0 }, death_v1: { rig: 'death', seed: 1 },
  turn_l: { rig: 'turnInPlace' }, rest: { rig: 'rest' }, sleep: { rig: 'sleep' }, lieDown: { rig: 'lieDown' }, getUp: { rig: 'getUp' },
  // blows on the move (MODELS.md attack_move, ready_move): the gore inside three trotting strides, one cooldown long
  // and seamless, so a chase of blow after blow plays it on without a fade; between blows the trot itself (the same
  // legs, by the ground covered) with the head down, the ears flat and the quills up
  // (attack_move is played by time, so its legs are right at one speed only: it is baked at three, _slow, itself and
  // _fast, listed in meta.moveStrikes for the engine to blend the two that bracket the unit's speed, as the gaits)
  attack_move: { rig: 'goreRun' }, attack_move_slow: { rig: 'goreRun', sp: 1.8 }, attack_move_fast: { rig: 'goreRun', sp: 4.2 }, ready_move: { rig: 'trot', o: { ready: 1 } },
};
// frames a second per clip (30 where not listed; a variant, idle_v1, as its clip): the fewest that keep the linear
// blend between baked frames within about 5% of the body's length of the true pose (node dev/anim_quadruped.js bake
// --model boar --target 0.05); idles at 6 or under, rests at 2, quick strikes and fast gaits at 30 or more
const FPS = { idle: 6, walkslow: 12, attack: 18, attack_move: 24, attack_move_slow: 24, attack_move_fast: 24, hit: 12, death: 26, turn_l: 10, rest: 2, sleep: 2, lieDown: 15, getUp: 15 };
// (the rig's clips by name, for dev/anim_quadruped.js bake)
export const RIGCLIPS = CL;
const clips = {};
for (const [name, c] of Object.entries(CL)) {
  const i = QUAD.clipInfo(c.rig, QUAD.lungeAt(P, c.sp)), fps = FPS[name.replace(/_v\d$/, '')] || 30;
  clips[name] = c.hold !== undefined ? { dur: 1, loop: true, frames: 2 } : { dur: i.dur * (c.k || 1), loop: !!i.loop && c.from === undefined, frames: Math.max(8, Math.min(240, Math.round(i.dur * fps))) };
  if (i.stride && c.hold === undefined) clips[name].dist = i.stride;
  if (i.turn) clips[name].turn = i.turn;
  if (i.hit !== undefined && c.hold === undefined) clips[name].hit = c.from !== undefined ? ((i.hit - c.from) % 1 + 1) % 1 : i.hit;
}

export const meta = {
  // (MODELS.md idleLong: left alone, it lies down to rest (lieDown: the forequarters first, then the hind), then sleeps;
  // any activity gets it up again (getUp: front first), from its sleep too
  idleLong: [{ after: 25, enter: 'lieDown', loop: 'rest', exit: 'getUp' }, { after: 70, loop: 'sleep', exit: 'getUp', blend: 2, wake: 0.35 }],
  id: 'boar', name: 'Thornback Boar', kind: 'unit', faction: 'court', class: 'medium', radius: 0.48, height: 0.62, speed: SPEED,
  stride: QUAD.stride(CL.walk.rig, P), clips, reach: P.attack.reach,
  moveStrikes: [{ clip: 'attack_move_slow', speed: 1.8 }, { clip: 'attack_move', speed: 2.9 }, { clip: 'attack_move_fast', speed: 4.2 }],
  gaits: [{ clip: 'walkslow', speed: P.gaits.walk.speed }, { clip: 'walk', speed: P.gaits.trot.speed }, { clip: 'gallop', speed: P.gaits.gallop.speed }],
  aoPose: ['idle', 0],
};

// ------------------------------------------------------------------ skin weights from the rig's bones
function segDist(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const L2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2] || 1e-9, t = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / L2));
  return Math.hypot(ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t);
}
function weigher(names, bias = {}, soft = 0.03) {
  return (x, y, z) => {
    const p = [x, y, z], w = [];
    for (const n of names) { const b = BONE[n], d = segDist(p, b.head, b.tail) + soft; w.push([n, (bias[n] || 1) / (d * d * d * d)]); }
    w.sort((a, b) => b[1] - a[1]);
    const o = {}; for (const [n, v] of w.slice(0, 4)) o[n] = v;
    return o;
  };
}
const top4 = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, 4));
const bodyW = weigher(['pelvis', 'spineH', 'spineF', 'chest', 'neck0', 'neck1', 'scapL', 'scapR', 'femL', 'femR'], { scapL: 0.35, scapR: 0.35, femL: 0.3, femR: 0.3, spineF: 1.3, spineH: 1.3 }, 0.05);
// the head takes over from the neck across the cheeks (z 0.29 to 0.36)
const mainW = (x, y, z) => {
  const k = Math.max(0, Math.min(1, (z - 0.29) / 0.07)), h = k * k * (3 - 2 * k);
  if (h >= 1) return { head: 1 };
  const o = bodyW(x, y, z); if (h <= 0) return o;
  let sum = 0; for (const n in o) sum += o[n];
  const out = {}; for (const n in o) out[n] = o[n] * (1 - h); out.head = (out.head || 0) + sum * h;
  return top4(out);
};
const W = { main: mainW, jaw: () => ({ jaw: 1 }), head: () => ({ head: 1 }),
  crest: weigher(['neck1', 'quill0', 'quill1', 'quill2', 'spineH'], { neck1: 0.5, spineH: 0.4 }, 0.02),
  tail: weigher(['pelvis', 'tail0', 'tail1'], { pelvis: 0.3 }, 0.02) };
for (const s of ['L', 'R']) {
  W['fore' + s] = weigher(['chest', 'scap' + s, 'hum' + s, 'rad' + s, 'metaF' + s, 'toeF' + s], { chest: 0.4 });
  W['hind' + s] = weigher(['pelvis', 'spineH', 'fem' + s, 'tib' + s, 'metaH' + s, 'toeH' + s], { pelvis: 0.5, spineH: 0.3 });
  W['ear' + s] = (x, y, z) => (y < A.CHAINS.ear[1].c[1] ? { head: 1 } : { ['ear' + s]: 1 });
}

// ------------------------------------------------------------------ geometry
function geom(K, pos, nor, uv, idx) {
  const T = K.THREE, g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  g.userData.keepNormals = true;
  return g;
}
// One island of a chain: rows along s, cols round (the seam column doubled for its UV); mirror: the right side's copy
function loft(K, isl, rows, cols, mat, weights, o = {}) {
  const ch = CHAINS[isl.chain], pos = [], nor = [], uv = [], idx = [], mir = o.mirror ? -1 : 1;
  for (let j = 0; j <= rows; j++) {
    const s = isl.s[0] + (isl.s[1] - isl.s[0]) * j / rows;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, q = A.surf(ch, s, A.angleOf(u)), t = A.uvOf(isl, s, u);
      pos.push(q.p[0] * mir, q.p[1], q.p[2]); nor.push(q.n[0] * mir, q.n[1], q.n[2]); uv.push(t[0], t[1]);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * (cols + 1) + i, b = a + 1, c = a + cols + 1, d = c + 1;
    if (mir > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  K.skin(geom(K, pos, nor, uv, idx), mat, (i, x, y, z) => weights(x, y, z), { label: 'boar.' + (o.label || isl.chain) });
}
function toCell(g, name) {
  const [x0, y0, x1, y1] = A.SPRITES[name], uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, x0 + (x1 - x0) * uv.getX(i), 1 - y1 + (y1 - y0) * uv.getY(i));
  return g;
}
// s along the trunk at which the back's top line reaches z
const sTop = (z) => { let lo = 0, hi = A.HEAD_AT / (CHAINS.main.length - 1); for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (A.surf(CHAINS.main, m, PI / 2).p[2] < z) lo = m; else hi = m; } return (lo + hi) / 2; };
// A patch laid over the trunk between z0 and z1 (front) and the angles a0..a1 round it (from -PI/2 under the belly
// through the left side, 0, to the top, PI/2): off(u, v) its height off the coat, u across (0 at a0), v from the
// front edge back. thick: a slab (outer face, inner face and its edges, for the bark), else one sheet.
function patch(K, o) {
  const { nu, nv, z0, z1, a0, a1, off, thick = 0, cell, mat, w, mirror } = o, mir = mirror ? -1 : 1;
  const [cx0, cy0, cx1, cy1] = A.SPRITES[cell], grid = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, q = A.surf(CHAINS.main, sTop(z1 + (z0 - z1) * v), a0 + (a1 - a0) * u), d = off(u, v);
    grid.push({ p: q.p.map((c, k) => c + q.n[k] * d), n: q.n, u, v, d });
  }
  const pos = [], nor = [], uv = [], idx = [], ws = [];
  const put = (p, n, tu, tv) => { pos.push(p[0] * mir, p[1], p[2]); nor.push(n[0] * mir, n[1], n[2]); uv.push(cx0 + (cx1 - cx0) * tu, 1 - (cy0 + (cy1 - cy0) * tv)); ws.push(w(p[0], p[1], p[2], tu, tv)); return pos.length / 3 - 1; };
  const face = (sign) => {
    const base = pos.length / 3;
    for (const g of grid) put(sign > 0 ? g.p : g.p.map((c, k) => c - g.n[k] * thick), sign > 0 ? g.n : g.n.map((c) => -c), o.uvT ? g.v : g.u, o.uvT ? g.u : g.v);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1, f = (sign > 0) === (mir > 0);
      if (f) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  };
  face(1);
  if (thick) {
    face(-1);
    // the edges: round the border, outer to inner (dark: the bark's furrow colour at the cell's corner)
    const ring = [];
    for (let i = 0; i <= nu; i++) ring.push(i); for (let j = 1; j <= nv; j++) ring.push(j * (nu + 1) + nu);
    for (let i = nu - 1; i >= 0; i--) ring.push(nv * (nu + 1) + i); for (let j = nv - 1; j >= 1; j--) ring.push(j * (nu + 1));
    ring.push(0);
    for (let k = 0; k < ring.length - 1; k++) {
      const g0 = grid[ring[k]], g1 = grid[ring[k + 1]], e = [g1.p[0] - g0.p[0], g1.p[1] - g0.p[1], g1.p[2] - g0.p[2]];
      const n0 = [e[1] * g0.n[2] - e[2] * g0.n[1], e[2] * g0.n[0] - e[0] * g0.n[2], e[0] * g0.n[1] - e[1] * g0.n[0]], l = Math.hypot(...n0) || 1, nn = n0.map((c) => -c / l);
      const a = put(g0.p, nn, 0.02, 0.5), b = put(g1.p, nn, 0.02, 0.5), c = put(g0.p.map((x, i) => x - g0.n[i] * thick), nn, 0.03, 0.5), d = put(g1.p.map((x, i) => x - g1.n[i] * thick), nn, 0.03, 0.5);
      if (mir > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
  }
  K.skin(geom(K, pos, nor, uv, idx), mat, (i) => ws[i], { label: o.label });
  return grid;
}
// A band round the body at z (the girth strap in the owner's colour), laid on the coat
function band(K, z, width, mat, N) {
  const pos = [], nor = [], uv = [], idx = [], ws = [], [x0, y0, x1, y1] = A.SPRITES.strap;
  for (let i = 0; i <= N; i++) for (const wd of [-0.5, 0.5]) {
    const q = A.surf(CHAINS.main, sTop(z + wd * width), A.angleOf(i / N)), p = q.p.map((c, k) => c + q.n[k] * 0.01);
    pos.push(...p); nor.push(...q.n); uv.push(x0 + (x1 - x0) * (wd + 0.5), 1 - y1 + (y1 - y0) * (i / N)); ws.push(W.main(...p));
  }
  for (let i = 0; i < N; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
  K.skin(geom(K, pos, nor, uv, idx), mat, (i) => ws[i], { label: 'boar.gear' });
}
// a thorn: a cone from its root at p along dir, on a bone (the barding's thorns ride the shoulders)
function thorn(K, p, dir, len, r, seg, mat, bone) {
  const T = K.THREE, g = toCell(new T.ConeGeometry(r, len, seg, 1, true), 'thorn'), d = new T.Vector3(...dir).normalize();
  const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d), c = new T.Vector3(...p).addScaledVector(d, len / 2);
  K.mesh(g, mat, { bone, space: 'model', pos: [c.x, c.y, c.z], q, label: 'boar.barding' });
}

// ------------------------------------------------------------------ build
export function build(K, { lod }) {
  const L = Math.max(0, lod), Lq = (a, b, c) => (L <= 0 ? a : L === 1 ? b : c), T = K.THREE;
  for (const b of SK.bones) {
    if (b.parent === null) continue;
    const ph = BONE[b.parent].head;
    K.bone(b.name, { parent: b.parent, pos: [b.head[0] - ph[0], b.head[1] - ph[1], b.head[2] - ph[2]] });
  }
  for (const page of A.PAGES) K.layer(A.layerName(page), { albedo: A.paintAlbedo(page), height: A.paintHeight(page), rough: A.paintRough(page) });
  K.layer(A.layerName('gear'), { albedo: A.paintGearAlbedo, team: A.paintGearTeam });
  const coat = (page) => K.M.custom({ name: 'boar.' + page, color: 0xffffff, rough: 0.85, layer: A.layerName(page), bump: 2.4, grime: 0.35, sheen: 0.35 });
  const mBody = coat('body'), mHead = coat('head');
  const mCloth = K.M.custom({ name: 'boar.cloth', color: 0xffffff, rough: 0.92, layer: A.layerName('gear'), team: 1, grime: 0.6, side: 'double', sheen: 0.2 });
  const mBark = K.M.custom({ name: 'boar.bark', color: 0xffffff, rough: 0.95, layer: A.layerName('gear'), grime: 0.5 });
  const mThorn = K.M.custom({ name: 'boar.thorn', color: 0xffffff, rough: 0.55, layer: A.layerName('gear'), grime: 0.2 });
  const mEye = K.M.custom({ name: 'boar.eye', color: 0xffffff, rough: 0.12, layer: A.layerName('gear'), grime: 0, ao: 0.6 });

  // the coat
  loft(K, ISLANDS.trunk, Lq(26, 14, 8), Lq(28, 16, 8), mBody, W.main, { label: 'trunk' });
  loft(K, ISLANDS.head, Lq(14, 8, 4), Lq(28, 16, 8), mHead, W.main, { label: 'head' });
  loft(K, ISLANDS.jaw, Lq(8, 4, 2), Lq(16, 10, 6), mHead, W.jaw, { label: 'jaw' });
  loft(K, ISLANDS.crest, Lq(12, 6, 4), Lq(10, 4, 3), mBody, W.crest, { label: 'crest' });
  if (L <= 1) loft(K, ISLANDS.tail, Lq(6, 3, 2), Lq(8, 5, 4), mBody, W.tail, { label: 'tail' });
  for (const side of ['L', 'R']) {
    const m = side === 'R';
    loft(K, ISLANDS.fore, Lq(16, 8, 5), Lq(10, 6, 4), mBody, W['fore' + side], { mirror: m, label: 'legs' });
    loft(K, ISLANDS.hind, Lq(16, 8, 5), Lq(10, 6, 4), mBody, W['hind' + side], { mirror: m, label: 'legs' });
    loft(K, ISLANDS.tusk, Lq(6, 4, 2), Lq(8, 5, 4), mHead, W.jaw, { mirror: m, label: 'tusks' });
    if (L <= 1) loft(K, ISLANDS.ear, Lq(4, 2, 2), Lq(8, 5, 4), mHead, (x, y, z) => W['ear' + side](x, y, z), { mirror: m, label: 'ears' });
    // the eye, half sunk in the face, on the head
    if (L <= 1) {
      const E = A.EYE, c = [E.p[0] * (m ? -1 : 1), E.p[1], E.p[2]], look = new T.Vector3(E.n[0] * (m ? -1 : 1), E.n[1], E.n[2]).normalize();
      const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), look);
      K.mesh(toCell(new T.SphereGeometry(E.r, Lq(10, 6, 4), Lq(8, 4, 3)), 'eye'), mEye, { bone: 'head', space: 'model', pos: c, q, label: 'boar.eyes' });
    }
  }

  // the barding: bark plates shingled over each shoulder (the front plate over the next, as a roof's), their lower
  // edges flaring out so the shoulders are the widest part from above, thorns out of their lower halves sideways and
  // back. At the far LODs one plate a side.
  const plates = L <= 0 ? [[0.1, 0.275, 2], [-0.01, 0.17, 1], [-0.12, 0.06, 0]] : [[-0.1, 0.275, 1]];
  const thorns = [];
  for (const side of [1, -1]) for (const [z0, z1, k] of plates) {
    const lift = 0.006 + 0.011 * k, flare = 0.04;
    const a0 = -0.12, a1 = 1.25 - 0.08 * (2 - k);
    const g = patch(K, { nu: Lq(7, 4, 3), nv: Lq(6, 4, 3), z0, z1, a0, a1, cell: 'bark', mat: mBark, mirror: side < 0, thick: L <= 1 ? 0.016 : 0, uvT: true, label: 'boar.barding',
      off: (u, v) => lift + 0.004 + flare * Math.pow(1 - u, 1.6) * (0.75 + 0.25 * Math.sin(v * PI)), w: (x, y, z) => bodyW(x * side, y, z) });
    // the big thorn out of the plate's lower middle, and (near) a few small ones
    const at = (u, v) => { const G = g[Math.round(v * Lq(6, 4, 3)) * (Lq(7, 4, 3) + 1) + Math.round(u * Lq(7, 4, 3))]; return G; };
    const big = at(0.3, 0.5);
    thorns.push({ p: [big.p[0] * side, big.p[1], big.p[2]], d: [big.n[0] * side * 0.9 + side * 0.15, 0.3 + big.n[1] * 0.3, -0.45], len: (0.075 + 0.02 * k) * (L <= 0 ? 1 : 1.2), r: 0.016 });
    if (L <= 0) for (const [u, v, s] of [[0.6, 0.25, 0.04], [0.55, 0.75, 0.035], [0.15, 0.8, 0.045], [0.85, 0.5, 0.03]]) { const G = at(u, v); thorns.push({ p: [G.p[0] * side, G.p[1], G.p[2]], d: [G.n[0] * side, G.n[1] + 0.2, G.n[2] - 0.5], len: s, r: 0.007 }); }
  }
  for (const t of thorns) thorn(K, t.p, t.d, t.len, t.r, Lq(t.r > 0.01 ? 7 : 5, 5, 4), mThorn, t.p[2] > 0.05 ? 'chest' : 'spineF');

  // the owner's colour: the saddle cloth over the hindquarters, hanging down both flanks (its hems ride the rig's
  // fringe bones, which lag behind the body's motion), and the girth strap just behind the shoulders
  const ca0 = -0.6, ca1 = PI + 0.6;
  patch(K, { nu: Lq(16, 8, 4), nv: Lq(8, 4, 2), z0: -0.35, z1: 0.0, a0: ca0, a1: ca1, cell: 'cloth', mat: mCloth, label: 'boar.gear',
    off: (u, v) => 0.012 + 0.03 * Math.max(0, Math.abs(u - 0.5) - 0.3) + 0.01 * v,
    w: (x, y, z, u) => {
      const o = W.main(x, y, z), side = u < 0.5 ? 'fringeL' : 'fringeR', k = Math.max(0, Math.min(1, (Math.abs(u - 0.5) - 0.22) / 0.2));
      if (k <= 0) return o; let sum = 0; for (const n in o) sum += o[n];
      const out = {}; for (const n in o) out[n] = o[n] * (1 - k); out[side] = sum * k; return top4(out);
    } });
  if (L <= 1) band(K, 0.005, 0.035, mCloth, Lq(28, 14, 8));
  K.socket('muzzle', { bone: 'head', pos: A.MOUTH });
}

// ------------------------------------------------------------------ pose: the rig's, onto the bones
export function pose(Pz, clip, phase) {
  const c = CL[clip] || CL.idle;
  const ph = c.hold !== undefined ? c.hold : c.from !== undefined ? ((c.from + phase) % 1 + 1) % 1 : c.reverse ? 1 - phase : phase;
  const res = QUAD.pose(c.rig, ph, QUAD.lungeAt(P, c.sp), Object.assign({ seed: c.seed || 0 }, c.o));
  for (const name in res) {
    const b = Pz.B[name], v = res[name]; if (!b) continue;
    if (v.t) { b.position.x += v.t[0]; b.position.y += v.t[1]; b.position.z += v.t[2]; }
    if (v.q) b.quaternion.set(v.q[0], v.q[1], v.q[2], v.q[3]);
    if (v.s) { if (typeof v.s === 'number') b.scale.multiplyScalar(v.s); else b.scale.set(b.scale.x * v.s[0], b.scale.y * v.s[1], b.scale.z * v.s[2]); }
    if (clip === 'turn_l' && name === 'root' && v.q) { const q = b.quaternion, n = Math.hypot(q.y, q.w) || 1; q.multiply(new Pz.K.THREE.Quaternion(0, -q.y / n, 0, q.w / n)); }
  }
}
