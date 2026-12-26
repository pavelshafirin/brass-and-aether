// The Nightshade Bower (Verdant Court Veilblade hall, size 3), the owner's pick A of the block-outs: a tall pointed
// dome built as a real bender. Long blackthorn poles are bent over and lashed together at the crown, three hoops
// are lashed round them, and the frame is thatched in pegged courses of near-black leaves (nightshade and dark ivy),
// each course's butts standing proud of the one above. Nightshade climbs the ribs with pale star flowers. A low
// doorway (0.5 wide, 0.95 high: a person stoops through) is framed by a bent-pole porch and hung with a veil of
// gauze in the owner's colour; behind it the inside is dark, and now and then eyes glint there. A small moonsilver
// crescent is lashed to the bundled pole ends at the top. Two dark yews stand behind it, slim, to 2.4. At the front
// corners two thorn posts carry witch-light lanterns, dim; mist lies low round the foot. The owner's colour: the
// veil, four broad cloths laid down the dome from the crown between the ribs (the hall's mark, seen from above),
// and pennants on the posts.
//
// Clips: idle (the veil and pennants stir, the lanterns flicker, eyes glint now and then), work (training: the veil
// billows as someone passes, the mist thickens), build (phase = progress: 0-50% the shared growth cocoon; then the
// poles rise and bend over, the hoops are lashed, the thatch goes on course by course from the foot, the cloths,
// veil, posts and the yews last).
// Damage: 20% the veil and ribbons thinned, a cloth gone; 35% a hole burnt through the thatch on the left showing the
// ribs, smouldering, a lantern out; 60% the right yew has broken and fallen against the dome, the crescent is gone; 85% the
// upper dome has fallen in, broken pole ends stand above the lower courses, fire and heavy smoke.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'nightbower', name: 'Nightshade Bower', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.35, height: 2.4,
  clips: {
    idle: { dur: 8, loop: true, fps: 8 },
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

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(131), n3 = C.noise3(133);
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
  K.bone('yewL', { pos: [-0.86, 0, -0.98] });
  K.bone('yewR', { pos: [0.88, 0, -0.95] });
  const growth = C.growthCocoon(K, { w: 2.0, d: 2.0, h: 1.2, roots: L(10, 6, 0), seed: 135, lod: Math.min(2, lod + 1) }).growth;

  // ---- the frame: blackthorn poles bent over and lashed at the crown; three hoops
  const NP = 10, thorn = 'yew';
  const poleA = (i) => DA + (i + 0.5) / NP * TAU;  // (no pole stands in the doorway)
  for (let i = 0; i < NP; i++) {
    const a = poleA(i), pts = []; for (let k = 0; k <= 8; k++) { const t = k / 8 * 0.985; pts.push(at(t, a, 0.068)); }
    pts.push([pts[8][0] * 0.4, H + 0.12, DZ + (pts[8][2] - DZ) * 0.4]);
    const left = Math.cos(a) < -0.3 && Math.sin(a) < 0.5;      // the left side, where the hole burns at 35%
    if (lod < 2) C.barkLimb(K, { bone: 'frame', path: pts, r: [0.032, 0.016], species: thorn, knots: 0, burls: 0, moss: 0.05, lichen: 0.1, seed: 140 + i, lod: lod + 1, unless: 'd85' });
    // (85%: the broken stubs standing above the lower courses)
    if (i % 2 === 0 || lod === 0) C.barkLimb(K, { bone: 'frame', path: pts.slice(0, 4 + (i % 3)), r: [0.032, 0.024], species: thorn, knots: 0, burls: 0, stub: true, seed: 150 + i, lod: lod + 1, bit: 'd85' });
    if (lod === 0 && !left && i % 3 === 0) for (const t of [0.26, 0.56]) { const p = at(t, a, 0.068); C.lashing(K, { bone: 'frame', pos: p, axis: [-Math.sin(a), 0, Math.cos(a)], r: 0.03, turns: 3, lod }); }
  }
  [0.26, 0.56, 0.78].forEach((t, j) => {
    const pts = [], a0 = DA + doorHalfA(t), a1 = DA + TAU - doorHalfA(t), n = L(24, 14, 8); for (let k = 0; k <= n; k++) pts.push(at(t, lerp(a0, a1, k / n), 0.075));
    if (lod < 2) C.barkLimb(K, { bone: 'frame', path: pts, r: [0.02, 0.02], species: thorn, knots: 0, burls: 0, moss: 0, seed: 160 + j, lod: lod + 1, unless: j > 0 ? 'd85' : undefined });
  });

  // ---- the thatch: courses of near-black leaves from the foot up, each course's butts standing proud
  const leafC = [C.col(K, 0x2c2834), C.col(K, 0x262c26), C.col(K, 0x34283a)];
  const NC = L(9, 6, 3), segU = L(56, 28, 14), th = 0.05;
  const hole = [DA + PI * 0.62, DA + PI * 0.92], holeT = [0.25, 0.62];    // the burnt hole on the left
  const course = (c, a0, a1, tA, tB, bits) => {
    const t0 = tA, t1 = Math.min(1, tB + 0.05), pos = [], uv = [], cl = [], idx = [], nu = Math.max(2, Math.round(segU * (a1 - a0) / TAU));
    for (let i = 0; i <= nu; i++) {
      const a = lerp(a0, a1, i / nu);
      for (let j = 0; j <= 2; j++) {
        const t = j === 0 ? t0 : j === 1 ? t0 + 0.004 : t1, rag = (n3(a * 9, c * 3, 0) - 0.5) * 0.03;
        const out = (j === 0 ? th * 0.3 : j === 1 ? th : th * 0.3) + c * 0.003, n = nrm(t, a), p = at(t, a, 0);
        pos.push(p[0] + n[0] * out, p[1] + n[1] * out + (j === 0 ? rag - 0.02 : 0), p[2] + n[2] * out);
        uv.push(a * RB * 3, j === 0 ? 0 : j === 1 ? 0.03 : (t1 - t0) * 4);
        const k = (0.75 + n3(a * 7, t * 9, c) * 0.5) * (j === 0 ? 0.6 : 1), q = leafC[(c + (n3(a * 3, c, 1) * 3 | 0)) % 3].clone().multiplyScalar(k); cl.push(q.r, q.g, q.b);
      }
    }
    for (let i = 0; i < nu; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j, b = a + 3; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); g.setIndex(idx); g.computeVertexNormals();
    K.mesh(g, M.thatch([1, 1]), Object.assign({ bone: 'thatch', label: 'thatch' }, bits));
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

  // ---- the owner's cloths: two long weathered cloths hung from the crown down the entrance side, darkened with
  // age so they sit in the thatch
  const cloths = [], torn = [];
  [DA + 0.42, DA - 0.42].forEach((a, i) => {
    const pts = [], n = L(10, 6, 3), t1 = 0.3; for (let k = 0; k <= n; k++) { const t = lerp(0.97, t1, k / n); pts.push(at(t, a, th * 1.25 + 0.006)); }
    const side = (t) => [-Math.sin(a), 0, Math.cos(a)], wf = (t) => lerp(0.02, 0.1, Math.pow(t, 0.6)) * (1 + 0.15 * Math.sin(t * 17 + i));
    const g = C.strip(K, pts, wf, { side, steps: n, cols: L(3, 2, 1), normal: (t) => nrm(lerp(0.97, t1, t), a) });
    C.paintVC(K, g, (x, y, z) => C.col(K, 0x5a3e2c).multiplyScalar(0.35 + 0.25 * C.fbm3(n3, x * 9, y * 9, z * 9, 2)));
    K.mesh(g, M.dye('cloth', [2, 4], 0.3), { bone: 'cloths', label: 'cloth', unless: i ? 'd20' : 'd85' });
  });

  // ---- the door: a bent-pole porch round a dark doorway, the veil hung from it, eyes inside
  {
    const B = new C.Batch(K), z0 = -0.12, arch = (z, w) => { const pts = []; for (let k = 0; k <= 8; k++) { const u = k / 8 * PI; pts.push([Math.cos(u) * w, Math.max(0, DH * 0.7 + Math.sin(u) * (DH * 0.33)) * (k === 0 || k === 8 ? 0 : 1) + (k === 0 || k === 8 ? 0 : 0), z]); } pts[0][1] = 0; pts[8][1] = 0; pts.splice(1, 0, [w, DH * 0.6, z]); pts.splice(pts.length - 1, 0, [-w, DH * 0.6, z]); return pts; };
    C.barkLimb(K, { bone: 'door', path: arch(0.2, DW + 0.03), r: [0.03, 0.025], species: thorn, knots: 1, burls: 0, moss: 0, seed: 180, lod });
    C.barkLimb(K, { bone: 'door', path: arch(z0, DW + 0.06), r: [0.032, 0.028], species: thorn, knots: 1, burls: 0, moss: 0, seed: 181, lod });
    // the porch's roof: leaf thatch over the two arches
    const pr = []; for (let k = 0; k <= 8; k++) { const u = k / 8 * PI; pr.push([Math.cos(u) * (DW + 0.1), DH * 0.68 + Math.sin(u) * DH * 0.38]); }
    const pg = new T.BufferGeometry(), pp = [], pi = [], pc = [];
    pr.forEach(([x, y], k) => { for (const z of [z0 - 0.05, 0.26]) { pp.push(x, y + 0.03, z); const q = leafC[k % 3].clone().multiplyScalar(z > 0 ? 0.65 : 1); pc.push(q.r, q.g, q.b); } });
    for (let k = 0; k < 8; k++) { const a = k * 2; pi.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    pg.setAttribute('position', new T.Float32BufferAttribute(pp, 3)); pg.setAttribute('color', new T.Float32BufferAttribute(pc, 3)); pg.setAttribute('uv', new T.Float32BufferAttribute(pp.map((v, i) => i % 3 === 2 ? 0 : v * 3).filter((_, i) => i % 3 !== 2), 2)); pg.setIndex(pi); pg.computeVertexNormals();
    B.raw(pg, M.thatch());
    // the dark inside: a deep pocket behind the doorway, the trodden floor going in
    B.add(new T.PlaneGeometry(DW * 2 + 0.1, DH + 0.05), K.M.custom({ name: 'bower.dark', color: 0x07060a, rough: 1 }), { pos: [0, DH / 2 + 0.03, -0.35] });
    for (const s of [-1, 1]) B.add(new T.PlaneGeometry(0.4, DH + 0.05), K.M.custom({ name: 'bower.dark', color: 0x07060a, rough: 1 }), { pos: [s * (DW + 0.02), DH / 2 + 0.03, -0.15], rot: [0, -s * PI / 2, 0] });
    B.add(new T.PlaneGeometry(DW * 2 + 0.1, DH * 0.2), K.M.custom({ name: 'bower.dark', color: 0x07060a, rough: 1 }), { pos: [0, DH + 0.02, -0.15], rot: [PI / 2, 0, 0] });
    B.flush({ bone: 'door', label: 'door' });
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
  return { data: { growth, cloths, torn } };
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
    B.posts.scale.setScalar(s(0.88, 0.94)); B.yewL.scale.setScalar(s(0.6, 0.96)); B.yewR.scale.setScalar(s(0.62, 0.98));
    B.eyes.scale.setScalar(tiny);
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
}
