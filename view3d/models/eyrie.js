// The Skyroot Eyrie (Verdant Court aviary, size 3: Rocs, Owls, Glimmerwings), the owner's pick B of the block-outs:
// a dead giant on a rock stack. A stack of weathered limestone in three narrowing beds, two storeys high, and rooted
// on its top a great oak killed by lightning long ago, standing more than twice the stack's height: one tapering,
// twisting trunk, its root plate flared over the top bed and its roots gripping down the faces into the soil; four
// heavy limbs leave it at different heights and headings, fork, and end in shattered stubs; the crown is split, a
// charred scar spirals down from it, a hollow has rotted low on the front, and bark hangs loose in strips. In every
// fork sits a great nest of sticks: the biggest with a roc's chick in it, two with eggs, one an owl's. The rock below
// the nests is streaked white with droppings. Two withy ladders climb from the ground to the first bed and on to the
// top; a keeper's ledge has a feed basket and a perch pole. The owner's colour: two long banners hung from the lowest
// limb and a great dyed hide pegged down the stack's face.
//
// eyrieBuild(K, lod, moon) is shared with the Moonlit Eyrie (mooneyrie.js), the conversion of this same tree: there
// the wood is silvered, the eggs pearl, moth cocoons hang on silk under the limbs and glow faintly, and moonstone has
// pushed up through the stack; no floating orb.
//
// Clips: idle (the banners move, the chick bobs and gapes, a feather drifts down now and then), work (training: the
// chick calls hard, the banners stream, feathers fall faster), build (phase = progress: 0-50% the shared growth
// cocoon; then the stack heaves up, the snag grows from it, the limbs reach out, the nests are built, the banners).
// Damage: 20% the banners are torn, sticks fall; 35% the right limb has broken and lies at the foot with its nest,
// dust off the stack; 60% the crown has snapped and lies over the top bed, fire in the trunk's scar; 85% the snag
// is broken low, the front of the top bed has fallen, embers and heavy smoke.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'eyrie', name: 'Skyroot Eyrie', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.4, height: 4.1,
  clips: {
    idle: { dur: 8, loop: true, fps: 8 },
    work: { dur: 2, loop: true, fps: 15 },
    build: { dur: 1, loop: false, frames: 81 },
    // n-wing: the conversion into the Moonlit Eyrie (phase = its progress; mooneyrie.js takes over at REFIT_SWAP)
    refit: { dur: 1, loop: false, frames: 81 },
  },
  drivers: [{ bone: 'snag', channel: 'damage', axis: [0, 0, 1], rate: 0.2 }],
  variants: [D('d20', 0.2), D('d35', 0.35), D('d60', 0.6), D('d85', 0.85)],
};

const PI = Math.PI, TAU = PI * 2;
const { lerp, smooth } = C;
const SZ = -0.2;                                    // the stack's centre z (the front face toward the camera)
const TOP = 1.32;                                   // the top bed's surface
// the dead oak, in the snag bone's frame (its foot on the top bed): the trunk's axis, tapering and twisting; four
// heavy limbs leaving it at different heights and headings, each forking once before it ends in a shattered stub
// (each limb starts on the trunk's axis, so it grows out of the bark with a swollen collar, one surface with it)
const TRUNK = [[0, -0.05, 0], [0.015, 0.6, 0.01], [0.005, 1.2, -0.015], [0.03, 1.8, -0.025], [0.06, 2.28, -0.02]];
const LIMB = [
  { path: [[0.03, 0.82, 0.02], [0.35, 0.98, 0.18], [0.7, 1.1, 0.32], [1.0, 1.26, 0.42]], r: [0.2, 0.05], fork: [[0.55, 1.05, 0.26], [0.62, 1.33, 0.2], [0.66, 1.52, 0.12]], fall: 'd35' },
  { path: [[0, 1.28, 0], [-0.35, 1.42, -0.12], [-0.7, 1.48, -0.25], [-1.0, 1.66, -0.35]], r: [0.17, 0.045], fork: [[-0.52, 1.46, -0.19], [-0.6, 1.72, 0.0], [-0.62, 1.92, 0.08]], fall: 'd85' },
  { path: [[0.02, 1.68, -0.02], [0.3, 1.84, -0.3], [0.55, 1.94, -0.55], [0.72, 2.12, -0.75]], r: [0.14, 0.04], fork: [[0.42, 1.9, -0.42], [0.3, 2.14, -0.55], [0.25, 2.3, -0.62]], fall: 'd85' },
  { path: [[0.03, 1.98, 0], [-0.25, 2.13, 0.2], [-0.48, 2.28, 0.35], [-0.62, 2.46, 0.4]], r: [0.11, 0.035], fork: [[-0.36, 2.2, 0.28], [-0.42, 2.42, 0.18], [-0.46, 2.56, 0.12]], fall: 'd60' },
];
// a point a fraction f along a polyline
// (the limbs reach a third further out than their forks, thinning to their broken ends)
for (const lb of LIMB) { const sc = (p, k) => [p[0] * k, p[1], p[2] * k]; lb.path = lb.path.map((p, i) => sc(p, i < 2 ? 1 : 1 + 0.1 * i)); }
const along = (pts, f) => { const n = pts.length - 1, x = Math.min(n - 1e-6, Math.max(0, f * n)), k = Math.floor(x), u = x - k, a = pts[k], b = pts[k + 1]; return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; };
// the nests: in each limb's fork (the chick's in the lowest), [limb, size, kind]
const NESTS = [[0, 0.3, 'chick'], [1, 0.25, 'eggs'], [2, 0.23, 'owl'], [3, 0.19, 'eggs']];
const nestAt = (li) => { const f = LIMB[li].fork[0]; return [f[0], f[1] - 0.02, f[2]]; };

