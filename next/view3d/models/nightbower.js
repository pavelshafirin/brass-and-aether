// The Nightshade Bower (Verdant Court Veilblade hall, size 3), the owner's pick A of the block-outs: a tall pointed
// dome built as a real bender, cradled in the petals of a night-blooming flower. Long blackthorn poles are bent over
// and lashed together at the crown, and the frame is woven over in courses: dark withy stakes with a pale silvered
// weft going over and under them (a painted basket weave), each course's foot standing proud of the one below, two
// braided withy hoops girdling it. Round its foot eight great petals rise from the ground and curl outward at their
// tips, deep plum going to lilac at the edges, fine veins running up them that glow faintly violet at night; five
// more petals clasp the crown, dyed down their middles in the owner's colour (a star of his colour seen from above),
// and a moonsilver crescent is lashed to the bundled pole ends at the top. Nightshade climbs the gaps with pale star
// flowers and moonflower trumpets that open and glow after dark; witch-light lanterns hang from the lower petals' tips
// and moths circle them. The entrance is a real portal: two great black thorns rise from either side of the doorway
// and cross above it in a pointed arch, a crescent at the crossing and a lantern hung under it, a hood petal leans
// out over the opening, moonstone steps lead in, and the doorway (0.5 wide, 0.95 high: a person stoops through) is
// hung with a veil of violet-black gauze; the inside is dark and now and then eyes glint there. Two dark yews stand
// behind it, slim, to 2.4. At the front corners two thorn posts carry witch-light lanterns and the owner's pennants;
// mist lies low round the foot.
//
// Clips: idle (the veil and pennants stir, the lanterns sway, moths circle, eyes glint now and then), work (training:
// the veil billows as someone passes, the doorway glows, dusk motes rise, the mist thickens), build (phase =
// progress: 0-50% the shared growth cocoon; then the poles rise and bend over, the weave goes on course by course
// from the foot, the petals open out, the portal, posts and the yews last).
// Damage: 20% a crown petal torn away; 35% a hole burnt through the weave on the left showing the ribs, smouldering,
// the petals there withered brown, a lantern out; 60% the right yew has broken and fallen against the dome, the
// crescent is gone; 85% the upper dome has fallen in, broken pole ends stand above the lower courses, fire and smoke.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'nightbower', name: 'Nightshade Bower', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.35, height: 2.4,
  clips: {
    idle: { dur: 8, loop: true, fps: 12 },
    work: { dur: 3, loop: true, fps: 15 },
    build: { dur: 1, loop: false, frames: 81 },
  },
  variants: [D('d20', 0.2), D('d35', 0.35), D('d60', 0.6), D('d85', 0.85)],
};

const PI = Math.PI, TAU = PI * 2;
const { lerp, smooth, clamp } = C;
const DZ = -0.12, H = 1.95, RB = 1.04;            // the dome's centre z, height and base radius
const DA = PI / 2, DW = 0.27, DH = 0.95;          // the door: its heading (+z), half width, height
// the dome's profile: radius at height fraction t (a pointed dome: upright at the foot, drawn to a point)
const rad = (t) => Math.max(0.004, RB * Math.pow(Math.sin((1 - t) * PI / 2 + 1e-4), 0.85) * (1 - 0.12 * t));
const at = (t, a, out = 0) => { const r = rad(t) + out; return [Math.cos(a) * r, t * H, DZ + Math.sin(a) * r]; };
// the outward normal of the profile at t (in the plane of heading a)
const nrm = (t, a) => { const dt = 0.01, dr = (rad(Math.min(1, t + dt)) - rad(Math.max(0, t - dt))) / (2 * dt), ny = -dr / H, l = Math.hypot(1, ny); return [Math.cos(a) / l, ny / l, Math.sin(a) / l]; };
const doorHalfA = (t) => (t * H < DH + 0.08 ? (DW + 0.07) / rad(t) : 0);
const PETAL = { lo: [0, 0.5], top: [0.6, 0.995] };    // the petal tiers' spans in t (the weave shows between them)

