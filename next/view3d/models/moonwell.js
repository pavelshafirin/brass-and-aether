// The Moonwell (Verdant Court caster hall, size 3): a pool of moonlight where fey casters are called. A round pool
// 1.8 across, dark as a mirror and faintly luminous at night, in a low coping of dry-laid moonstone blocks carved with
// crescents, a pale moonstone inlay in its top course, a runner of the owner's cloth over the front step. Behind it two
// silver birches bow toward each other into a crescent arch, bound where they meet by a woven withy collar from which
// a long banner in the owner's colour hangs over the pool's far side; two silver willows weep behind them in see-through curtains of strap leaves hung with streamers of the owner's cloth. Six moonstone menhirs
// with dim runes stand round the coping, wound with the owner's cloth and strung with bunting, lily
// pads float with pale lilies, moonflowers in the owner's colour crowd the coping's foot, frayed ground round it. The pool is the door: casters rise out of the water at its middle.
//
// Clips: idle (the willows' heads, the banner and the ribbons stir, the lilies drift), work (calling a caster: rings
// spread over the brightening water, a figure of light rises out of the middle, a faint shaft of moonlight falls on
// the pool) and build (phase = progress: 0-50% the shared growth cocoon over the spreading plot; then the coping stones
// heave up out of the earth, the pool fills with light, the birches grow in three lengths and bow, the willows, the
// menhirs rise, the lilies and moonflowers).
// Damage by health: 80% the birches drop their leaves and the ribbons tear; 60% the willows thin and the menhirs'
// cloth hangs in strips; 40% the coping cracks and two blocks tilt; 20% the water darkens,
// a broken bough and litter lie at the pool's edge.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'moonwell', name: 'Moonwell', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.35, height: 2.2,
  clips: {
    idle: { dur: 8, loop: true, fps: 8 },
    work: { dur: 4, loop: true, fps: 15 },
    build: { dur: 1, loop: false, frames: 81 },
  },
  variants: [D('d20', 0.2), D('d40', 0.4), D('d60', 0.6), D('d80', 0.8)],
};

