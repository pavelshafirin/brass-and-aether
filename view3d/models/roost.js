// The Dragon Roost (Verdant Court boss building, size 3), the owner's pick B of the block-outs: the burnt ring. Eight
// old standing stones in a ring 2.4 across, the front ones lower, round a hollow where the ground has been burned to
// slag and glass. The stones are blackened on their inner faces and tops by heat, the inner edges slumped and run
// like wax; deep claw marks are raked down two of them, and one is rubbed smooth and pale where a huge flank has
// leant on it for years. Each stone carries a carved rune that lights as a Sprig is given (bits r1..r8); the two gate
// stones at the front are bound with cloth in the owner's colour and hang long tails, and a torn band clings to one
// stone at the back. In the middle, on a low heap
// of fused stone, the egg (0.75 wide, 1.1 tall, its top at 1.55) lies in a pit of embers: dark, in big overlapping
// scales like the Dragon's, veined with a deep ember glow faintly tinted with the owner's colour; as it hatches, fine
// hairline cracks branch over it and widen, and plates of shell lift. Round the rim: a great curled horn
// sheath the Dragon sloughed, shed scales, and the bones of large prey.
//
// Clips: idle (the egg breathes, swelling 2% every 3 s; the embers breathe), hatching (while the egg hatches, its
// phase the hatching's progress, which the game gives (actors.js INSTANCE roost): the egg swells by up to a fifth and
// sinks its foot into the heap), hatch (one-shot, 3 s: the shell bursts outward in shards, the
// stones topple outward, the ring is left as rubble; the Dragon itself appears in the burst), build (phase =
// progress: 0-50% the shared growth cocoon; then the ground burns to slag, the stones rise, the egg is laid last).
// Per-instance: bits r1..r8 (Sprigs given), k1..k5 (the egg's crack stages in the hatching's last quarter, light
// leaking through); channels `hatch` (the progress, 0..1: a glow rising in the egg and spilling on the stones, embers
// rising from the ring, more smoke) and `rockZ` / `rockX` (the egg rocking on its foot, harder as the hatching nears
// its end: angles the engine works out each frame, since a progress clip cannot carry a quick rock). So the owner and
// his enemy both see from across the field that a Dragon is coming, and how soon.
// Damage: 20% the gate cloths torn; 35% a stone has cracked and fallen in two; 60% a second stone fallen, the
// bands burnt off the left side, fire; 85% half the ring down, the heap broken, embers scattered, heavy smoke.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'roost', name: 'Dragon Roost', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.4, height: 1.6,
  clips: {
    idle: { dur: 6, loop: true, fps: 10 },
    hatching: { dur: 1, loop: false, frames: 41 },
    hatch: { dur: 3, loop: false, frames: 61 },
    build: { dur: 1, loop: false, frames: 81 },
  },
  channels: ['hatch'],
  drivers: [{ bone: 'egg', channel: 'rockZ', axis: [0, 0, 1] }, { bone: 'egg', channel: 'rockX', axis: [1, 0, 0] }],
  variants: ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8', 'k1', 'k2', 'k3', 'k4', 'k5', D('d20', 0.2), D('d35', 0.35), D('d60', 0.6), D('d85', 0.85)],
};

