// The Brood Hollow (Verdant Court beast hatchery, size 3): a mossy hill over limestone with a dark cave mouth facing
// south. The hill is rock under a thick coat of moss, its foot and flanks broken by boulders, ferns and shelf fungi,
// great roots crawling down it from the crown, the owner's heather blooming on the moss. The mouth is an arch 1.1
// wide and 0.75 high under a rounded overhang of rock, fringed with hanging roots; inside, silk cocoons hang from the
// roof and ripen with a soft glow, glowing toadstools at the threshold. On the crown a ring of wattle (the brood
// fence) is hung with hides painted in the owner's colour round a carved totem (wolf, boar, toad and roc faces under
// a crest of feathers). In front of the mouth lies the threshold nest, a woven ring of twigs holding six brood pods in
// the owner's colour: the charges (full pods glow, one refills from dim, one is a split husk).
// Beasts do not walk out of the cave: each hatches at the spawn point from a cocoon of its own size (the shared
// hatchCocoon effect, fx.js), so the model only shows the nest's pods and the cave's cocoons answering it.
//
// Clips: idle (the cocoons sway and breathe, a pod refills over the cycle), work (hatching: the cocoons pulse fast,
// the front pod swells and bursts), build (phase = progress: 0-50% the shared growth cocoon; then the rock heaves up,
// the moss spreads over it, the mouth opens and the cocoons hang, the roots creep down, then the fence, hides,
// totem, the nest and its pods, the yard's lights last).
// Damage by health: 80% the hides tear; 60% the moss browns in patches and the ferns wilt; 40% the cocoons tear and
// dim and the totem cracks bleeding sap; 20% a boulder slips off the hill, litter and embers, smoke.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'hollow_v1', name: 'Brood Hollow (first design, rejected; not loaded)', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.35, height: 1.6,
  clips: {
    idle: { dur: 8, loop: true, fps: 8 },
    work: { dur: 3, loop: true, fps: 15 },
    build: { dur: 1, loop: false, frames: 81 },
  },
  variants: [D('d20', 0.2), D('d40', 0.4), D('d60', 0.6), D('d80', 0.8)],
};

