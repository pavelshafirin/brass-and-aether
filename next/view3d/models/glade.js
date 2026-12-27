// The Glade Court (Verdant Court barracks, size 3): a small forest palace where Archers and Thornspears gather. Living
// gothic: two oak trunks rise from the back corners of the hall and arch forward over its roof like the ribs of a
// vault, braiding together above the front gable into a leafy shoot with the owner's pennant tied to it. The
// hall's walls are a lattice of living stems trained in diamonds over wattle and warm clay daub on a dry-stone footing;
// its steep pointed roof is weathered bark shingle, mossed, with one broad band of the owner's dyed shingles over the
// ridge across its middle, laid in courses from the eaves; the front gable holds a
// rose window of living tracery glazed with amber horn over a tall pointed door (room for a Thornspear with its spear
// sloped) in a carved frame, the owner's curtains drawn back inside it. Two tower-trees stand at the front corners:
// hollow trunks with round windows (one lit in each), dyed shingle cones and leafy tips, joined to the gable by bough bridges
// hung with seed lanterns. In front, the warriors' yard: a straw archery butt with arrows in it, a rack of thornspears
// and bows, two team banners on poles. Warriors come out of the door.
//
// Clips: idle (banners wave, lanterns swing), work (training: the door's light swells and an arrow flies from the door
// into the butt every 3 s) and build (construction, phase = progress: 0-50% the shared growth cocoon over the spreading
// plot; then it sinks while the trunks rise in three lengths and braid, the towers grow, the lattice walls, the roof in
// courses from the eaves up, the braid's tip, the window, last the yard's props and banners).
// Damage by health: 80% the banners tear and the pennant goes; 60% shingles fall leaving holes, shingles lie on the
// ground; 40% the rose window's panes crack dark and the bark splits bleeding sap; 20% the left tower's crown breaks,
// a broken bough and litter lie in the yard and embers smoulder in split wood.
import * as C from '../parts/court.js';

const D = (name, lo, hi = 1) => ({ name, damage: [lo, hi] });
export const meta = {
  id: 'glade', name: 'Glade Court', kind: 'building', faction: 'court', class: 'building-large', size: 3,
  radius: 1.35, height: 2.7,
  clips: {
    idle: { dur: 6, loop: true, fps: 10 },
    work: { dur: 3, loop: true, fps: 20 },
    build: { dur: 1, loop: false, frames: 81 },
  },
  variants: [D('d20', 0.2), D('d40', 0.4), D('d60', 0.6), D('d80', 0.8)],
};

const PI = Math.PI, TAU = PI * 2;
const { clamp, lerp, smooth } = C;
// ---------------------------------------------------------------- the hall's shape (shared by build and pose)
const ZB = -0.96, ZF = 0.2, HW = 0.74, EAVE = 0.86;            // back and front wall planes, half width, eave height
const Ha = (z) => lerp(1.76, 1.88, clamp((z - ZB) / (ZF - ZB)));  // the ridge rises a little toward the front
// the roof's section is a lancet: on each side a circular arc springing upright from the eave, its centre on the far
// side of the middle (c past it), so the two arcs meet in a point at the ridge. u 0 at the eave .. 1 at the ridge
const HWR = HW + 0.05;
const arc = (z) => { const H = Ha(z) - EAVE, c = (H * H - HWR * HWR) / (2 * HWR), Rr = HWR + c; return { c, Rr, tm: Math.asin(Math.min(1, H / Rr)) }; };
function roofPt(s, u, z, d = 0) {
  const { c, Rr, tm } = arc(z), th = u * tm, cs = Math.cos(th), sn = Math.sin(th);
  return [s * (Rr * cs - c + cs * d), EAVE + Rr * sn + sn * d, z];
}
// the gable's outline at height y: half width
function gableHalf(y, z) { if (y <= EAVE) return HW; const { c, Rr } = arc(z), sn = Math.min(1, (y - EAVE) / Rr); return Math.max(0, (Rr * Math.sqrt(1 - sn * sn) - c) * HW / HWR); }
const DOOR = { w: 0.25, ys: 0.62, top: 0.95 };                    // half width, spring height, apex height
const ROSE = { y: 1.27, r: 0.19 };
const TOW = [[-0.96, 0.36], [0.96, 0.36]], TR = 0.2, TH = 1.45;  // tower places, trunk radius, height to the cone
const BUTT = [0.8, 0.05, 0.95], RACK = [-0.84, 0, 0.92], BAN = [[-0.44, 1.0], [0.44, 1.0]];
// n-wing: the archer's mark in the yard, facing the butt (yaw about y: +z forward turned toward +x)
const ARCH = (() => { const pos = [-0.25, 0, 1.05]; return { pos, yaw: Math.atan2(BUTT[0] - pos[0], BUTT[2] - pos[2]) }; })();
// a lancet outline for the door (pointed arch on posts), for shapes and the frame's sweep
const lancet = (w, ys, top, n = 8, inset = 0) => { const p = [[-w + inset, 0]]; const r = (w * w + (top - ys) ** 2) / (2 * w); for (let i = 0; i <= n; i++) { const t = i / n, a = Math.acos((w - r) / r); const sd = t < 0.5 ? -1 : 1, tt = t < 0.5 ? t * 2 : (1 - t) * 2; const an = Math.PI - a * tt; const cx = sd < 0 ? -w + r : w - r; const x = sd < 0 ? cx + r * Math.cos(an) : cx - r * Math.cos(an); const y = ys + r * Math.sin(Math.PI - an); p.push([x, y]); } p.push([w - inset, 0]); return p; };