const PI = Math.PI, TAU = PI * 2;
const { lerp, smooth, clamp } = C;
const PZ = -0.05, RING = 1.12, EY = 0.42, EH = 1.1, ER = 0.375;      // the pit's z, the ring's radius, the egg
// the stones: heading, height, lean; the front ones lower; [claws, rubbed] marks; which fall with damage
const ST = Array.from({ length: 8 }, (_, i) => { const a = PI / 2 + 0.42 + i / 7 * (TAU - 0.84), front = Math.max(0, Math.sin(a)); return { a, h: 1.32 - front * 0.42 + C.hash(i, 1) * 0.12, lean: 0.06 + C.hash(i, 2) * 0.12, w: 0.2 + C.hash(i, 3) * 0.05 }; });
const FALL = { 5: 'd35', 2: 'd60', 3: 'd85', 6: 'd85' };
// the egg's surface: radius at height fraction v (0 foot .. 1 top), wider below the middle
const eggR = (v) => { const y = v * 2 - 1; return ER * Math.sqrt(Math.max(0, 1 - y * y)) * (1 - 0.13 * y); };

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), n3 = C.noise3(301), R = C.rng(303);
  // ---- bones
  K.bone('ground');
  K.bone('ring');
  ST.forEach((s, i) => K.bone('stone' + i, { parent: 'ring', pos: [Math.cos(s.a) * RING, 0, PZ + Math.sin(s.a) * RING * 0.95], rot: [0, -s.a + PI / 2, 0] }));
  K.bone('heap', { pos: [0, 0, PZ] });
  K.bone('egg', { parent: 'heap', pos: [0, EY, 0] });
  K.bone('shell', { parent: 'egg' });
  for (let i = 0; i < 8; i++) K.bone('shard' + i, { parent: 'egg' });
  K.bone('rim');
  const growth = C.growthCocoon(K, { w: 2.1, d: 2.0, h: 0.9, roots: L(10, 6, 0), seed: 305, lod: Math.min(2, lod + 1) }).growth;

  // ---- the ground: burnt to slag and glass in the hollow, ash round it
  {
    C.groundPatch(K, { bone: 'ground', r: [1.4, 1.3], color: 0x3a3430, seed: 306, lod });
    C.groundPatch(K, { bone: 'ground', pos: [0, 0.002, PZ], r: [1.05, 1.0], y: 0.008, color: (x, z) => C.col(K, 0x17120f).lerp(C.col(K, 0x2c2420), clamp(Math.hypot(x, z - PZ) / 1.0)), seed: 307, lod });
    // glassy runs of slag where the heat was fiercest, round the heap
    const slagM = K.M.custom({ name: 'roost.slag', color: 0xffffff, rough: 0.25, metal: 0.25, layer: C.lay(K, 'rock'), bump: 1.2 });
    for (let k = 0; k < L(5, 3, 0); k++) { const a = k / 5 * TAU + 0.5, r = 0.72 + C.hash(k, 3) * 0.12, s = new T.CircleGeometry(0.16 + C.hash(k, 4) * 0.08, 9).rotateX(-PI / 2), Q = s.attributes.position; for (let i = 1; i < Q.count; i++) { const f = 0.6 + C.hash(i, k + 9) * 0.5; Q.setXYZ(i, Q.getX(i) * f * 1.5, 0, Q.getZ(i) * f); } C.paintVC(K, s, C.col(K, 0x1a1512)); K.mesh(s, slagM, { bone: 'ground', pos: [Math.cos(a) * r, 0.013, PZ + Math.sin(a) * r], rot: [0, -a, 0], label: 'slag' }); }
    // cracks in the slag, a dull red in their depths near the pit
    if (lod < 2) { const B = new C.Batch(K); for (let i = 0; i < L(9, 5); i++) { const a = i / 9 * TAU + R() * 0.4, pts = []; let r = 0.42; for (let k = 0; k < 4; k++) { pts.push([Math.cos(a + (R() - 0.5) * 0.3) * r, 0.016, PZ + Math.sin(a + (R() - 0.5) * 0.3) * r]); r += 0.1 + R() * 0.08; } B.add(C.strip(K, pts, (t) => 0.012 * (1 - t), { side: [0, 0, 1], normal: [0, 1, 0], steps: 3 }), M.glow(0xff5a1a, 0.15, 0.6, { color: 0x1a0c08, rough: 1 }), {}); } B.flush({ bone: 'ground', label: 'cracks' }); }
  }

  // ---- the stones: weathered limestone menhirs, sooted and slumped on their inner faces; runes; bands
  const soot = C.col(K, 0x1c1816), glass = C.col(K, 0x2a2622), pale = C.col(K, 0xd8d0c0);
  const cloths = [], torn = [];
  ST.forEach((s, i) => {
    const bone = 'stone' + i, fall = FALL[i], h = s.h, claws = i === 1 || i === 4, rubbed = i === 6;
    const st = C.limestone(K, { bone, pos: [0, h / 2, 0], rot: [-s.lean, 0, 0], size: [s.w, h / 2, s.w * 0.68], box: 3.2, top: 0.6, cuts: 4, beds: 0.1, lump: 0.25, seed: 310 + i, detail: [3, 2, 1], moss: 0.15, lichen: 0.25, lod, unless: fall });
    // heat: the inner face (-z in the stone's frame, toward the pit) and the top sooted, glassy where it ran
    const g = st.geo; if (g && g.attributes.color) { const P = g.attributes.position, Cc = g.attributes.color; for (let k = 0; k < P.count; k++) { const z = P.getZ(k), y = P.getY(k), inner = smooth((-z + 0.02) / (s.w * 0.6)), top = smooth((y - h * 0.55) / (h * 0.45)); let c = new T.Color(Cc.getX(k), Cc.getY(k), Cc.getZ(k)); c.lerp(soot, clamp(inner * 0.85 + top * 0.35)); if (inner > 0.7 && y < h * 0.3) c.lerp(glass, 0.6); if (rubbed && z > 0 && y > 0.3 && y < 0.8) c.lerp(pale, 0.55 * smooth(1 - Math.abs(y - 0.55) / 0.25)); Cc.setXYZ(k, c.r, c.g, c.b); } Cc.needsUpdate = true; }
    // claw marks: three deep grooves raked down the outer face
    if (claws && lod < 2) { const B = new C.Batch(K); for (let c = 0; c < 3; c++) { const x = (c - 1) * 0.055, pts = [[x - 0.02, h * 0.85, s.w * 0.7 + 0.005], [x, h * 0.55, s.w * 0.72 + 0.005], [x + 0.025, h * 0.28, s.w * 0.7 + 0.005]]; B.add(C.strip(K, pts, (t) => 0.012 * Math.sin(PI * (0.1 + t * 0.85)), { side: [1, 0, 0], normal: [0, 0, 1], steps: L(6, 3) }), M.rock(), { color: C.col(K, 0x14110f) }); } B.flush({ bone, label: 'claws', unless: fall }); }
    // the rune: carved on the outer face, dark until its Sprig is given
    if (lod < 2) {
      const rg = new T.PlaneGeometry(0.13, 0.13); rg.translate(0, h * 0.62, s.w * 0.69 + 0.006);
      K.mesh(rg, M.sigil(0x2a2420), { bone, label: 'rune', unless: fall });
      K.mesh(rg.clone().translate(0, 0, 0.002), M.rune(0xffb050), { bone, label: 'rune', variant: 'r' + (i + 1), unless: fall });
    }
    // the owner's cloth: bands on the two gate stones (with their tails) and one torn band on the far side
    if (i === 0 || i === 7 || i === 3) {
      const bh = 0.1, y = h * 0.38, rx = s.w * 1.06, rz = s.w * 0.74, n = L(14, 9, 6), pos = [], idx = [], uv = [];
      for (let k = 0; k <= n; k++) { const a = k / n * TAU * (i === 3 ? 0.62 : 1) + (i === 3 ? 2.2 : 0), sk = 1 + 0.06 * Math.sin(a * 3 + i); for (const dy of [-bh / 2, bh / 2]) { pos.push(Math.cos(a) * rx * sk, y + dy - Math.sin(a) * 0.03, Math.sin(a) * rz * sk); uv.push(k / n * 2, dy > 0 ? 1 : 0); } }
      for (let k = 0; k < n; k++) { const a = k * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
      const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); bg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); bg.setIndex(idx); bg.computeVertexNormals();
      bg.rotateX(-s.lean); C.paintVC(K, bg, (x, y, z) => C.col(K, 0xffffff).multiplyScalar(0.55 + 0.3 * C.fbm3(n3, x * 12, y * 12, z * 12 + i, 2))); K.mesh(bg, M.dye('cloth', [2, 2], 0.85), { bone, label: 'band', unless: fall || ((i === 1 || i === 0) ? 'd60' : undefined) });
    }
    // the gate stones' long tails
    if (i === 0 || i === 7) {
      const p = [0, h * 0.4 + 0.05, s.w * 0.8];
      cloths.push(C.banner(K, { bone, pos: p, rot: [-s.lean, 0, 0], w: 0.22, h: h * 0.4, tail: 0.12, sigil: true, cords: false, seed: 320 + i, lod, unless: 'd20' }).cloth);
      torn.push(C.tornCloth(K, { bone, pos: p, rot: [-s.lean, 0, 0], w: 0.22, h: 0.22, team: true, strips: 3, seed: 324 + i, lod, bit: 'd20' }).cloth);
    }
    // fallen with damage: the stone broken in two, its top lying in toward the pit
    if (fall) {
      C.limestone(K, { bone, pos: [0.05, s.w * 0.5, -(h * 0.3 + 0.12)], rot: [0.08, 0.25, 0], size: [s.w, s.w * 0.6, h * 0.3], box: 3.2, cuts: 4, beds: 0.1, seed: 330 + i, detail: [2, 1, 1], lod, bit: fall });
      C.limestone(K, { bone, pos: [0, h * 0.2, 0], size: [s.w, h * 0.2, s.w * 0.68], box: 3.2, top: 0.3, cuts: 5, beds: 0.1, seed: 340 + i, detail: [2, 1, 1], lod, bit: fall });
    }
  });

  // ---- the heap of fused stone and the pit of embers
  {
    const hp = []; for (let k = 0; k <= 8; k++) { const t = k / 8; hp.push(new T.Vector2(lerp(0.72, 0.34, t), EY * Math.sin(t * PI / 2) * 1.05)); } hp.push(new T.Vector2(0.001, EY * 0.9));
    const g = new T.LatheGeometry(hp, L(24, 14, 8)), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + (C.fbm3(n3, x * 6, y * 6, z * 6, 2) - 0.5) * 0.25; P.setXYZ(i, x * k, y * (y > 0.01 ? k : 1), z * k); }
    g.computeVertexNormals(); C.paintVC(K, g, (x, y, z) => C.col(K, 0x2a221e).lerp(C.col(K, 0x14100e), smooth(y / EY)));
    K.mesh(g, K.M.custom({ name: 'roost.slag', color: 0xffffff, rough: 0.25, metal: 0.25, layer: C.lay(K, 'rock'), bump: 1.2 }), { bone: 'heap', label: 'heap', unless: 'd85' });
    // stone shards fused into the heap's flanks
    if (lod < 2) for (let i = 0; i < L(10, 5); i++) { const a = i / 10 * TAU + R(), r = 0.55 + R() * 0.12; C.fieldstone(K, { bone: 'heap', pos: [Math.cos(a) * r, 0.1 + R() * 0.1, Math.sin(a) * r], rot: [R(), a, R()], size: [0.07, 0.05, 0.05], moss: 0, lichen: 0, seed: 350 + i, lod: lod + 1, unless: 'd85' }); }
    C.embers(K, { bone: 'heap', pos: [0, EY - 0.02, 0], count: L(14, 8, 2), spread: 0.32, seed: 360 });
    K.light({ bone: 'heap', pos: [0, EY + 0.15, 0.15], color: 0xff7a30, size: 1.2, day: 0.15, night: 0.7, flicker: 0.25 });
    // (at the last crack stage the ember inside the egg spills warm on the nearest stones)
    K.light({ bone: 'heap', pos: [0, EY + 0.5, 0], color: 0xff6a28, size: 1.15, day: 0.25, night: 0.6, flicker: 0.35, variant: 'k5' });
    // the hatching: a glow that rises in the egg with the progress (a faint one from the start, so that a hatching
    // has begun is plain at once; on the egg's face toward the camera, since the shell would hide it inside), and its spill on the heap and the ring growing with it
    // (over the egg's crown, where the game camera looks down on it: on its flank the glow was hidden from above)
    K.light({ bone: 'egg', pos: [0, EH * 0.95, ER * 0.35], color: 0xff9a3a, size: 1.3, day: 0.6, night: 0.9, flicker: 0.3, channel: 'hatch', base: 0.06, chRate: 0.94 });
    K.light({ bone: 'heap', pos: [0, 0.1, 0.4], color: 0xff6a28, size: 2.4, day: 0.2, night: 0.8, flicker: 0.2, channel: 'hatch', base: -0.2, chRate: 1.2 });
    // the heap broken and its embers scattered (85%)
    for (let i = 0; i < L(5, 3, 2); i++) { const a = i * 1.3 + 0.4, r = 0.5 + C.hash(i, 9) * 0.25; C.limestone(K, { bone: 'heap', pos: [Math.cos(a) * r, 0.06, Math.sin(a) * r], size: [0.12, 0.07, 0.1], rot: [0.3, a, 0.2], box: 2.4, cuts: 4, beds: 0, seed: 365 + i, detail: [1, 0, 0], lod, bit: 'd85' }); }
    if (lod < 2) C.embers(K, { bone: 'heap', pos: [0.2, 0.02, 0.45], count: L(8, 4, 0), spread: 0.5, seed: 370, bit: 'd85' });
  }

  // ---- the egg: dark scales overlapping like a pine cone's, veined with the owner's colour
  {
    const segU = L(36, 20, 10), segV = L(28, 16, 8), rows = 11, cols = 13;
    const g = new T.SphereGeometry(1, segU, segV), P = g.attributes.position, cl = [];
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), v = (y + 1) / 2, th = Math.atan2(z, x);
      const rv = v * rows, row = Math.floor(rv), fu = (th / TAU + 0.5) * cols + (row % 2) * 0.5, fv = rv - row, du = fu - Math.round(fu);
      // each scale: proud at its lower edge, sinking toward the next row up; rounded sides
      const sc = lod < 2 ? (1 - fv) * (1 - 4 * du * du) * 0.028 : 0, r = eggR(v) + sc, hx = Math.hypot(x, z) || 1;
      P.setXYZ(i, x / hx * r, v * EH, z / hx * r);
      const c = C.col(K, 0x2a2a26).lerp(C.col(K, 0x3e3c34), (1 - fv) * 0.6 + C.hash(row, Math.round(fu)) * 0.2).multiplyScalar(0.7 + 0.3 * (1 - fv)); cl.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); g.computeVertexNormals();
    K.mesh(g, K.M.custom({ name: 'roost.egg', color: 0xffffff, rough: 0.42, metal: 0.18, layer: 'rough', bump: 0.6 }), { bone: 'shell', label: 'egg' });
    const vein = K.M.custom({ name: 'roost.vein', color: 0x3a1a10, team: 0.35, rough: 0.5, emissive: 0x7a2a10, glow: 0.03, night: 0.15, grime: 0 });
    // (an amber ember, not a red: a deep orange went pink under the dusk light and the tone map)
    const crackM = K.M.custom({ name: 'roost.crack', color: 0x140804, rough: 0.6, emissive: 0xffa437, glow: 1.3, night: 2.0, grime: 0 });
    const onEgg = (v, a, out = 0.004) => { const r = eggR(v) + 0.02 + out; return [Math.cos(a) * r, v * EH, Math.sin(a) * r]; };
    // the veins: meandering up from the foot, forking
    if (lod < 2) {
      const B = new C.Batch(K);
      for (let k = 0; k < L(7, 5); k++) { const a0 = k / 7 * TAU + 0.3, pts = []; for (let j = 0; j <= 8; j++) { const v = lerp(0.12, 0.88, j / 8); pts.push(onEgg(v, a0 + 0.35 * Math.sin(j * 1.3 + k) + j * 0.04)); } B.add(C.sweep(K, pts, (t) => 0.006 * (1 - t * 0.7), { seg: 3, steps: L(12, 6) }), vein, {}); }
      B.flush({ bone: 'shell', label: 'veins' });
    } else K.mesh(new T.TorusGeometry(eggR(0.45) + 0.02, 0.012, 3, 10).rotateX(PI / 2), vein, { bone: 'shell', pos: [0, 0.45 * EH, 0], label: 'veins' });
    // the crack stages: fine hairlines that branch as they run and widen stage by stage, a deep ember glowing in
    // them; from the fourth stage plates of shell lift at the cracks' edges
    const RC = C.rng(331);
    const hair = (v, a, len, w, depth, B) => {
      const pts = [onEgg(v, a, 0.004)]; let dv = -0.035 - RC() * 0.02, da = (RC() - 0.5) * 0.08;
      for (let j = 0; j < len; j++) { v += dv; a += da + (RC() - 0.5) * 0.1; da *= 0.8; pts.push(onEgg(Math.max(0.06, Math.min(0.95, v)), a, 0.004)); if (depth < (lod ? 1 : 2) && j > 1 && RC() < 0.3) hair(v, a, Math.max(2, len - j - 1), w * 0.6, depth + 1, B); }
      B.add(C.sweep(K, pts, (t) => w * (1 - t * 0.85) * (1 + 0.8 * Math.max(0, 1 - t * 4)), { seg: 3, steps: pts.length }), crackM, {});
    };
    for (let s = 0; s < 5; s++) {
      // (wide enough to read from the game camera: they are the countdown's last seconds)
      const B = new C.Batch(K), w = 0.009 + s * 0.005;
      for (let k = 0; k < (lod === 2 ? 1 + (s >> 1) : lod === 1 ? 2 + (s >> 1) : 2 + s); k++) hair(0.9 - (k % 3) * 0.12, 0.6 + k * 1.7 + s * 0.4, lod === 2 ? 4 : 7 + s, w, lod, B);
      // (the cracks of earlier stages carry on, wider)
      if (s >= 3 && lod < 2) for (let k = 0; k < (s - 2) * 2; k++) {
        const v = 0.55 + RC() * 0.3, a = RC() * TAU, pg = new T.SphereGeometry(1, 5, 3, a, 0.16 + 0.1 * RC(), (1 - v) * PI - 0.06, 0.1 + 0.06 * RC()), Q = pg.attributes.position;
        for (let q = 0; q < Q.count; q++) { const x = Q.getX(q), y = Q.getY(q), z = Q.getZ(q), vv = (y + 1) / 2, rr = eggR(vv) + 0.03, hx = Math.hypot(x, z) || 1; Q.setXYZ(q, x / hx * rr, vv * EH, z / hx * rr); }
        pg.computeVertexNormals(); B.add(pg, K.M.custom({ name: 'roost.shard', color: 0x2e2c28, rough: 0.42, metal: 0.18, side: 'double' }), { rot: [0.05, 0, 0.04] });
      }
      B.flush({ bone: 'shell', label: 'cracks', bit: 'k' + (s + 1) });
    }
    // the shards the shell bursts into (shown only in the hatch clip)
    for (let i = 0; i < 8; i++) {
      if (lod === 2) break;
      const sg = new T.SphereGeometry(1, L(6, 4, 3), L(5, 3, 2), (i % 4) / 4 * TAU, TAU / 4, (i < 4 ? 0.15 : 0.5) * PI, 0.36 * PI), Q = sg.attributes.position;
      for (let k = 0; k < Q.count; k++) { const x = Q.getX(k), y = Q.getY(k), z = Q.getZ(k), v = (y + 1) / 2, r = eggR(v) + 0.01, hx = Math.hypot(x, z) || 1; Q.setXYZ(k, x / hx * r, v * EH, z / hx * r); }
      sg.computeVertexNormals();
      K.mesh(sg, K.M.custom({ name: 'roost.shard', color: 0x2e2c28, rough: 0.42, metal: 0.18, side: 'double' }), { bone: 'shard' + i, label: 'shard' });
    }
  }

  // ---- round the rim: the sloughed horn sheath, shed scales, prey bones
  {
    const B = new C.Batch(K);
    const hp = []; for (let k = 0; k <= 10; k++) { const t = k / 10, a = t * PI * 1.1; hp.push([0.62 + Math.cos(a) * 0.22 * (1 - t * 0.3), 0.06 + Math.sin(a) * 0.2 * (1 - t * 0.2), 0.55 + t * 0.2]); }
    B.add(C.sweep(K, hp, (t) => 0.075 * (1 - t) + 0.008, { seg: L(10, 6, 4), steps: L(16, 8, 4) }), M.horn(), { color: C.col(K, 0x8a7a62) });
    if (lod < 2) for (let i = 0; i < L(6, 3); i++) { const sg = new T.CircleGeometry(0.09, 6); sg.scale(1, 1.3, 1); B.add(sg, K.M.custom({ name: 'roost.egg', color: 0xffffff, rough: 0.42, metal: 0.18, layer: 'rough', bump: 0.6 }), { pos: [-0.75 + i * 0.13, 0.02 + i % 2 * 0.01, 0.58 + C.hash(i, 7) * 0.2], rot: [-PI / 2 + 0.25, 0, i], color: C.col(K, 0x34322c) }); }
    // prey bones: a long bone or two, ribs, a skull, at the back left
    if (lod < 2) {
      const bc = C.col(K, 0xcfc4ac);
      for (let i = 0; i < L(6, 3); i++) { const x = -0.92 + i * 0.07; B.add(C.sweep(K, [[x, 0.02, -0.42], [x + 0.03, 0.16, -0.32], [x + 0.06, 0.04, -0.18]], 0.012, { seg: 4, steps: 3 }), M.bone(), { color: bc }); }
      B.add(C.sweep(K, [[-0.55, 0.03, -0.72], [-0.2, 0.03, -0.78]], 0.022, { seg: 5, steps: 1 }), M.bone(), { color: bc });
      for (const x of [-0.56, -0.19]) B.add(new T.SphereGeometry(0.035, 5, 4), M.bone(), { pos: [x, 0.03, x < -0.3 ? -0.72 : -0.78], color: bc });
      B.add(new T.SphereGeometry(0.08, L(8, 5), L(6, 4)), M.bone(), { pos: [-0.62, 0.06, -0.2], scale: [1, 0.8, 1.4], color: bc });
      B.add(new T.ConeGeometry(0.05, 0.14, 5), M.bone(), { pos: [-0.62, 0.05, -0.05], rot: [PI / 2, 0, 0], color: bc });
    }
    B.flush({ bone: 'rim', label: 'rim' });
  }
  C.litter(K, { bone: 'ground', pos: [0, 0, 0.3], r: 1.2, count: L(10, 6, 3), seed: 380, lod, bit: 'd35' });

  // ---- smoke and fire
  K.emit('smoke', { bone: 'heap', pos: [0, EY, 0], area: [0.3, 0.02, 0.3], rate: { idle: 0.6, hatching: 2, build: 0 }, life: 3, size: [0.08, 0.35], speed: 0.04, rise: 0.12, color: 0x7a7068, alpha: 0.18, built: [1, 1] });
  // the hatching: embers lifting off the whole ring and the heap, more of them as it nears its end, and smoke
  K.emit('embers', { bone: 'heap', pos: [0, 0.1, 0], area: [0.9, 0.1, 0.9], rate: 14, life: 2.2, speed: 0.25, spread: 0.4, rise: 0.5, size: [0.035, 0.012], color: 0xffb050, color2: 0xff5010, alpha: 1, built: [1, 1], channel: 'hatch', base: -0.05, chRate: 1.05 });
  K.emit('smoke', { bone: 'heap', pos: [0, EY + EH, 0], area: [0.2, 0.05, 0.2], rate: 2.5, life: 3.5, size: [0.15, 0.6], speed: 0.1, rise: 0.3, color: 0x6a5a50, alpha: 0.22, built: [1, 1], channel: 'hatch', base: -0.3, chRate: 1.3 });
  K.emit('motes', { bone: 'heap', pos: [0, EY + 0.1, 0], area: [0.5, 0.1, 0.5], rate: { idle: 1.2, hatching: 5 }, life: 1.6, speed: 0.15, spread: 0.3, rise: 0.25, size: [0.02, 0.01], color: 0xffa040, color2: 0xff5010, alpha: 0.9, built: [1, 1] });
  K.emit('fire', { bone: 'ring', pos: [-0.9, 0.3, -0.2], area: [0.3, 0.1, 0.5], rate: 8, life: 0.7, size: [0.1, 0.03], speed: 0.3, damage: [0.6, 1] });
  K.emit('hurtsmoke', { bone: 'ring', pos: [0.3, 0.5, -0.6], rate: 1.5, life: 3.5, size: [0.15, 0.7], damage: [0.35, 1] });
  K.emit('hurtsmoke', { bone: 'heap', pos: [0, 0.6, 0], rate: 2, life: 4, size: [0.2, 0.9], damage: [0.85, 1] });
  return { data: { growth, cloths, torn } };
}