export function eyrieBuild(K, lod, moon) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(moon ? 191 : 91);
  const sp = moon ? 'moon' : 'dead';
  // n-wing: the dead giant's wood weathered darker than the parts' pale 'dead' bark, grey-brown in the furrows and
  // silvered on the ridges, so the snag reads against the pale limestone at the game camera (the Moonlit tree stays
  // silvered, a little deepened). Every bark part the tree's builders record passes through here.
  {
    const m0 = K.mesh, dk = moon ? [0.86, 0.88, 0.92] : [0.6, 0.56, 0.52];
    K.mesh = function (g, mat, o) {
      if (o && /barkLimb|rootFoot|brokenBough/.test(o.label || '') && g && g.attributes && g.attributes.color) {
        const Cc = g.attributes.color, P = g.attributes.position;
        for (let i = 0; i < Cc.count; i++) { const v = 0.9 + 0.2 * Math.sin(P.getX(i) * 31 + P.getY(i) * 7) * Math.sin(P.getZ(i) * 29 - P.getY(i) * 3); Cc.setXYZ(i, Cc.getX(i) * dk[0] * v, Cc.getY(i) * dk[1] * v, Cc.getZ(i) * dk[2] * v); }
        Cc.needsUpdate = true;
      }
      return m0.call(this, g, mat, o);
    };
  }
  // ---- bones
  K.bone('ground');
  K.bone('stack');
  K.bone('snag', { parent: 'stack', pos: [0.02, TOP - 0.06, SZ - 0.05] });
  K.bone('limbs', { parent: 'snag' });
  K.bone('crown', { parent: 'snag', pos: [0.06, 2.28, -0.02] });
  K.bone('nests', { parent: 'limbs' });
  K.bone('chick', { parent: 'nests' });
  K.bone('props');
  const banners = [], torn = [];
  // n-wing: two rocs perched on the limbs' broken ends (their heads turn on their own bones)
  const ROCS = [{ li: 0, yaw: 0.9, fall: 'd35' }, { li: 3, yaw: -0.5, fall: 'd60' }];
  ROCS.forEach((r, i) => { const e = LIMB[r.li].path[LIMB[r.li].path.length - 1]; K.bone('roc' + i, { parent: 'limbs', pos: [e[0] * 0.97, e[1] + LIMB[r.li].r[1] * 0.4, e[2] * 0.97], rot: [0, r.yaw, 0] }); K.bone('rocHead' + i, { parent: 'roc' + i, pos: [0, 0.33, 0.03] }); });
  const growth = C.growthCocoon(K, { w: 2.0, d: 1.7, h: 1.0, roots: L(10, 6, 0), seed: 93, lod: Math.min(2, lod + 1) }).growth;

  // ---- the stack: three beds of limestone narrowing upward, streaked white under the nests
  const nestXZ = NESTS.map(([li]) => { const e = nestAt(li); return [e[0] + 0.02, e[2] + SZ - 0.05]; });
  const guano = (x, y, z) => { let k = 0; for (const [nx, nz] of nestXZ) k = Math.max(k, Math.exp(-(((x - nx) / 0.09) ** 2)) * C.smooth((z - nz + 0.25) / 0.3)); return k; };
  const rock = (o) => C.limestone(K, Object.assign({ bone: 'stack', lod, beds: 0.14, stain: (x, y, z) => 0 }, o));
  const D3 = [3, 2, 1], D2 = [2, 1, 1];
  const beds = [];
  beds.push(rock({ pos: [0, 0.27, SZ], size: [1.2, 0.33, 0.98], box: 3, top: 0.8, cuts: 6, seed: 1, detail: D3 }));
  beds.push(rock({ pos: [0.06, 0.74, SZ - 0.05], size: [0.86, 0.3, 0.72], rot: [0, 0.3, 0], box: 3, top: 0.78, cuts: 6, seed: 2, detail: D3 }));
  beds.push(rock({ pos: [0, 1.12, SZ - 0.08], size: [0.58, 0.24, 0.5], rot: [0, -0.2, 0], box: 3, top: 0.75, cuts: 5, seed: 3, detail: D3, unless: 'd85' }));
  beds.push(rock({ pos: [-0.05, 1.04, SZ - 0.2], size: [0.5, 0.17, 0.36], rot: [0, -0.2, 0.1], box: 3, top: 0.75, cuts: 5, seed: 4, detail: D2, bit: 'd85' }));
  // (the fallen front of the top bed at 85%)
  for (let i = 0; i < L(6, 4, 2); i++) { const a = C.hash(i, 3), s = 0.1 + C.hash(i, 4) * 0.12; rock({ pos: [-0.4 + a * 0.8, s * 0.5, 0.5 + C.hash(i, 5) * 0.35], size: [s * 1.3, s * 0.8, s], rot: [a, i, 0.3], box: 2.4, cuts: 4, beds: 0, seed: 30 + i, detail: [1, 0, 0], bit: 'd85' }); }
  // droppings: white streaks down the faces under the nests, painted into the stack's colours
  const white = C.col(K, moon ? 0xe8ecf2 : 0xe2ddd0);
  for (const b of beds) { const g = b.geo; if (!g || !g.attributes.color) continue; const P = g.attributes.position, Cc = g.attributes.color; for (let i = 0; i < P.count; i++) { const k = guano(P.getX(i), P.getY(i), P.getZ(i)) * 0.85; if (k > 0.01) { const c = new T.Color(Cc.getX(i), Cc.getY(i), Cc.getZ(i)).lerp(white, k); Cc.setXYZ(i, c.r, c.g, c.b); } } Cc.needsUpdate = true; }
  // rubble, moss on the beds' tops, ferns at the foot
  [[-0.95, 0.35, 0.09], [1.0, 0.25, 0.08], [0.75, 0.6, 0.06], [-0.6, 0.62, 0.07], [1.1, -0.7, 0.1], [-1.15, -0.5, 0.08]].slice(0, L(6, 4, 0)).forEach(([x, z, s], i) => rock({ pos: [x, s * 0.5, z], size: [s * 1.3, s, s * 1.1], rot: [0, i, 0.2], box: 2, cuts: 4, beds: 0, seed: 20 + i, detail: [1, 0, 0], moss: 0.4 }));
  if (lod < 2) for (const [x, y, z, r] of [[-0.6, 0.6, -0.55, 0.2], [0.55, 0.6, -0.6, 0.18], [0.35, 1.02, -0.6, 0.14], [-0.45, 0.98, -0.2, 0.13]].slice(0, L(4, 2))) C.mossCushion(K, { bone: 'stack', pos: [x, y, z], r, seed: 40 + x * 10 | 0, lod });
  if (lod < 2) for (const [x, z, l] of [[-0.95, 0.15, 0.3], [0.95, 0.1, 0.26], [-0.55, 0.45, 0.22], [1.1, -0.45, 0.24], [-1.15, -0.95, 0.24]].slice(0, L(5, 3))) C.fern(K, { bone: 'ground', pos: [x, 0, z], rot: [0, x * 3, 0], fronds: L(7, 4), length: l, seed: 50 + (x * 10 | 0), lod });
  if (moon) {
    // moonstone pushed up through the stack: menhir-like shards from the beds' joints, faint runes
    [[0.55, 0.0, 0.15, 0.55, -0.2], [-0.62, 0.0, 0.0, 0.42, 0.25], [0.32, 0.5, -0.55, 0.38, 0.1], [-0.3, 0.92, 0.05, 0.3, -0.3]].slice(0, L(4, 2, 2)).forEach(([x, y, z, h, tilt], i) =>
      C.moonstone(K, { bone: 'stack', pos: [x, y, SZ + z + 0.35], rot: [0.1, i * 1.3, tilt], shape: 'menhir', size: [0.13, h, 0.1], runes: L(2, 1, 0), runeColor: 0xb8d8ff, seed: 60 + i, lod }));
    if (lod < 2) C.crystal(K, { bone: 'stack', pos: [-0.2, 0.05, 0.45], count: L(5, 3), height: 0.22, color: 0xcfe0ff, seed: 66, lod });
  }

  // ---- the dead giant: a great oak killed by lightning, rooted on the top bed. One tapering, twisting trunk; its root
  // plate flares over the bed and its roots run down the faces into the soil; four limbs grow out of it with
  // swollen collars, fork, and end in shattered stubs; the crown is split, a charred scar spirals down from it; a
  // hollow opens low on the front, and bark hangs loose in strips.
  const trunkR = (t) => lerp(0.36, 0.16, Math.pow(t, 0.85)) * (1 + C.smooth((0.14 - t) / 0.14) * 0.45);
  C.barkLimb(K, { bone: 'snag', path: TRUNK, r: trunkR, rough: L(0.025, 0.015, 0), nfreq: 3, species: sp, knots: 0, burls: L(1, 0, 0), moss: moon ? 0 : 0.15, lichen: moon ? 0 : 0.35, seed: 70, lod, unless: 'd85' });
  C.barkLimb(K, { bone: 'snag', path: TRUNK.slice(0, 3).concat([[0.0, 1.12, -0.02]]), r: (t) => trunkR(t * 0.5), species: sp, knots: 0, burls: 0, moss: 0.1, stub: true, seed: 72, lod, bit: 'd85' });
  // the split crown: two broken leaders and a splinter
  [[[0.06, -0.08, -0.02], [0.15, 0.22, 0.0], [0.22, 0.48, 0.04]], [[0.04, -0.08, -0.02], [-0.08, 0.18, -0.05], [-0.15, 0.36, -0.08]], [[0.05, -0.05, 0.0], [0.03, 0.12, 0.08], [0.02, 0.26, 0.12]]].slice(0, L(3, 3, 2)).forEach((p, k) =>
    C.barkLimb(K, { bone: 'crown', path: p, r: [[0.13, 0.08], [0.12, 0.07], [0.05, 0.02]][k], species: sp, knots: 0, burls: 0, stub: k < 2, seed: 74 + k, lod, unless: 'd60' }));
  // the scar: a charred furrow with pale split wood at its lips, spiralling down from the split
  if (lod < 2) {
    const pts = [], lip = []; for (let k = 0; k <= 16; k++) { const t = k / 16, y = lerp(2.25, 0.1, t), a = 0.6 + t * 3.2, r = trunkR(y / 2.3) * 1.0 + 0.004; const c = along(TRUNK, y / 2.33); pts.push([c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r]); lip.push([c[0] + Math.cos(a + 0.1) * (r + 0.004), y, c[2] + Math.sin(a + 0.1) * (r + 0.004)]); }
    const side = () => [0, 1, 0];
    K.mesh(C.strip(K, pts, (t) => 0.01 + 0.009 * Math.sin(t * PI), { steps: L(20, 10), side }), M.bark('oak', [1, 4]), { bone: 'snag', color: C.col(K, 0x17120f), label: 'scar', unless: 'd85' });
    K.mesh(C.strip(K, lip, 0.006, { steps: L(20, 10), side }), M.wood(), { bone: 'snag', color: C.col(K, moon ? 0xf0f4ff : 0xe0d2b0), label: 'scar', unless: 'd85' });
  }
  // long cracks running with the grain down the trunk
  if (lod < 2) {
    const CB = new C.Batch(K);
    [[1.0, 0.3, 1.5], [2.4, 0.2, 1.2], [3.6, 0.6, 1.9], [5.0, 0.4, 1.0], [4.3, 1.2, 2.1]].slice(0, L(5, 3)).forEach(([a, y0, y1], k) => {
      const pts = []; for (let j = 0; j <= 6; j++) { const y = lerp(y0, y1, j / 6), c = along(TRUNK, y / 2.33), r = trunkR(y / 2.3) + 0.003, aa = a + 0.08 * Math.sin(j * 1.7 + k); pts.push([c[0] + Math.cos(aa) * r, y, c[2] + Math.sin(aa) * r]); }
      CB.add(C.strip(K, pts, (t) => 0.006 + 0.008 * Math.sin(t * PI), { side: [-Math.sin(a), 0, Math.cos(a)], normal: [Math.cos(a), 0, Math.sin(a)], steps: 6 }), M.bark('oak'), { color: C.col(K, 0x1a1612) });
    });
    CB.flush({ bone: 'snag', label: 'cracks', unless: 'd85' });
  }
  // the hollow: a dark rotted opening low on the front with a rolled bark lip
  {
    const c = along(TRUNK, 0.5 / 2.33), r = trunkR(0.5 / 2.3), HB = new C.Batch(K);
    HB.add(new T.CircleGeometry(1, L(12, 8, 5)), M.bark('oak'), { pos: [c[0] + 0.02, 0.5, c[2] + r * 0.97], scale: [0.09, 0.17, 1], color: C.col(K, 0x0e0b09) });
    if (lod < 2) HB.add(new T.TorusGeometry(1, 0.18, 4, L(14, 8)), M.bark(sp === 'moon' ? 'oak' : 'oak'), { pos: [c[0] + 0.02, 0.5, c[2] + r * 0.95], scale: [0.1, 0.18, 0.1], color: C.col(K, moon ? 0xb8bcc2 : 0x7a7064) });
    HB.flush({ bone: 'snag', label: 'hollow', unless: 'd85' });
  }
  // loose bark hanging in curled strips from the trunk and the lowest limb
  if (lod < 2) {
    const LB = new C.Batch(K);
    [[0.75, 2.2], [1.35, 4.0], [1.62, 0.9], [0.32, 5.0]].slice(0, L(4, 2)).forEach(([y, a], k) => {
      const c = along(TRUNK, y / 2.33), r = trunkR(y / 2.3) + 0.012, pts = [];
      for (let j = 0; j <= 4; j++) { const u = j / 4; pts.push([c[0] + Math.cos(a) * (r + u * u * 0.08), y - u * 0.32, c[2] + Math.sin(a) * (r + u * u * 0.08)]); }
      LB.add(C.strip(K, pts, (t) => 0.05 * (1 - t * 0.5), { side: [-Math.sin(a), 0, Math.cos(a)], normal: [Math.cos(a), 0, Math.sin(a)], steps: 4, cup: 0.5 }), M.bark('oak', [1, 1]), { color: C.col(K, moon ? 0xaab0b8 : 0x6a5e50) });
    });
    LB.flush({ bone: 'snag', label: 'loose bark', unless: 'd85' });
  }
  // the roots: from the root plate over the beds' edges and down the faces into the soil
  const roots = [[[0.05, 0.02, 0.2], [0.08, -0.1, 0.4], [0.12, -0.42, 0.5], [0.16, -0.85, 0.62], [0.2, -1.25, 0.78]], [[-0.2, 0.02, 0], [-0.45, -0.1, 0.02], [-0.6, -0.48, 0.08], [-0.82, -1.25, 0.25]], [[0.2, 0.02, -0.05], [0.42, -0.1, -0.12], [0.55, -0.48, -0.18], [0.8, -1.25, -0.32]], [[0, 0.02, -0.2], [-0.08, -0.12, -0.38], [-0.12, -0.6, -0.5], [-0.18, -1.25, -0.62]]];
  roots.concat([[[0.15, 0.05, 0.15], [0.38, -0.02, 0.32], [0.48, -0.3, 0.42]], [[-0.15, 0.05, 0.12], [-0.36, -0.02, 0.3], [-0.45, -0.3, 0.38]], [[-0.15, 0.05, -0.12], [-0.35, -0.03, -0.3], [-0.42, -0.35, -0.4]]]).slice(0, L(7, 6, 2)).forEach((p, i) => C.barkLimb(K, { bone: 'snag', path: p, r: [0.15, 0.045], species: sp, knots: 0, burls: 0, moss: moon ? 0 : 0.3, seed: 80 + i, lod }));

  // n-wing: ivy has taken the dead giant's foot: trails of dark leaves climbing the roots and the lower trunk and
  // spilling down the stack's faces (the Moonlit Eyrie's ivy silvered); the one green thing on it, read from afar
  if (lod < 2) {
    const items = [], n = L(70, 40);
    for (let i = 0; i < n; i++) {
      const u = C.hash(i, 41), a = 0.4 + C.hash(i, 42) * 3.6 + (u > 0.5 ? 2.2 : 0), y = u < 0.55 ? lerp(0.0, 0.9, Math.pow(C.hash(i, 43), 1.4)) : -lerp(0.05, 1.1, C.hash(i, 44));
      const r = y >= 0 ? trunkR(y / 2.3) + 0.03 : lerp(0.32, 0.62, -y / 1.1) + 0.05, c = y >= 0 ? along(TRUNK, y / 2.33) : [0, 0, 0];
      items.push({ p: [c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r * (y >= 0 ? 1 : 0.85)], s: 0.13 + C.hash(i, 45) * 0.06, c: moon ? [0x8a9488, 0x9aa49a, 0x7a8478][i % 3] : [0x2e4a24, 0x3a5a2c, 0x2a4020][i % 3] });
    }
    C.leafCards(K, { bone: 'snag', items, species: 'broad', tint: moon ? 0x8a948a : 0x2e4a26, center: [0, 0.2, 0], radius: 0.8, seed: 46, lod, unless: 'd85' });
  }

  // ---- the limbs: each grows out of the trunk, forks once, and ends shattered
  LIMB.forEach((lb, i) => {
    C.barkLimb(K, { bone: 'limbs', path: lb.path, r: (t) => lerp(lb.r[0], lb.r[1] * 0.6, Math.pow(t, 0.6)) * (1 + C.smooth((0.1 - t) / 0.1) * 0.12), species: sp, knots: 0, burls: 0, moss: 0, lichen: moon ? 0 : 0.3, stub: true, seed: 100 + i, lod, unless: lb.fall });
    if (lod < 2) C.barkLimb(K, { bone: 'limbs', path: lb.fork, r: [lb.r[0] * 0.45, lb.r[1] * 0.7], species: sp, knots: 0, burls: 0, moss: 0, stub: true, seed: 110 + i, lod: lod + 1, unless: lb.fall });
    if (lod === 0) { const f = along(lb.path, 0.85), a = Math.atan2(f[2], f[0]) + 1.2; C.barkLimb(K, { bone: 'limbs', path: [f, [f[0] + Math.cos(a) * 0.16, f[1] + 0.1, f[2] + Math.sin(a) * 0.16]], r: [0.025, 0.01], species: sp, knots: 0, stub: true, seed: 120 + i, lod: 1, unless: lb.fall }); }
  });
  NESTS.forEach(([li, r, kind], i) => {
    const e = nestAt(li);
    C.stickNest(K, { bone: 'nests', pos: [e[0], e[1] - r * 0.3, e[2]], r, eggs: kind === 'eggs' ? 2 : 0, egg: moon ? 0xe8eef8 : 0xd8cdb4, silver: moon, seed: 120 + i, lod: lod === 2 && i === 3 ? 3 : lod, unless: LIMB[li].fall });
  });
  // the roc's chick in the big nest: a downy body, its head up and beak open (bobs on its bone)
  {
    const e = nestAt(0), cb = new C.Batch(K), down = C.col(K, moon ? 0xe6e8ee : 0xcfc2a6);
    K.bone('chickHead', { parent: 'chick', pos: [e[0], e[1] + 0.2, e[2]] });
    cb.add(new T.SphereGeometry(0.1, L(10, 6, 4), L(8, 5, 3)), M.fur([3, 3]), { pos: [e[0], e[1] + 0.1, e[2]], scale: [1, 0.85, 1.1], color: down });
    cb.flush({ bone: 'chick', label: 'chick', unless: 'd35' });
    const hb = new C.Batch(K);
    hb.add(new T.SphereGeometry(0.055, L(8, 5, 3), L(6, 4, 3)), M.fur([2, 2]), { pos: [0, 0.02, 0], color: down });
    hb.add(new T.ConeGeometry(0.022, 0.08, L(5, 4, 3)), M.horn(), { pos: [0, 0.01, 0.07], rot: [PI / 2 - 0.3, 0, 0], color: C.col(K, 0x3a3028) });
    if (lod === 0) for (const s of [1, -1]) hb.add(new T.SphereGeometry(0.009, 4, 3), M.horn(), { pos: [s * 0.03, 0.04, 0.035], color: C.col(K, 0x111111) });
    hb.flush({ bone: 'chickHead', label: 'chick', unless: 'd35' });
  }
  // the owl in its nest: a hunched round shape, ear tufts
  if (lod < 2) {
    const e = nestAt(2), ob = new C.Batch(K), c = C.col(K, moon ? 0xc8ccd4 : 0x8a7458);
    ob.add(new T.SphereGeometry(0.075, 8, 6), M.fur([2, 3]), { pos: [e[0], e[1] + 0.1, e[2]], scale: [1, 1.3, 0.95], color: c });
    for (const s of [1, -1]) ob.add(new T.ConeGeometry(0.015, 0.05, 4), M.fur(), { pos: [e[0] + s * 0.035, e[1] + 0.2, e[2]], color: c });
    if (lod === 0) for (const s of [1, -1]) ob.add(new T.SphereGeometry(0.014, 5, 4), M.glow(0xffc040, 0.2, 1.2), { pos: [e[0] + s * 0.025, e[1] + 0.15, e[2] + 0.065] });
    ob.flush({ bone: 'nests', label: 'owl', unless: 'd85' });
  }
  // moth cocoons on silk under the limbs (Moonlit): pale, glowing faintly from within
  if (moon) {
    const cc = new C.Batch(K), n = L(9, 5, 2);
    for (let i = 0; i < n; i++) {
      const li = i % 4, e = along(LIMB[li].path, 0.35 + C.hash(i, 7) * 0.55), drop = 0.12 + C.hash(i, 8) * 0.2;
      cc.add(C.sweep(K, [[e[0], e[1] - 0.04, e[2]], [e[0], e[1] - drop, e[2]]], 0.0025, { seg: 3, steps: 1, cap: false }), M.cord(), { color: C.col(K, 0xe8eef8) });
      cc.add(new T.SphereGeometry(0.034, L(7, 5, 4), L(6, 4, 3)), M.glow(0xd8e6ff, 0.0, 0.35, { color: 0xa8a49a, rough: 0.9, bump: 1.5 }), { pos: [e[0], e[1] - drop - 0.05, e[2]], scale: [0.7, 1.6, 0.7] });
      if (i < 3) K.light({ bone: 'limbs', pos: [e[0], e[1] - drop - 0.06, e[2]], color: 0xc8dcff, size: 0.4, day: 0.0, night: 0.22, flicker: 0.1 });
    }
    cc.flush({ bone: 'limbs', label: 'cocoons', unless: 'd85' });
  }

  // n-wing: the rocs perched on the limbs' ends: upright, wings folded, a pale head and a hooked beak; tawny (Moonlit:
  // silver-grey). Large enough to read at the game camera as birds, the Eyrie's own sign.
  ROCS.forEach((r, i) => {
    const B = new C.Batch(K), body = C.col(K, moon ? 0x9aa0ac : 0x7a5434), wing = C.col(K, moon ? 0x6e7482 : 0x4e3422), head = C.col(K, moon ? 0xe8ecf4 : 0xe6dcc4), seg = L(10, 7, 5);
    B.add(new T.SphereGeometry(0.085, seg, seg - 2), M.fur([2, 3]), { pos: [0, 0.17, 0], scale: [0.9, 1.45, 0.95], rot: [0.18, 0, 0], color: body });
    for (const s of [-1, 1]) B.add(new T.SphereGeometry(0.08, seg, seg - 2), M.fur([2, 4]), { pos: [s * 0.062, 0.16, -0.02], scale: [0.38, 1.55, 0.95], rot: [0.3, 0, s * 0.08], color: wing });
    B.add(new T.ConeGeometry(0.06, 0.2, L(6, 4, 3)).rotateX(PI), M.fur([1, 3]), { pos: [0, 0.03, -0.09], rot: [0.5, 0, 0], scale: [1, 1, 0.35], color: wing });
    if (lod < 2) for (const s of [-1, 1]) B.add(new T.CylinderGeometry(0.008, 0.01, 0.05, 4), M.horn(), { pos: [s * 0.025, 0.02, 0.02], color: C.col(K, 0xc8a040) });
    B.flush({ bone: 'roc' + i, label: 'roc', unless: r.fall });
    const H = new C.Batch(K);
    H.add(new T.SphereGeometry(0.052, seg, seg - 2), M.fur([2, 2]), { pos: [0, 0, 0], scale: [0.95, 1, 1.1], color: head });
    H.add(new T.ConeGeometry(0.016, 0.055, L(6, 4, 3)), M.horn(), { pos: [0, -0.008, 0.062], rot: [PI / 2 + 0.35, 0, 0], color: C.col(K, 0xd8b040) });
    if (lod === 0) for (const s of [-1, 1]) H.add(new T.SphereGeometry(0.008, 5, 4), M.glow(0xffc040, 0.3, 1.2), { pos: [s * 0.03, 0.012, 0.035] });
    H.flush({ bone: 'rocHead' + i, label: 'roc', unless: r.fall });
  });
  // n-wing: a tall pennant in the owner's colour on a pole lashed to the split crown, the Eyrie's mark from afar
  {
    const B = new C.Batch(K), top = [-0.14, 0.85, -0.05];
    B.add(C.sweep(K, [[-0.08, -0.15, -0.03], [-0.11, 0.35, -0.04], top], (t) => lerp(0.018, 0.01, t), { seg: L(5, 4, 3), steps: L(4, 2, 1) }), M.wood([1, 6]), { color: C.col(K, moon ? 0xc8ccd4 : 0x8a6c48) });
    if (lod < 2) for (const y of [-0.05, 0.12]) B.add(new T.TorusGeometry(0.03, 0.006, 3, L(8, 6)), M.cord(), { pos: [-0.09, y, -0.035], rot: [PI / 2, 0, 0], color: C.col(K, 0xd8ccb0) });
    B.add(new T.SphereGeometry(0.022, L(8, 6, 4), L(6, 4, 3)), moon ? M.moonsilver() : M.gold(), { pos: top });
    B.flush({ bone: 'crown', label: 'pennant pole', unless: 'd60' });
    banners.push(C.ribbon(K, { bone: 'crown', pos: [top[0], top[1] - 0.04, top[2]], length: 0.62, width: 0.1, twist: 0.4, lod, unless: 'd60' }).cloth);
  }
  // n-wing (Moonlit): the moon lashed between the split leaders: a great moonsilver crescent, glowing at night
  if (moon) {
    const B = new C.Batch(K), arc = Array.from({ length: 13 }, (_, k) => { const a = -PI * 0.2 + k / 12 * PI * 1.4; return [Math.cos(a) * 0.24, Math.sin(a) * 0.24, 0]; });
    B.add(C.sweep(K, arc, (t) => 0.008 + 0.04 * Math.sin(t * PI), { seg: L(8, 6, 4), steps: L(24, 12, 6) }), M.moonsilver(), { pos: [0.02, 0.42, 0.04], rot: [0, 0.35, PI * 0.42] });
    B.add(C.sweep(K, arc.map(([x, y]) => [x * 1.04, y * 1.04, 0.01]), (t) => 0.003 + 0.01 * Math.sin(t * PI), { seg: 3, steps: L(24, 12, 6), cap: false }), M.glow(0xd8e6ff, 0.15, 1.6, { color: 0xe8f0ff }), { pos: [0.02, 0.42, 0.04], rot: [0, 0.35, PI * 0.42] });
    if (lod < 2) for (const [x, y] of [[0.1, 0.15], [-0.06, 0.2]]) B.add(new T.TorusGeometry(0.035, 0.007, 3, L(8, 6)), M.cord(), { pos: [x, y, 0.03], rot: [PI / 2, 0, 0.4], color: C.col(K, 0xe0e4ec) });
    B.flush({ bone: 'crown', label: 'moon', unless: 'd60' });
    K.light({ bone: 'crown', pos: [0.02, 0.42, 0.1], color: 0xd0e0ff, size: 1.2, day: 0.12, night: 1.0, flicker: 0.04, unless: 'd60', label: 'moon' });
  }

  // ---- the keepers' way up: withy ladders, the ledge with a perch pole and a feed basket; the banners
  const ladder = (x0, z0, y0, x1, z1, y1, name) => {
    const B = new C.Batch(K), wood = C.col(K, 0x8a6c48), rungs = L(8, 4, 0);
    for (const s of [-1, 1]) B.add(C.sweep(K, [[x0 + s * 0.09, y0, z0], [x1 + s * 0.09, y1, z1]], 0.014, { seg: L(5, 4, 3), steps: 1 }), M.wood([1, 6]), { color: wood });
    for (let k = 1; k <= rungs; k++) { const t = k / (rungs + 1), x = lerp(x0, x1, t), y = lerp(y0, y1, t), z = lerp(z0, z1, t); B.add(C.sweep(K, [[x - 0.1, y, z], [x + 0.1, y, z]], 0.009, { seg: 4, steps: 1, cap: false }), M.wood(), { color: wood }); if (lod === 0) B.add(new T.TorusGeometry(0.014, 0.004, 3, 6), M.dye('cord'), { pos: [x - 0.09, y, z], rot: [0, PI / 2, 0] }); }
    B.flush({ bone: 'props', label: name });
  };
  ladder(0.55, 0.55, 0, 0.42, 0.3, 0.62, 'ladder');
  ladder(-0.12, 0.15, 0.55, -0.12, -0.08, 1.12, 'ladder');
  if (lod < 2) {
    const B = new C.Batch(K);
    B.add(C.sweep(K, [[0.62, 0.58, -0.05], [0.66, 0.92, -0.02], [0.7, 0.95, 0.2]], 0.014, { seg: 4, steps: 3 }), M.wood(), { color: C.col(K, 0x7a6248) });
    B.add(K.lathe([[0.0001, 0], [0.08, 0.01], [0.1, 0.1], [0.095, 0.11]], L(10, 7)), M.wattle([3, 1]), { pos: [-0.35, 0.6, 0.15], color: C.col(K, 0x9c7a50) });
    if (lod === 0) for (let i = 0; i < 3; i++) B.add(new T.SphereGeometry(0.035, 5, 4), M.leather(), { pos: [-0.35 + (i - 1) * 0.04, 0.7, 0.15], color: C.col(K, 0x6a3a2a) });
    B.flush({ bone: 'props', label: 'ledge' });
  }
  // the banners on the lowest limb, team-dyed, long; torn at 20%
  [[0.35, 'b0'], [0.62, 'b1']].forEach(([f, n], i) => {
    const e = along(LIMB[0].path, f + 0.1), p = [e[0], e[1] - lerp(0.12, 0.05, f), e[2] + 0.04];
    banners.push(C.banner(K, { bone: 'limbs', pos: p, rot: [0, -0.4, 0], w: 0.3, h: 1.15 - i * 0.2, seed: 140 + i, lod, unless: 'd20' }).cloth);
    torn.push(C.tornCloth(K, { bone: 'limbs', pos: p, rot: [0, -0.4, 0], w: 0.3, h: 0.5, team: true, strips: 3, seed: 144 + i, lod, bit: 'd20', unless: 'd35' }).cloth);
  });
  // the keepers' hanging: a great dyed hide pegged over the top bed's front edge and hanging down the stack's face
  {
    const pts = [], n = L(8, 5, 2); for (let k = 0; k <= n; k++) { const t = k / n, y = lerp(TOP + 0.02, 0.62, t), z = SZ + lerp(0.2, 0.62, Math.min(1, t * 1.6)) + 0.02 * Math.sin(t * 9); pts.push([0.05, y, z]); }
    const g = C.strip(K, pts, (t) => 0.3 - 0.05 * t, { side: [1, 0, 0], steps: n, cols: L(4, 2, 1), cup: -0.15, normal: [0, 0.3, 1] });
    K.mesh(g, M.dye('hide'), { bone: 'stack', label: 'hide', unless: 'd35' });
    if (lod === 0) for (const s of [-1, 1]) K.mesh(C.sweep(K, pts.map((p) => [p[0] + s * 0.27, p[1], p[2] + 0.005]), 0.008, { seg: 3, steps: n, cap: false }), M.cord(), { bone: 'stack', color: C.col(K, 0xd8ccb0), label: 'hide', unless: 'd35' });
    torn.push(C.tornCloth(K, { bone: 'stack', pos: [0.05, TOP, SZ + 0.24], w: 0.5, h: 0.4, team: true, strips: 4, seed: 148, lod, bit: 'd35', unless: 'd85' }).cloth);
  }
  // a lantern at the ledge (Moonlit: none; the cocoons light it)
  if (!moon) C.lantern(K, { bone: 'props', pos: [0.7, 0.95, 0.2], kind: 'amber', size: 0.02, cord: 0.06, seed: 150, lod, unless: 'd60' });

  // ---- the ground: earth trodden round the foot, sticks and feathers fallen, litter; damage
  {
    C.groundPatch(K, { bone: 'ground', r: [1.45, 1.35], color: moon ? 0x5e5a56 : 0x5e4c36, seed: 97, lod });
    C.litter(K, { bone: 'ground', pos: [0, 0, 0.1], r: 1.2, count: L(16, 8, 3), seed: 160, lod });
    if (lod < 2) { const B = new C.Batch(K); for (let i = 0; i < L(24, 10); i++) { const a = R() * TAU, r = 0.6 + R() * 0.7, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.9 + 0.1, l = 0.08 + R() * 0.14, b = R() * TAU; B.add(C.sweep(K, [[x, 0.01, z], [x + Math.cos(b) * l, 0.012, z + Math.sin(b) * l]], 0.006, { seg: 3, steps: 1, cap: false }), M.wood(), { color: C.col(K, moon ? 0xb8bcc4 : 0x6e5840) }); } B.flush({ bone: 'ground', label: 'sticks' }); }
  }
  C.brokenBough(K, { bone: 'ground', pos: [0.7, 0, 0.75], rot: [0, -0.5, 0], length: 0.95, r: 0.07, species: sp, leaves: 0, seed: 170, lod, bit: 'd35' });
  if (lod < 2) C.stickNest(K, { bone: 'ground', pos: [1.05, 0.16, 0.55], rot: [0.35, 0.4, 0.25], r: 0.28, silver: moon, seed: 171, lod: lod + 1, bit: 'd35' });
  C.brokenBough(K, { bone: 'stack', pos: [-0.1, TOP, SZ - 0.15], rot: [0, 0.6, -0.12], length: 1.05, r: 0.1, species: sp, leaves: 0, seed: 172, lod, bit: 'd60' });
  C.litter(K, { bone: 'ground', pos: [0, 0, 0.3], r: 1.1, count: L(10, 6, 3), seed: 173, lod, bit: 'd35' });
  if (lod < 2) C.embers(K, { bone: 'stack', pos: [0.1, TOP, SZ + 0.2], count: L(7, 4, 0), seed: 174, bit: 'd85' });
  K.emit('smoke', { bone: 'stack', pos: [0, 0.9, SZ + 0.45], area: [0.4, 0.3, 0.05], rate: 1.0, life: 2, size: [0.06, 0.3], speed: 0.05, rise: -0.04, color: 0xc8c0b0, alpha: 0.3, damage: [0.35, 1] });
  K.emit('fire', { bone: 'snag', pos: [0.15, 0.5, 0.2], area: [0.05, 0.3, 0.05], rate: 7, life: 0.6, size: [0.1, 0.03], speed: 0.3, damage: [0.6, 1] });
  K.emit('hurtsmoke', { bone: 'snag', pos: [0.1, 0.9, 0.1], rate: 1.5, life: 3.5, size: [0.15, 0.7], damage: [0.6, 1] });
  K.emit('hurtsmoke', { bone: 'stack', pos: [0, 1.1, SZ], rate: 2, life: 4, size: [0.2, 0.9], damage: [0.85, 1] });
  // feathers drifting down from the nests; fireflies (Moonlit: moths) at night
  // n-wing: the nests glow while an egg is being brooded (by day too)
  K.light({ bone: 'limbs', pos: [0.3, 0.2, 0.2], color: moon ? 0xd0dcff : 0xffe0a8, size: 1.3, day: 0.35, night: 0.8, when: 'work', built: [1, 1], damage: [0, 0.6], label: 'nests aglow' });
  K.emit('motes', { bone: 'limbs', pos: [0.3, 0.3, 0.2], area: [1.2, 0.4, 1.0], rate: { idle: 0.25, work: 4 }, life: 4, speed: 0.04, spread: 0.6, rise: -0.12, size: [0.04, 0.03], color: moon ? 0xf0f4ff : 0xe8dcc8, color2: moon ? 0xc8d4ff : 0xb8a888, alpha: 0.9, built: [1, 1], damage: [0, 0.6] });
  K.emit('fireflies', { bone: 'ground', pos: [0, 1.6, 0], area: [2.2, 1.4, 2.0], count: moon ? 14 : 8, rate: { idle: 1 }, size: [0.1, 0.14], color: moon ? 0xd8e6ff : 0xe0ffd0, color2: moon ? 0xffffff : 0x9dffb0, night: true, built: [1, 1], damage: [0, 0.35] });
  return { data: { growth, banners, torn, moon: !!moon } };
}
export function build(K, { lod }) { return eyrieBuild(K, lod, false); }

