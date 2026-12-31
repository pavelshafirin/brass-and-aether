// The Quillspire (Verdant Court anti-air tower and detector, size 2), the owner's pick A of the block-outs: the watch
// pine. A tall, narrow, ancient monkey-puzzle: a straight grey trunk in wrinkled elephant-hide bark, bare below where
// its old branches fell (their scars and stubs left), and above, whorls of stiff branches standing out and curving
// up, each a rope of overlapping spine-tipped scale-leaves, shorter toward the top. The top whorl's quills are its
// weapon: a bundle of long pale quills banded dark, their vanes in the owner's colour, cocked at the sky; the bundle
// leans toward its target (the aim channel), a volley looses the outer quills and they grow back. Its eyes are owls:
// a colony nests in knot-holes up the trunk, their eyes catching the light (the detector's read). The Court's
// watchers mark it at mid-height on the front: a cord lashed round the trunk with a worn cloth in the owner's colour
// hung from it, pegs in the bark with a bow and quiver for scale, an owl on a branch stub. Roots grip the earth round
// its foot. Damage: 20% the cloth torn; 35% a branch down; 60% the lashing gone, quills snapped, the pine leans; 85%
// the crown charred, embers, smoke.
// Seen on the Bloom (30 Dec, the owner: Quillspires "blend in with bloom ... and have little team color"): the trunk
// is a pale silver-grey, a ring of pale fieldstones stands round its foot, two broad bands of the owner's colour are
// painted round the bare trunk where the eye finds it from the game camera, and a lamp in the owner's hue burns among
// the quills (the watchers' signal, brighter at night).
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'watcher', name: 'Quillspire', kind: 'building', faction: 'court', class: 'building-small', size: 2,
  radius: 0.85, height: 3.3,
  clips: {
    idle: { dur: 8, loop: true, fps: 8 },
    attack: { dur: 0.8, loop: true, fps: 30, hit: 0.12 },
    build: { dur: 1, loop: false, frames: 61 },
  },
  aim: [{ bone: 'aim', share: 1 }],
  drivers: [{ bone: 'tilt', channel: 'damage', axis: [1, 0, 0], rate: -0.12 }],
  variants: [D('d20', 0.2), D('d35', 0.35), D('d60', 0.6), D('d85', 0.85)],
};