// n-wing: the bower's own painted layers. The weave: four dark stakes and four pale silvered wefts a repeat, each
// going over and under in turn (u round the dome, v up it); the petal: fine veins fanning from the base to the tip and
// a pale midrib (u across, v along: the canvas top is the tip); its twin takes the owner's colour all over (laid as
// a narrower blade down the middle of a crown petal).
const weaveCells = (c, S, fn) => { const n = 4, w = S / n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) fn(i * w, j * w, w, (i + j) % 2 === 0); };
const weaveAlbedo = (c, S) => {
  c.fillStyle = '#100a12'; c.fillRect(0, 0, S, S);
  const stake = (x, y, w, top) => { const g = c.createLinearGradient(x + w * 0.2, 0, x + w * 0.8, 0); g.addColorStop(0, top ? '#2a1c26' : '#1a1218'); g.addColorStop(0.5, top ? '#4e3a48' : '#2a1e26'); g.addColorStop(1, top ? '#2a1c26' : '#1a1218'); c.fillStyle = g; c.fillRect(x + w * 0.22, y, w * 0.56, w); };
  const weft = (x, y, w, top) => { const g = c.createLinearGradient(0, y + w * 0.12, 0, y + w * 0.88); g.addColorStop(0, top ? '#5e5462' : '#2c2430'); g.addColorStop(0.45, top ? '#9a8ea0' : '#463c4c'); g.addColorStop(1, top ? '#4e4452' : '#241e28'); c.fillStyle = g; c.fillRect(x, y + w * 0.12, w, w * 0.76); };
  weaveCells(c, S, (x, y, w, wOver) => { if (wOver) { stake(x, y, w, false); weft(x, y, w, true); } else { weft(x, y, w, false); stake(x, y, w, true); } });
};
const weaveHeight = (c, S) => {
  c.fillStyle = '#000'; c.fillRect(0, 0, S, S);
  weaveCells(c, S, (x, y, w, wOver) => {
    const st = (v) => { c.fillStyle = v; c.fillRect(x + w * 0.22, y, w * 0.56, w); }, wf = (v) => { c.fillStyle = v; c.fillRect(x, y + w * 0.12, w, w * 0.76); };
    if (wOver) { st('#505050'); wf('#f0f0f0'); } else { wf('#505050'); st('#e0e0e0'); }
  });
};
const petalAlbedo = (c, S) => {
  c.fillStyle = '#d8d0dc'; c.fillRect(0, 0, S, S);
  c.lineCap = 'round';
  for (let k = -14; k <= 14; k++) {
    const x1 = S / 2 + k * S * 0.034, x0 = S / 2 + k * S * 0.012;
    c.strokeStyle = 'rgba(40,24,52,' + (0.28 + 0.12 * ((k + 20) % 3) / 2) + ')'; c.lineWidth = S * 0.006;
    c.beginPath(); c.moveTo(x0, S); c.quadraticCurveTo(x0 + (x1 - x0) * 0.3, S * 0.5, x1, S * 0.05); c.stroke();
  }
  c.strokeStyle = 'rgba(255,248,255,0.85)'; c.lineWidth = S * 0.018; c.beginPath(); c.moveTo(S / 2, S); c.lineTo(S / 2, 0); c.stroke();
};
const petalHeight = (c, S) => {
  c.fillStyle = '#808080'; c.fillRect(0, 0, S, S); c.lineCap = 'round';
  for (let k = -14; k <= 14; k++) { const x1 = S / 2 + k * S * 0.034, x0 = S / 2 + k * S * 0.012; c.strokeStyle = '#b0b0b0'; c.lineWidth = S * 0.008; c.beginPath(); c.moveTo(x0, S); c.quadraticCurveTo(x0 + (x1 - x0) * 0.3, S * 0.5, x1, S * 0.05); c.stroke(); }
  c.strokeStyle = '#ffffff'; c.lineWidth = S * 0.024; c.beginPath(); c.moveTo(S / 2, S); c.lineTo(S / 2, 0); c.stroke();
};
const petalTeam = (c, S) => { c.fillStyle = '#fff'; c.fillRect(0, 0, S, S); };

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(131), n3 = C.noise3(133);
  K.layer('bower.weave', { albedo: weaveAlbedo, height: weaveHeight });
  K.layer('bower.petal', { albedo: petalAlbedo, height: petalHeight });
  K.layer('bower.petalT', { albedo: petalAlbedo, height: petalHeight, team: petalTeam });
  // ---- bones
  K.bone('ground');
  K.bone('frame');                                  // the poles and hoops
  K.bone('thatch');
  K.bone('top', { parent: 'thatch', pos: [0, H, DZ] });
  K.bone('cloths');
  K.bone('door', { pos: [0, 0, DZ + RB] });
  K.bone('veil', { parent: 'door', pos: [0, DH + 0.02, 0.2] });
  K.bone('eyes', { parent: 'door', pos: [0.05, 0.62, -0.4] });
  K.bone('posts');
  K.bone('petals');
  K.bone('yewL', { pos: [-0.86, 0, -0.98] });
  K.bone('yewR', { pos: [0.88, 0, -0.95] });
  const growth = C.growthCocoon(K, { w: 2.0, d: 2.0, h: 1.2, roots: L(10, 6, 0), seed: 135, lod: Math.min(2, lod + 1) }).growth;

  // ---- the frame: blackthorn poles bent over and lashed at the crown; three hoops
  const NP = 10, thorn = 'yew';
  const poleA = (i) => DA + (i + 0.5) / NP * TAU;  // (no pole stands in the doorway)
  for (let i = 0; i < NP; i++) {
    const a = poleA(i), pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8 * 0.985; pts.push(at(t, a, 0.012 + 0.03 * Math.pow(t, 6))); }   // (under the weave; standing out only toward the crown, where they are bundled)
    pts.push([pts[8][0] * 0.4, H + 0.12, DZ + (pts[8][2] - DZ) * 0.4]);
    const left = Math.cos(a) < -0.3 && Math.sin(a) < 0.5;      // the left side, where the hole burns at 35%
    if (lod === 0 || (lod === 1 && i % 2 === 0)) C.barkLimb(K, { bone: 'frame', path: pts, r: [0.032, 0.016], species: thorn, knots: 0, burls: 0, moss: 0.05, lichen: 0.1, seed: 140 + i, lod: lod + 1, unless: 'd85' });
    // (85%: the broken stubs standing above the lower courses)
    if (i % 2 === 0 || lod === 0) C.barkLimb(K, { bone: 'frame', path: pts.slice(0, 4 + (i % 3)), r: [0.032, 0.024], species: thorn, knots: 0, burls: 0, stub: true, seed: 150 + i, lod: lod + 1, bit: 'd85' });
    if (lod === 0 && !left && i % 3 === 0) for (const t of [0.82]) { const p = at(t, a, 0.068); C.lashing(K, { bone: 'frame', pos: p, axis: [-Math.sin(a), 0, Math.cos(a)], r: 0.03, turns: 3, lod }); }
  }
  // two hoops girdling the weave above and below its open band: each a braid of two peeled withies, silver-pale, the
  // strands crossing over and under each other (what reads as woven at the game camera)
  if (lod < 2) [0.5, 0.645].forEach((t, j) => {
    const a0 = DA + doorHalfA(t) + 0.02, a1 = DA + TAU - doorHalfA(t) - 0.02, n = L(64, 30), turns = Math.round((a1 - a0) * rad(t) / 0.05);
    for (const ph of [0, PI]) {
      const pts = []; for (let k = 0; k <= n; k++) { const u = k / n, q = u * turns * PI + ph, p = at(t + 0.012 * Math.sin(q), lerp(a0, a1, u), 0.078 + 0.012 * Math.cos(q)); pts.push(p); }
      K.mesh(C.sweep(K, pts, 0.014, { seg: L(4, 3), steps: n, cap: false }), M.wood(), { bone: 'frame', label: 'hoop', color: C.col(K, ph ? 0x6e6270 : 0x847888), unless: j ? 'd85' : undefined });
    }
  });

  // ---- the thatch: courses of near-black leaves from the foot up, each course's butts standing proud
  const leafC = [C.col(K, 0x2c2834), C.col(K, 0x262c26), C.col(K, 0x34283a)];
  const weaveM = K.M.custom({ name: 'bower.weave', color: 0xffffff, layer: 'bower.weave', bump: 3, rough: 0.9, side: 'double' });
  const NC = L(9, 6, 3), segU = L(56, 28, 14), th = 0.035;
  const hole = [DA + PI * 0.62, DA + PI * 0.92], holeT = [0.25, 0.62];    // the burnt hole on the left
  const course = (c, a0, a1, tA, tB, bits) => {
    const t0 = tA, t1 = Math.min(1, tB + 0.05), pos = [], uv = [], cl = [], idx = [], nu = Math.max(2, Math.round(segU * (a1 - a0) / TAU));
    for (let i = 0; i <= nu; i++) {
      const a = lerp(a0, a1, i / nu);
      for (let j = 0; j <= 2; j++) {
        const t = j === 0 ? t0 : j === 1 ? t0 + 0.004 : t1, rag = (n3(a * 9, c * 3, 0) - 0.5) * 0.03;
        const out = (j === 0 ? th * 0.3 : j === 1 ? th : th * 0.3) + c * 0.003, n = nrm(t, a), p = at(t, a, 0);
        pos.push(p[0] + n[0] * out, p[1] + n[1] * out + (j === 0 ? rag - 0.02 : 0), p[2] + n[2] * out);
        // (the weave: twenty-six repeats round, so its stakes draw together toward the crown as a bender's do)
        uv.push((a - DA) / TAU * 26, (t * H - (j === 0 ? 0.02 : 0)) / 0.17);
        const k = (0.8 + n3(a * 7, t * 9, c) * 0.35) * (j === 0 ? 0.55 : 1), q = C.col(K, 0xd8ccd8).multiplyScalar(k); cl.push(q.r, q.g, q.b);
      }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 3; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals();
    K.mesh(g, weaveM, Object.assign({ bone: 'thatch', label: 'weave' }, bits));
  };
  for (let c = 0; c < NC; c++) {
    const tA = c / NC * 0.97, tB = (c + 1) / NC * 0.97, upper = tA >= 0.5 ? { unless: 'd85' } : {};
    // the sectors: the doorway left open below the lintel; the hole's sector apart from the rest, gone at 35%
    const dh = doorHalfA(tA), a0 = DA + dh, a1 = DA + TAU - dh;
    const inHole = tB > holeT[0] && tA < holeT[1];
    if (!inHole) course(c, a0, a1, tA, tB, upper);
    else {
      course(c, a0, hole[0], tA, tB, upper); course(c, hole[1], a1, tA, tB, upper);
      course(c, hole[0], hole[1], tA, tB, { unless: 'd35' });
    }
  }
  // the hole's charred rim and smouldering (35%)
  if (lod < 2) {
    const pts = []; for (let k = 0; k <= 14; k++) { const u = k / 14 * TAU, a = lerp(hole[0], hole[1], 0.5 + 0.5 * Math.cos(u) * 0.95), t = lerp(holeT[0], holeT[1], 0.5 + 0.5 * Math.sin(u) * 0.95); pts.push(at(t, a, th * 0.9)); }
    K.mesh(C.sweep(K, pts, 0.03, { seg: L(4, 3), steps: L(28, 14), cap: false }), M.wood(), { bone: 'thatch', color: C.col(K, 0x141010), label: 'charred', variant: 'd35' });
    C.embers(K, { bone: 'thatch', pos: at(holeT[0] + 0.02, (hole[0] + hole[1]) / 2, 0.02), count: L(5, 3, 0), seed: 170, bit: 'd35' });
  }
  // the top: the pole ends bundled and bound, the moonsilver crescent lashed to them
  {
    const B = new C.Batch(K);
    B.add(new T.CylinderGeometry(0.03, 0.07, 0.22, L(8, 6, 4)), M.bark('yew'), { pos: [0, 0.08, 0], color: C.col(K, 0x2a2220) });
    if (lod < 2) for (let i = 0; i < 3; i++) B.add(new T.TorusGeometry(0.062 - i * 0.01, 0.007, 4, L(10, 6)).rotateX(PI / 2), M.cord(), { pos: [0, 0.02 + i * 0.06, 0], color: C.col(K, 0x5a4a38) });
    B.flush({ bone: 'top', label: 'topknot', unless: 'd85' });
    const cr = new C.Batch(K);
    cr.add(C.sweep(K, Array.from({ length: 9 }, (_, k) => { const a = -PI * 0.15 + k / 8 * PI * 1.3; return [Math.cos(a) * 0.14, 0.32 + Math.sin(a) * 0.14, 0]; }), (t) => 0.006 + 0.022 * Math.sin(t * PI), { seg: L(6, 4, 3), steps: L(16, 8, 4) }), M.moonsilver(), { rot: [0, 0, PI * 0.35] });
    cr.add(C.sweep(K, [[0, 0.16, 0], [0, 0.22, 0]], 0.008, { seg: 4, steps: 1 }), M.moonsilver(), {});
    cr.flush({ bone: 'top', label: 'crescent', unless: 'd60' });
  }
  // nightshade climbing the ribs: violet leaf cards and pale star flowers, a few faintly lit at night
  if (lod < 2) {
    const items = [], stars = new C.Batch(K);
    for (let i = 0; i < NP; i++) {
      if (i % 2) continue; const a = poleA(i), n = L(14, 6);
      for (let k = 0; k < n; k++) { const t = 0.05 + (k / n) * 0.75 + C.hash(i, k) * 0.04, p = at(t, a + (C.hash(k, i) - 0.5) * 0.12, 0.08); items.push({ p, s: 0.13 + C.hash(i * 3, k) * 0.06 }); }
      if (lod === 0) for (let k = 0; k < 5; k++) { const t = 0.1 + k * 0.14, p = at(t, a + (C.hash(k, i + 9) - 0.5) * 0.14, 0.1); stars.add(new T.ConeGeometry(0.022, 0.012, 5), C.hash(k, i) < 0.35 ? M.glow(0xeee8ff, 0.0, 0.45, { color: 0xe8e2f0, rough: 0.7 }) : M.linen(), { pos: p, rot: [PI / 2 * 0.6, a, 0], color: C.col(K, 0xe6e0ee) }); }
    }
    C.leafCards(K, { bone: 'thatch', items, species: 'violet', center: [0, 0.9, DZ], radius: 1.3, seed: 175, lod, unless: 'd85' });
    if (lod === 0) stars.flush({ bone: 'thatch', label: 'stars', unless: 'd85' });
  }

  // ---- the petals: eight round the foot rising from the ground and curling out at their tips, five clasping the
  // crown (dyed down the middle in the owner's colour). Each is a cupped blade laid over the dome: deep plum at the
  // base going to lilac at the edges and tip, its veins painted; a glowing vein runs up the middle at night.
  const petalM = K.M.custom({ name: 'bower.petal', color: 0xffffff, layer: 'bower.petal', bump: 1.2, rough: 0.62, side: 'double', sheen: 0.4 });
  const petalTM = K.M.custom({ name: 'bower.petalT', color: 0xffffff, layer: 'bower.petalT', bump: 1.2, rough: 0.6, side: 'double', sheen: 0.35, team: 1 });
  const veinM = M.glow(0xc8a8ff, 0.0, 1.3, { color: 0x8a72a8, rough: 0.6 });
  const tips = [], cloths = [], torn = [];
  const petal = (a, tA, tB, W0, flare, o = {}) => {
    const n = L(10, 6, 3), cols = L(4, 2, 1), pts = [], nn = [];
    for (let k = 0; k <= n; k++) {
      const u = k / n, t = lerp(tA, tB, u), p = at(t, a, 0), q = nrm(t, a), off = (o.off ?? 0.06) + flare * Math.pow(u, 2.4);
      pts.push([p[0] + q[0] * off, p[1] + q[1] * off - (o.droop || 0) * Math.pow(u, 3), p[2] + q[2] * off]); nn.push(q);
    }
    const side = [-Math.sin(a), 0, Math.cos(a)], wf = (u) => W0 * (0.5 + 0.5 * Math.sin(PI * Math.min(1, u * 1.1))) * (1 - Math.pow(u, 5));
    const g = C.strip(K, pts, wf, { side, steps: n, cols, cup: o.cup ?? -0.35, normal: (u) => nn[Math.min(n, Math.round(u * n))] });
    // colour: plum at the base going to lilac at the edges and toward the tip; withered brown for a burnt petal
    const cl = [], c0 = C.col(K, o.burnt ? 0x2a1c14 : 0x3a2246), c1 = C.col(K, o.burnt ? 0x5a3e24 : 0x8e6cb0), c2 = C.col(K, o.burnt ? 0x4a3020 : 0xb898d0);
    for (let i = 0; i <= n; i++) for (let c = 0; c <= cols; c++) { const u = i / n, x = Math.abs(c / cols - 0.5) * 2, k = 0.85 + 0.3 * C.hash(i + (a * 13 | 0), c); const q = c0.clone().lerp(c1, Math.min(1, x * x * 0.8 + u * u * 0.35)).lerp(c2, Math.pow(u, 6) * 0.5).multiplyScalar(k); cl.push(q.r, q.g, q.b); }
    g.setAttribute('color', new T.Float32BufferAttribute(cl, 3));
    K.mesh(g, petalM, { bone: o.bone || 'petals', label: 'petal', unless: o.unless, variant: o.bit });
    // the owner's colour: a narrower blade laid down the petal's middle, dyed (the crown's star seen from above)
    if (o.team) {
      const tp = pts.map((p, k) => { const q = nn[k]; return [p[0] + q[0] * 0.008, p[1] + q[1] * 0.008, p[2] + q[2] * 0.008]; });
      const tg = C.strip(K, tp, (u) => wf(u) * 0.42, { side, steps: n, cols: 1, cup: 0, normal: (u) => nn[Math.min(n, Math.round(u * n))] });
      K.mesh(tg, petalTM, { bone: o.bone || 'petals', label: 'petal', unless: o.unless, variant: o.bit, color: C.col(K, 0xffffff) });
    }
    // the glowing vein up the middle (night-blooming: it lights after dark)
    if (lod < 2 && !o.burnt) K.mesh(C.sweep(K, pts.slice(0, n), 0.006, { seg: 3, steps: L(8, 4), cap: false }), veinM, { bone: o.bone || 'petals', label: 'vein', unless: o.unless, variant: o.bit });
    return pts[n];
  };
  {
    const NL = 8, inHoleA = (a) => { const r = ((a - hole[0]) % TAU + TAU) % TAU; return r < (hole[1] - hole[0]) + 0.15; };
    for (let i = 0; i < NL; i++) {
      const a = DA + 0.6 + i * (TAU - 1.2) / (NL - 1), w = 0.27 + 0.03 * C.hash(i, 3), tB = PETAL.lo[1] - 0.04 * C.hash(i, 5);
      if (inHoleA(a)) { petal(a, 0, tB, w, 0.2, { unless: 'd35' }); petal(a, 0, tB * 0.8, w * 0.85, 0.34, { burnt: true, droop: 0.12, bit: 'd35' }); }
      else tips.push({ p: petal(a, 0, tB, w, 0.2), a });
    }
    for (let i = 0; i < 5; i++) {
      const a = DA + PI / 5 + i / 5 * TAU;
      petal(a, PETAL.top[0], PETAL.top[1], 0.27, -0.03, { team: true, off: 0.05, cup: -0.3, bone: 'thatch', unless: i === 2 ? 'd20' : 'd85' });
    }
  }
  // moonflowers: pale trumpets in the gaps between the lower petals, shut by day, glowing faintly at night
  if (lod < 2) {
    const MF = new C.Batch(K), mfM = M.glow(0xf0eaff, 0.05, 0.9, { color: 0xeee8f4, rough: 0.7 });
    for (let i = 0; i < 8; i++) for (let k = 0; k < L(3, 2); k++) {
      const a = DA + 0.6 + (i + 0.5) * (TAU - 1.2) / 7, t = 0.12 + k * 0.13 + C.hash(i, k) * 0.05; if (i >= 7) continue;
      const p = at(t, a + (C.hash(k, i) - 0.5) * 0.15, 0.07), q = nrm(t, a);
      MF.add(new T.ConeGeometry(0.035, 0.07, L(6, 5), 1, true).translate(0, -0.035, 0), mfM, { pos: [p[0] + q[0] * 0.03, p[1], p[2] + q[2] * 0.03], q: new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), new T.Vector3(q[0], q[1] + 0.4, q[2]).normalize()) });
    }
    MF.flush({ bone: 'thatch', label: 'moonflowers', unless: 'd85' });
  }
  // lanterns hung from the lower petals' tips (not over the door), and moths circling three of them (close up)
  const lamps = [], moths = [];
  tips.forEach(({ p, a }, i) => {
    if (i % 2) return;
    const hang = [p[0], p[1] - 0.02, p[2]];
    lamps.push(C.lantern(K, { bone: 'petals', pos: hang, kind: 'violet', size: 0.026, cord: 0.12, seed: 300 + i, lod: L(1, 2, 2), unless: 'd85' }).bones.swing);
    if (moths.length < 3) {      // (on every LOD: the skeleton is the same on all)
      const nm = 'moth' + moths.length; K.bone(nm, { parent: 'petals', pos: [hang[0], hang[1] - 0.12, hang[2]] });
      const w = C.insectWing(K, { bone: nm, kind: 'moth', span: 0.035, side: 1, lod: Math.max(1, lod) }), w2 = C.insectWing(K, { bone: nm, kind: 'moth', span: 0.035, side: -1, lod: Math.max(1, lod) });
      moths.push({ bone: nm, c: [hang[0], hang[1] - 0.12, hang[2]], w: [w.wing, w2.wing], k: moths.length });
    }
  });

  // ---- the door: a portal of two great black thorns crossing above the doorway, a hood petal leaning out over it,
  // moonstone steps, a lantern under the crossing; the dark inside behind it, eyes now and then
  {
    const B = new C.Batch(K), z0 = -0.12;
    for (const s of [-1, 1]) {
      const path = [[s * 0.4, 0, 0.16], [s * 0.43, 0.45, 0.17], [s * 0.38, 0.95, 0.19], [s * 0.2, 1.3, 0.18], [-s * 0.04, 1.47, 0.15], [-s * 0.16, 1.56, 0.12]];
      // (black thorn wood, darker than any bark the parts paint: a plain sweep in the topknot's colour)
      B.add(C.sweep(K, path, (t) => lerp(0.06, 0.012, Math.pow(t, 0.8)), { seg: L(8, 6, 4), steps: L(24, 12, 5) }), M.bark('yew', [1, 4]), { color: (x, y, z) => C.col(K, 0x3a2e2a).multiplyScalar(0.8 + 0.4 * n3(x * 20, y * 20, z * 20)) });
      C.rootFoot(K, { bone: 'door', pos: [s * 0.4, 0.01, 0.16], r: 0.06, roots: L(3, 2, 0), reach: 0.12, height: 0.14, species: 'yew', seed: 183 + s, lod });
      // thorns along the outer side of each
      if (lod < 2) { const TB = new C.Batch(K); for (let k = 0; k < L(9, 4); k++) { const t = 0.1 + k * 0.085, i = Math.min(4, Math.floor(t * 5)), f = t * 5 - i, p = path[i].map((v, j) => lerp(v, path[i + 1][j], f)); TB.add(new T.ConeGeometry(0.012, 0.07, 4), M.horn(), { pos: [p[0] + s * 0.04, p[1], p[2]], rot: [0, 0, -s * (1.1 + 0.3 * C.hash(k, s + 2))], color: C.col(K, 0x2e2622) }); } TB.flush({ bone: 'door', label: 'thorns' }); }
    }
    // the inner frame: a bent pole round the opening itself
    const arch = (z, w) => { const pts = [[w, 0, z], [w, DH * 0.6, z]]; for (let k = 1; k < 8; k++) { const u = k / 8 * PI; pts.push([Math.cos(u) * w, DH * 0.7 + Math.sin(u) * (DH * 0.33), z]); } pts.push([-w, DH * 0.6, z], [-w, 0, z]); return pts; };
    B.add(C.sweep(K, arch(0.06, DW + 0.04), 0.028, { seg: L(6, 4, 3), steps: L(24, 12, 6) }), M.bark('yew', [1, 4]), { color: C.col(K, 0x3e322c) });
    // the hood petal: from the dome above the doorway out over it, cupped, the owner's colour down its middle
    {
      const pts = [[0, DH + 0.34, -0.22], [0, DH + 0.42, -0.02], [0, DH + 0.36, 0.16], [0, DH + 0.18, 0.3]], n = L(8, 5, 2);
      const g = C.strip(K, pts, (u) => (0.26 + 0.1 * Math.sin(PI * u)) * (1 - Math.pow(u, 3)), { side: [1, 0, 0], steps: n, cols: L(6, 3, 2), cup: 0.7, normal: [0, 1, 0.3] });
      const cl = [], c0 = C.col(K, 0x3a2246), c1 = C.col(K, 0x8e6cb0); for (let i = 0; i <= n; i++) for (let c = 0; c <= L(6, 3, 2); c++) { const x = Math.abs(c / L(6, 3, 2) - 0.5) * 2, q = c0.clone().lerp(c1, x * x * 0.8 + (i / n) ** 2 * 0.3); cl.push(q.r, q.g, q.b); }
      g.setAttribute('color', new T.Float32BufferAttribute(cl, 3));
      B.raw(g, petalM);
      if (lod < 2) B.raw(C.sweep(K, pts.slice(0, 3).map(([x, y, z]) => [x, y + 0.012, z]), 0.006, { seg: 3, steps: L(8, 4), cap: false }), veinM);
    }
    // moonstone steps up to the threshold
    C.moonstone(K, { bone: 'door', shape: 'slab', size: [0.5, 0.04, 0.18], pos: [0, 0.0, 0.2], runes: L(2, 1, 0), seed: 186, lod });
    C.moonstone(K, { bone: 'door', shape: 'slab', size: [0.4, 0.035, 0.15], pos: [0.02, 0.0, 0.4], rot: [0, 0.08, 0], runes: 0, seed: 187, lod });
    // the dark inside: a deep pocket behind the doorway, the trodden floor going in
    B.add(new T.PlaneGeometry(DW * 2 + 0.1, DH + 0.05), K.M.custom({ name: 'bower.dark', color: 0x07060a, rough: 1 }), { pos: [0, DH / 2 + 0.03, -0.35] });
    for (const s of [-1, 1]) B.add(new T.PlaneGeometry(0.4, DH + 0.05), K.M.custom({ name: 'bower.dark', color: 0x07060a, rough: 1 }), { pos: [s * (DW + 0.02), DH / 2 + 0.03, -0.15], rot: [0, -s * PI / 2, 0] });
    B.add(new T.PlaneGeometry(DW * 2 + 0.1, DH * 0.2), K.M.custom({ name: 'bower.dark', color: 0x07060a, rough: 1 }), { pos: [0, DH + 0.02, -0.15], rot: [PI / 2, 0, 0] });
    B.flush({ bone: 'door', label: 'door' });
    // the crescent at the crossing and the lantern hung under it
    const cr = new C.Batch(K);
    cr.add(C.sweep(K, Array.from({ length: 9 }, (_, k) => { const a = -PI * 0.15 + k / 8 * PI * 1.3; return [Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0]; }), (t) => 0.004 + 0.014 * Math.sin(t * PI), { seg: L(6, 4, 3), steps: L(12, 6, 3) }), M.moonsilver(), { pos: [0, 1.6, 0.14], rot: [0, 0, PI * 0.35] });
    cr.flush({ bone: 'door', label: 'portal crescent', unless: 'd60' });
    lamps.push(C.lantern(K, { bone: 'door', pos: [0, 1.4, 0.18], kind: 'violet', size: 0.03, cord: 0.16, seed: 189, lod: L(1, 2, 2), unless: 'd85' }).bones.swing);
    // eyes that glint in the dark
    if (lod < 2) { const E = new C.Batch(K); for (const s of [-1, 1]) E.add(new T.SphereGeometry(0.01, 5, 4), M.glow(0xc8b0ff, 0.6, 1.4), { pos: [s * 0.03, 0, 0] }); E.flush({ bone: 'eyes', label: 'eyes' }); }
  }
  // the veil: strips of dark gauze, night violet to black, hung close from the porch arch: uneven lengths, ragged
  // ends, gaps between them where the dark and the eyes show, two drawn aside to the jambs (not the owner's colour)
  for (let k = 0; k < 9; k++) {
    const n = 9, aside = k === 0 || k === 8, x0 = lerp(-DW + 0.02, DW - 0.02, k / (n - 1)), x = aside ? Math.sign(x0) * (DW + 0.02) : x0 + (C.hash(k, 5) - 0.5) * 0.02;
    const y = Math.sqrt(Math.max(0, 1 - (x / (DW + 0.04)) ** 2)) * DH * 0.33 - DH * 0.33;
    const len = (DH - 0.08 + y) * (0.62 + 0.38 * C.hash(k, 3));
    cloths.push(C.ribbon(K, { bone: 'veil', pos: [x, y, aside ? -0.02 : 0], rot: aside ? [0, 0, -Math.sign(x) * 0.12] : [0, 0, 0], length: len, width: (DW * 2 / n) * (aside ? 0.9 : 0.5 + 0.25 * C.hash(k, 6)), twist: 0.3 * (C.hash(k, 4) - 0.5), team: 0, color: [0x2a1c34, 0x1a1420, 0x221a2c][k % 3], shade: 1, lod, unless: k % 3 === 1 ? 'd20' : 'd85' }).cloth);
  }

  // ---- the thorn posts with witch-light lanterns and pennants
  for (const s of [-1, 1]) {
    const x = s * 0.82, z = 0.98;
    C.barkLimb(K, { bone: 'posts', path: [[x, 0, z], [x + s * 0.01, 0.5, z], [x - s * 0.02, 1.0, z + 0.02], [x - s * 0.08, 1.12, z + 0.04]], r: [0.03, 0.016], species: thorn, knots: 2, burls: 0, moss: 0.1, seed: 190 + s, lod });
    if (lod === 0) { const B = new C.Batch(K); for (let k = 0; k < 7; k++) { const y = 0.15 + k * 0.13, a = k * 2.3; B.add(new T.ConeGeometry(0.008, 0.05, 4), M.horn(), { pos: [x + Math.cos(a) * 0.03, y, z + Math.sin(a) * 0.03], rot: [Math.sin(a) * 1.3, 0, -Math.cos(a) * 1.3], color: C.col(K, 0x3a302a) }); } B.flush({ bone: 'posts', label: 'thorns' }); }
    C.lantern(K, { bone: 'posts', pos: [x - s * 0.08, 1.1, z + 0.04], kind: 'violet', size: 0.024, cord: 0.07, seed: 195 + s, lod, unless: s < 0 ? 'd35' : 'd85' });
    if (s < 0) C.lantern(K, { bone: 'posts', pos: [x - s * 0.08, 1.1, z + 0.04], kind: 'violet', size: 0.024, cord: 0.07, cracked: true, seed: 197, lod, bit: 'd35' });
    cloths.push(C.ribbon(K, { bone: 'posts', pos: [x, 0.95, z + 0.03], length: 0.5, width: 0.09, twist: 0.5, lod, unless: 'd20' }).cloth);
  }

  // ---- the yews: slim, dark, close-needled
  const yew = (bone, h, seed, bits) => {
    C.barkLimb(K, Object.assign({ bone, path: [[0, -0.02, 0], [0.02, h * 0.3, 0], [-0.01, h * 0.62, 0.01], [0, h * 0.9, 0]], r: [0.09, 0.03], species: 'yew', knots: L(2, 1, 0), burls: L(1, 0, 0), moss: 0.3, seed, lod }, bits));
    const items = [], n = L(150, 150, 150); for (let i = 0; i < n; i++) { const u = C.hash(i, seed), y = lerp(h * 0.25, h, Math.pow(u, 0.8)), w = 0.34 * Math.pow(1 - (y - h * 0.25) / (h * 0.75), 0.7) + 0.04, a = C.hash(i, seed + 1) * TAU, k = Math.pow(C.hash(i, seed + 2), 0.3); items.push({ p: [Math.cos(a) * w * k, y, Math.sin(a) * w * k * 0.9], s: 0.3 + C.hash(i, seed + 3) * 0.12, c: [0x22301f, 0x1c2a1c, 0x2a3826][i % 3] }); }
    C.leafCards(K, Object.assign({ bone, items, species: 'needle', tint: 0x23342a, center: [0, h * 0.62, 0], radius: h * 0.45, seed: seed + 5, lod }, bits));
  };
  yew('yewL', 2.4, 200, {});
  yew('yewR', 2.25, 210, { unless: 'd60' });
  // (60%: the right yew broken at the foot and fallen against the dome, its stump left)
  K.bone('yewFall', { parent: 'yewR', pos: [0.0, 0.1, 0], rot: [0.45, 0, 0.3] });
  yew('yewFall', 2.1, 220, { bit: 'd60' });
  C.barkLimb(K, { bone: 'yewR', path: [[0, 0.0, 0], [0.01, 0.2, 0]], r: [0.09, 0.085], species: 'yew', knots: 0, stub: true, seed: 225, lod, bit: 'd60' });

  // ---- the ground: dark earth trodden to the door, litter; mist; damage
  {
    C.groundPatch(K, { bone: 'ground', r: [1.45, 1.4], color: 0x332c2a, seed: 228, lod });
    C.groundTrail(K, { bone: 'ground', path: [[0, DZ + RB + 0.1], [0.04, 1.15], [0.08, 1.38]], w: (t) => 0.24 - 0.06 * t, color: 0x4a3e34, seed: 229, lod });
    C.litter(K, { bone: 'ground', pos: [0, 0, 0.1], r: 1.25, count: L(16, 8, 3), seed: 230, lod });
    if (lod < 2) for (const [x, z] of [[-1.15, 0.55], [1.2, 0.4], [-0.45, -1.2]].slice(0, L(3, 2))) C.fern(K, { bone: 'ground', pos: [x, 0, z], rot: [0, x * 3, 0], fronds: L(6, 4), length: 0.24, seed: 235 + (x * 10 | 0), lod });
    if (lod < 2) C.toadstool(K, { bone: 'ground', pos: [0.55, 0, 1.1], count: L(4, 2), cap: 0.03, height: 0.05, seed: 238, lod });
  }
  C.litter(K, { bone: 'ground', pos: [0, 0, 0.4], r: 1.1, count: L(10, 6, 3), seed: 240, lod, bit: 'd35' });
  if (lod < 2) C.embers(K, { bone: 'ground', pos: [0, 0.02, DZ + 0.2], count: L(8, 4, 0), seed: 241, bit: 'd85' });
  K.emit('smoke', { bone: 'ground', pos: [0, 0.04, 0.2], area: [2.2, 0.02, 2.0], rate: { idle: 1.2, work: 2.8 }, life: 5, size: [0.35, 0.6], speed: 0.03, spread: 0.3, rise: 0.0, color: 0x6a5a80, alpha: 0.07, built: [1, 1], damage: [0, 0.6] });
  K.emit('smoke', { bone: 'thatch', pos: at(0.45, (hole[0] + hole[1]) / 2, 0.05), rate: 1.2, life: 2.4, size: [0.06, 0.3], speed: 0.06, rise: 0.12, color: 0x8a8078, alpha: 0.3, damage: [0.35, 0.85] });
  K.emit('fire', { bone: 'ground', pos: [0, 0.35, DZ], area: [0.7, 0.2, 0.6], rate: 10, life: 0.7, size: [0.12, 0.03], speed: 0.35, spread: 0.08, damage: [0.85, 1] });
  K.emit('hurtsmoke', { bone: 'ground', pos: [0, 1.0, DZ], rate: 2, life: 4, size: [0.2, 0.9], damage: [0.6, 1] });
  K.emit('fireflies', { bone: 'ground', pos: [0, 1.0, 0], area: [2.2, 1.0, 2.0], count: 8, rate: { idle: 1 }, size: [0.08, 0.12], color: 0xd8c8ff, color2: 0xa08cff, night: true, built: [1, 1], damage: [0, 0.35] });
  // n-wing: while it works the veil's doorway glows violet and dusk motes rise off the dome
  K.light({ bone: 'ground', pos: [0, 0.45, DZ + RB + 0.1], color: 0xb48cff, size: 1.1, day: 0.45, night: 1.1, when: 'work', built: [1, 1], unless: 'd60', label: 'door glow' });
  K.emit('motes', { bone: 'ground', pos: [0, H * 0.7, DZ], area: [0.8, 0.4, 0.8], rate: { work: 5, idle: 0 }, life: 3.5, speed: 0.06, spread: 0.5, rise: 0.12, size: [0.05, 0.03], color: 0xd8c8ff, color2: 0x9a7cff, built: [1, 1], unless: 'd60', label: 'dusk motes' });
  return { data: { growth, cloths, torn, lamps, moths } };
}