const PI = Math.PI, TAU = PI * 2;
const { clamp, lerp, smooth } = C;
const PZ = 0.04, PR = 0.9, CW = 0.17, CH = 0.2;               // the pool's centre z, its radius, the coping's width and height
const WY = 0.12;                                                // the water's height
// the birches: roots behind the pool, bowing into a crescent that meets above the pool's far side
const BIR = (s) => [[s * 0.72, 0, -0.95], [s * 0.78, 0.5, -0.9], [s * 0.72, 1.05, -0.78], [s * 0.5, 1.55, -0.62], [s * 0.2, 1.86, -0.52], [s * 0.02, 1.9, -0.5]];
const ORB = [0, 1.6, -0.5];
const WIL = [[-0.86, -0.84], [0.86, -0.84]];
const MEN = [[-2.45, 0.72], [-1.75, 0.55], [-0.62, 0.62], [0.62, 0.6], [1.75, 0.52], [2.45, 0.78]];   // angle round the pool (0 = front), height
const menAt = (a) => [Math.sin(a) * (PR + CW + 0.17), PZ + Math.cos(a) * (PR + CW + 0.17)];

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(23), n3 = C.noise3(29);
  // ---- bones
  K.bone('yard'); K.bone('ylights');
  K.bone('coping', { pos: [0, 0, PZ] });
  K.bone('water', { pos: [0, WY, PZ] });
  for (const s of 'LR') { const P = BIR(s === 'L' ? -1 : 1); for (let i = 0; i < 3; i++) K.bone('birch' + s + i, { pos: P[[0, 2, 4][i]] }); }
  K.bone('orb', { pos: ORB });
  K.bone('willowL', { pos: [WIL[0][0], 0, WIL[0][1]] }); K.bone('willowR', { pos: [WIL[1][0], 0, WIL[1][1]] });
  for (let i = 0; i < MEN.length; i++) { const [x, z] = menAt(MEN[i][0]); K.bone('men' + i, { pos: [x, 0, z], rot: [0, MEN[i][0], 0] }); }
  K.bone('lilies', { pos: [0, WY, PZ] });
  K.bone('flowers');
  K.bone('ring0', { pos: [0, WY + 0.012, PZ] }); K.bone('ring1', { pos: [0, WY + 0.012, PZ] });
  K.bone('caster', { pos: [0, WY, PZ] });
  K.bone('shaft', { pos: [0, WY, PZ] });
  // n-wing: the water's moving light, two sheets turning slowly against each other
  K.bone('shimmer0', { pos: [0, WY + 0.006, PZ] }); K.bone('shimmer1', { pos: [0, WY + 0.009, PZ] });

  // ---- the yard and the growth form
  C.yard(K, { bone: 'yard', lightsBone: 'ylights', size: 2.7, lights: 0, door: [0, PZ + PR + CW + 0.05], seed: 41, lod });
  C.groundPatch(K, { bone: 'yard', r: [1.38, 1.32], color: 0x767052, seed: 43, lod });
  C.groundTrail(K, { bone: 'yard', path: [[0, Math.min(1.2, PZ + PR + CW + 0.05)], [0.02, 1.3], [-0.01, 1.4]], w: (t) => 0.36 - 0.1 * t, color: 0x86745a, seed: 44, lod });
  const growth = C.growthCocoon(K, { w: 2.1, d: 2.1, h: 1.0, roots: L(10, 6, 0), seed: 43, lod: Math.min(2, lod + 1) }).growth;

  // ---- the pool: a dark mirror lit moon-blue from below, and the coping
  const waterL = K.layer('moonwell.water', {
    albedo: (c, S) => { const g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, '#ffffff'); g.addColorStop(0.7, '#d4dcdc'); g.addColorStop(1, '#6a7470');   // [n-fx] (greyer: it read very blue) c.fillStyle = g; c.fillRect(0, 0, S, S);
      // the moon's reflection, soft, off centre
      const m = c.createRadialGradient(S * 0.42, S * 0.38, 0, S * 0.42, S * 0.38, S * 0.12); m.addColorStop(0, 'rgba(255,255,255,1)'); m.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = m; c.fillRect(0, 0, S, S); },
    height: (c, S) => { const R2 = C.rng(5); c.fillStyle = '#808080'; c.fillRect(0, 0, S, S); for (let i = 0; i < 14; i++) { c.strokeStyle = `rgba(255,255,255,${0.08 + R2() * 0.08})`; c.lineWidth = 2 + R2() * 3; c.beginPath(); c.arc(S / 2 + (R2() - 0.5) * S * 0.3, S / 2 + (R2() - 0.5) * S * 0.3, S * (0.05 + R2() * 0.45), 0, TAU); c.stroke(); } },
  });
  // (n-wing: a deeper blue-green, and lit a little from below by day too: a well of moonlight, not a hole)
  const waterM = K.M.custom({ name: 'moonwell.water', color: 0x0e1719, emissive: 0xb4c8d4, glow: 0, night: 0.04, rough: 0.06, metal: 0.5, layer: waterL, bump: 0.6, grime: 0, ao: 0.2 });
  // n-wing: the moving light on the water: caustic threads in six-fold turns (so a sixth of a turn a cycle loops),
  // two sheets turning against each other, glowing faintly by day and clearly at night
  const shL = K.layer('moonwell.shimmer', { alpha: true, albedo: (c, S) => {
    c.clearRect(0, 0, S, S); const R2 = C.rng(17); c.translate(S / 2, S / 2); c.lineCap = 'round';
    // [n-fx] (the owner, 30 Dec: the water "looks geometric close up and reads very blue". Not a net of cells now:
    // soft, broken, curving glints, as moonlight on water stirred by a little wind, and pale silver rather than blue.
    // Still drawn in six turns, so the sheet loops in a sixth of a turn; blurred and irregular, the turns do not show.)
    c.lineJoin = 'round'; c.filter = 'blur(' + Math.max(1, S / 300) + 'px)';
    for (let k = 0; k < 6; k++) {
      c.save(); c.rotate(k / 6 * TAU);
      for (let j = 0; j < 26; j++) {
        const rr = S * (0.04 + 0.43 * Math.sqrt(R2())), aa = R2() * TAU / 6, cx = Math.cos(aa) * rr, cy = Math.sin(aa) * rr;
        const len = S * (0.03 + R2() * 0.07), dir = aa + PI / 2 + (R2() - 0.5) * 0.9, bend = (R2() - 0.5) * len * 1.2;
        const x0 = cx - Math.cos(dir) * len / 2, y0 = cy - Math.sin(dir) * len / 2, x1 = cx + Math.cos(dir) * len / 2, y1 = cy + Math.sin(dir) * len / 2;
        c.strokeStyle = 'rgba(236,242,246,' + (0.12 + R2() * 0.2) + ')'; c.lineWidth = S * (0.003 + R2() * 0.005); c.beginPath();
        c.moveTo(x0, y0); c.quadraticCurveTo(cx - Math.sin(dir) * bend, cy + Math.cos(dir) * bend, x1, y1); c.stroke();
        // (and here and there a soft glint where two ripples cross)
        if (R2() < 0.3) { const gr = c.createRadialGradient(cx, cy, 0, cx, cy, S * 0.02); gr.addColorStop(0, 'rgba(240,246,250,0.35)'); gr.addColorStop(1, 'rgba(240,246,250,0)'); c.fillStyle = gr; c.fillRect(cx - S * 0.02, cy - S * 0.02, S * 0.04, S * 0.04); }
      }
      c.restore();
    }
    c.filter = 'none';
    // fade the threads out toward the rim, where the coping shades the water
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'destination-in'; const g = c.createRadialGradient(S / 2, S / 2, S * 0.05, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(0,0,0,0.6)'); g.addColorStop(0.3, 'rgba(0,0,0,1)'); g.addColorStop(0.85, 'rgba(0,0,0,0.8)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, S, S); c.globalCompositeOperation = 'source-over';
  } });
  const shM = K.M.custom({ name: 'moonwell.shimmer', color: 0xe2e8ec, emissive: 0xd4e0ea, glow: 0.12, night: 0.75, alpha: 'blend', layer: shL, side: 'double', rough: 0.2, grime: 0, ao: 0 });
  K.mesh(new T.CircleGeometry(PR - 0.04, L(32, 20, 10)).rotateX(-PI / 2), shM, { bone: 'shimmer0', label: 'shimmer', shadow: false, unless: 'd20' });
  if (lod < 2) K.mesh(new T.CircleGeometry(PR * 0.72, L(28, 16)).rotateX(-PI / 2).rotateY(0.5), shM, { bone: 'shimmer1', label: 'shimmer', shadow: false, unless: 'd20' });
  K.mesh(new T.CircleGeometry(PR + 0.02, L(48, 28, 14)).rotateX(-PI / 2), waterM, { bone: 'water', label: 'pool', shadow: false });
  // the darkened water (20% health): a dull skin over it
  K.mesh(new T.CircleGeometry(PR + 0.02, L(48, 28, 14)).rotateX(-PI / 2), K.M.custom({ name: 'moonwell.dark', color: 0x10140e, emissive: 0x2a3a50, glow: 0, night: 0.03, rough: 0.3, grime: 0, ao: 0.3 }), { bone: 'water', pos: [0, 0.004, 0], label: 'pool', variant: 'd80', shadow: false });
  // the basin under the water (seen at the edge) and the coping's inner face
  K.mesh(new T.CylinderGeometry(PR + 0.02, PR - 0.1, 0.14, L(40, 24, 12), 1, true).translate(0, -0.06, 0), M.rock(2), { bone: 'water', label: 'pool', color: C.col(K, 0x3a4250) });
  {
    // the coping: dry-laid moonstone blocks with carved crescents (LOD 0); one ring with the joints in its colour (LOD 1-2)
    const CB = new C.Batch(K), TB = new C.Batch(K), ms = M.moonstone(), base = C.col(K, C.CPAL.moonstone), cold = C.col(K, 0xa8b8cc);
    const nb = 24, TILT = [5, 17];
    // (n-wing: the blocks at the game camera's LOD too, a little coarser: a ring with painted joints read as a plain
    // stone rim)
    if (lod < 2) {
      for (let i = 0; i < nb; i++) {
        const a0 = i / nb * TAU + 0.006, a1 = (i + 1) / nb * TAU - 0.006, am = (a0 + a1) / 2, seg = lod ? 2 : 4;
        const pos = [], idx = []; const r0 = PR, r1 = PR + CW;
        // a block: an annular sector with softened top edges
        const ring = (r, y) => { const out = []; for (let k = 0; k <= seg; k++) { const a = lerp(a0, a1, k / seg); out.push([Math.sin(a) * r, y, Math.cos(a) * r]); } return out; };
        const rows = [ring(r0, 0), ring(r0, CH - 0.02), ring(r0 + 0.02, CH), ring(r1 - 0.02, CH), ring(r1, CH - 0.02), ring(r1, 0)];
        rows.forEach((row) => row.forEach((p) => pos.push(...p)));
        for (let j = 0; j < rows.length - 1; j++) for (let k = 0; k < seg; k++) { const a = j * (seg + 1) + k, b = a + seg + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
        // the ends
        const e0 = pos.length / 3; for (const j of [0, 1, 2, 3, 4, 5]) { const p = rows[j][0]; pos.push(...p); } idx.push(e0, e0 + 1, e0 + 5, e0 + 1, e0 + 4, e0 + 5, e0 + 1, e0 + 2, e0 + 4, e0 + 2, e0 + 3, e0 + 4);
        const e1 = pos.length / 3; for (const j of [0, 1, 2, 3, 4, 5]) { const p = rows[j][seg]; pos.push(...p); } idx.push(e1, e1 + 5, e1 + 1, e1 + 1, e1 + 5, e1 + 4, e1 + 1, e1 + 4, e1 + 2, e1 + 2, e1 + 4, e1 + 3);
        for (let q = 0; q < idx.length; q += 3) { const t = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = t; }   // (wound outward)
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
        const tone = 0.88 + C.hash(i, 3) * 0.2;
        C.paintVC(K, g, (x, y, z) => C.mixc(cold, base, 0.4 + C.fbm3(n3, x * 8, y * 8, z * 8, 3) * 0.7).multiplyScalar(tone));
        if (TILT.includes(i)) {
          K.mesh(g, ms, { bone: 'coping', label: 'coping', unless: 'd60' });
          const tg = g.clone().applyMatrix4(new T.Matrix4().makeTranslation(-Math.sin(am) * (PR + CW / 2), 0, -Math.cos(am) * (PR + CW / 2))).applyMatrix4(new T.Matrix4().makeRotationAxis(new T.Vector3(Math.cos(am), 0, -Math.sin(am)), 0.28)).applyMatrix4(new T.Matrix4().makeTranslation(Math.sin(am) * (PR + CW / 2 + 0.03), -0.04, Math.cos(am) * (PR + CW / 2 + 0.03)));
          K.mesh(tg, ms, { bone: 'coping', label: 'damage', variant: 'd60' });
        } else CB.raw(g, ms);
        // a carved crescent on the outer face
        if (i % 2 === 0 && lod === 0) { const cg = new T.TorusGeometry(0.03, 0.006, 3, 10, PI * 1.2); CB.add(cg, ms, { pos: [Math.sin(am) * (r1 + 0.002), CH * 0.5, Math.cos(am) * (r1 + 0.002)], rot: [0, am, 0.3], color: C.col(K, 0x8a98b0) }); }
      }
    } else {
      const g = new T.CylinderGeometry(PR + CW, PR + CW, CH, 18, 1, true).translate(0, CH / 2, 0); C.paintVC(K, g, (x, y, z) => { const a = Math.atan2(x, z), j = C.fract(a / TAU * nb); return C.mixc(cold, base, 0.7).multiplyScalar(j < 0.04 || j > 0.96 ? 0.6 : 0.95); }); CB.raw(g, ms);
      const top = new T.RingGeometry(PR, PR + CW, 18, 1).rotateX(-PI / 2).translate(0, CH, 0); C.paintVC(K, top, (x, y, z) => { const a = Math.atan2(x, z), j = C.fract(a / TAU * nb); return C.mixc(cold, base, 0.7).multiplyScalar(j < 0.04 || j > 0.96 ? 0.6 : 1); }); CB.raw(top, ms);
      const inner = new T.CylinderGeometry(PR, PR, CH - WY + 0.02, 14, 1, true).translate(0, WY + (CH - WY) / 2, 0); inner.scale(-1, 1, 1); CB.raw(C.paintVC(K, inner, C.col(K, 0x9aa6b8)) || inner, ms);
    }
    // the mosaic: a band of the owner's moon-glass set into the coping's top course, lit a little from within
    const mos = K.M.custom({ name: 'moonwell.mosaic', color: 0xb8c0c8, team: 0, rough: 0.3, metal: 0.05, grime: 0.2, ao: 0.4 });
    if (lod === 0) { for (let i = 0; i < 72; i++) { const a = (i + 0.5) / 72 * TAU; TB.add(new T.BoxGeometry(0.07, 0.01, 0.07), mos, { pos: [Math.sin(a) * (PR + CW * 0.5), CH + 0.004, Math.cos(a) * (PR + CW * 0.5)], rot: [0, a + (C.hash(i, 2) - 0.5) * 0.3, 0], color: C.col(K, 0xffffff).multiplyScalar(0.8 + C.hash(i, 5) * 0.3) }); } }
    else TB.add(new T.RingGeometry(PR + CW * 0.12, PR + CW * 0.88, L(0, 40, 18), 1).rotateX(-PI / 2), mos, { pos: [0, CH + 0.004, 0] });
    CB.flush({ bone: 'coping', label: 'coping' }); TB.flush({ bone: 'coping', label: 'mosaic' });
    // a broad step at the front where the casters come out
    C.moonstone(K, { bone: 'coping', pos: [0, 0, PR + CW + 0.06], shape: 'slab', size: [0.46, 0.07, 0.15], runes: 0, seed: 45, lod });
    // a runner of the owner's cloth over the step, trailing down onto the ground toward the way in
    { const z0 = PR + CW - 0.05, rp = [[0, CH + 0.006, z0], [0, 0.082, PR + CW + 0.06], [0, 0.072, PR + CW + 0.14], [0.01, 0.012, PR + CW + 0.22], [-0.01, 0.01, PR + CW + 0.42]];
      const RB = new C.Batch(K); RB.add(C.strip(K, rp, (t) => 0.17 - 0.02 * t, { side: [1, 0, 0], normal: [0, 1, 0], steps: L(10, 5, 3), cols: L(3, 2, 1) }), M.dye('cloth', [2, 3]), {}); RB.flush({ bone: 'coping', label: 'runner', unless: 'd60' }); }
  }
  K.light({ bone: 'water', pos: [0, 0.08, 0], color: 0xc0d4ea, size: 1.2, day: 0, night: 0.16 });   // [n-fx] (a soft moonlit glow, less blue)
  K.light({ bone: 'water', pos: [0, 0.3, 0], color: 0xc8e0ff, size: 1.6, day: 0.4, night: 1.0, when: 'work' });
  K.light({ bone: 'water', pos: [0, 0.4, 0], color: 0x9cc4ff, size: 0, range: 2.0, day: 0, night: 0.2, real: true });

  // ---- the silver birches, bowing into a crescent; the withy collar where they meet
  for (const [s, nm] of [[-1, 'L'], [1, 'R']]) {
    const P = BIR(s), cut = [0, 2, 4, P.length - 1];
    for (let k = 0; k < 3; k++) {
      const seg = P.slice(cut[k], cut[k + 1] + 1), o = seg[0];
      C.barkLimb(K, { bone: 'birch' + nm + k, path: seg.map((p) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]]), r: [[0.09, 0.07, 0.05][k], [0.072, 0.052, 0.034][k]], species: 'birch', knots: 1, burls: 0, moss: k ? 0.1 : 0.3, lichen: 0.3, seed: 50 + k + (s > 0 ? 4 : 0), lod });
    }
    C.rootFoot(K, { bone: 'birch' + nm + '0', r: 0.08, roots: L(4, 3, 0), reach: 0.16, height: 0.16, species: 'birch', seed: 58 + (s > 0 ? 1 : 0), lod });
    // fine branches springing up off the arch, and the small leaves (dropped at 80% health)
    const o2 = P[2], o4 = P[4], twigs = [], leaves = [];
    for (let i = 0; i < L(7, 4, 2); i++) {
      const t = (i + 0.5) / 7, seg = t < 0.5 ? 1 : 2, a = seg === 1 ? P[2] : P[4], b = seg === 1 ? P[4] : P[5], u = seg === 1 ? t * 2 : (t - 0.5) * 2;
      const p = [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], tip = [p[0] + s * 0.12 * (C.hash(i, 3) - 0.3), p[1] + 0.18 + C.hash(i, 4) * 0.12, p[2] + (C.hash(i, 5) - 0.5) * 0.3];
      twigs.push([seg, p, tip]); leaves.push({ p: tip, s: 0.22 }, { p: [(p[0] + tip[0]) / 2, (p[1] + tip[1]) / 2 + 0.03, (p[2] + tip[2]) / 2 + 0.05], s: 0.18 });
      for (let j = 0; j < 2; j++) leaves.push({ p: [tip[0] + (C.hash(i * 7 + j, 8) - 0.5) * 0.2, tip[1] - 0.05 - C.hash(i, 9) * 0.1, tip[2] + (C.hash(i * 3 + j, 10) - 0.5) * 0.2], s: 0.2 });
    }
    if (lod < 2) for (const [seg, p, tip] of twigs) { const ob = P[[0, 2, 4][seg]]; C.barkLimb(K, { bone: 'birch' + nm + seg, path: [[p[0] - ob[0], p[1] - ob[1], p[2] - ob[2]], [(p[0] + tip[0]) / 2 - ob[0], (p[1] + tip[1]) / 2 + 0.02 - ob[1], (p[2] + tip[2]) / 2 - ob[2]], [tip[0] - ob[0], tip[1] - ob[1], tip[2] - ob[2]]], r: [0.014, 0.004], species: 'birch', knots: 0, burls: 0, moss: 0, seed: 70 + seg, lod: Math.min(2, lod + 1) }); }
    const ob = P[4];
    C.leafCards(K, { bone: 'birch' + nm + '2', items: leaves.map((l) => ({ p: [l.p[0] - ob[0], l.p[1] - ob[1], l.p[2] - ob[2]], s: l.s, c: [0x9ab858, 0x88a84a, 0xb0c468][C.hash(l.p[0] * 100 | 0, 2) * 3 | 0] })), species: 'broad', center: [s * -0.2, 0.0, 0], radius: 0.5, seed: 60 + (s > 0 ? 1 : 0), lod, unless: 'd20' });
    // a team ribbon tied to each bough (torn at 80% health)
  }
  const ribbons = [], tornR = [];
  for (const [s, nm] of [[-1, 'L'], [1, 'R']]) {
    const P = BIR(s), o = P[4], p = [lerp(P[3][0], P[4][0], 0.5), lerp(P[3][1], P[4][1], 0.5) - 0.05, lerp(P[3][2], P[4][2], 0.5)];
    ribbons.push(C.ribbon(K, { bone: 'birch' + nm + '1', pos: [p[0] - P[2][0], p[1] - P[2][1], p[2] - P[2][2]], length: 0.42, width: 0.04, twist: 0.9, lod, unless: 'd20' }).cloth);
    tornR.push(C.tornCloth(K, { bone: 'birch' + nm + '1', pos: [p[0] - P[2][0], p[1] - P[2][1], p[2] - P[2][2]], w: 0.05, h: 0.22, strips: 2, seed: 64 + (s > 0 ? 1 : 0), lod, bit: 'd20' }).cloth);
  }
  {
    // the withy collar binding the two crowns
    const OB = new C.Batch(K), wc = C.col(K, C.CPAL.withy);
    const col0 = [0, 1.9 - ORB[1], 0];
    for (let i = 0; i < L(3, 2, 1); i++) OB.add(new T.TorusGeometry(0.075 + i * 0.008, 0.012, L(5, 4, 3), L(14, 9, 6)), M.bark('yew', [1, 3]), { pos: [0, col0[1] - 0.02 + i * 0.025, 0], rot: [PI / 2 + 0.2 * (i - 1), 0, 0.3 * (i - 1)], color: wc });
    OB.flush({ bone: 'birchL2', label: 'collar', m: K.restWorld('birchL2').clone().invert().multiply(new T.Matrix4().makeTranslation(...ORB)) });
  }
  // (no orb: the light here is the water's own. A long cloth in the owner's colour hangs from the collar instead, over
  // the pool's far side)
  const bw = new T.Vector3().setFromMatrixPosition(K.restWorld('birchL2'));
  const hang = [C.banner(K, { bone: 'birchL2', pos: [-bw.x, 1.84 - bw.y, ORB[2] - bw.z], w: 0.28, h: 1.05, tail: 0.1, sigil: true, border: true, cords: false, seed: 66, lod: Math.min(2, lod + 1), unless: 'd20' }).cloth];

  // ---- the silver willows: short gnarled trunks with heads of hanging strap-leaf curtains (thinned at 60% health)
  for (const [i, nm] of [[0, 'L'], [1, 'R']]) {
    const s = i ? 1 : -1, bn = 'willow' + nm;
    C.barkLimb(K, { bone: bn, path: [[0, -0.02, 0], [s * 0.04, 0.5, 0.02], [s * -0.02, 1.0, 0.04], [0, 1.45, 0.0]], r: [0.11, 0.07], species: 'oak', knots: 2, burls: 1, moss: 0.5, seed: 80 + i, lod });
    C.rootFoot(K, { bone: bn, r: 0.1, roots: L(4, 3, 0), reach: 0.18, height: 0.18, species: 'oak', seed: 82 + i, lod });
    // the head's limbs: arching up and over, from which the curtains hang
    const ends = [];
    for (let k = 0; k < L(5, 4, 3); k++) { const a = k / 5 * TAU + i, e = [Math.cos(a) * 0.32, 1.75 + C.hash(k, i) * 0.12, Math.sin(a) * 0.3]; ends.push(e); if (lod < 1) C.barkLimb(K, { bone: bn, path: [[0, 1.42, 0], [e[0] * 0.5, e[1] + 0.12, e[2] * 0.5], e], r: [0.04, 0.012], species: 'oak', knots: 0, burls: 0, moss: 0.3, seed: 84 + k, lod }); }
    // curtains: strands of narrow leaves hanging from the head's rim, longer at the back, so the willow is see-through
    // (half the strands go at 60% health)
    const SB = new C.Batch(K), SB2 = new C.Batch(K), wm = K.M.custom({ name: 'moonwell.willow', color: 0xffffff, rough: 0.62, side: 'double', layer: 'rough', bump: 0.4 });
    const ns = L(40, 18, 9);
    for (let k = 0; k < ns; k++) {
      const a = k / ns * TAU + 0.2 + C.hash(k, 3) * 0.2, rr = 0.3 + C.hash(k, 4) * 0.1, top = 1.86 + C.hash(k, 5) * 0.1, len = 0.65 + C.hash(k, 6) * 0.45 + (Math.sin(a) < 0 ? 0.25 : 0) - (Math.sin(a) > 0.6 ? 0.2 : 0);
      const pts = []; for (let j = 0; j <= 4; j++) { const t = j / 4, out = Math.sin(Math.min(1, t * 2.2) * PI / 2) * 0.1 - t * t * 0.03; pts.push([Math.cos(a) * (rr + out), top + 0.06 * Math.sin(t * PI) - t * len, Math.sin(a) * (rr + out)]); }
      const tint = C.col(K, [0xa8b890, 0x93a67c, 0xbcc8a4][k % 3]);
      // every fifth strand is a streamer of the owner's cloth hung in the willow (they go with the thinning; n-wing:
      // fewer and narrower, so the willows read as trees and not as tents of cloth)
      const dyed = k % 5 === 2;
      (dyed || C.hash(k, 8) < 0.5 ? SB2 : SB).add(C.strip(K, pts, (t) => (dyed ? 0.05 : 0.03) * (1 - t * (dyed ? 0.25 : 0.6)), { side: [-Math.sin(a), 0, Math.cos(a)], steps: L(6, 4, 2), cols: 1 }), dyed ? M.dye('cloth', [1, 4]) : wm, { color: dyed ? C.col(K, 0xffffff) : tint });
    }
    SB.flush({ bone: bn, label: 'willow' }); SB2.flush({ bone: bn, label: 'willow', unless: 'd40' });
    // the head: a dome of small leaf sprigs over the limbs
    const items = []; for (let k = 0; k < 26; k++) { const a = C.hash(k, 9) * TAU, r = Math.sqrt(C.hash(k, 10)) * 0.34; items.push({ p: [Math.cos(a) * r, 1.9 + C.hash(k, 11) * 0.12 - r * 0.25, Math.sin(a) * r], s: 0.17 }); }
    C.leafCards(K, { bone: bn, items, species: 'strap', center: [0, 1.75, 0], radius: 0.45, seed: 90 + i, lod });
  }

  // ---- the menhirs: moonstone with glowing runes; the front two wound with the owner's cloth, the rest with dyed cord
  for (let i = 0; i < MEN.length; i++) {
    const [a, h] = MEN[i], bn = 'men' + i, front = true;   // (all six wound with the owner's cloth)
    C.moonstone(K, { bone: bn, shape: 'menhir', size: [0.2, h, 0.15], runes: L(3, 2, 0), runeColor: 0xb8d8ff, runeGlow: [0.02, 0.35], seed: 100 + i, lod });
    const WB = new C.Batch(K);
    if (front) {
      // a band of cloth wound twice round, its end hanging; torn into strips at 60% health
      const pts = []; for (let k = 0; k <= 16; k++) { const t = k / 16, an = t * TAU * 1.6, y = h * (0.35 + t * 0.3), r = 0.1 * (1 - Math.pow(y / h, 3) * 0.6) + 0.01; pts.push([Math.cos(an) * r, y, Math.sin(an) * r * 0.78]); }
      WB.add(C.strip(K, pts, 0.04, { side: [0, 1, 0], steps: L(32, 16, 6), cols: 1 }), M.dye('cloth', [3, 1]), {});
      WB.flush({ bone: bn, label: 'menhir cloth', unless: 'd40' });
      C.tornCloth(K, { bone: bn, pos: [0, h * 0.62, 0.09], w: 0.12, h: 0.26, strips: 3, seed: 104 + i, lod, bit: 'd40' });
      const EB = new C.Batch(K); EB.add(C.strip(K, [[0.06, h * 0.6, 0.08], [0.08, h * 0.42, 0.1], [0.07, h * 0.25, 0.1]], 0.024, { side: [1, 0, 0], steps: L(5, 3, 2), cols: 1 }), M.dye('cloth', [1, 2]), {}); EB.flush({ bone: bn, label: 'menhir cloth', unless: 'd40' });
    } else if (lod < 2) {
      for (const y of [0.3, 0.38]) WB.add(new T.TorusGeometry(0.1 * (1 - Math.pow(y, 3) * 0.6) + 0.006, 0.006, 3, L(14, 8), TAU), M.dye('cord'), { pos: [0, h * y, 0], rot: [PI / 2, 0, 0], scale: [1, 0.78, 1] });
      WB.flush({ bone: bn, label: 'menhir cord' });
    }
  }

  // ---- bunting: swags of pennants in the owner's colour (a few of pale linen) strung from menhir to menhir round the
  // pool, all but across the way in; the casters' hall is dressed like a fair (the owner's colour from above)
  {
    const PB = new C.Batch(K), dye = M.dye('cloth', [1, 1]), linen = M.linen(), cord = M.cord(), pairs = [[0, 1], [1, 2], [3, 4], [4, 5], [5, 0]];
    pairs.forEach(([i, j], q) => {
      const [x0, z0] = menAt(MEN[i][0]), [x1, z1] = menAt(MEN[j][0]), y0 = MEN[i][1] * 0.92, y1 = MEN[j][1] * 0.92, sag = 0.16 + 0.04 * (q % 2);
      const at = (t) => [lerp(x0, x1, t), lerp(y0, y1, t) - sag * Math.sin(PI * t), lerp(z0, z1, t)];
      const pts = []; for (let k = 0; k <= 8; k++) pts.push(at(k / 8));
      if (lod < 2) PB.add(C.sweep(K, pts, 0.004, { seg: 3, steps: 8 }), cord, { color: C.col(K, C.CPAL.cord) });
      const n = L(10, 7, 5), dx = x1 - x0, dz = z1 - z0, yaw = Math.atan2(dx, dz) - PI / 2;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, p = at(t), w = 0.1 + 0.02 * C.hash(k, q), h = 0.15 + 0.04 * C.hash(k, q + 9);
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, 0.01 * (C.hash(k, 3) - 0.5), -h, 0.012], 3)); g.setIndex([0, 1, 2]); g.computeVertexNormals();
        PB.add(g, (k + q) % 4 === 2 ? linen : dye, { pos: p, rot: [0.15 * (C.hash(k, q + 5) - 0.5), yaw, 0.12 * (C.hash(k, q + 7) - 0.5)], color: (k + q) % 4 === 2 ? C.col(K, 0xe8dcc4) : undefined });
      }
    });
    PB.flush({ bone: 'yard', label: 'bunting', unless: 'd60' });
  }

  // ---- lilies on the water, blossoms in the owner's colour; moonflowers at the coping's foot
  {
    const LB = new C.Batch(K), FB = new C.Batch(K), pad = C.col(K, 0x4f7a3a), padM = M.leaf('broad');
    const padG = (r) => { const g = new T.CircleGeometry(r, L(12, 8, 5), 0.25, TAU - 0.5).rotateX(-PI / 2); return g; };
    const pads = [[0.35, 0.3, 0.09], [0.48, -0.1, 0.07], [-0.4, 0.25, 0.08], [-0.25, -0.45, 0.065], [0.1, -0.55, 0.075], [0.62, 0.32, 0.06], [-0.6, -0.1, 0.07], [0.2, 0.55, 0.06]];
    const padMat = K.M.custom({ name: 'moonwell.pad', color: 0xffffff, rough: 0.45, layer: 'rough', bump: 0.3 });
    pads.slice(0, L(8, 8, 4)).forEach(([x, z, r], k) => {
      LB.add(padG(r), padMat, { pos: [x, 0.004, z], rot: [0, k * 1.3, 0], color: pad.clone().multiplyScalar(0.85 + C.hash(k, 3) * 0.3) });
      if (k % 2 === 0) {
        // the blossom: a cup of pointed petals in the owner's colour, a pale heart that glows a little at night
        const bx = x + r * 0.3, bz = z - r * 0.2;
        for (let p = 0; p < L(8, 5, 3); p++) { const a = p / 8 * TAU; LB.add(new T.ConeGeometry(0.018, 0.06, 3).translate(0, 0.03, 0), K.M.custom({ name: 'moonwell.lily', color: 0xf4eee4, rough: 0.6, side: 'double' }), { pos: [bx + Math.cos(a) * 0.012, 0.01, bz + Math.sin(a) * 0.012], rot: [Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9], color: C.col(K, 0xffffff).multiplyScalar(0.95) }); }
        LB.add(new T.SphereGeometry(0.012, 6, 4), M.leaf('broad'), { pos: [bx, 0.024, bz], color: C.col(K, 0xe8d070) });
      }
    });
    LB.flush({ bone: 'lilies', label: 'lilies', shadow: false });
    // moonflowers: tufts of the owner's blossom round the coping's foot, the plot's colour from above
    const fl = [];
    for (let k = 0; k < 16; k++) { const a = (k + 0.5) / 16 * TAU, r = PR + CW + 0.06 + C.hash(k, 21) * 0.1; if (Math.cos(a) > 0.93) continue; for (let j = 0; j < 4; j++) fl.push({ p: [Math.sin(a + (j - 1.5) * 0.04) * (r + (C.hash(k * 5 + j, 22) - 0.5) * 0.08), 0.06 + C.hash(k + j, 23) * 0.05, PZ + Math.cos(a + (j - 1.5) * 0.04) * (r + (C.hash(k * 3 + j, 24) - 0.5) * 0.08)], s: 0.11 + C.hash(k + j, 25) * 0.05 }); }
    C.blossom(K, { bone: 'flowers', items: fl, team: 0.85, lod });
    if (lod < 2) { const ferns = []; for (let k = 0; k < 10; k++) { const a = (k + 0.25) / 10 * TAU, r = PR + CW + 0.04; if (Math.cos(a) > 0.9) continue; ferns.push({ p: [Math.sin(a) * r, 0.06, PZ + Math.cos(a) * r], s: 0.16 }); } C.leafCards(K, { bone: 'flowers', items: ferns, species: 'broad', center: [0, 0, PZ], radius: 1.2, seed: 120, lod }); }
  }

  // ---- n-wing: reeds and rushes in clumps at the pool's edge, in the water inside the coping and at its foot outside:
  // strap blades leaning out, a few brown bulrush heads among them, swaying on the willows' wind
  {
    const RB = new C.Batch(K), reedM = K.M.custom({ name: 'moonwell.reed', color: 0xffffff, rough: 0.7, side: 'double', layer: 'rough', bump: 0.3 });
    const clumps = [[2.3, PR - 0.1, WY], [-2.0, PR - 0.12, WY], [0.95, PR + CW + 0.1, 0], [-1.05, PR + CW + 0.1, 0], [3.0, PR + CW + 0.12, 0], [-2.75, PR - 0.08, WY]].slice(0, L(6, 5, 2));
    clumps.forEach(([a, r, y0], q) => {
      const cx = Math.sin(a) * r, cz = PZ + Math.cos(a) * r, n = L(11, 6, 3);
      for (let k = 0; k < n; k++) {
        const b = C.hash(k, q) * TAU, lean = 0.12 + C.hash(k, q + 3) * 0.25, h = 0.32 + C.hash(k, q + 5) * 0.3, ox = Math.cos(b) * 0.04, oz = Math.sin(b) * 0.04;
        const pts = [[cx + ox, y0, cz + oz], [cx + ox + Math.cos(b) * lean * h * 0.4, y0 + h * 0.55, cz + oz + Math.sin(b) * lean * h * 0.4], [cx + ox + Math.cos(b) * lean * h, y0 + h, cz + oz + Math.sin(b) * lean * h]];
        RB.add(C.strip(K, pts, (t) => 0.012 * (1 - t * 0.85), { side: [-Math.sin(b), 0, Math.cos(b)], steps: L(4, 2, 1), cols: 1 }), reedM, { color: C.col(K, [0x6e8a48, 0x839a56, 0x9aa868][k % 3]).multiplyScalar(0.85 + C.hash(k, 7) * 0.25) });
        if (k % 4 === 1 && lod < 2) RB.add(new T.CylinderGeometry(0.012, 0.012, 0.07, 5), M.leather(), { pos: [pts[1][0], y0 + h * 0.62, pts[1][2]], rot: [Math.sin(b) * lean, 0, -Math.cos(b) * lean], color: C.col(K, 0x5a3a22) });
      }
    });
    RB.flush({ bone: 'flowers', label: 'reeds' });
  }

  // ---- calling a caster (work): rings spreading over the water, a figure of light rising, a shaft of moonlight
  {
    const rg = M.glow(0xd8ecff, 0.8, 2.6, { color: 0xffffff });
    for (const b of ['ring0', 'ring1']) K.mesh(new T.TorusGeometry(0.4, 0.008, 3, L(40, 24, 12)).rotateX(PI / 2), rg, { bone: b, label: 'work', shadow: false });
    const fig = []; for (const [r, y] of [[0.001, 0], [0.07, 0.05], [0.08, 0.2], [0.06, 0.35], [0.09, 0.45], [0.05, 0.52], [0.04, 0.56], [0.055, 0.62], [0.001, 0.7]]) fig.push(new T.Vector2(r, y));
    K.mesh(new T.LatheGeometry(fig, L(12, 8, 5)), M.glow(0xe8f4ff, 1.2, 3.0, { color: 0xffffff }), { bone: 'caster', label: 'work', shadow: false });
    K.mesh(new T.CylinderGeometry(0.12, 0.34, 1.6, L(16, 10, 6), 1, true).translate(0, 0.8, 0), K.M.custom({ name: 'moonwell.shaft', color: 0x000000, emissive: 0xc8dcff, glow: 0.05, night: 0.18, alpha: 'blend', side: 'double', rough: 1, grime: 0, ao: 0 }), { bone: 'shaft', label: 'work', shadow: false });
  }

  // ---- damage at the pool's edge (20% health)
  if (lod < 2) C.brokenBough(K, { bone: 'yard', pos: [-0.95, 0, 0.95], rot: [0, -0.7, 0], length: 0.55, r: 0.035, species: 'birch', seed: 130, lod, bit: 'd80' });
  C.litter(K, { bone: 'yard', pos: [0, 0, PZ], r: 1.15, count: 12, seed: 131, lod, bit: 'd80' });
  K.emit('motes', { bone: 'water', pos: [0, 0.05, 0], area: [1.4, 0.05, 1.4], rate: { idle: 0, work: 5 }, life: 3, speed: 0.12, spread: 0.4, rise: 0.06, size: [0.035, 0.015], color: 0xd0e4ff, color2: 0xffffff, alpha: 0.7 });
  K.socket('spawn', { bone: 'water', pos: [0, 0, PR * 0.1] });
  return { data: { growth, ribbons, tornR, hang } };
}