export function build(K, { lod }) {
  const T = K.THREE, M = C.mats(K), L = (a, b, c) => C.L(lod, a, b, c), R = C.rng(13), n3 = C.noise3(17);
  const bark = M.bark('oak', [1, 1]), oakC = C.barkColor(K, { species: 'oak', moss: 0.35, seed: 3 });
  // the two trunks: from the back corners up, over the roof as its ribs, braiding above the front gable
  const trunkPath = (s) => {
    const p = [[s * 0.7, -0.02, ZB + 0.02], [s * 0.76, 0.35, ZB - 0.01], [s * 0.81, EAVE - 0.05, ZB + 0.02]];
    for (let i = 1; i <= 7; i++) { const t = i / 7, z = lerp(ZB + 0.06, ZF + 0.05, t), u = Math.pow(t, 0.85); const q = roofPt(s, u, z, 0.1); p.push(q); }
    // the braid: the two wind once round each other above the apex and rise into the spire's foot
    for (let i = 1; i <= 4; i++) { const t = i / 4, a = t * PI * 1.3 + (s > 0 ? 0 : PI); p.push([Math.cos(a) * 0.055 * (1 - t * 0.4), Ha(ZF) + 0.07 + t * 0.15, ZF + 0.07 + Math.sin(a) * 0.04]); }
    return p;
  };
  const TP = { L: trunkPath(-1), R: trunkPath(1) }, CUT = [0, 3, 7, 11];
  // ---- bones (each trunk length on a bone at its start, so it grows out of the one below)
  K.bone('yard'); K.bone('ylights'); K.bone('props');
  for (const s of 'LR') for (let i = 0; i < 3; i++) K.bone('trunk' + s + i, { pos: TP[s][CUT[i]] });
  K.bone('towerL', { pos: [TOW[0][0], 0, TOW[0][1]] }); K.bone('towerR', { pos: [TOW[1][0], 0, TOW[1][1]] });
  K.bone('capL', { parent: 'towerL', pos: [0, TH, 0] }); K.bone('capR', { parent: 'towerR', pos: [0, TH, 0] });
  K.bone('bridges');
  K.bone('walls');
  for (const s of 'LR') for (let i = 0; i < 3; i++) K.bone('roof' + s + i, { pos: [(s === 'L' ? -1 : 1) * gableHalf(EAVE + i * 0.33, -0.4), EAVE + i * 0.33, -0.38] });
  K.bone('spire', { pos: [0, 1.9, ZF + 0.04] });
  K.bone('rose', { pos: [0, ROSE.y, ZF] });
  K.bone('door', { pos: [0, 0, ZF] });
  K.bone('arrow', { pos: [0, 0.75, ZF + 0.1] });
  // n-wing (the Glade at work): an archer at the shooting mark, a bone each for the bow arm and three arrows
  K.bone('archer', { pos: ARCH.pos, rot: [0, ARCH.yaw, 0] }); K.bone('bowArm', { parent: 'archer', pos: [0, 0.3, 0] });
  K.bone('arrow1', { pos: [0, 0.75, ZF + 0.1] }); K.bone('arrow2', { pos: [0, 0.75, ZF + 0.1] });
  const team = 0xc0392b;

  // ---- the yard and the growth form
  C.yard(K, { bone: 'yard', lightsBone: 'ylights', size: 2.9, lights: 0, door: [0, ZF + 0.25], seed: 31, lod });
  // the ground worn bare round the hall and trodden into a path from the door (frayed, no plate)
  C.groundPatch(K, { bone: 'yard', r: [1.42, 1.3], color: 0x7a6c52, seed: 35, lod });
  C.groundTrail(K, { bone: 'yard', path: [[0, ZF + 0.15], [0.04, ZF + 0.5], [-0.03, 1.42]], w: (t) => 0.36 - 0.1 * t, color: 0x86745a, seed: 37, lod });
  const growth = C.growthCocoon(K, { w: 2.0, d: 1.9, h: 1.15, roots: L(10, 6, 0), seed: 33, lod: Math.min(2, lod + 1), pos: [0, 0, -0.25] }).growth;

  for (const [s, nm] of [[-1, 'L'], [1, 'R']]) {
    const P = TP[nm], cut = CUT;
    for (let k = 0; k < 3; k++) {
      const seg = P.slice(cut[k], cut[k + 1] + 1), b = 'trunk' + nm + k, o = seg[0];
      // each length on its own bone at its start, so it grows out of the one below
      const rel = seg.map((p) => [p[0] - o[0], p[1] - o[1], p[2] - o[2]]);
      const r0 = [0.15, 0.115, 0.085][k], r1 = [0.118, 0.088, 0.045][k];
      C.barkLimb(K, { bone: b, path: rel, r: [r0, r1], species: 'oak', knots: k ? 1 : 2, burls: k === 0 ? 1 : 0, moss: 0.45, seed: 40 + k + (s > 0 ? 5 : 0), lod });
    }
    // where it meets the ground: buttress roots
    C.rootFoot(K, { bone: 'trunk' + nm + '0', pos: [0, 0.02, 0], r: 0.12, roots: L(4, 3, 0), reach: 0.2, height: 0.25, species: 'oak', seed: 50 + (s > 0 ? 1 : 0), lod });
  }
  // the bones of the trunks start where each length starts
  // (set in pose from TRUNK0; the rest frames are placed here so the bake has them at rest)

  // ---- the hall: dry-stone footing, daub walls, the front gable with its openings, the back gable
  const W = new C.Batch(K), daubC = C.col(K, C.CPAL.daub);
  const daubM = M.daub();
  {
    // footing: a low course of rough stone under the walls
    const fm = M.rock(3), fc = C.col(K, C.CPAL.stone);
    for (const [x, z, w, d] of [[-HW, (ZB + ZF) / 2, 0.1, ZF - ZB + 0.08], [HW, (ZB + ZF) / 2, 0.1, ZF - ZB + 0.08], [0, ZB, HW * 2 + 0.1, 0.1]]) W.add(K.box(w, 0.12, d, lod ? 0 : 0.02), fm, { pos: [x, 0.06, z], color: fc });
    for (const sx of [-1, 1]) W.add(K.box(HW - DOOR.w - 0.02, 0.12, 0.1, lod ? 0 : 0.02), fm, { pos: [sx * (HW + DOOR.w + 0.02) / 2, 0.06, ZF], color: fc });
    // side walls
    for (const sx of [-1, 1]) W.add(new T.BoxGeometry(0.05, EAVE - 0.1, ZF - ZB), daubM, { pos: [sx * (HW - 0.02), 0.1 + (EAVE - 0.1) / 2, (ZB + ZF) / 2], color: (x, y, z) => daubC.clone().multiplyScalar(0.85 + 0.25 * C.fbm3(n3, x * 4, y * 4, z * 4, 3)) });
    // the gables: lancet outlines (the front with the door and the rose window cut through)
    const gshape = (z, holes) => {
      const sh = new T.Shape(); const n = L(16, 8, 4);
      sh.moveTo(-HW, 0.1); sh.lineTo(HW, 0.1); sh.lineTo(HW, EAVE);
      for (let i = 1; i <= n; i++) { const y = EAVE + (Ha(z) - EAVE) * i / n; sh.lineTo(gableHalf(y, z), y); }
      for (let i = n - 1; i >= 0; i--) { const y = EAVE + (Ha(z) - EAVE) * i / n; sh.lineTo(-gableHalf(y, z), y); }
      sh.lineTo(-HW, 0.1);
      if (holes) {
        const d = new T.Path(), lp = lancet(DOOR.w, DOOR.ys, DOOR.top, L(10, 6, 4)); d.moveTo(lp[0][0], 0.1); for (const [x, y] of lp.slice(1)) d.lineTo(x, Math.max(0.1, y)); sh.holes.push(d);
        const r = new T.Path(); r.absarc(0, ROSE.y, ROSE.r, 0, TAU, true); sh.holes.push(r);
      }
      return sh;
    };
    const front = new T.ExtrudeGeometry(gshape(ZF, true), { depth: 0.05, bevelEnabled: false, curveSegments: L(20, 10, 6) });
    W.add(front, daubM, { pos: [0, 0, ZF - 0.05], color: (x, y, z) => daubC.clone().multiplyScalar(0.85 + 0.25 * C.fbm3(n3, x * 4, y * 4, z * 4, 3)) });
    const back = new T.ExtrudeGeometry(gshape(ZB, false), { depth: 0.05, bevelEnabled: false });
    W.add(back, daubM, { pos: [0, 0, ZB], color: daubC.clone().multiplyScalar(0.85) });
    // the corner posts: young living stems standing at the gables' feet
    for (const [x, z] of [[-HW, ZF], [HW, ZF], [-HW, ZB], [HW, ZB]]) W.add(C.sweep(K, [[x, 0, z], [x * 1.01, EAVE * 0.5, z], [x, EAVE + 0.02, z]], [0.04, 0.032], { seg: L(8, 5, 3), steps: L(6, 3, 1) }), M.bark('yew', [1, 3]), { color: C.col(K, 0x8a6a48) });
  }
  // the lattice: living stems trained in diamonds over the daub (geometry close up; a cut-out panel at the game camera)
  {
    const latL = K.layer('glade.lattice', {
      albedo: (c, S) => { c.clearRect(0, 0, S, S); c.lineCap = 'round'; for (let k = -4; k <= 4; k++) for (const sd of [-1, 1]) { const g = c.createLinearGradient(0, 0, S, S); c.strokeStyle = '#8a6a48'; c.lineWidth = S * 0.05; c.beginPath(); c.moveTo(k * S / 2, sd > 0 ? 0 : S); c.lineTo(k * S / 2 + S, sd > 0 ? S : 0); c.stroke(); c.strokeStyle = 'rgba(255,230,190,0.5)'; c.lineWidth = S * 0.015; c.beginPath(); c.moveTo(k * S / 2 - S * 0.01, sd > 0 ? 0 : S); c.lineTo(k * S / 2 + S - S * 0.01, sd > 0 ? S : 0); c.stroke(); }
        // knots where the stems cross (they graft there)
        c.fillStyle = '#6a4e34'; for (let i = 0; i <= 2; i++) for (let j = 0; j <= 2; j++) { c.beginPath(); c.arc(i * S / 2, j * S / 2, S * 0.045, 0, TAU); c.fill(); } },
      alpha: true,
    });
    const latM = K.M.custom({ name: 'glade.lattice', layer: latL, alpha: 'cutout', side: 'double', rough: 0.9, bump: 1 });
    const LB = new C.Batch(K), cell = 0.25;
      // (n-wing: the gables' lattice as cut-out panels too, the back round its window, the front round door and rose)
    const gablePanel = (z, sgn) => {
        const sh = new T.Shape(), n = 8; sh.moveTo(-HW + 0.04, 0.12); sh.lineTo(HW - 0.04, 0.12); sh.lineTo(HW - 0.04, EAVE);
        for (let i = 1; i <= n; i++) { const y = EAVE + (Ha(z) - 0.05 - EAVE) * i / n; sh.lineTo(gableHalf(y, z) - 0.04, y); }
        for (let i = n - 1; i >= 0; i--) { const y = EAVE + (Ha(z) - 0.05 - EAVE) * i / n; sh.lineTo(-gableHalf(y, z) + 0.04, y); }
        if (sgn > 0) { const d = new T.Path(), lp = lancet(DOOR.w + 0.04, DOOR.ys, DOOR.top + 0.05, 6); d.moveTo(lp[0][0], 0.12); for (const [x, y] of lp.slice(1)) d.lineTo(x, Math.max(0.12, y)); sh.holes.push(d); const r = new T.Path(); r.absarc(0, ROSE.y, ROSE.r + 0.04, 0, TAU, true); sh.holes.push(r); }
        else { const r = new T.Path(); r.absarc(0, 1.22, 0.15, 0, TAU, true); sh.holes.push(r); }
        const g = new T.ShapeGeometry(sh, 8), U = g.attributes.uv, Pp = g.attributes.position;
        for (let i = 0; i < U.count; i++) U.setXY(i, Pp.getX(i) / cell / 2, (Pp.getY(i) - 0.12) / cell / 2);
        if (sgn < 0) g.rotateY(PI);
        LB.add(g, latM, { pos: [0, 0, z] });
      };
    if (lod === 0) {
      // stems: diagonals clipped to each wall's outline (and round the openings on the front)
      const wallsList = [
        { inside: (a, b) => b > 0.12 && b < EAVE - 0.02 && a > ZB + 0.03 && a < ZF - 0.03, at: (a, b) => [HW + 0.01, b, a], span: [ZB, ZF] },
        { inside: (a, b) => b > 0.12 && b < EAVE - 0.02 && a > ZB + 0.03 && a < ZF - 0.03, at: (a, b) => [-HW - 0.01, b, a], span: [ZB, ZF] },
        { inside: (a, b) => b > 0.12 && Math.abs(a) < gableHalf(b, ZF) - 0.04 && !(Math.abs(a) < DOOR.w + 0.04 && b < DOOR.top + 0.05) && Math.hypot(a, b - ROSE.y) > ROSE.r + 0.04, at: (a, b) => [a, b, ZF + 0.012], span: [-HW, HW] },
      ];
      for (const w of wallsList) for (const sd of [-1, 1]) for (let k = -12; k <= 12; k++) {
        let run = [];
        const flush = () => { if (run.length > 2) LB.add(C.sweep(K, run, 0.011, { seg: 3, steps: Math.max(2, run.length - 1), cap: false }), M.bark('yew', [1, 3]), { color: C.col(K, 0x9a7650).multiplyScalar(0.85 + R() * 0.3) }); run = []; };
        for (let i = 0; i <= 40; i++) { const a = w.span[0] + (w.span[1] - w.span[0]) * i / 40, b = 0.12 + k * cell + sd * (a - w.span[0]); if (w.inside(a, b)) run.push(w.at(a, b + Math.sin(i * 0.7 + k) * 0.004)); else flush(); }
        flush();
      }
    } else if (lod === 1) {
      for (const sx of [-1, 1]) { const g = new T.PlaneGeometry(ZF - ZB - 0.06, EAVE - 0.14).rotateY(sx * PI / 2); const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * (ZF - ZB) / cell / 2, U.getY(i) * (EAVE - 0.14) / cell / 2); LB.add(g, latM, { pos: [sx * (HW + 0.012), 0.12 + (EAVE - 0.14) / 2, (ZB + ZF) / 2] }); }

    }
    // (n-wing: the gables' lattice as cut-out panels at LOD 1; the back gable's at LOD 0 too, its stems too dear)
    if (lod === 1) { gablePanel(ZF + 0.012, 1); gablePanel(ZB - 0.012, -1); } else if (lod === 0) gablePanel(ZB - 0.012, -1);
    LB.flush({ bone: 'walls', label: 'lattice' });
  }
  W.flush({ bone: 'walls', label: 'hall' });

  // ---- the door: a lit hall inside, a carved frame with a gilt vine, the owner's curtains drawn back
  {
    const DB = new C.Batch(K), lp = lancet(DOOR.w, DOOR.ys, DOOR.top, L(14, 8, 4));
    const hall = new T.Shape(lp.map(([x, y]) => new T.Vector2(x, Math.max(0, y))));
    DB.add(new T.ShapeGeometry(hall, 4), K.M.lamp(0xffb466, 0.12, 2.2), { pos: [0, 0.1, -0.1] });
    // the threshold and the reveal (the wall's thickness round the opening)
    if (lod < 2) DB.add(K.box(DOOR.w * 2 + 0.02, 0.04, 0.16, 0), M.rock(1), { pos: [0, 0.12, -0.03], color: C.col(K, C.CPAL.stone) });
    const fr = lp.map(([x, y]) => [x * 1.08, Math.max(0.12, y * 1.02 + 0.1), 0.02]);
    DB.add(C.sweep(K, fr, 0.03, { seg: L(6, 4, 3), steps: L(30, 14, 6), tension: 0.1 }), M.wood(), { color: C.col(K, 0x7a5636) });
    if (lod === 0) { const vp = fr.map(([x, y], i) => [x + Math.sin(i * 3) * 0.01, y + Math.cos(i * 3) * 0.01, 0.05]); DB.add(C.sweep(K, vp, 0.004, { seg: 3, steps: 40, cap: false }), M.gold(), {}); }
    // curtains: team cloth gathered back to the sides of the opening and tied
    for (const sd of [-1, 1]) {
      const pts = [[sd * DOOR.w * 0.75, DOOR.top + 0.05, -0.04], [sd * DOOR.w * 0.88, 0.62, -0.03], [sd * DOOR.w * 0.95, 0.45, -0.02], [sd * DOOR.w * 0.8, 0.16, -0.03]];
      DB.add(C.strip(K, pts, (t) => 0.07 + 0.04 * Math.sin(PI * t) - (t > 0.55 && t < 0.65 ? 0.04 : 0), { side: [1, 0, 0], steps: L(10, 5, 2), cols: L(3, 2, 1), cup: 0.4, normal: [0, 0, 1] }), M.dye('cloth', [2, 3]), { color: (x, y) => C.col(K, 0xffffff).multiplyScalar(0.8 + 0.2 * Math.abs(Math.sin(x * 120))) });
      DB.add(new T.TorusGeometry(0.025, 0.006, 4, 8), M.cord(), { pos: [sd * DOOR.w * 0.95, 0.47, -0.01], rot: [PI / 2, 0, 0], color: C.col(K, C.CPAL.gold) });
    }
    DB.flush({ bone: 'door', label: 'door' });
    K.light({ bone: 'door', pos: [0, 0.5, 0.06], color: 0xffb866, size: 0.9, day: 0.15, night: 1.2 });
    K.light({ bone: 'door', pos: [0, 0.5, 0.08], color: 0xffd8a0, size: 1.1, day: 0.5, night: 1.2, when: 'work' });
    K.socket('door', { bone: 'door', pos: [0, 0, 0.25] });
  }

  // ---- the rose window: tracery of living stems radiating from a boss, glazed with amber horn
  {
    const RB = new C.Batch(K), RD = new C.Batch(K), wood = M.bark('yew', [1, 2]), wc = C.col(K, 0x8a6a48), r = ROSE.r;
    RB.add(new T.CircleGeometry(r, L(24, 12, 8)), K.M.lamp(0xffb040, 0.4, 2.6), { pos: [0, 0, -0.03] });
    RD.add(new T.CircleGeometry(r, L(24, 12, 8)), M.glow(0x7a4010, 0.05, 0.35, { color: 0x2a1a10, rough: 0.5 }), { pos: [0, 0, -0.028] });
    RB.add(new T.TorusGeometry(r, 0.024, L(6, 4, 3), L(28, 14, 8)), wood, { color: wc });
    if (lod < 2) {
      RB.add(new T.TorusGeometry(r * 0.32, 0.014, 4, L(14, 8)), wood, { color: wc });
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; if (lod === 1) { RB.add(new T.BoxGeometry(r * 0.68, 0.014, 0.014), wood, { pos: [Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66, 0], rot: [0, 0, a], color: wc }); continue; } RB.add(C.sweep(K, [[Math.cos(a) * r * 0.32, Math.sin(a) * r * 0.32, 0], [Math.cos(a + 0.08) * r * 0.66, Math.sin(a + 0.08) * r * 0.66, 0.004], [Math.cos(a) * r, Math.sin(a) * r, 0]], 0.009, { seg: 3, steps: L(5, 2), cap: false }), wood, { color: wc }); }
      if (lod === 0) for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; RB.add(new T.TorusGeometry(r * 0.2, 0.006, 3, 10), wood, { pos: [Math.cos(a) * r * 0.64, Math.sin(a) * r * 0.64, 0.003], color: wc }); }
      RB.add(new T.SphereGeometry(0.03, 8, 6), M.gold(), { pos: [0, 0, 0.01], scale: [1, 1, 0.5] });
    }
    RB.flush({ bone: 'rose', label: 'rose' });
    // the cracked panes (40% health): the glass goes dark (bright panes hidden), a crack line glints
    K.mesh(new T.CircleGeometry(r * 0.98, L(24, 12, 8)), K.M.lamp(0xffb040, 0.4, 2.6), { bone: 'rose', pos: [0, 0, -0.029], label: 'rose', unless: 'd60' });
    RD.flush({ bone: 'rose', label: 'rose', bit: 'd60' });
    K.mesh(new T.CircleGeometry(r * 0.98, L(24, 12, 8)), M.glow(0x7a4010, 0.02, 0.3, { color: 0x24160c, rough: 0.5 }), { bone: 'rose', pos: [0, 0, -0.027], label: 'rose', variant: 'd60' });
    K.light({ bone: 'rose', pos: [0, 0, 0.05], color: 0xffb040, size: 0.7, day: 0.1, night: 1.1 });
  }

  // ---- the roof: leaf shingles in the owner's colour over a dark deck; six bands (each side, three courses up)
  {
    const deckM = M.wood([3, 3]), dyeRoof = M.dye('roof', [1, 1]), dyeSh = M.dye('shingle');
    // bark shingle, weathered and mossed, with one broad band of the owner's dyed shingles across the roof's middle
    // third, over the ridge from eave to eave
    const barkRoof = K.M.custom({ name: 'glade.barkRoof', layer: C.lay(K, 'shingle'), bump: 3, rough: 0.85, side: 'double' }), barkSh = K.M.custom({ name: 'glade.barkShingle', layer: C.lay(K, 'grain'), rough: 0.85, side: 'double' });
    // (bark brown going to moss green in drifts, with pale lichen rosettes on one shingle in seven)
    const roofC = (b, z, k) => { const m = C.fbm3(n3, b * 3 + z * 6, k, z * 4, 2), hh = C.hash(b * 7 + k, z * 13 | 0); const c = C.col(K, 0xa07c58).lerp(C.col(K, 0x6a7e3c), C.smooth((m - 0.45) * 4) * 0.85).multiplyScalar(0.72 + 0.5 * hh); return hh > 0.86 ? c.lerp(C.col(K, 0xc8ccb0), 0.55) : c; };
    const zs = [ZB - 0.06, ZF + 0.08], nu = L(9, 6, 3), nz = L(8, 5, 2);
    // the deck: the under-roof of battens, dark, always there (seen through holes when shingles fall)
    const surf = (s, u0, u1, d, nU, nZ, z0 = zs[0], z1 = zs[1]) => {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= nU; i++) for (let j = 0; j <= nZ; j++) { const u = lerp(u0, u1, i / nU), z = lerp(z0, z1, j / nZ), p = roofPt(s, u, z, d); pos.push(...p); uv.push(z * 4, u * 6); }
      for (let i = 0; i < nU; i++) for (let j = 0; j < nZ; j++) { const a = i * (nZ + 1) + j, b = a + nZ + 1; s < 0 ? idx.push(a, b, a + 1, b, b + 1, a + 1) : idx.push(a, a + 1, b, b, a + 1, b + 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
    };
    for (const s of [-1, 1]) K.mesh(surf(s, 0, 1, 0.005, nu, nz), deckM, { bone: 'walls', label: 'roof', color: C.col(K, 0x3a2a1e) });
    // the shingle surface in bands, each band a few patches; three patches can fall (60% health)
    const FALL = { L1: [1], R0: [2], R2: [0] };
    for (const [s, nm] of [[-1, 'L'], [1, 'R']]) for (let b = 0; b < 3; b++) {
      const u0 = b / 3, u1 = (b + 1) / 3, bone = 'roof' + nm + b, rest = K.restWorld(bone), inv = rest.clone().invert(), np = 3;
      for (let p = 0; p < np; p++) {
        const z0 = lerp(zs[0], zs[1], p / np), z1 = lerp(zs[0], zs[1], (p + 1) / np), falls = (FALL[nm + b] || []).includes(p);
        const g = surf(s, u0, u1 + 0.005, 0.025, Math.max(1, Math.round(nu / 3)), Math.max(1, Math.round(nz / np)), z0, z1).applyMatrix4(inv);
        // painted courses at the game camera; leaf by leaf close up (below)
        if (p === 1) K.mesh(g, dyeRoof, { bone, label: 'roof', unless: falls ? 'd40' : undefined, color: C.col(K, 0xffffff).multiplyScalar(0.95) });
        else K.mesh(C.paintVC(K, g, (x, y, z) => roofC(b, z, x * 3 + y * 5)) || g, barkRoof, { bone, label: 'roof', unless: falls ? 'd40' : undefined });
        if (lod < 2) {
          // shingles: overlapping leaves in courses, tips toward the eave (LOD 1: half the courses, wider leaves: what
          // the game camera draws, so the roof has depth and a ragged edge there, not a painted sheet); here and there
          // one slipped askew or gone (n-wing: the Glade's roof brought up to the Heart Grove's)
          const SB = new C.Batch(K), rows = lod ? 1 : 4, lw = lod ? 0.06 : 0.034;
          for (let r = 0; r < rows; r++) {
            const u = lerp(u0, u1, (r + 0.6) / rows), nzs = Math.round((z1 - z0) / (lod ? 0.15 : 0.075)), du = lod ? 0.12 : 0.06;
            for (let j = 0; j < nzs; j++) {
              const z = z0 + (j + 0.5 + (r % 2) * 0.5) / nzs * (z1 - z0) - (r % 2 ? (z1 - z0) / nzs / 2 : 0); if (z > z1 || z < z0) continue;
              const h7 = C.hash(j * 13 + r * 7 + b * 31 + p * 5, nm === 'L' ? 1 : 2); if (h7 < 0.1) continue;   // (a shingle gone)
              const skew = h7 > 0.9 ? (h7 - 0.9) * 2.5 : 0, lift = h7 > 0.82 ? 0.03 : 0;
              const top = roofPt(s, Math.min(1, u + du), z, 0.032 + r * 0.002), tip = roofPt(s, Math.max(0, u - du), z + skew * 0.08, 0.05 + lift + (b === 0 && r === 0 ? 0.03 : 0.012)), mid = roofPt(s, u, z + skew * 0.04, 0.04 + lift * 0.4);
              SB.add(C.strip(K, [top, mid, tip], (t) => lw * Math.sin(PI * Math.min(1, 0.15 + t * 0.95)), { side: [0, 0, 1], steps: 2, cols: 1, cup: -0.2 }), p === 1 ? dyeSh : barkSh, { color: p === 1 ? C.col(K, 0xffffff).multiplyScalar(0.8 + R() * 0.32) : roofC(b, z, r + j) });
            }
          }
          for (const it of SB.items) it[0].applyMatrix4(inv);
          SB.flush({ bone, label: 'shingles', unless: falls ? 'd40' : undefined });
        }
      }
    }
    // the ridge: a bound roll of withies along the top, under the trunks
    const rp = []; for (let i = 0; i <= 8; i++) { const z = lerp(zs[0], zs[1], i / 8); rp.push([0, Ha(z) + 0.03, z]); }
    if (lod < 2) K.mesh(C.sweep(K, rp, 0.03, { seg: L(6, 4, 3), steps: L(16, 6, 3) }), M.bark('yew', [1, 4]), { bone: 'walls', label: 'roof', color: C.col(K, C.CPAL.withy) });
    // fallen shingles on the ground (60% health)
    const FB = new C.Batch(K);
    for (let i = 0; i < L(14, 6, 0); i++) { const x = (C.hash(i, 3) - 0.5) * 2.2, z = -0.2 + (C.hash(i, 4) - 0.5) * 1.6; if (Math.abs(x) < HW + 0.1 && z < ZF + 0.1) continue; FB.add(new T.PlaneGeometry(0.06, 0.11).rotateX(-PI / 2), dyeSh, { pos: [x, 0.012 + i * 0.0005, z], rot: [0, C.hash(i, 5) * TAU, 0], color: C.col(K, 0xb0a090) }); }
    FB.flush({ bone: 'yard', label: 'damage', bit: 'd40' });
  }

  // ---- the braid's tip: the two trunks end in a leafy shoot above the gable, the owner's pennant tied to it
  const pennant = [];
  {
    const SB = new C.Batch(K);
    SB.add(C.sweep(K, [[0, -0.05, 0], [0.02, 0.22, 0.01], [-0.01, 0.42, 0], [0.03, 0.6, -0.01]], [0.035, 0.008], { seg: L(6, 4, 3), steps: L(8, 4, 2) }), M.bark('oak'), { color: C.col(K, 0x7a5a3a) });
    SB.flush({ bone: 'spire', label: 'spire' });
    if (lod < 2) C.leafCards(K, { bone: 'spire', items: Array.from({ length: L(14, 7) }, (_, k) => ({ p: [0.02 + (C.hash(k, 1) - 0.5) * 0.16, 0.42 + C.hash(k, 2) * 0.22, (C.hash(k, 3) - 0.5) * 0.14], s: 0.07 + C.hash(k, 4) * 0.04 })), species: 'broad', center: [0.02, 0.5, 0], radius: 0.12, lod });
    pennant.push(C.ribbon(K, { bone: 'spire', pos: [0.02, 0.4, 0.02], length: 0.7, width: 0.12, twist: 0.4, team: 1, seed: 39, lod, unless: 'd20' }).cloth);
  }

  // ---- the tower-trees: hollow trunks, round amber windows, team shingle cones, crystal finials
  for (const [i, nm] of [[0, 'L'], [1, 'R']]) {
    const s = i ? 1 : -1, tb = 'tower' + nm, cb = 'cap' + nm;
    C.barkLimb(K, { bone: tb, path: [[0, -0.02, 0], [s * 0.015, TH * 0.5, 0.01], [0, TH + 0.04, 0]], r: (t) => lerp(TR * 1.1, TR * 0.9, t) * (1 + 0.06 * Math.sin(t * 9)), species: 'oak', knots: 1, burls: 0, moss: 0.4, seed: 60 + i, lod });
    C.rootFoot(K, { bone: tb, r: TR, roots: L(4, 3, 0), reach: 0.14, height: 0.2, species: 'oak', seed: 62 + i, lod });
    const TB = new C.Batch(K);
    for (const [k, [a, y]] of [[-s * 0.6 + 0.0, 0.62], [0.2 * s, 1.08]].entries()) {
      const ang = a, r = TR * 0.98, q = [Math.sin(ang) * r, y, Math.cos(ang) * r];
      TB.add(new T.CircleGeometry(0.045, L(14, 8, 6)), k ? M.glow(0x3a2010, 0, 0.05, { color: 0x140c08, rough: 0.9 }) : K.M.lamp(0xffbe5a, 0.08, 1.6), { pos: [Math.sin(ang) * (r - 0.005), y, Math.cos(ang) * (r - 0.005)], rot: [0, ang, 0] });
      if (lod < 2) TB.add(new T.TorusGeometry(0.05, 0.012, 4, L(14, 8)), M.bark('oak'), { pos: q, rot: [0, ang, 0], color: oakC(0, 0, 0, 0, 1, 0) });
      if (!k) K.light({ bone: tb, pos: [Math.sin(ang) * (r + 0.03), y, Math.cos(ang) * (r + 0.03)], color: 0xffbe5a, size: 0.2, day: 0, night: 0.7 });
    }
    TB.flush({ bone: tb, label: 'towers' });
    // the cone: whole until the left tower's crown breaks at 20% health
    const coneO = { bone: cb, form: 'cone', r: 0.28, h: 0.46, size: 0.13, curl: 0.25, lite: true, seed: 64 + i, lod };
    C.leafShingle(K, i === 0 ? Object.assign({ unless: 'd80' }, coneO) : coneO);
    const FB = new C.Batch(K);
    FB.add(C.sweep(K, [[0, 0.38, 0], [0, 0.55, 0], [s * 0.01, 0.75, 0]], [0.022, 0.008], { seg: L(6, 4, 3), steps: L(6, 3, 2) }), M.bark('yew'), { color: C.col(K, 0x7a5a3a) });
    FB.flush({ bone: cb, label: 'towers', unless: i === 0 ? 'd80' : undefined });
    if (lod < 2) C.leafCards(K, { bone: cb, items: Array.from({ length: L(10, 5) }, (_, k) => ({ p: [(C.hash(k + i * 20, 1) - 0.5) * 0.1, 0.68 + C.hash(k + i * 20, 2) * 0.12, (C.hash(k + i * 20, 3) - 0.5) * 0.1], s: 0.06 + C.hash(k, 4) * 0.03 })), species: 'broad', center: [0, 0.72, 0], radius: 0.08, lod, unless: i === 0 ? 'd80' : undefined });
    if (i === 0) {
      // the broken crown: a jagged stub where the cone was, its shingles scattered at the foot
      const BB = new C.Batch(K);
      BB.add(new T.CylinderGeometry(0.18, 0.3, 0.12, L(10, 7, 5), 1, true), M.dye('roof'), { pos: [0, 0.05, 0], color: C.col(K, 0x9a8a80) });
      BB.flush({ bone: cb, label: 'damage', bit: 'd80' });
    }
  }
  // the bough bridges from the towers to the gable, a seed lantern hung under each
  const lamps = [], lampsX = lamps;
  for (const [i, s] of [[0, -1], [1, 1]]) {
    const x0 = TOW[i][0], z0 = TOW[i][1];
    C.barkLimb(K, { bone: 'bridges', path: [[x0 - s * TR * 0.8, 1.28, z0], [lerp(x0, s * gableHalf(1.3, ZF), 0.5), 1.36, lerp(z0, ZF, 0.5) + 0.02], [s * (gableHalf(1.3, ZF) - 0.03), 1.3, ZF + 0.02]], r: [0.045, 0.035], knots: 0, burls: 0, moss: 0.5, seed: 70 + i, lod });
    lamps.push(C.lantern(K, { bone: 'bridges', pos: [lerp(x0, s * gableHalf(1.3, ZF), 0.5), 1.33, lerp(z0, ZF, 0.5)], kind: 'amber', size: 0.03, cord: 0.1, seed: 72 + i, lod: L(1, 2, 2) }).bones.swing);
  }

  // ---- n-wing: the hall dressed as a living, kept house (the owner found its body bare next to the Heart Grove and the
  // Brood Hollow): a woven withy wainscot along the side walls under the lattice, carved capitals on the corner posts
  // and a carved lintel across the front over the door, moss cushioned on the roof's eaves and the footing, ivy up the
  // walls and gables and over the eaves on every side (a few of its sprays flowering in the owner's colour), the
  // soldiers' round bark shields and crossed spears hung on the side walls, lanterns under the eaves, roots of the
  // two great trunks gripping the ground along the footing, the back gable with its own small lit window
  {
    // the wainscot: wattle panels standing just proud of the side walls' feet
    // (the woven face as a texture even at LOD 0, the rods' geometry being too dear for a wainscot; none at LOD 2)
    if (lod < 2) for (const sx of [-1, 1]) C.wattle(K, { bone: 'walls', w: ZF - ZB - 0.1, h: 0.3, pos: [sx * (HW + 0.035), 0.11, (ZB + ZF) / 2], rot: [0, sx * PI / 2, 0], stakes: L(5, 3), peeled: 0.3, seed: 110 + (sx > 0 ? 1 : 0), lod: 1 });
    const CB = new C.Batch(K), wc = C.col(K, 0x7a5636), carved = M.wood();
    // carved capitals: a band and a turned knop with four leaves at each corner post's head
    for (const [x, z] of [[-HW, ZF], [HW, ZF], [-HW, ZB], [HW, ZB]]) {
      CB.add(new T.CylinderGeometry(0.05, 0.042, 0.06, L(10, 5, 4)), carved, { pos: [x, EAVE - 0.02, z], color: wc });
      if (lod === 0) { CB.add(new T.SphereGeometry(0.035, 6, 4), carved, { pos: [x, EAVE + 0.04, z], scale: [1, 0.8, 1], color: wc.clone().multiplyScalar(1.15) });
        for (let i = 0; i < 4 && lod === 0; i++) { const a = i / 4 * TAU + PI / 4; CB.add(new T.ConeGeometry(0.022, 0.07, 3).rotateX(PI), carved, { pos: [x + Math.sin(a) * 0.045, EAVE - 0.05, z + Math.cos(a) * 0.045], rot: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5], color: wc }); } }
    }
    // the lintel: a carved beam across the front gable at the eaves, notched in a running leaf pattern, gilt bosses
    CB.add(K.box(HW * 2 + 0.12, 0.07, 0.07, lod ? 0 : 0.012), carved, { pos: [0, EAVE + 0.02, ZF + 0.035], color: wc });
    if (lod === 0) for (let i = 0; i < 8; i++) { const x = -HW + (i + 0.5) / 8 * HW * 2; if (Math.abs(x) < DOOR.w + 0.02) continue; CB.add(new T.ConeGeometry(0.018, 0.05, 3).rotateZ(PI / 2 * (i % 2 ? 1 : -1)), carved, { pos: [x, EAVE + 0.02, ZF + 0.075], color: wc.clone().multiplyScalar(0.8) }); }
    if (lod === 0) for (const x of [-HW * 0.62, HW * 0.62]) CB.add(new T.SphereGeometry(0.022, 5, 3), M.gold(), { pos: [x, EAVE + 0.02, ZF + 0.075], scale: [1, 1, 0.6] });
    // the back gable's round window, lit within (a candle in the armoury)
    if (lod === 0) CB.add(new T.TorusGeometry(0.1, 0.02, 4, 12), M.bark('yew', [1, 2]), { pos: [0, 1.22, ZB - 0.012], color: C.col(K, 0x8a6a48) });
    CB.add(new T.CircleGeometry(0.095, L(16, 10, 6)), K.M.lamp(0xffb466, 0.15, 1.8), { pos: [0, 1.22, ZB - 0.006], rot: [0, PI, 0] });
    CB.flush({ bone: 'walls', label: 'carving' });
    K.light({ bone: 'walls', pos: [0, 1.22, ZB - 0.08], color: 0xffb466, size: 0.35, day: 0, night: 0.8 });
    // shields on the side walls: round bark shields faced in the owner's dyed hide, two a side, spears crossed behind
    if (lod === 0) for (const sx of [1]) for (const z of [-0.4]) {   // (one, on the east wall: the budget)
      C.barkShield(K, { bone: 'walls', pos: [sx * (HW + 0.05), 0.58, z], rot: [0, 0, sx * -PI / 2], r: 0.105 });
      const SP = new C.Batch(K);
      for (const d of [-1, 1]) SP.add(C.sweep(K, [[sx * (HW + 0.035), 0.4, z - d * 0.16], [sx * (HW + 0.035), 0.78, z + d * 0.16]], 0.007, { seg: 3, steps: 1 }), M.polished(), { color: C.col(K, 0x8a6a48) });
      if (lod === 0) for (const d of [-1, 1]) SP.add(new T.ConeGeometry(0.014, 0.07, 4), M.moonsilver(), { pos: [sx * (HW + 0.035), 0.8, z + d * 0.17], rot: [-d * 0.75, 0, 0] });
      SP.flush({ bone: 'walls', label: 'arms' });
    }
    // lanterns hung under the side eaves, by the shields
    for (const sx of [-1, 1]) lampsX.push(C.lantern(K, { bone: 'walls', pos: [sx * (HW + 0.08), EAVE - 0.02, -0.38], kind: 'amber', size: 0.028, cord: 0.09, seed: 120 + (sx > 0 ? 1 : 0), lod: L(1, 2, 2) }).bones.swing);
    // moss on the eaves (cushions sitting on the lowest course) and along the footing; lichen is in the shingles' colour
    for (const [s, z, u, r] of [[-1, -0.75, 0.08, 0.09], [-1, -0.1, 0.12, 0.07], [1, -0.55, 0.1, 0.1], [1, 0.05, 0.06, 0.07], [-1, -0.4, 0.55, 0.06], [1, -0.82, 0.5, 0.06]]) {
      if (lod > 0 || r < 0.095) continue;   // (LOD 0 only, the larger: the budget)
      const q = roofPt(s, u, z, 0.05), q2 = roofPt(s, u + 0.02, z, 0.05), ang = Math.atan2(q2[1] - q[1], Math.abs(q2[0] - q[0]));
      C.mossCushion(K, { bone: 'roof' + (s < 0 ? 'L' : 'R') + (u < 0.33 ? 0 : 1), m: K.restWorld('roof' + (s < 0 ? 'L' : 'R') + (u < 0.33 ? 0 : 1)).clone().invert(), pos: q, rot: [0, 0, -s * ang], r, h: r * 0.4, seed: 130 + Math.round(z * 10 + u * 50), lod: 1 });
    }
    if (lod === 0) for (const [x, z, r] of [[-HW - 0.05, -0.6, 0.08], [0.4, ZB - 0.06, 0.08]]) C.mossCushion(K, { bone: 'yard', pos: [x, 0.0, z], r, h: r * 0.5, seed: 140 + Math.round(x * 10), lod: 1 });
    // ivy: sprays of small dark leaves climbing the walls from the footing and over the eaves, on all four faces; a
    // few flowering sprays in the owner's colour (restraint: some twenty flowers in all)
    const ivy = [], flowers = [], ivC = [0x2e4a24, 0x3a5a2a, 0x445e2e];
    const climb = (x0, z0, nx, nz, ax, az, n, up) => { for (let i = 0; i < n; i++) { const t = i / (n - 1), y = 0.08 + t * up, w = Math.sin(t * 9 + x0 * 7 + z0 * 5) * 0.06; ivy.push({ p: [x0 + nx * 0.03 + ax * w, y, z0 + nz * 0.03 + az * w], s: 0.12 + 0.04 * (1 - t), c: ivC[i % 3] }); } };
    for (const sx of [-1, 1]) { climb(sx * HW, -0.85, sx, 0, 0, 1, L(10, 6, 5), 1.0); climb(sx * HW, 0.12, sx, 0, 0, 1, L(7, 6, 4), 0.8); }
    climb(-0.45, ZB, 0, -1, 1, 0, L(10, 8, 5), 1.25); climb(0.5, ZB, 0, -1, 1, 0, L(10, 6, 4), 0.9); climb(-HW + 0.06, ZB, 0, -1, 1, 0, L(10, 6, 4), 0.85); climb(0.15, ZB, 0, -1, 1, 0, L(8, 5, 3), 0.55);
    climb(-HW + 0.08, ZF, 0, 1, 1, 0, L(10, 7, 4), 0.95); climb(HW - 0.1, ZF, 0, 1, 1, 0, L(8, 5, 3), 0.8);
    // over the eaves: a fringe hanging from the lowest course on both sides
    for (const s of [-1, 1]) for (let i = 0; i < L(6, 0, 0); i++) { const z = lerp(ZB, ZF, (i + 0.5) / 6) + (C.hash(i, 3) - 0.5) * 0.08, q = roofPt(s, 0.02, z, 0.06); ivy.push({ p: [q[0] + s * 0.02, q[1] - 0.04 - C.hash(i, 4) * 0.06, q[2]], s: 0.13, c: ivC[i % 3] }); }
    C.leafCards(K, { bone: 'walls', items: ivy, species: 'broad', center: [0, 0.6, -0.4], radius: 1.1, seed: 150, lod, unless: 'd80' });
    for (const [x, y, z] of [[-HW - 0.03, 0.62, -0.82], [-HW - 0.03, 0.4, 0.1], [HW + 0.03, 0.7, -0.85], [HW + 0.03, 0.35, 0.14], [-0.42, 0.9, ZB - 0.04], [-HW + 0.1, 0.75, ZF + 0.05], [HW - 0.1, 0.6, ZF + 0.05]]) for (let k = 0; k < 3; k++) flowers.push({ p: [x + (C.hash(k, x * 9 | 0) - 0.5) * 0.06, y + k * 0.06, z + (C.hash(k, z * 9 | 0) - 0.5) * 0.06], s: 0.07 });
    if (lod < 2) C.blossom(K, { bone: 'walls', items: flowers, team: 0.85, seed: 151, lod, unless: 'd80' });
    // roots of the two great trunks gripping the ground along the footing, toward the front
    const RB = new C.Batch(K);
    for (const sx of [-1, 1]) for (let i = 0; i < L(2, 0, 0); i++) {
      const z1 = -0.6 + i * 0.5, p0 = [sx * 0.72, 0.04, ZB + 0.04], pm = [sx * (HW + 0.1 + 0.04 * i), 0.07, lerp(ZB, z1, 0.5)], p1 = [sx * (HW + 0.14 + 0.06 * i), 0.0, z1];
      RB.add(C.sweep(K, [p0, pm, p1], (t) => lerp(0.05, 0.012, t), { seg: L(5, 4, 3), steps: L(5, 3, 2), rough: lod ? 0 : 0.15, noise: i * 3 + (sx > 0 ? 1 : 0), flat: 0.35 }), bark, { color: oakC });
    }
    RB.flush({ bone: 'yard', label: 'roots' });
  }

  // ---- the warriors' yard: archery butt with arrows, a rack of thornspears and bows, two banners
  const PB = new C.Batch(K), pole = M.bark('yew', [1, 3]), poleC = C.col(K, C.CPAL.withy);
  {
    // the butt: a drum of bound straw on a tripod, its face painted in rings (the owner's colour at the gold)
    const [bx, , bz] = BUTT, face = -PI / 2 - 0.5;
    const bm = new T.Matrix4().makeRotationY(face).setPosition(bx, 0.42, bz);
    const drum = new T.CylinderGeometry(0.17, 0.17, 0.12, L(18, 10, 6), 1, false).rotateX(PI / 2).applyMatrix4(bm);
    PB.raw(C.paintVC(K, drum, C.col(K, C.CPAL.straw)) || drum, M.thatch([2, 2]));
    const ringL = K.layer('glade.target', { albedo: (c, S) => { const cx = S / 2; for (const [r, col] of [[0.5, '#e8dcc0'], [0.38, '#2a2620'], [0.27, '#e8dcc0'], [0.16, '#ffffff']]) { c.fillStyle = col; c.beginPath(); c.arc(cx, cx, r * S, 0, TAU); c.fill(); } },
      team: (c, S) => { c.fillStyle = '#000'; c.fillRect(0, 0, S, S); c.fillStyle = '#fff'; c.beginPath(); c.arc(S / 2, S / 2, 0.16 * S, 0, TAU); c.fill(); } });
    const fg = new T.CircleGeometry(0.165, L(20, 10, 6)); const fU = fg.attributes.uv; for (let k = 0; k < fU.count; k++) fU.setXY(k, fU.getX(k), fU.getY(k));
    fg.applyMatrix4(new T.Matrix4().makeTranslation(0, 0, 0.062)).applyMatrix4(bm);
    PB.raw(fg, K.M.custom({ name: 'glade.target', layer: ringL, team: 1, rough: 0.9 }));
    for (const [dx, dz] of [[-0.12, -0.08], [0.12, -0.08], [0, 0.14]]) { const p0 = new T.Vector3(dx * 1.4, 0, dz * 1.4).applyMatrix4(new T.Matrix4().makeRotationY(face)); PB.add(C.sweep(K, [[bx + p0.x, 0, bz + p0.z], [bx + p0.x * 0.2, 0.62, bz + p0.z * 0.2]], 0.012, { seg: 4, steps: 2 }), pole, { color: poleC }); }
    if (lod < 1) for (const [ax, ay] of [[0.03, 0.05], [-0.06, -0.02], [0.05, -0.07]]) { const t0 = new T.Vector3(ax, ay, 0.06).applyMatrix4(bm), t1 = new T.Vector3(ax + 0.02, ay + 0.01, 0.3).applyMatrix4(bm); PB.add(C.sweep(K, [t0.toArray(), t1.toArray()], 0.004, { seg: 3, steps: 1 }), pole, { color: C.col(K, 0xc8a878) }); if (lod === 0) PB.add(new T.PlaneGeometry(0.02, 0.05), M.feather(), { pos: t1.toArray(), rot: [0, face, 0] }); }
    // the rack: two posts and two rails, thornspears leaning in it, bows hung on pegs
    const [rx, , rz] = RACK;
    for (const dx of [-0.2, 0.2]) PB.add(C.sweep(K, [[rx + dx, 0, rz], [rx + dx, 0.5, rz]], 0.018, { seg: L(5, 4, 3), steps: 1 }), pole, { color: poleC });
    if (lod < 2) for (const y of [0.22, 0.46]) PB.add(C.sweep(K, [[rx - 0.24, y, rz], [rx + 0.24, y, rz]], 0.012, { seg: 4, steps: 1 }), pole, { color: poleC });
    for (let k = 0; k < L(4, 3, 0); k++) { const x = rx - 0.15 + k * 0.1, p0 = [x, 0, rz + 0.12], p1 = [x + 0.02, 0.82, rz - 0.04]; PB.add(C.sweep(K, [p0, p1], 0.007, { seg: L(4, 3, 3), steps: 1 }), M.polished(), { color: C.col(K, 0x8a6a48) }); PB.add(new T.ConeGeometry(0.018, 0.1, L(4, 3, 3)), M.moonsilver(), { pos: [x + 0.022, 0.86, rz - 0.05], rot: [-0.18, 0, 0] }); }
    if (lod < 2) for (const k of [0, 1]) { const x = rx - 0.08 + k * 0.16, pts = []; for (let j = 0; j <= 6; j++) { const t = j / 6, a = (t - 0.5) * 2.2; pts.push([x + Math.sin(a) * 0.02, 0.32 + Math.sin((t - 0.5) * PI) * 0.0 + (t - 0.5) * 0.36, rz - 0.03 - Math.cos(a) * 0.05]); } PB.add(C.sweep(K, pts, 0.007, { seg: 3, steps: L(8, 4) }), M.polished(), { color: C.col(K, 0x6a4a30) }); }
    // banner poles
    for (const [x, z] of BAN) PB.add(C.sweep(K, [[x, 0, z], [x, 1.06, z]], [0.02, 0.015], { seg: L(6, 4, 3), steps: 1 }), pole, { color: poleC }), PB.add(new T.SphereGeometry(0.025, 6, 4), M.gold(), { pos: [x, 1.08, z] });
  }
  PB.flush({ bone: 'props', label: 'yard props' });
  const banners = BAN.map(([x, z], i) => C.banner(K, { bone: 'props', pos: [x, 1.02, z + 0.025], w: 0.2, h: 0.5, seed: 80 + i, lod, unless: 'd20' }).cloth);
  const torn = BAN.map(([x, z], i) => C.tornCloth(K, { bone: 'props', pos: [x, 0.95, z + 0.025], w: 0.2, h: 0.4, seed: 84 + i, lod, bit: 'd20' }).cloth);
  // the arrow in flight while training (work): hidden between shots
  // (n-wing: three arrows, a little larger and fletched in the owner's colour, so a shot reads at the game camera; between
  // shots each stays stuck in the butt, so a working yard has its target full of arrows)
  if (lod < 2) for (const nm of ['arrow', 'arrow1', 'arrow2']) { const AB = new C.Batch(K); AB.add(C.sweep(K, [[0, 0, -0.17], [0, 0, 0.15]], 0.007, { seg: 3, steps: 1 }), M.polished(), { color: C.col(K, 0xd8b888) }); AB.add(new T.ConeGeometry(0.013, 0.04, 4).rotateX(PI / 2), M.moonsilver(), { pos: [0, 0, 0.17] });
    if (lod === 0) for (const r of [0, PI / 2]) AB.add(new T.PlaneGeometry(0.035, 0.07).rotateX(PI / 2).rotateZ(r), M.dye('cloth'), { pos: [0, 0, -0.14] });
    AB.flush({ bone: nm, label: 'arrow' }); }
  // the archer: a hooded Court bowman in the owner's colour, drawing and loosing at the butt (seen only while it trains;
  // not at LOD 2, where he would be a few pixels)
  if (lod < 2) {
    const AB = new C.Batch(K), cloak = M.dye('cloth'), skin = M.skin(), leather = M.leather();
    AB.add(new T.ConeGeometry(0.075, 0.3, L(8, 6, 4), 1, true).translate(0, 0.15, 0), cloak, {});
    AB.add(new T.CylinderGeometry(0.045, 0.06, 0.14, L(8, 6, 4)).translate(0, 0.32, 0), leather, { color: C.col(K, 0x6a5038) });
    AB.add(new T.SphereGeometry(0.04, L(8, 6, 4), L(6, 4, 3)).translate(0, 0.43, 0.005), skin, { color: C.col(K, 0xe0c0a0) });
    AB.add(new T.ConeGeometry(0.052, 0.12, L(8, 6, 4)).translate(0, 0.47, -0.01), cloak, {});
    if (lod === 0) AB.add(new T.CylinderGeometry(0.025, 0.02, 0.16, 5).rotateX(0.35).translate(-0.03, 0.34, -0.06), leather, { color: C.col(K, 0x5a4030) });   // the quiver
    AB.flush({ bone: 'archer', label: 'archer' });
    // the bow arm: held out toward the butt, the bow upright in the hand
    const BA = new C.Batch(K), pts = []; for (let j = 0; j <= 8; j++) { const t = j / 8, a = (t - 0.5) * 2.0; pts.push([0, Math.sin(a) * 0.17, 0.2 + Math.cos(a) * 0.05 - 0.05]); }
    BA.add(C.sweep(K, [[0.03, 0.02, 0], [0.02, 0.02, 0.17]], 0.014, { seg: 4, steps: 1 }), cloak, {});
    BA.add(C.sweep(K, pts, 0.008, { seg: L(4, 3), steps: L(8, 4) }), M.polished(), { color: C.col(K, 0x7a5434) });
    if (lod < 2) BA.add(C.sweep(K, [pts[0], [0, 0, 0.1], pts[8]], 0.002, { seg: 3, steps: 2 }), M.cord ? M.cord() : M.polished(), { color: C.col(K, 0xe8e0d0) });
    BA.flush({ bone: 'bowArm', label: 'archer bow' });
  }
  // straw thrown up at each hit, the hearth glowing through the rose window and the door, the hall's smoke
  K.emit('dust', { bone: 'props', pos: [BUTT[0] - 0.05, 0.42, BUTT[2] - 0.05], rate: { work: 14, idle: 0 }, curve: { work: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 0] }, life: 0.7, size: [0.03, 0.12], color: 0xd8c890, built: [1, 1], label: 'straw at the butt' });
  K.light({ bone: 'rose', pos: [0, 0, 0.12], color: 0xffa040, size: 0.9, day: 0.45, night: 1.2, flicker: 0.35, when: 'work', built: [1, 1], label: 'hearth through the rose' });
  K.light({ bone: 'props', pos: [ARCH.pos[0], 0.4, ARCH.pos[2]], color: 0xffe0a8, size: 0.5, day: 0, night: 0.8, when: 'work', built: [1, 1], label: 'archer lit' });
  K.emit('smoke', { bone: 'spire', pos: [0, -0.15, -0.35], rate: { work: 1.6, idle: 0.3 }, built: [1, 1], damage: [0, 0.6], life: 3.5, size: [0.06, 0.35], speed: 0.15, rise: 0.15, color: 0x9a948a, label: 'hearth smoke' });

  // ---- damage: split bark bleeding sap (40%), a broken bough, litter and embers (20%)
  if (lod < 2) for (const [s, nm] of [[-1, 'L'], [1, 'R']]) C.sapSplit(K, { bone: 'trunk' + nm + '0', pos: [s * 0.12, 0.5, 0.02], rot: [0, s * PI / 2, 0], length: 0.3, width: 0.04, seed: 90 + (s > 0 ? 1 : 0), lod: lod + 1, bit: 'd60' });
  if (lod < 2) C.brokenBough(K, { bone: 'yard', pos: [-0.55, 0, 0.75], rot: [0, 0.6, 0], length: 0.6, r: 0.04, seed: 93, lod, bit: 'd80' });
  C.litter(K, { bone: 'yard', pos: [0, 0, 0.3], r: 0.75, count: 12, seed: 94, lod, bit: 'd80' });
  if (lod < 2) C.embers(K, { bone: 'trunkL0', pos: [-0.13, 0.46, 0.03], count: L(6, 3, 0), spread: 0.08, seed: 95, bit: 'd80' });
  K.emit('smoke', { bone: 'trunkL0', pos: [-0.13, 0.5, 0.03], rate: { idle: 0.4, work: 0.4 }, life: 3, speed: 0.15, spread: 0.1, rise: 0.05, size: [0.05, 0.3], color: 0x55504a, color2: 0x8a857e, alpha: 0.35, when: 'damaged' });

  const trunks = {}; for (const s of 'LR') for (let i = 0; i < 3; i++) trunks[s + i] = null;
  return { data: { growth, lamps, banners, torn, pennant } };
}