const PI = Math.PI, TAU = PI * 2;
const { lerp, smooth } = C;
const TOP = 2.3;                                    // the trunk's top, where the quills stand
const trunkAt = (y) => [0.015 * Math.sin(y * 2.1), y, -0.01 * Math.sin(y * 1.3)];
const trunkR = (t) => lerp(0.15, 0.05, Math.pow(t, 0.9)) * (1 + smooth((0.08 - t) / 0.08) * 0.5);
const WHORL = [1.12, 1.38, 1.62, 1.84, 2.03, 2.19];  // whorl heights
const OWLS = [[0.72, 1.35, false], [1.02, 2.5, false], [0.88, -0.6, true], [1.28, 0.5, false]];   // y, heading, an owl in it (the other perches on a branch stub)
const OWL1R = 0.21;                                 // how far out from the trunk's axis the perched owl sits
const NQ = 24, NOUT = 8;                            // quills; the outer ones loosed in a volley

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(501);
  K.bone('ground');
  K.bone('tilt');
  K.bone('tree', { parent: 'tilt' });
  K.bone('whorls', { parent: 'tree' });
  K.bone('aim', { parent: 'tree', pos: [trunkAt(TOP)[0], TOP, trunkAt(TOP)[2]] });
  K.bone('cock', { parent: 'aim', rot: [-0.3, 0, 0] });
  for (let i = 0; i < NOUT; i++) K.bone('q' + i, { parent: 'cock' });
  K.bone('lookout', { parent: 'tree' });
  // the owl in its knot-hole, and the one perched on a branch stub on the front (each bone at its bird, so it turns its head)
  { const [y, a] = OWLS[2], c = trunkAt(y), r = trunkR(y / TOP) + 0.02; K.bone('owl0', { parent: 'tree', pos: [c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r], rot: [0, -a + PI / 2, 0] }); }
  { const c = trunkAt(0.98), a = lerp(PI / 2 - 0.95, PI / 2 + 0.95, 5 / 6); K.bone('owl1', { parent: 'tree', pos: [c[0] + Math.cos(a) * OWL1R, 0.98 + 0.26 + 0.005, c[2] + Math.sin(a) * OWL1R], rot: [0, 0.4, 0] }); }
  const growth = C.growthCocoon(K, { w: 1.3, d: 1.2, h: 0.8, roots: L(8, 5, 0), seed: 503, lod: Math.min(2, lod + 1) }).growth;

  // ---- the trunk: straight and grey, wrinkled bark, flaring into roots that grip the ground
  const tpts = []; for (let i = 0; i <= 6; i++) tpts.push(trunkAt(-0.03 + (TOP + 0.08) * i / 6));
  C.barkLimb(K, { bone: 'tree', path: tpts, r: (t) => trunkR(t), species: 'silver', knots: 0, burls: 0, moss: 0.1, lichen: 0.6, seed: 505, lod: lod, unless: 'd85' });
  C.barkLimb(K, { bone: 'tree', path: tpts, r: (t) => trunkR(t), species: 'dead', knots: 0, burls: 0, moss: 0, lichen: 0, seed: 505, lod: lod, bit: 'd85' });
  [0.4, 1.6, 2.8, 4.0, 5.2].slice(0, L(5, 3, 2)).forEach((a, i) => {
    const s = [Math.cos(a), Math.sin(a)], l = 0.38 + C.hash(i, 3) * 0.18;
    C.barkLimb(K, { bone: 'tree', path: [[s[0] * 0.08, 0.22, s[1] * 0.08], [s[0] * 0.2, 0.06, s[1] * 0.2], [s[0] * l * 0.75 + s[1] * 0.05, 0.02, s[1] * l * 0.75], [s[0] * l, -0.02, s[1] * l]], r: [0.065, 0.015], species: 'oak', knots: 0, burls: 0, moss: 0.5, seed: 507 + i, lod });
  });
  // branch scars and broken stubs up the bare lower trunk
  if (lod < 2) {
    const SB = new C.Batch(K);
    for (let i = 0; i < L(8, 4); i++) { const y = 0.45 + i * 0.075, a = i * 2.4, c = trunkAt(y), r = trunkR(y / TOP) * 0.98; SB.add(new T.CylinderGeometry(0.018, 0.026, 0.05, 5).rotateX(PI / 2), M.bark('oak'), { pos: [c[0] + Math.cos(a) * r, y, c[2] + Math.sin(a) * r], rot: [0, -a + PI / 2, 0], color: C.col(K, 0x8a8278) }); }
    SB.flush({ bone: 'tree', label: 'stubs' });
  }

  // ---- the whorls: stiff branches standing out and curving up, each a rope of overlapping spiny scale-leaves
  {
    const rope = K.M.custom({ name: 'quill.rope', color: 0x2c4628, layer: C.lay(K, 'bark_pine'), bump: 4, rough: 0.85, rep: [1, 8] });
    const spineM = K.M.custom({ name: 'quill.spine', color: 0x3a5230, rough: 0.7 });
    const WB = new C.Batch(K), SPB = new C.Batch(K), down = [];
    WHORL.forEach((y, w) => {
      const n = 5, len = 0.62 - w * 0.075, c = trunkAt(y);
      for (let i = 0; i < n; i++) {
        if (lod === 2 && (i % 2)) continue;
        if (lod > 0 && w === WHORL.length - 1) continue;   // (the top whorl is lost under the quills)
        const a = i / n * TAU + w * 0.62, x = Math.cos(a), z = Math.sin(a);
        const pts = [[c[0] + x * 0.04, y, c[2] + z * 0.04], [c[0] + x * len * 0.45, y + 0.0, c[2] + z * len * 0.45], [c[0] + x * len * 0.85, y + 0.07, c[2] + z * len * 0.85], [c[0] + x * len, y + 0.2 + w * 0.02, c[2] + z * len]];
        if (w === 0 && i === 2) down.push(pts);
        const g = C.sweep(K, pts, (t) => lerp(0.045, 0.028, t), { seg: L(6, 3, 3), steps: L(10, 5, 2), rough: L(0.25, 0.15, 0), noise: 510 + w * 7 + i });
        WB.add(g, rope, { color: C.col(K, 0xffffff).multiplyScalar(0.8 + 0.3 * C.hash(w, i)) });
        // spines standing out along the rope
        if (lod < 1) { const curve = g.userData.curve; for (let q = 0; q < 9; q++) { const t = 0.15 + q * 0.09, p = curve.getPointAt(t), tg = curve.getTangentAt(t), b = q * 2.1 + i; const side = new T.Vector3(Math.cos(b), Math.sin(b), 0).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), tg)); const cg = new T.ConeGeometry(0.009, 0.045, 3).translate(0, 0.022, 0); cg.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), side.clone().multiplyScalar(0.7).addScaledVector(tg, 0.7).normalize())); SPB.add(cg, spineM, { pos: [p.x + side.x * 0.035, p.y + side.y * 0.035, p.z + side.z * 0.035] }); } }
      }
    });
    WB.flush({ bone: 'whorls', label: 'branches', unless: 'd85' });
    if (lod < 1) SPB.flush({ bone: 'whorls', label: 'spines', unless: 'd85' });
    // charred at 85%: the branches burnt to dark ropes, shorter
    const CB = new C.Batch(K);
    WHORL.slice(0, 4).forEach((y, w) => { const c = trunkAt(y); for (let i = 0; i < 5; i += 2) { const a = i / 5 * TAU + w * 0.62, len = (0.62 - w * 0.075) * 0.6; CB.add(C.sweep(K, [[c[0], y, c[2]], [c[0] + Math.cos(a) * len, y + 0.08, c[2] + Math.sin(a) * len]], [0.03, 0.012], { seg: 4, steps: 2 }), M.wood(), { color: C.col(K, 0x1c1816) }); } });
    if (lod < 2) CB.flush({ bone: 'whorls', label: 'charred', bit: 'd85' });
    // a branch fallen at 35%
    C.brokenBough(K, { bone: 'ground', pos: [0.45, 0.02, 0.35], rot: [0, -0.6, 0], length: 0.55, r: 0.035, species: 'pine', leaves: false, seed: 520, lod, bit: 'd35' });
  }

  // ---- the quills: a bundle cocked at the sky on the trunk's top, pale, banded dark, hard dark tips, vanes in the
  // owner's colour; the outer ones each on a bone (loosed in a volley, growing back)
  {
    const shaft = K.M.custom({ name: 'quill.shaft', color: 0xf2ead6, rough: 0.45, sheen: 0.3 });
    const band = K.M.custom({ name: 'quill.band', color: 0x2a221c, rough: 0.6 });
    const vane = M.dye('cloth', [1, 1], 0.85);
    const quill = (B, l, lean, a, snapped) => {
      const len = snapped ? l * 0.45 : l, dir = new T.Vector3(Math.sin(lean) * Math.cos(a), Math.cos(lean), Math.sin(lean) * Math.sin(a)), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
      const base = new T.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(0.03);
      const add = (g, m, y0) => { g.translate(0, y0, 0); g.applyQuaternion(q); g.translate(base.x, base.y, base.z); B.add(g, m, {}); };
      add(new T.CylinderGeometry(0.01, 0.017, len, L(5, 3, 3), 1, lod > 0).translate(0, len / 2, 0), shaft, 0);
      if (lod < 2) add(new T.CylinderGeometry(0.018, 0.018, 0.04, L(5, 3, 3)), band, len * 0.3);
      if (!snapped && lod < 2) add(new T.ConeGeometry(0.008, 0.07, L(5, 3, 3)).translate(0, 0.035, 0), band, len);
      if (lod < 2) for (const s of [0, PI / 2]) { const g = new T.PlaneGeometry(0.09, 0.32).translate(0.045, 0.16, 0).rotateY(s); add(g, vane, 0.04); }
    };
    const IB = new C.Batch(K), SB = new C.Batch(K);
    // (fanned like a porcupine's raised quills: the inner stand up, the rest splay out over the top whorl)
    for (let i = NOUT; i < NQ; i++) quill(IB, 0.75 + C.hash(i, 2) * 0.22, 0.05 + 0.45 * ((i - NOUT) / (NQ - NOUT)) + C.hash(i, 3) * 0.1, i * 2.4, false);
    IB.flush({ bone: 'cock', label: 'quills', unless: 'd60' });
    for (let i = NOUT; i < NQ; i += 2) quill(SB, 0.8, 0.05 + 0.45 * ((i - NOUT) / (NQ - NOUT)), i * 2.4, true);
    SB.flush({ bone: 'cock', label: 'snapped quills', bit: 'd60' });
    for (let i = 0; i < NOUT; i++) { const QB = new C.Batch(K); quill(QB, 0.7 + C.hash(i, 4) * 0.15, 0.62 + C.hash(i, 5) * 0.18, i / NOUT * TAU, false); QB.flush({ bone: 'q' + i, label: 'quills', unless: 'd60' }); }
    // the collar the quills rise from: a knot of spiny scale-leaves
    K.mesh(new T.SphereGeometry(0.075, L(8, 6, 4), L(6, 4, 3)).scale(1, 0.8, 1), K.M.custom({ name: 'quill.rope', color: 0x2c4628, layer: C.lay(K, 'bark_pine'), bump: 4, rough: 0.85, rep: [1, 8] }), { bone: 'aim', label: 'collar', unless: 'd85' });
    K.socket('muzzle', { bone: 'cock', pos: [0, 0.9, 0] });
    K.emit('muzzle', { bone: 'cock', pos: [0, 0.85, 0], dir: [0, 1, 0], when: 'shot', size: [0.2, 0.05], color: 0xf0e8d0 });
  }

  // ---- owls in knot-holes up the trunk, their eyes catching the light
  {
    const hole = K.M.custom({ name: 'quill.hole', color: 0x0e0a08, rough: 1 });
    const eye = M.glow(0xffb83a, 0.2, 1.8, { color: 0x3a2008, rough: 0.2 });
    const HB = new C.Batch(K);
    let k = 0;
    for (const [y, a, owl] of OWLS) {
      const c = trunkAt(y), r = trunkR(y / TOP), x = c[0] + Math.cos(a) * r, z = c[2] + Math.sin(a) * r, ry = -a + PI / 2;
      HB.add(new T.SphereGeometry(0.045, L(8, 6, 3), L(6, 4, 2)).scale(0.75, 1, 0.35), hole, { pos: [x, y, z], rot: [0, ry, 0] });
      if (lod < 1) HB.add(new T.TorusGeometry(0.045, 0.012, L(4, 3, 3), L(10, 6, 5)).scale(0.8, 1.05, 0.7), M.bark('oak'), { pos: [x, y, z], rot: [0, ry, 0], color: C.col(K, 0x8a8278) });
      if (owl && k < 2) {
        const bn = 'owl' + k++, OB = new C.Batch(K), out = 0.02;
        const ox = Math.cos(a) * out, oz = Math.sin(a) * out;
        OB.add(new T.SphereGeometry(0.036, L(8, 5, 4), L(6, 4, 3)).scale(1, 0.9, 0.8), M.feather(), { color: C.col(K, 0x7a6a58) });
        OB.add(new T.SphereGeometry(0.028, L(8, 6, 4), L(6, 4, 3), 0, TAU, 0, PI / 2).rotateX(PI / 2).scale(1.1, 1, 0.35), M.feather(), { pos: [0, 0, 0.022], color: C.col(K, 0xb8a890) });
        for (const s of [-1, 1]) OB.add(new T.SphereGeometry(0.008, 5, 4), eye, { pos: [s * 0.012, 0.004, 0.03] });
        OB.add(new T.ConeGeometry(0.004, 0.01, 3).rotateX(PI / 2 + 0.6), M.horn(), { pos: [0, -0.008, 0.032] });
        if (lod < 2) OB.flush({ bone: bn, label: 'owl', unless: 'd60' });
      }
    }
    HB.flush({ bone: 'tree', label: 'knot-holes' });
  }

  // ---- the watchers' marks on the trunk at mid-height on the front (27 Dec, the owner: "remove ladder from
  // quillspire": the pole ladder went, and with it the lookout deck and rail it led to, which would have stood out of
  // reach): a lashing of cord twice round the trunk with the owner's cloth hung from it, two pegs driven into the bark
  // (a bow and quiver hung on one), and a broken branch stub where an owl keeps watch
  const cloth = [];
  {
    const LB = new C.Batch(K), wood = C.col(K, C.CPAL.withy), Y = 0.98, c = trunkAt(Y + 0.26), tr = trunkR((Y + 0.26) / TOP), rr = tr + 0.03, a0 = PI / 2 - 0.95, a1 = PI / 2 + 0.95;
    // (where the old rail's posts stood: the cloth, the peg and the owl keep their places round the trunk)
    const rail = []; for (let i = 0; i <= 6; i++) { const a = lerp(a0, a1, i / 6); rail.push([c[0] + Math.cos(a) * rr, Y + 0.26, c[2] + Math.sin(a) * rr]); }
    for (const dy of [0, 0.035]) LB.add(new T.TorusGeometry(tr + 0.004, 0.007, 3, L(14, 9, 6)), M.cord(), { pos: [c[0], Y + 0.25 + dy, c[2]], rot: [PI / 2, 0, 0], color: C.col(K, C.CPAL.cord) });
    // the pegs: one under the bow and quiver, one bare
    for (const i of [1, 4]) { const p = rail[i], q = [c[0] + (p[0] - c[0]) * 0.6, p[1] - 0.02, c[2] + (p[2] - c[2]) * 0.6]; LB.add(C.sweep(K, [q, [p[0] + (p[0] - c[0]) * 0.4, p[1], p[2] + (p[2] - c[2]) * 0.4]], 0.012, { seg: 4, steps: 1 }), M.wood(), { color: wood }); }
    // the branch stub the owl sits on, out from the trunk under its perch
    { const a = lerp(a0, a1, 5 / 6), q = [c[0] + Math.cos(a) * tr * 0.6, Y + 0.2, c[2] + Math.sin(a) * tr * 0.6]; LB.add(C.sweep(K, [q, [c[0] + Math.cos(a) * (OWL1R + 0.03), Y + 0.26, c[2] + Math.sin(a) * (OWL1R + 0.03)]], (t) => 0.028 - 0.01 * t, { seg: L(5, 4, 3), steps: 2 }), M.bark('oak'), { color: C.col(K, 0x8a8478) }); }
    LB.flush({ bone: 'lookout', label: 'lookout', unless: 'd60' });
    // an owl perched in the open on the rail's right post, watching: the detector's sentry
    {
      const p = rail[5], OB = new C.Batch(K), eye = M.glow(0xffb83a, 0.2, 1.8, { color: 0x3a2008, rough: 0.2 }), brown = C.col(K, 0x7a6a58);
      OB.add(new T.SphereGeometry(0.05, L(8, 6, 4), L(6, 4, 3)).scale(0.8, 1.25, 0.75), M.feather(), { pos: [0, 0.06, 0], color: brown });
      OB.add(new T.SphereGeometry(0.04, L(8, 6, 4), L(6, 4, 3)), M.feather(), { pos: [0, 0.14, 0.005], color: brown });
      OB.add(new T.SphereGeometry(0.032, L(8, 6, 4), L(6, 4, 3), 0, TAU, 0, PI / 2).rotateX(PI / 2).scale(1.1, 1, 0.35), M.feather(), { pos: [0, 0.14, 0.03], color: C.col(K, 0xc8b898) });
      for (const sd of [-1, 1]) OB.add(new T.SphereGeometry(0.009, 5, 4), eye, { pos: [sd * 0.014, 0.145, 0.04] });
      OB.add(new T.ConeGeometry(0.005, 0.012, 3).rotateX(PI / 2 + 0.6), M.horn(), { pos: [0, 0.13, 0.043] });
      if (lod < 2) OB.add(new T.ConeGeometry(0.03, 0.06, 4).rotateX(PI - 0.3), M.feather(), { pos: [0, 0.0, -0.03], color: brown.clone().multiplyScalar(0.8) });
      if (lod < 2) OB.flush({ bone: 'owl1', label: 'owl', scale: 1.4, unless: 'd60' });
    }
    // the owner's cloth: worn, hung over the rail on the front
    const mid = rail[3];
    cloth.push(C.banner(K, { bone: 'lookout', pos: [mid[0], mid[1] + 0.01, mid[2] + 0.02], w: 0.44, h: 0.6, tail: 0.1, sigil: true, cords: false, seed: 531, lod: Math.min(2, lod + 1), unless: 'd20' }).cloth);
    cloth.push(C.tornCloth(K, { bone: 'lookout', pos: [mid[0], mid[1], mid[2] + 0.02], w: 0.28, h: 0.3, strips: 4, seed: 532, lod, bit: 'd20', unless: 'd60' }).cloth);
    // a pennant in the owner's colour high on the trunk, on the side, where the watchers tied it
    // a long pennant streaming from the top whorl, the owner's colour high where the camera sees it
    cloth.push(C.ribbon(K, { bone: 'tree', pos: [trunkAt(WHORL[5])[0] + 0.09, WHORL[5], trunkAt(WHORL[5])[2] + 0.05], length: 0.95, width: 0.11, twist: 0.5, team: 1, shade: 0.9, seed: 534, lod, unless: 'd60' }).cloth);
    cloth.push(C.ribbon(K, { bone: 'tree', pos: [trunkAt(WHORL[4])[0] - 0.09, WHORL[4], trunkAt(WHORL[4])[2] + 0.03], length: 0.8, width: 0.1, twist: 0.6, team: 1, shade: 0.85, seed: 535, lod, unless: 'd35' }).cloth);
    cloth.push(C.ribbon(K, { bone: 'tree', pos: [trunkAt(1.75)[0] + 0.07, 1.75, 0.03], length: 0.34, width: 0.06, twist: 0.4, team: 0.9, shade: 0.8, lod, unless: 'd85' }).cloth);
    // a bow and a quiver hung on the rail post at the left: the watchers' size
    if (lod < 2) {
      const p = rail[1], GB = new C.Batch(K);
      const bow = []; for (let i = 0; i <= 8; i++) { const t = i / 8; bow.push([p[0] + 0.02, p[1] - 0.04 - t * 0.5, p[2] + 0.03 + 0.06 * Math.sin(PI * t)]); }
      GB.add(C.sweep(K, bow, (t) => 0.007 * (1 - 0.4 * Math.abs(t - 0.5) * 2), { seg: 4, steps: 8 }), M.wood(), { color: C.col(K, 0x5a3c22) });
      GB.add(C.sweep(K, [bow[0], bow[8]], 0.0015, { seg: 3, steps: 1 }), M.cord(), { color: C.col(K, 0xd8ccb0) });
      GB.add(new T.CylinderGeometry(0.03, 0.026, 0.26, 6), M.leather(), { pos: [p[0] - 0.03, p[1] - 0.18, p[2] + 0.05], rot: [0.15, 0, 0.1], color: C.col(K, C.CPAL.leather) });
      for (let i = 0; i < 4; i++) GB.add(new T.CylinderGeometry(0.003, 0.003, 0.1, 3), M.wood(), { pos: [p[0] - 0.03 + (i - 1.5) * 0.008, p[1] - 0.02, p[2] + 0.05], color: C.col(K, 0xcdb48a) });
      GB.flush({ bone: 'lookout', label: 'bow and quiver', unless: 'd60' });
    }
  }

  // ---- [n-fx] what makes it read on the Bloom: the ring of pale fieldstones, the painted bands, the lamp in the
  // owner's hue among the quills
  {
    const RB = new C.Batch(K), ringM = K.M.custom({ name: 'quill.ringstone', color: 0xd2ccbe, rough: 0.9, flat: true, layer: 'rough', bump: 1 });
    const nS = L(12, 5, 5);
    for (let k = 0; k < nS; k++) { const a = k / nS * TAU + C.hash(k, 61) * 0.2, d = 0.72 + C.hash(k, 62) * 0.08, sz = 0.07 + C.hash(k, 63) * 0.04;
      RB.add((lod < 2 ? new T.DodecahedronGeometry(sz, 0) : new T.OctahedronGeometry(sz, 0)).scale(1.3, 0.55, 1), ringM, { pos: [Math.cos(a) * d, sz * 0.18, Math.sin(a) * d], rot: [C.hash(k, 64) * 0.3, a, C.hash(k, 65) * 0.3], color: C.col(K, C.hash(k, 66) < 0.5 ? 0xffffff : 0xe2ddd2) }); }
    RB.flush({ bone: 'ground', label: 'ring stones' });
    const dyeM = M.dye('cloth', [2, 2], 1);
    for (const [y0, hh] of [[0.62, 0.12], [0.84, 0.07]].slice(0, L(2, 2, 1))) {
      const c = trunkAt(y0), r = trunkR(y0 / TOP) * 1.0 + 0.012;
      K.mesh(new T.CylinderGeometry(r, r * 1.02, hh, L(16, 10, 6), 1, true), dyeM, { bone: 'tree', pos: [c[0], y0, c[2]], color: C.col(K, 0xffffff), label: 'painted band', unless: 'd60' });
    }
    K.light({ bone: 'cock', pos: [0, 0.18, 0], color: 0xffffff, team: true, size: 0.7, day: 0.3, night: 1.1, flicker: 0.15, unless: 'd85' });
  }

  // ---- ground: worn earth frayed into the grass, a trodden path to the trunk, stones, ferns, fallen spines
  C.groundPatch(K, { bone: 'ground', r: [0.7, 0.62], color: 0x9a8a6c, seed: 541, lod });
  C.groundTrail(K, { bone: 'ground', path: [[0, 0.55], [0.04, 0.78], [-0.02, 0.92]], w: (t) => 0.22 - 0.06 * t, color: 0x6a5840, seed: 543, lod });
  [[-0.55, 0.42, 0.13], [0.62, -0.25, 0.11], [-0.35, -0.6, 0.1]].slice(0, L(3, 2, 1)).forEach(([x, z, s], i) => C.fieldstone(K, { bone: 'ground', pos: [x, 0, z], size: [s * 1.3, s * 0.8, s], moss: 0.4, seed: 545 + i, lod: Math.min(2, lod + 1) }));
  if (lod < 2) {
    for (const [x, z, l] of [[-0.45, 0.6, 0.2], [0.55, 0.3, 0.18], [0.3, -0.62, 0.2]].slice(0, L(3, 2))) C.fern(K, { bone: 'ground', pos: [x, 0, z], rot: [0, x * 4, 0], fronds: L(6, 4), length: l, seed: 550 + (x * 10 | 0), lod });
    C.litter(K, { bone: 'ground', pos: [0, 0, 0], r: 0.75, count: L(10, 5), seed: 553, lod });
  }
  C.litter(K, { bone: 'ground', pos: [0.1, 0, 0.2], r: 0.7, count: L(8, 4, 2), seed: 555, lod, bit: 'd35' });
  if (lod < 2) C.embers(K, { bone: 'ground', pos: [0.2, 0, 0.3], count: L(6, 3, 0), seed: 557, bit: 'd85' });
  K.emit('smoke', { bone: 'tree', pos: [0, 1.9, 0], area: [0.3, 0.3, 0.3], rate: 1, life: 2.5, size: [0.08, 0.3], speed: 0.05, color: 0xb8b0a0, alpha: 0.3, damage: [0.35, 1] });
  K.emit('fire', { bone: 'tree', pos: [0, 2.0, 0], area: [0.15, 0.2, 0.15], rate: 6, life: 0.6, size: [0.1, 0.03], speed: 0.3, damage: [0.6, 1] });
  K.emit('hurtsmoke', { bone: 'tree', pos: [0, 2.1, 0], rate: 1.6, life: 3.5, size: [0.2, 0.8], damage: [0.6, 1] });
  K.emit('hurtsmoke', { bone: 'ground', pos: [0.2, 0.2, 0.3], rate: 2, life: 4, size: [0.2, 0.8], damage: [0.85, 1] });
  return { data: { growth, cloth } };
}