export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, phase);
    // the poles rise and bend over; the thatch goes on from the foot; the cloths, the door, the posts, the yews
    B.ground.scale.set(s(0.5, 0.62), 1, s(0.5, 0.62));
    B.frame.scale.set(1, s(0.55, 0.7), 1);
    B.thatch.scale.set(1, s(0.66, 0.84), 1);
    B.door.scale.setScalar(s(0.78, 0.86)); B.cloths.scale.setScalar(s(0.84, 0.9));
    B.petals.scale.set(s(0.72, 0.86), s(0.7, 0.84), s(0.72, 0.86));
    B.posts.scale.setScalar(s(0.88, 0.94)); B.yewL.scale.setScalar(s(0.6, 0.96)); B.yewR.scale.setScalar(s(0.62, 0.98));
    B.eyes.scale.setScalar(tiny);
    for (const m of d.moths) B[m.bone].scale.setScalar(tiny);
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  const work = clip === 'work';
  // eyes glint in the doorway now and then
  const g = (phase > 0.15 && phase < 0.24) || (phase > 0.66 && phase < 0.71);
  B.eyes.scale.setScalar(g && !work ? 1 : tiny);
  // the veil: stirs; at work it billows as someone passes through
  const pass = work ? Math.max(0, Math.sin(w)) : 0;
  B.veil.rotation.x = -0.35 * pass;
  for (const c of d.cloths) C.clothPose(P, c, phase, work ? 0.9 : 0.45);
  for (const c of d.torn) C.clothPose(P, c, phase, 0.5);
  for (const [i, b] of d.lamps.entries()) B[b].rotation.set(0.06 * Math.sin(w * 2 + i * 2), 0, 0.05 * Math.sin(w * 3 + i));
  // moths circle the lanterns below them, fluttering (whole turns a cycle so the loop closes)
  for (const m of d.moths) {
    const turns = work ? 2 : 3, a = w * turns * (m.k % 2 ? -1 : 1) + m.k * 2.1, r = 0.07 + 0.015 * Math.sin(w * 2 + m.k);
    B[m.bone].position.set(m.c[0] + Math.cos(a) * r, m.c[1] + 0.03 * Math.sin(w * 4 + m.k), m.c[2] + Math.sin(a) * r);
    B[m.bone].rotation.set(0, -a + (m.k % 2 ? PI : 0), 0); B[m.bone].scale.setScalar(1);
    const beat = Math.sin(w * (work ? 9 : 24) + m.k);
    for (const wg of m.w) C.insectWingPose(P, wg, beat);
  }
}