export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  for (let i = 0; i < 8; i++) B['shard' + i].scale.setScalar(tiny);
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, phase);
    // the ground burns to slag; the stones rise one after another; the heap; the egg is laid last
    B.ground.scale.set(s(0.5, 0.62), 1, s(0.5, 0.62)); B.rim.scale.setScalar(s(0.6, 0.7));
    for (let i = 0; i < 8; i++) { const a = 0.56 + i * 0.03, up = s(a, a + 0.1), on = up > 0.01 ? 1 : tiny; B['stone' + i].scale.set(on, up, on); }
    B.heap.scale.set(s(0.78, 0.88), s(0.78, 0.88), s(0.78, 0.88)); B.egg.scale.setScalar(s(0.88, 0.98));
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  const e = B.egg;
  if (clip === 'hatch') {
    // shaking hard, then the burst: the shell flies apart in shards, the stones topple outward and settle as rubble
    const burst = smooth((phase - 0.32) / 0.06), fly = clamp((phase - 0.34) / 0.4);
    const shake = (1 - burst) * smooth(phase / 0.3);
    e.rotation.z = 0.12 * shake * Math.sin(w * 22); e.rotation.x = 0.08 * shake * Math.sin(w * 17 + 1);
    B.shell.scale.setScalar(burst > 0.5 ? tiny : 1 + 0.06 * shake);
    for (let i = 0; i < 8; i++) {
      const b = B['shard' + i]; if (burst < 0.5) continue;
      const a = (i % 4) / 4 * TAU + PI / 4, up = i < 4 ? 1 : 0.4, r = fly * (1.1 + C.hash(i, 4) * 0.5);
      b.scale.setScalar(1); b.position.set(Math.cos(a) * r, Math.max(-EY, up * 1.6 * fly - 2.6 * fly * fly) , -Math.sin(a) * r);
      b.rotation.set(fly * 4 * (C.hash(i, 5) - 0.5), fly * 3, fly * 5 * (C.hash(i, 6) - 0.5));
    }
    for (let i = 0; i < 8; i++) { const t = smooth((phase - 0.4 - C.hash(i, 8) * 0.2) / 0.3); const s = B['stone' + i]; s.rotation.x = 1.35 * t; s.position.y = -0.08 * t; }
    return;
  }
  // idle: the egg breathes (2% every 3 s); hatching (phase = progress): it swells, a fifth wider and taller at the end,
  // its foot sinking a little into the heap so that it stays seated (its rocking is the drivers')
  if (clip === 'hatching') { const g = smooth(phase); e.scale.set(1 + 0.2 * g, 1 + 0.17 * g, 1 + 0.2 * g); e.position.y = EY - 0.04 * g; }
  else { const br = 1 + 0.02 * (0.5 - 0.5 * Math.cos(w * 2)); e.scale.set(br, 1 + (br - 1) * 0.6, br); }
  for (const c of d.cloths) C.clothPose(P, c, phase, 0.4);
  for (const c of d.torn) C.clothPose(P, c, phase, 0.4);
}