export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, phase);
    // the trunk shoots up, the whorls spread, the owls come, the quills grow last, the watchers build the lookout
    B.tree.scale.set(s(0.5, 0.7), s(0.5, 0.8), s(0.5, 0.7));
    B.ground.scale.set(s(0.5, 0.7), 1, s(0.5, 0.7));
    B.whorls.scale.setScalar(s(0.65, 0.85)); B.aim.scale.setScalar(s(0.85, 0.97));
    B.lookout.scale.setScalar(s(0.9, 1)); B.owl0.scale.setScalar(s(0.95, 1)); B.owl1.scale.setScalar(s(0.95, 1));
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  for (const c of d.cloth) C.clothPose(P, c, phase, 0.6);
  // the owls turn their heads, watching (the detector's scan)
  B.owl0.rotation.y += 0.7 * Math.sin(w * 1); B.owl1.rotation.y += 0.7 * Math.sin(w * 1 + 2.2);
  B.whorls.rotation.z = 0.01 * Math.sin(w * 2);
  if (clip === 'attack') {
    // cocked back over 0..0.12, the volley leaves at 0.12, the outer quills grow back over the rest
    const ph = phase, back = ph < 0.12 ? smooth(ph / 0.12) : Math.max(0, 1 - (ph - 0.12) / 0.08);
    B.cock.rotation.x -= 0.18 * back;
    for (let i = 0; i < NOUT; i++) B['q' + i].scale.setScalar(ph < 0.12 ? 1 : Math.max(tiny, smooth((ph - 0.2 - i * 0.04) / 0.5)));
  }
}