const PI = Math.PI, TAU = PI * 2;
const { clamp, lerp, smooth } = C;
const HZ = -0.16, RX = 1.12, RZ = 1.0, H = 1.42;               // the hill: centre z, radii, height
const AW = 0.55, AH = 0.75;                                      // the mouth: half width, height
const NEST = [0, 0, 0.92], NR = 0.34;                            // the threshold nest
const TOP = H - 0.06;                                            // the crown, where the fence and totem stand
// the hill's shape: height at a point of the footprint (a soft dome, a little lumpy)
const hillY = (x, z) => { const d = Math.hypot(x / RX, (z - HZ) / RZ); return d >= 1 ? 0 : H * Math.pow(1 - d * d, 0.62); };
const aw = (y) => (y >= AH ? 0 : AW * Math.sqrt(1 - Math.pow(y / AH, 2.2)));
// a point on the hill's surface at azimuth a (0 = south, the front) and height fraction t
const surf = (a, t) => { const d = Math.sqrt(1 - Math.pow(t, 1 / 0.62)); return [Math.sin(a) * RX * d, H * t, HZ + Math.cos(a) * RZ * d]; };
const PODS = [[0, 0.16], [0.15, 0.08], [0.15, -0.1], [0, -0.17], [-0.15, -0.1], [-0.15, 0.08]];

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(31), n3 = C.noise3(37);
  // ---- bones
  K.bone('yard'); K.bone('ylights');
  K.bone('hill');
  K.bone('moss', { parent: 'hill' });
  K.bone('cave', { parent: 'hill', pos: [0, 0, HZ + RZ * 0.55] });
  for (let i = 0; i < 4; i++) K.bone('cocoon' + i, { parent: 'cave', pos: [(i - 1.5) * 0.2, AH * 0.9 - (i % 2) * 0.06, -0.12 - (i % 2) * 0.12] });
  K.bone('roots', { parent: 'hill', pos: [0, TOP, HZ] });
  K.bone('fence', { parent: 'hill', pos: [0, TOP - 0.04, HZ] });
  K.bone('hides', { parent: 'fence' });
  K.bone('totem', { parent: 'hill', pos: [0, TOP - 0.06, HZ] });
  K.bone('slip', { parent: 'hill' });
  K.bone('nest', { pos: NEST });
  for (let i = 0; i < 6; i++) K.bone('pod' + i, { parent: 'nest', pos: [PODS[i][0], 0.05, PODS[i][1]] });

  C.yard(K, { bone: 'yard', lightsBone: 'ylights', size: 2.7, lights: L(8, 6, 4), door: [0, NEST[2] + NR + 0.05], seed: 51, lod });
  const growth = C.growthCocoon(K, { w: 2.2, d: 2.0, h: 0.95, roots: L(10, 6, 0), seed: 53, lod: Math.min(2, lod + 1) }).growth;

  // ---- the hill: a dome of rock under moss, the mouth carved into its south face as a deep recess
  {
    const su = L(56, 32, 16), sv = L(18, 10, 6), pos = [], idx = [], dk = [];
    for (let j = 0; j <= sv; j++) for (let i = 0; i <= su; i++) {
      const a = i / su * TAU, t = j / sv, d = Math.cos(t * PI / 2), x0 = Math.sin(a) * RX * d, z0 = HZ + Math.cos(a) * RZ * d;
      let y = H * Math.sin(t * PI / 2) ** 0.9, x = x0, z = z0;
      // lumps: rock showing through, the crown a little flattened
      const lump = (C.fbm3(n3, x0 * 1.6, y * 1.6, z0 * 1.6, 3) - 0.5) * 0.3 * Math.sin(t * PI * 0.9 + 0.1);
      x += Math.sin(a) * d * lump; z += Math.cos(a) * d * lump; y += lump * 0.5 * t;
      // the mouth: where the face looks south and lies inside the arch, pushed deep into the hill
      const m = Math.cos(a) > 0.2 ? smooth((aw(y) - Math.abs(x)) / 0.07) : 0;
      z -= m * (0.7 + 0.1 * Math.sin(x * 6));
      y -= m * 0.02;
      pos.push(x, Math.max(0, y) - 0.015, z); dk.push(m);
    }
    for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const a = j * (su + 1) + i, b = a + su + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const moss = C.col(K, C.CPAL.moss), mossL = C.col(K, C.CPAL.mossLight), rock = C.col(K, 0x8e8a7e), rockD = C.col(K, 0x5e5a50), earth = C.col(K, C.CPAL.earth), cave = C.col(K, 0x14100c);
    let vi = 0;
    C.paintVC(K, g, (x, y, z, nx, ny) => {
      const m = dk[vi++], f = C.fbm3(n3, x * 4, y * 4, z * 4, 3), r = C.mixc(rockD, rock, f);
      // moss where the surface looks up, rock on the steep foot and in lumps, earth at the very foot
      let c = C.mixc(r, C.mixc(moss, mossL, C.fbm3(n3, x * 9, y * 9, z * 9, 2)), smooth((ny - 0.35) * 3 + (f - 0.5) * 2));
      c = C.mixc(c, earth, smooth((0.08 - y) / 0.08) * 0.6);
      return C.mixc(c, cave, smooth(m * 1.4 - 0.2));
    });
    K.mesh(g, M.moss([2, 2]), { bone: 'hill', label: 'hill' });
    // the overhang: a rounded lip of rock over the mouth
    C.fieldstone(K, { bone: 'hill', pos: [0, AH - 0.02, HZ + RZ * 0.8], size: [AW * 1.35, 0.1, 0.2], moss: 0.8, lichen: 0.3, seed: 60, lod });
    // boulders broken out of the flanks
    for (const [a, t, s] of [[-1.2, 0.12, 0.32], [1.4, 0.1, 0.36], [2.3, 0.2, 0.3], [-2.4, 0.15, 0.3], [-0.75, 0.05, 0.22], [0.8, 0.06, 0.24]].slice(0, L(6, 4, 2))) {
      const p = surf(a, t); C.fieldstone(K, { bone: 'hill', pos: [p[0] * 0.95, p[1] + 0.02, HZ + (p[2] - HZ) * 0.95], rot: [0, a, 0], size: [s, s * 0.75, s * 0.8], moss: 0.6, lichen: 0.4, seed: 61 + (a * 10 | 0), lod, unless: a === 2.3 ? 'd80' : undefined });
    }
    // the slipped boulder (20% health): off the flank and lying at the foot
    C.fieldstone(K, { bone: 'slip', pos: [1.0, 0.1, 0.35], rot: [0.3, 0.8, 0.2], size: [0.3, 0.22, 0.24], moss: 0.6, lichen: 0.4, seed: 84, lod, bit: 'd80' });
  }
  // ---- the moss's dress: cushions, ferns, shelf fungi, the owner's heather (browned at 60% health)
  {
    for (const [a, t, r] of [[0.9, 0.55, 0.3], [-1.0, 0.6, 0.34], [2.8, 0.5, 0.32], [-2.6, 0.45, 0.28]].slice(0, L(4, 2, 0))) {
      const p = surf(a, t);
      C.mossCushion(K, { bone: 'moss', pos: [p[0], p[1] - 0.06, p[2]], rot: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], r, seed: 70 + (a * 10 | 0), lod, unless: 'd40' });
      C.mossCushion(K, { bone: 'moss', pos: [p[0], p[1] - 0.06, p[2]], rot: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], r, seed: 70 + (a * 10 | 0), tint: 0x7a6a3a, lod, bit: 'd40' });
    }
    if (lod < 2) for (const [a, t] of [[0.62, 0.12], [-0.65, 0.14], [1.9, 0.25], [-1.8, 0.3], [2.9, 0.2], [-2.9, 0.18], [1.1, 0.4], [-1.25, 0.35]].slice(0, L(8, 3, 0))) {
      const p = surf(a, t);
      C.fern(K, { bone: 'moss', pos: [p[0], p[1] - 0.02, p[2]], rot: [Math.cos(a) * 0.4, a, -Math.sin(a) * 0.4], fronds: L(6, 4, 3), length: 0.3, seed: 80 + (a * 10 | 0), lod, unless: 'd40' });
      C.fern(K, { bone: 'moss', pos: [p[0], p[1] - 0.02, p[2]], rot: [Math.cos(a) * 0.4, a, -Math.sin(a) * 0.4], fronds: 3, length: 0.22, tint: 0x8a6a30, seed: 80 + (a * 10 | 0), lod: 2, bit: 'd40' });
    }
    if (lod < 2) for (const [a, t] of [[1.6, 0.32], [-1.5, 0.22], [2.6, 0.35]]) { const p = surf(a, t); C.bracketFungus(K, { bone: 'moss', pos: p, rot: [0, a, 0], count: L(4, 2, 0), size: 0.07, seed: 90 + (a * 10 | 0), lod }); }
    // heather: the owner's blossom over the moss of the upper hill (not over the mouth)
    const hb = [];
    for (let k = 0; k < 70; k++) { const a = C.hash(k, 1) * TAU, t = 0.35 + C.hash(k, 2) * 0.55; if (Math.cos(a) > 0.82 && t < 0.62) continue; const p = surf(a, t); hb.push({ p: [p[0] * 1.01, p[1] + 0.03, (p[2] - HZ) * 1.01 + HZ], s: 0.14 + C.hash(k, 3) * 0.06 }); }
    C.blossom(K, { bone: 'moss', items: hb, team: 0.9, lod, unless: 'd40' });
  }
  // ---- great roots crawling down the flanks from the crown, and the fringe of hanging roots over the mouth
  {
    for (const [a0, a1] of [[0.7, 1.15], [-0.75, -1.2], [2.2, 2.6], [-2.1, -2.5], [3.1, 2.9]].slice(0, L(5, 4, 2))) {
      const path = []; for (let k = 0; k <= 5; k++) { const t = lerp(0.96, 0.02, k / 5), p = surf(lerp(a0, a1, k / 5), t), o = 1.03 + 0.02 * k; path.push([p[0] * o, p[1] + 0.02 - TOP, (p[2] - HZ) * o]); }
      C.barkLimb(K, { bone: 'roots', path, r: [0.06, 0.03], species: 'oak', knots: 0, burls: 0, moss: 0.5, seed: 100 + (a0 * 10 | 0), lod });
    }
    if (lod < 2) {
      const FB = new C.Batch(K), rc = C.col(K, 0x6a5238);
      for (let k = 0; k < L(14, 6); k++) { const x = (k / (L(14, 6) - 1) - 0.5) * AW * 1.9, l = 0.12 + C.hash(k, 5) * 0.22, z = HZ + RZ * 0.64 + 0.04; FB.add(C.sweep(K, [[x, AH - 0.06, z], [x + 0.01, AH - 0.06 - l * 0.5, z + 0.01], [x - 0.01, AH - 0.06 - l, z]], (t) => 0.008 * (1 - t) + 0.002, { seg: 3, steps: 3 }), M.bark('oak', [1, 2]), { color: rc }); }
      FB.flush({ bone: 'hill', label: 'root fringe' });
    }
  }
  // ---- the cave: silk cocoons hanging from the roof (torn and dim at 40% health), toadstools at the threshold, a deep glow
  {
    const silk = K.M.custom({ name: 'hollow.silk', color: 0xe6dcc0, emissive: 0xd8ffd0, glow: 0.12, night: 0.9, rough: 0.55, layer: 'rough', bump: 0.4, sheen: 0.3 });
    const silkD = K.M.custom({ name: 'hollow.silkTorn', color: 0x8a8068, emissive: 0x6a8060, glow: 0.02, night: 0.2, rough: 0.8, layer: 'rough', bump: 0.6 });
    for (let i = 0; i < 4; i++) {
      const b = 'cocoon' + i, s = [0.85, 1, 0.9, 0.75][i], prof = [];
      for (let k = 0; k <= 8; k++) { const t = k / 8; prof.push(new T.Vector2(Math.max(0.005, Math.sin(t * PI) * 0.075 * s * (1 - t * 0.2)), -t * 0.3 * s)); }
      const g = new T.LatheGeometry(lod ? prof.filter((_, k) => k % 2 === 0) : prof, L(10, 6, 4));
      if (lod === 2 && i > 1) { K.light({ bone: b, pos: [0, -0.15 * s, 0.05], color: 0xc8ffb8, size: 0.32, day: 0.12, night: 0.75 }); continue; }
      // the silk wound round it: a spiral of ridges (LOD 0)
      K.mesh(g, silk, { bone: b, label: 'cocoons', unless: 'd60' });
      if (lod < 2) K.mesh(g.clone().scale(0.92, 0.8, 0.92), silkD, { bone: b, label: 'cocoons', variant: 'd60' });
      if (lod < 2) K.mesh(C.sweep(K, [[0, 0, 0], [0.005, 0.06, 0], [0, 0.12, 0]], 0.004, { seg: 3, steps: 2 }), M.cord(), { bone: b, label: 'cocoons', color: C.col(K, 0xd8d0b8) });
      if (lod === 0) { const sp = []; for (let k = 0; k <= 16; k++) { const t = k / 16, r = Math.sin(t * PI) * 0.077 * s * (1 - t * 0.2); sp.push([Math.cos(t * TAU * 3) * r, -t * 0.3 * s, Math.sin(t * TAU * 3) * r]); } K.mesh(C.sweep(K, sp, 0.004, { seg: 3, steps: 32 }), silk, { bone: b, label: 'cocoons', unless: 'd60' }); }
      K.light({ bone: b, pos: [0, -0.15 * s, 0.05], color: 0xc8ffb8, size: 0.32, day: 0.12, night: 0.75 });
    }
    C.toadstool(K, { bone: 'cave', pos: [-AW * 0.65, 0, 0.12], count: L(3, 2, 1), cap: 0x5a7a9a, glow: 0x9dfff0, height: 0.12, seed: 110, lod });
    if (lod < 1) C.toadstool(K, { bone: 'cave', pos: [AW * 0.6, 0, 0.08], count: 2, cap: 0x5a7a9a, glow: 0x9dfff0, height: 0.1, seed: 111, lod });
    K.light({ bone: 'cave', pos: [0, 0.3, -0.35], color: 0x9dffb0, size: 0.9, day: 0.08, night: 0.5 });
    K.light({ bone: 'cave', pos: [0, 0.35, 0.1], color: 0xb0ffc0, size: 0, range: 1.6, day: 0.3, night: 1.6, real: true });
  }
  // ---- the brood fence on the crown: stakes and woven rods, hung with painted hides (torn at 80% health)
  const hides = [];
  {
    const FB = new C.Batch(K), wc = C.col(K, C.CPAL.withy), sr = 0.36, ns = L(14, 9, 6);
    for (let i = 0; i < ns; i++) { const a = i / ns * TAU, h = 0.26 + C.hash(i, 7) * 0.05; FB.add(new T.CylinderGeometry(0.012, 0.016, h, L(5, 4, 3)), M.wood(), { pos: [Math.sin(a) * sr, h / 2 - 0.03, Math.cos(a) * sr], rot: [(C.hash(i, 8) - 0.5) * 0.1, 0, (C.hash(i, 9) - 0.5) * 0.1], color: C.col(K, 0x6a5038) }); }
    for (let r = 0; r < L(4, 2, 1); r++) FB.add(new T.TorusGeometry(sr, 0.011, L(4, 3, 3), L(36, 20, 12)).rotateX(PI / 2), M.bark('yew', [1, 8]), { pos: [0, 0.06 + r * 0.045, 0], color: wc.clone().multiplyScalar(0.85 + 0.1 * r) });
    FB.flush({ bone: 'fence', label: 'fence' });
    // hides: stretched on the fence's outside, painted in the owner's colour with pale designs
    const hideL = K.layer('hollow.hide', {
      albedo: (c, S) => { c.fillStyle = '#d8c8a8'; c.fillRect(0, 0, S, S); c.fillStyle = '#f0e6cc'; c.strokeStyle = '#f0e6cc'; c.lineWidth = S * 0.035;
        // a beast's paw and a band of chevrons
        c.beginPath(); c.arc(S / 2, S * 0.42, S * 0.12, 0, TAU); c.fill(); for (const [dx, dy] of [[-0.14, -0.16], [-0.05, -0.22], [0.05, -0.22], [0.14, -0.16]]) { c.beginPath(); c.arc(S / 2 + dx * S, S * 0.42 + dy * S, S * 0.045, 0, TAU); c.fill(); }
        for (let k = 0; k < 5; k++) { c.beginPath(); c.moveTo(S * (0.1 + k * 0.18), S * 0.78); c.lineTo(S * (0.19 + k * 0.18), S * 0.7); c.lineTo(S * (0.28 + k * 0.18), S * 0.78); c.stroke(); } },
      team: (c, S) => { c.fillStyle = '#fff'; c.fillRect(0, 0, S, S); c.fillStyle = '#000'; c.beginPath(); c.arc(S / 2, S * 0.42, S * 0.13, 0, TAU); c.fill(); for (const [dx, dy] of [[-0.14, -0.16], [-0.05, -0.22], [0.05, -0.22], [0.14, -0.16]]) { c.beginPath(); c.arc(S / 2 + dx * S, S * 0.42 + dy * S, S * 0.055, 0, TAU); c.fill(); } c.fillRect(0, S * 0.66, S, S * 0.16); },
    });
    const hideM = K.M.custom({ name: 'hollow.hide', layer: hideL, team: 0.9, rough: 0.8, side: 'double', sheen: 0.2 });
    const HB = new C.Batch(K), nh = L(5, 3, 2);
    for (let i = 0; i < nh; i++) {
      const a = (i + 0.3) / nh * TAU, w = 0.2, h = 0.24, segs = L(4, 2, 1), pos = [], uv = [], idx = [];
      // the hide's outline: a stretched skin, wider at the shoulders, with leg tabs
      for (let j = 0; j <= segs; j++) for (let k = 0; k <= segs; k++) { const u = k / segs, v = j / segs, x = (u - 0.5) * w * (1 - 0.25 * Math.sin(v * PI)), y = 0.3 - v * h, bow = 0.02 * Math.sin(u * PI); pos.push(Math.sin(a) * (sr + 0.02 + bow) + Math.cos(a) * x, y, Math.cos(a) * (sr + 0.02 + bow) - Math.sin(a) * x); uv.push(u, 1 - v); }
      for (let j = 0; j < segs; j++) for (let k = 0; k < segs; k++) { const p = j * (segs + 1) + k, q = p + segs + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
      HB.add(g, hideM, {});
    }
    HB.flush({ bone: 'hides', label: 'hides', unless: 'd20' });
    // (three torn hides at every LOD: each makes bones, and every LOD must have the same skeleton)
    for (let i = 0; i < 3; i++) { const a = (i + 0.3) / 3 * TAU; hides.push(C.tornCloth(K, { bone: 'hides', pos: [Math.sin(a) * (sr + 0.03), 0.3, Math.cos(a) * (sr + 0.03)], rot: [0, a, 0], w: 0.18, h: 0.2, strips: 3, seed: 120 + i, lod, bit: 'd20' }).cloth); }
  }
  // ---- the totem: a carved post with four beast faces painted in the owner's colour, a crest of feathers on top
  {
    const TB = new C.Batch(K), wood = C.col(K, 0x7a5a3a), paint = M.dye('hide', [1, 1]), hT = 2.2 - TOP + 0.06;
    TB.add(new T.CylinderGeometry(0.055, 0.075, hT, L(10, 7, 5)).translate(0, hT / 2, 0), M.wood(), { color: wood });
    // the faces: wolf, boar, toad and roc, one above another, each a carved block turned to a different side
    const faces = [['wolf', 0.42, 0], ['boar', 0.6, PI / 2], ['toad', 0.78, PI], ['roc', 0.94, -PI / 2]];
    for (const [kind, y, a] of faces) {
      if (lod === 2) { TB.add(K.box(0.155, 0.03, 0.135, 0), paint, { pos: [0, y + 0.05, 0], rot: [0, a, 0], color: C.col(K, 0xffffff) }); continue; }
      const Q = (p) => [Math.sin(a) * p[2] + Math.cos(a) * p[0], y + p[1], Math.cos(a) * p[2] - Math.sin(a) * p[0]];
      TB.add(K.box(0.15, 0.13, 0.13, 0.02), M.wood(), { pos: Q([0, 0, 0.01]), rot: [0, a, 0], color: wood.clone().multiplyScalar(0.9) });
      TB.add(K.box(0.155, 0.03, 0.135, 0.01), paint, { pos: Q([0, 0.05, 0.012]), rot: [0, a, 0], color: C.col(K, 0xffffff) });
      if (kind === 'wolf') TB.add(new T.ConeGeometry(0.035, 0.08, L(6, 4, 3)).rotateX(PI / 2), M.wood(), { pos: Q([0, -0.02, 0.1]), rot: [0, a, 0], color: wood });
      if (kind === 'boar') for (const s of [-1, 1]) TB.add(new T.ConeGeometry(0.012, 0.06, 4), M.bone ? M.bone() : M.wood(), { pos: Q([s * 0.04, -0.04, 0.08]), rot: [0.4, a, s * 0.3], color: C.col(K, 0xe8dcc0) });
      if (kind === 'toad') TB.add(K.box(0.17, 0.03, 0.03, 0.01), M.wood(), { pos: Q([0, -0.03, 0.075]), rot: [0, a, 0], color: wood.clone().multiplyScalar(0.7) });
      if (kind === 'roc') TB.add(new T.ConeGeometry(0.03, 0.08, 4).rotateX(PI / 2 + 0.5), M.gold(), { pos: Q([0, -0.01, 0.1]), rot: [0, a, 0] });
      if (lod < 2) for (const s of [-1, 1]) TB.add(new T.SphereGeometry(0.014, 6, 4), M.gold(), { pos: Q([s * 0.035, 0.015, 0.068]) });
    }
    // the crest: feathers in a fan, dyed
    if (lod < 2) for (let k = 0; k < L(7, 4); k++) { const a = (k / (L(7, 4) - 1) - 0.5) * 1.4; TB.add(new T.ConeGeometry(0.018, 0.2, 4).translate(0, 0.1, 0).scale(1, 1, 0.3), M.dye('cloth', [1, 1]), { pos: [0, hT - 0.02, 0], rot: [0, 0, a], color: C.col(K, 0xffffff) }); }
    TB.flush({ bone: 'totem', label: 'totem' });
    if (lod < 2) C.sapSplit(K, { bone: 'totem', pos: [0, 0.3, 0.07], length: 0.2, width: 0.03, seed: 130, lod: lod + 1, bit: 'd60' });
    K.light({ bone: 'totem', pos: [0, 0.7, 0.1], color: 0xffd890, size: 0.5, day: 0.25, night: 0.8, when: 'work' });
  }
  // ---- the threshold nest and the six brood pods (the charges)
  {
    const NB = new C.Batch(K), tw = C.col(K, 0x7a6040);
    for (let k = 0; k < L(22, 10, 5); k++) {
      const a0 = k / L(22, 10, 5) * TAU, a1 = a0 + 1.2 + C.hash(k, 4) * 0.6, r = NR * (0.85 + C.hash(k, 5) * 0.2), y = 0.03 + C.hash(k, 6) * 0.07, pts = [];
      for (let j = 0; j <= 4; j++) { const a = lerp(a0, a1, j / 4); pts.push([Math.sin(a) * r, y + Math.sin(j / 4 * PI) * 0.03, Math.cos(a) * r]); }
      NB.add(C.sweep(K, pts, 0.016, { seg: L(4, 3, 3), steps: L(6, 4, 2) }), M.bark('yew', [1, 3]), { color: tw.clone().multiplyScalar(0.8 + C.hash(k, 7) * 0.35) });
    }
    NB.add(new T.CircleGeometry(NR * 0.95, L(16, 10, 6)).rotateX(-PI / 2), M.moss(), { pos: [0, 0.02, 0], color: C.col(K, 0x4a3e2a) });
    NB.flush({ bone: 'nest', label: 'nest' });
    const podM = K.M.custom({ name: 'hollow.pod', color: 0xffffff, team: 1, emissive: 0xfff4dc, glow: 0.01, night: 0.5, rough: 0.3, layer: 'rough', bump: 0.3 });
    const husk = K.M.custom({ name: 'hollow.husk', color: 0x8a7a5a, rough: 0.7, layer: 'rough', bump: 0.6 });
    const prof = []; for (let k = 0; k <= 8; k++) { const t = k / 8; prof.push(new T.Vector2(Math.max(0.004, Math.sin(t * PI) * 0.08 * (1 - t * 0.25)), t * 0.2)); }
    for (let i = 0; i < 6; i++) {
      if (i === 5) {
        // the spent pod: a split husk, its halves fallen open
        for (const s of [-1, 1]) K.mesh(new T.LatheGeometry(prof.slice(0, 7), L(8, 5, 3), s > 0 ? 0 : PI, PI), husk, { bone: 'pod' + i, pos: [s * 0.02, 0, 0], rot: [0, 0, s * 0.5], label: 'pods' });
        continue;
      }
      K.mesh(new T.LatheGeometry(lod === 2 ? prof.filter((_, k) => k % 2 === 0) : prof, L(10, 7, 4)), podM, { bone: 'pod' + i, label: 'pods' });
      if (lod === 0) for (let k = 0; k < 3; k++) { const a = k / 3 * TAU; K.mesh(C.sweep(K, [0, 1, 2, 3, 4].map((j) => { const t = j / 4 * 0.95, r = Math.sin(t * PI) * 0.081 * (1 - t * 0.25); return [Math.sin(a + t) * r, t * 0.2, Math.cos(a + t) * r]; }), 0.003, { seg: 3, steps: 6 }), M.glow(0xfff0c0, 0.4, 1.6), { bone: 'pod' + i, label: 'pods' }); }
      K.light({ bone: 'pod' + i, pos: [0, 0.1, 0], color: 0xfff0d0, team: 0.8, size: 0.28, day: 0.1, night: 0.6 });
    }
  }
  // ---- damage at the foot (20% health)
  C.litter(K, { bone: 'yard', pos: [0, 0, 0.3], r: 1.0, count: 10, seed: 140, lod, bit: 'd80' });
  if (lod < 2) C.embers(K, { bone: 'totem', pos: [0.05, 0.2, 0.06], count: L(5, 3, 0), seed: 141, bit: 'd80' });
  K.emit('smoke', { bone: 'totem', pos: [0, 0.25, 0.06], rate: { idle: 2 }, life: 3, speed: 0.25, spread: 0.2, size: [0.12, 0.45], color: 0x3a3530, alpha: 0.45, when: 'damaged' });
  K.emit('motes', { bone: 'cave', pos: [0, 0.4, -0.1], area: [0.8, 0.3, 0.3], rate: { idle: 1.2, work: 5 }, life: 2.5, speed: 0.15, spread: 0.6, rise: 0.08, size: [0.03, 0.012], color: 0xc8ffb8, color2: 0xffffff, alpha: 0.7 });
  K.emit('fireflies', { bone: 'yard', pos: [0, 0.9, 0], area: [2.2, 1.0, 2.0], count: 12, rate: { idle: 1 }, size: [0.1, 0.14], color: 0xe0ffd0, color2: 0x9dffb0, night: true });
  K.socket('nest', { bone: 'nest', pos: [0, 0.1, 0] });
  return { data: { growth, hides } };
}