// ---------------------------------------------------------------- the motion
export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  const off = () => { B.ring0.scale.setScalar(tiny); B.ring1.scale.setScalar(tiny); B.caster.scale.setScalar(tiny); B.shaft.scale.setScalar(tiny); };
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, phase);
    B.yard.scale.set(s(0, 0.2), 1, s(0, 0.2));
    // the coping heaves up out of the earth, the pool fills with light
    B.coping.position.y = -CH * 1.2 * (1 - smooth((k - 0.5) / 0.12));
    B.water.scale.set(s(0.58, 0.68), 1, s(0.58, 0.68));
    for (const sd of 'LR') { B['birch' + sd + '0'].scale.setScalar(s(0.6, 0.68)); B['birch' + sd + '1'].scale.setScalar(s(0.66, 0.74)); B['birch' + sd + '2'].scale.setScalar(s(0.72, 0.8)); }
    B.willowL.scale.setScalar(s(0.7, 0.82)); B.willowR.scale.setScalar(s(0.72, 0.84));
    for (let i = 0; i < MEN.length; i++) { const t = smooth((k - 0.78 - i * 0.012) / 0.08); B['men' + i].position.y = -MEN[i][1] * (1 - t) - 0.02; B['men' + i].scale.setScalar(Math.max(tiny, t > 0 ? 1 : tiny)); }
    B.lilies.scale.setScalar(s(0.86, 0.92)); B.flowers.scale.setScalar(s(0.86, 0.94));
    B.shimmer0.scale.setScalar(s(0.66, 0.72)); B.shimmer1.scale.setScalar(s(0.68, 0.74));
    // (a light on a bone scaled to nothing still glows, so the orb waits under the ground until it is grown)
    B.orb.scale.setScalar(s(0.92, 1)); if (k < 0.92) B.orb.position.y = -3; B.ylights.scale.setScalar(s(0.93, 1));
    off();
    return;
  }
  B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny);
  const work = clip === 'work';
  B.orb.rotation.y = w * (work ? 2 : 1);
  B.orb.position.y = ORB[1] + 0.015 * Math.sin(w * 2);
  B.willowL.rotation.z = 0.012 * Math.sin(w * 2); B.willowR.rotation.z = 0.012 * Math.sin(w * 2 + 1.3);
  B.lilies.rotation.y = 0.05 * Math.sin(w);
  // the water's light turns, a sixth of a turn a cycle (the threads repeat every sixth), the two sheets against each other
  B.shimmer0.rotation.y = w / 6 * (work ? 2 : 1); B.shimmer1.rotation.y = -w / 6 * (work ? 2 : 1); B.shimmer0.scale.setScalar(1); B.shimmer1.scale.setScalar(1);
  for (const c of d.ribbons) C.clothPose(P, c, phase, 0.5);
  for (const c of d.tornR) C.clothPose(P, c, phase, 0.5);
  for (const c of d.hang || []) C.clothPose(P, c, phase, 0.4);
  if (!work) { off(); return; }
  // calling: two rings spread over the water, the figure rises out of the middle and fades, the shaft breathes
  for (const [i, b] of [[0, 'ring0'], [1, 'ring1']]) { const t = C.fract(phase * 2 + i * 0.5); B[b].scale.set(0.2 + t * 2.0, 1, 0.2 + t * 2.0); if (t > 0.92) B[b].scale.setScalar(tiny); }
  const rise = smooth(phase / 0.6), fade = 1 - smooth((phase - 0.75) / 0.25);
  B.caster.position.y = WY - 0.6 + rise * 0.62; B.caster.scale.setScalar(Math.max(tiny, fade));
  B.shaft.scale.set(0.9 + 0.1 * Math.sin(w * 2), 1, 0.9 + 0.1 * Math.sin(w * 2));
}