// ---------------------------------------------------------------- the motion
// (n-wing: shot from the archer's bow at the mark, no longer from the door)
const ARROW = { from: [ARCH.pos[0] + Math.sin(ARCH.yaw) * 0.2, 0.33, ARCH.pos[2] + Math.cos(ARCH.yaw) * 0.2], to: [BUTT[0] - 0.08, 0.43, BUTT[2] - 0.03] };
const pmod1 = (x) => x - Math.floor(x);
export function pose(P, clip, phase) {
  const B = P.B, d = P.data, w = TAU * phase, tiny = 0.001;
  const hideGrowth = () => { B[d.growth.cocoon].scale.setScalar(tiny); B[d.growth.roots].scale.setScalar(tiny); };
  if (clip === 'build') {
    const k = C.growthTime(phase), s = (a, b) => Math.max(tiny, smooth((k - a) / (b - a)));
    C.growthPose(P, d.growth, phase);
    B.yard.scale.set(s(0, 0.2), 1, s(0, 0.2));
    // the trunks rise in three lengths and braid
    for (const sd of 'LR') { B['trunk' + sd + '0'].scale.setScalar(s(0.5, 0.58)); B['trunk' + sd + '1'].scale.setScalar(s(0.56, 0.64)); B['trunk' + sd + '2'].scale.setScalar(s(0.62, 0.7)); }
    B.towerL.scale.set(s(0.58, 0.66), s(0.6, 0.72), s(0.58, 0.66)); B.towerR.scale.set(s(0.6, 0.68), s(0.62, 0.74), s(0.6, 0.68));
    B.walls.scale.set(1, s(0.64, 0.76), 1);
    for (const sd of 'LR') for (let i = 0; i < 3; i++) B['roof' + sd + i].scale.setScalar(s(0.74 + i * 0.04, 0.8 + i * 0.04));
    B.capL.scale.setScalar(s(0.8, 0.88)); B.capR.scale.setScalar(s(0.82, 0.9));
    B.spire.scale.set(s(0.86, 0.92), s(0.86, 0.94), s(0.86, 0.92));
    B.bridges.scale.set(1, 1, 1); B.bridges.scale.setScalar(s(0.84, 0.9));
    B.rose.scale.setScalar(s(0.88, 0.93)); B.door.scale.setScalar(s(0.88, 0.94));
    B.props.scale.setScalar(s(0.92, 0.98)); B.ylights.scale.setScalar(s(0.94, 1));
    B.arrow.scale.setScalar(tiny);
    return;
  }
  hideGrowth();
  for (const [i, b] of d.lamps.entries()) B[b].rotation.set(0.07 * Math.sin(w * 2 + i * 2), 0, 0.05 * Math.sin(w * 3 + i));
  for (const c of d.banners) C.clothPose(P, c, phase, clip === 'work' ? 0.7 : 0.5);
  for (const c of d.torn) C.clothPose(P, c, phase, 0.6);
  for (const c of d.pennant || []) C.clothPose(P, c, phase, 0.8);
  // n-wing: while it trains, the archer at the mark draws and looses three times a cycle; each arrow flies to the butt in
  // a twelfth of the cycle and stays in it until it is shot again (idle: the archer gone and the arrows with it)
  const work = clip === 'work';
  B.archer.scale.setScalar(work ? 1.3 : tiny);   // (a little larger than life, to read at the game camera)
  const names = ['arrow', 'arrow1', 'arrow2'], a = ARROW.from, b = ARROW.to, yaw = Math.atan2(b[0] - a[0], b[2] - a[2]);
  for (let i = 0; i < 3; i++) {
    const A = B[names[i]]; if (!work) { A.scale.setScalar(tiny); continue; }
    const k = pmod1(phase - i / 3), t = Math.min(1, k / 0.09), jit = [[0, 0], [0.05, -0.04], [-0.05, 0.03]][i];
    const x = lerp(a[0], b[0] + jit[0], t) - (t >= 1 ? Math.sin(yaw) * 0.18 : 0), z = lerp(a[2], b[2], t) - (t >= 1 ? Math.cos(yaw) * 0.18 : 0), y = lerp(a[1], b[1] + jit[1], t) + Math.sin(PI * t) * 0.1;
    A.position.set(x, y, z); A.rotation.set(-Math.cos(PI * t) * 0.3 * (t < 1 ? 1 : 0.4), yaw, 0, 'YXZ'); A.scale.setScalar(1.6);   // (larger than life: a shot must read at the game camera)
  }
  if (work) {
    // the draw: the bow arm comes up level over the third before each shot, kicks at the loose, the body leans in
    const k = pmod1(phase * 3), draw = k < 0.08 ? 1 - k / 0.08 : smooth((k - 0.35) / 0.6);
    B.bowArm.rotation.set(-0.5 + draw * 0.5 + (k < 0.08 ? -0.15 : 0), 0, 0); B.archer.rotation.set(draw * 0.06, ARCH.yaw, 0);
  }
}