// ---------------------------------------------------------------- the motion
export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  if (clip === 'build') {
    const k = phase, s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, Math.min(1, k * 2));
    B.yard.scale.set(s(0, 0.2), 1, s(0, 0.2));
    const sink = smooth((k - 0.5) / 0.2), cb = B[d.growth.cocoon];
    cb.scale.set(1 + sink * 0.2, Math.max(tiny, (1 - sink) * cb.scale.y), 1 + sink * 0.2); cb.position.y -= sink * 0.12;
    if (k >= 0.7) { cb.scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(Math.max(tiny, 1 - smooth((k - 0.7) / 0.1))); }
    // the rock heaves up out of the ground, the moss spreads over it, the mouth opens
    const heave = smooth((k - 0.5) / 0.16);
    B.hill.position.y = -H * 0.9 * (1 - heave); B.hill.scale.set(0.7 + 0.3 * heave, Math.max(tiny, heave), 0.7 + 0.3 * heave);
    B.moss.scale.setScalar(s(0.62, 0.74));
    B.cave.scale.setScalar(s(0.66, 0.74));
    B.roots.scale.setScalar(s(0.68, 0.8));
    B.fence.scale.setScalar(s(0.76, 0.84)); B.hides.scale.setScalar(s(0.8, 0.88));
    B.totem.scale.set(s(0.82, 0.86), s(0.82, 0.92), s(0.82, 0.86));
    B.nest.scale.setScalar(s(0.86, 0.94));
    for (let i = 0; i < 6; i++) B['pod' + i].scale.setScalar(s(0.9 + i * 0.012, 0.96 + i * 0.008));
    B.ylights.scale.setScalar(s(0.93, 1));
    // (a light on a bone scaled to nothing still glows: the cocoons and pods wait under the ground until grown)
    if (k < 0.66) B.cave.position.y = -3;
    if (k < 0.9) B.nest.position.y = -3;
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  const work = clip === 'work';
  for (let i = 0; i < 4; i++) {
    const b = B['cocoon' + i];
    b.rotation.z = 0.06 * Math.sin(w * (work ? 2 : 1) + i * 1.7); b.rotation.x = 0.04 * Math.sin(w + i);
    const pulse = 1 + (work ? 0.08 : 0.03) * Math.sin(w * (work ? 6 : 2) + i * 2);
    b.scale.set(pulse, 1 / pulse, pulse);
  }
  for (const c of d.hides) C.clothPose(P, c, phase, 0.5);
  // the refilling pod (dim and small to full over the idle cycle); at work the front pod swells and bursts
  B.pod4.scale.setScalar(work ? 1 : 0.55 + 0.45 * smooth(phase));
  if (work) { const t = phase; B.pod0.scale.setScalar(t < 0.7 ? 1 + 0.25 * smooth(t / 0.7) : Math.max(tiny, 1.25 * (1 - smooth((t - 0.7) / 0.08)))); }
}