// n-wing: the conversion is a regrowth. The dead giant is drawn back down into the Court's cocoon (its own growth run
// backward, from whole to the closed husk at build progress 0.25, over the first REFIT_SWAP of the conversion); the
// Moonlit Eyrie's model takes over there (meta.refitSwap) and grows the silvered tree up out of the same husk as it
// splits into petals (build progress 0.25 to 1). Both are the build clip's pose, so they meet exactly.
export const REFIT_SWAP = 0.3;
export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  if (clip === 'refit') {
    const x = phase, p = d.moon ? 0.25 + Math.max(0, x - REFIT_SWAP) / (1 - REFIT_SWAP) * 0.75 : 1 - Math.min(1, x / REFIT_SWAP) * 0.75;
    return pose(P, 'build', p);
  }
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, phase);
    // the stack heaves up; the snag grows from it; the limbs reach out; the nests are built; the camp goes up
    const heave = smooth((k - 0.45) / 0.25);
    B.stack.position.y = -1.4 * (1 - heave); B.stack.scale.set(0.8 + 0.2 * heave, Math.max(tiny, heave), 0.8 + 0.2 * heave);
    B.ground.scale.set(s(0.5, 0.65), 1, s(0.5, 0.65));
    B.snag.scale.setScalar(s(0.66, 0.82)); B.limbs.scale.setScalar(s(0.74, 0.88)); B.nests.scale.setScalar(s(0.84, 0.94));
    B.props.scale.setScalar(s(0.88, 0.97)); B.chick.scale.setScalar(s(0.95, 1));
    for (let i = 0; i < 2; i++) B['roc' + i].scale.setScalar(s(0.96, 1));
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  const work = clip === 'work';
  // the chick: bobs and gapes, hard at work (being fed, calling)
  const ch = B.chickHead;
  if (ch) { const bob = work ? Math.max(0, Math.sin(w * 6)) : Math.max(0, Math.sin(w * 3)) * (phase > 0.4 && phase < 0.75 ? 1 : 0.2); ch.position.y += 0.03 * bob; ch.rotation.x = -0.5 * bob; ch.rotation.y = 0.4 * Math.sin(w * (work ? 2 : 1)); }
  for (const c of d.banners) C.clothPose(P, c, phase, work ? 0.9 : 0.5);
  // the perched rocs look about, in a few sharp turns a cycle; at work they bob and look down at the yard
  for (let i = 0; i < 2; i++) {
    const h = B['rocHead' + i], k = Math.floor(phase * 5 + i * 2.5), look = [0, 0.7, -0.5, 0.3, -0.8][k % 5];
    h.rotation.set(work ? 0.35 + 0.15 * Math.sin(w * 4 + i) : 0.05, look * (i ? -1 : 1), 0);
  }
  for (const c of d.torn) C.clothPose(P, c, phase, 0.5);
}
