// Brass Concord parts: things that turn and push. The spoked flywheel on its bearing stands ([FLY]), spur gears with
// true teeth and a bevel pair ([GEAR]), the hydraulic / steam ram ([RAM], the walker demo's, in two sizes) and the
// horizontal mill engine ([ENGINE-H]: cylinder, slide bars, crosshead, connecting rod, crank, flywheel, governor).
// See concord_core.js for the builder conventions.
import { SPEC, V, part, qUp, cbox, rivetRing, move } from './concord_core.js';
const TAU = Math.PI * 2, PI = Math.PI;

// ================================================================ [FLY]
// A spoked flywheel: a rim of T section, elliptical spokes (curved on the big wheel, as cast ones are, so they cool
// without cracking), a hub with its key; on two A-frame bearing stands with brass caps when o.stands (default). The
// wheel turns about z (it stands in the xy plane); with stands its axis is at y = R + 0.04, without them at the origin.
// o: { size: 0.3 | 0.5 | 0.8 (diameter), spokes, width (rim face), stands, shaft (length) }
// moving.wheel (turns about z, shaft included); pose(angle). sockets: axis, shaftA / shaftB (ends), beltTop.
export function flywheel(K, bone, o = {}) {
  const P = part(K, bone, o, 'flywheel'), { THREE, m, lod } = P;
  const D = o.size || 0.5, R = D / 2, ns = o.spokes || (D >= 0.7 ? 8 : 6), w = o.width || D * 0.13, t = D * 0.06;
  const stands = o.stands !== false, h = stands ? R + 0.04 : 0, sl = o.shaft || w + 0.22, sg = P.seg(Math.round(32 + D * 20), 10);
  const wheel = P.pivot('wheel', [0, h, 0]);
  const rim = K.lathe([[R - t, -w * 0.18], [R - t * 0.55, -w * 0.5], [R, -w * 0.5], [R, w * 0.5], [R - t * 0.55, w * 0.5], [R - t, w * 0.18], [R - t * 1.25, w * 0.1], [R - t * 1.25, -w * 0.1], [R - t, -w * 0.18]], sg);
  P.add(rim, m.dark, { at: wheel, rot: [PI / 2, 0, 0] });
  if (lod < 2) P.add(K.cyl(R + 0.0015, R + 0.0015, w * 0.92, sg, true), m.steel, { at: wheel, rot: [PI / 2, 0, 0] });
  const hr = Math.max(0.035, D * 0.11);
  P.add(K.cyl(hr, hr, w * 1.3, P.seg(16, 6)), m.dark, { at: wheel, rot: [PI / 2, 0, 0] });
  if (lod === 0) { P.add(new THREE.TorusGeometry(hr, 0.006, 4, 16), m.dark, { at: wheel, pos: [0, 0, w * 0.65] }); P.add(cbox(K, 0.012, 0.012, w * 0.5, 0), m.steel, { at: wheel, pos: [0, hr * 0.5, w * 0.7] }); }
  for (let i = 0; i < ns; i++) {
    const a = i / ns * TAU, r0 = hr * 0.9, r1 = R - t * 1.1;
    if (lod === 2) { if (i % 2 === 0 && i < ns / 2 * 2 && i < ns / 2) P.add(new THREE.BoxGeometry(R * 2 - t * 2, D * 0.05, w * 0.3), m.dark, { at: wheel, rot: [0, 0, a] }); continue; }
    const curve = D >= 0.7 ? 0.08 : 0, pts = [], n = lod === 0 ? 4 : 2;
    for (let k = 0; k <= n; k++) { const u = k / n, rr = r0 + (r1 - r0) * u, ang = a + curve * Math.sin(u * PI); pts.push({ p: [Math.cos(ang) * rr, Math.sin(ang) * rr, 0], rx: w * 0.22 * (1 - 0.3 * u), ry: D * 0.035 * (1 - 0.35 * u), n: 2 }); }
    P.add(K.loft(pts, { up: [0, 0, 1], seg: lod === 0 ? 8 : 4, caps: false }), m.dark, { at: wheel });
  }
  P.rod([0, 0, -sl / 2], [0, 0, sl / 2], Math.max(0.018, D * 0.045), m.steel, { at: wheel, seg: P.seg(12, 6) });
  if (stands) {
    for (const s of [-1, 1]) {
      const z = s * (w / 2 + 0.07), bw = R * 0.9;
      P.add(K.extrude([[-bw / 2, 0], [bw / 2, 0], [0.05, h - 0.03], [-0.05, h - 0.03]], 0.045, lod === 0 ? 0.006 : 0), m.dark, { pos: [0, 0, z] });
      P.add(new THREE.BoxGeometry(bw + 0.06, 0.02, 0.09), m.dark, { pos: [0, 0.01, z] });
      P.add(cbox(K, 0.12, 0.05, 0.06, lod < 2 ? 0.008 : 0), m.dark, { pos: [0, h - 0.02, z] });
      P.add(cbox(K, 0.08, 0.035, 0.065, lod < 2 ? 0.01 : 0), m.brass, { pos: [0, h + 0.02, z] });
      if (lod === 0) for (const x of [-0.05, 0.05]) { P.add(K.cyl(0.008, 0.008, 0.06, 6), m.steel, { pos: [x, h + 0.01, z] }); P.add(K.cyl(0.012, 0.012, 0.01, 6), m.steel, { pos: [x, h + 0.035, z] }); }
    }
  }
  P.sock('axis', [0, h, 0], [0, 0, 1]); P.sock('shaftA', [0, h, -sl / 2], [0, 0, -1]); P.sock('shaftB', [0, h, sl / 2], [0, 0, 1]); P.sock('beltTop', [0, h + R, 0]);
  return P.done({ pose: (B, a) => move.turn(B, wheel.bone, 'z', a) });
}

// ================================================================ [GEAR]
// The pitch radius of a gear of `teeth` teeth: every gear of one module meshes with every other. Two gears mesh at a
// centre distance of pitchR(T1) + pitchR(T2), the second turned half a tooth (PI / T2) and run at -T1 / T2 the speed.
export const GEAR_MODULE = 0.008;
export const pitchR = (teeth, mod = GEAR_MODULE) => mod * teeth / 2;
// the toothed outline of a spur gear: a trapezoid tooth with a flat land, a fair stand-in for the involute at this size
function toothShape(THREE, Ro, Rr, T, pts = 4) {
  const s = new THREE.Shape(), st = TAU / T;
  const prof = pts >= 4 ? [[0.0, Rr], [0.14, Rr], [0.3, Ro], [0.48, Ro], [0.64, Rr]] : [[0, Rr], [0.25, Ro], [0.5, Rr]];
  let first = true;
  for (let i = 0; i < T; i++) for (const [k, r] of prof) { const a = (i + k) * st, x = Math.cos(a) * r, y = Math.sin(a) * r; first ? s.moveTo(x, y) : s.lineTo(x, y); first = false; }
  s.closePath();
  return s;
}
// A spur gear: o: { size: 's' | 'm' | 'l' (12, 24, 48 teeth) or teeth, module, thick, web: 'arms' | 'solid', bore, mat }.
// Axis z through the origin. moving.gear (everything that turns); pose(angle). info.pitch: the pitch radius.
export function gear(K, bone, o = {}) {
  const P = part(K, bone, o, 'gear'), { THREE, m, lod } = P;
  const T = o.teeth || { s: 12, m: 24, l: 48 }[o.size || 'm'], mod = o.module || GEAR_MODULE, R = pitchR(T, mod);
  const Ro = R + mod, Rr = R - 1.25 * mod, th = o.thick || Math.max(0.02, mod * 4), mat = o.mat || m.brass;
  const g = P.pivot('gear', [0, 0, 0]);
  const arms = (o.web || (T >= 24 ? 'arms' : 'solid')) === 'arms', rimIn = Rr - Math.max(mod * 2, R * 0.12), hub = Math.max(mod * 3, R * 0.22);
  if (lod === 2) { P.add(K.cyl(R, R, th, Math.max(8, Math.min(16, T / 3 | 0))), mat, { at: g, rot: [PI / 2, 0, 0] }); return P.done({ pose: (B, a) => move.turn(B, g.bone, 'z', a), pitch: R }); }
  const sh = toothShape(THREE, Ro, Rr, T, lod === 0 ? 4 : 2);
  if (arms) { const hole = new THREE.Path(); hole.absarc(0, 0, rimIn, 0, TAU, true); sh.holes.push(hole); }
  else if (o.bore !== 0) { const hole = new THREE.Path(); hole.absarc(0, 0, o.bore || hub * 0.4, 0, TAU, true); sh.holes.push(hole); }
  const eg = new THREE.ExtrudeGeometry(sh, { depth: th, bevelEnabled: lod === 0, bevelThickness: th * 0.08, bevelSize: mod * 0.12, bevelSegments: 1, curveSegments: P.seg(24, 8) });
  eg.translate(0, 0, -th / 2);
  P.add(eg, mat, { at: g });
  if (arms) {
    const na = T >= 40 ? 6 : 4;
    for (let i = 0; i < na; i++) { const a = i / na * TAU + PI / na; P.add(new THREE.BoxGeometry(rimIn - hub + 0.01, Math.max(0.01, R * 0.1), th * 0.45), mat, { at: g, rot: [0, 0, a], pos: [Math.cos(a) * (hub + rimIn) / 2, Math.sin(a) * (hub + rimIn) / 2, 0] }); }
    P.add(K.cyl(hub, hub, th * 1.25, P.seg(16, 6)), mat, { at: g, rot: [PI / 2, 0, 0] });
    if (lod === 0) P.add(K.cyl(hub * 0.45, hub * 0.45, th * 1.3, 10), m.steel, { at: g, rot: [PI / 2, 0, 0] });
  }
  P.sock('axis', [0, 0, 0], [0, 0, 1]);
  return P.done({ pose: (B, a) => move.turn(B, g.bone, 'z', a), pitch: R });
}
// A bevel pair: two toothed cones meeting at right angles (a rotor gearbox, a governor drive, a turret's traverse).
// The cones' apex is the origin; gear A's shaft runs along -z, gear B's along -x. o: { teethA, teethB, module, face }.
// moving.gearA (turns about z), moving.gearB (about x); pose(angle of A) turns B at the ratio.
export function bevelPair(K, bone, o = {}) {
  const P = part(K, bone, o, 'bevelPair'), { THREE, m, lod } = P;
  const TA = o.teethA || 16, TB = o.teethB || TA, mod = o.module || GEAR_MODULE * 1.2, RA = pitchR(TA, mod), RB = pitchR(TB, mod);
  const f = o.face || Math.min(RA, RB) * 0.45, mat = o.mat || m.brass;
  // a toothed disc from z = -f/2 to f/2 (+z toward the apex), narrowed toward the apex so its pitch line lies on the cone
  const cone = (T, R, dist) => {
    let g;
    if (lod === 2) g = K.cyl(R * (dist - f / 2) / dist, R * (dist + f / 2) / dist, f, 10).rotateX(PI / 2);
    else {
      const sh = toothShape(THREE, R + mod, R - 1.25 * mod, T, lod === 0 ? 4 : 2), hole = new THREE.Path(); hole.absarc(0, 0, R * 0.3, 0, TAU, true); sh.holes.push(hole);
      g = new THREE.ExtrudeGeometry(sh, { depth: f, bevelEnabled: false, curveSegments: 6 }); g.translate(0, 0, -f / 2);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const z = p.getZ(i), s = (dist - z) / dist; p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, z); }
      g.computeVertexNormals();
    }
    return g;
  };
  const gA = P.pivot('gearA', [0, 0, -RB]);
  P.add(cone(TA, RA, RB), mat, { at: gA });
  P.add(K.cyl(RA * 0.3, RA * 0.3, RB, P.seg(12, 6)), m.steel, { at: gA, rot: [PI / 2, 0, 0], pos: [0, 0, -RB / 2] });
  // gear B's bone is turned so that its own z is the part's x: it turns about its z like gear A; its teeth are set
  // half a tooth round so they fall between A's
  const gB = P.pivot('gearB', [-RA, 0, 0], null, [0, PI / 2, 0]);
  P.add(cone(TB, RB, RA), mat, { at: gB, rot: [0, 0, PI / TB] });
  P.add(K.cyl(RB * 0.3, RB * 0.3, RA, P.seg(12, 6)), m.steel, { at: gB, rot: [PI / 2, 0, 0], pos: [0, 0, -RA / 2] });
  P.sock('shaftA', [0, 0, -RB * 2], [0, 0, -1]); P.sock('shaftB', [-RA * 2, 0, 0], [-1, 0, 0]);
  const pose = (B, a) => { move.turn(B, gA.bone, 'z', a); move.turn(B, gB.bone, 'z', -a * TA / TB); };
  return P.done({ pose, ratio: TA / TB });
}

// ================================================================ [RAM]
// A hydraulic or steam ram (the walker demo's): a brass cylinder with a dark end cap, a bolted gland and a hose union,
// a bright steel rod, a clevis with cheeks and a pin at each end. The cylinder is built along +y from its anchor and
// the rod along -y from its own; pose(a, b) sets both from the two anchor points (in the parent's frame), the rod
// sliding in the cylinder. o: { size: 's' | 'l', closed (anchor-to-anchor length when shut), stroke, radius, from,
// to (the two anchors at rest, in the part's frame) }.
// moving.cyl (at anchor a), moving.rod (at anchor b). info: minLen, maxLen.
export function ram(K, bone, o = {}) {
  const size = o.size || 's', P = part(K, bone, o, 'ram_' + size), { m, lod, THREE } = P;
  const r = o.radius || (size === 'l' ? 0.042 : 0.026), lc = o.closed || (size === 'l' ? 0.5 : 0.3), c0 = r * 1.3;
  const stroke = Math.min(o.stroke || lc * 0.55, lc - c0 - 0.04), lr = stroke + 0.07, sg = P.seg(14, 6);
  // at rest the cylinder stands at o.from and the rod's eye at o.to (default: straight up, half open)
  const A = o.from || [0, 0, 0], Bp = o.to || V.add(A, [0, lc + stroke / 2, 0]), qa = qUp(THREE, V.sub(Bp, A));
  const cyl = P.pivot('cyl', A, null, qa), rodG = P.pivot('rod', Bp, null, qa);
  P.add(K.lathe(lod === 0 ? [[0, c0 * 0.6], [r * 1.05, c0 * 0.6], [r * 1.18, c0], [r * 1.18, c0 + 0.016], [r, c0 + 0.02], [r, lc - 0.02], [r * 1.22, lc - 0.016], [r * 1.22, lc], [r * 0.6, lc + 0.008], [0, lc + 0.008]]
    : [[r * 1.1, c0 * 0.6], [r * 1.18, c0 + 0.016], [r, c0 + 0.02], [r, lc - 0.02], [r * 1.22, lc], [r * 0.6, lc + 0.008]], lod === 0 ? sg : Math.min(sg, 6)), m.brass, { at: cyl });
  if (lod === 0) P.add(K.cyl(r * 1.2, r * 1.2, 0.016, sg), m.dark, { at: cyl, pos: [0, c0 + 0.008, 0] });
  if (lod === 0) P.add(K.cyl(r * 1.24, r * 1.24, 0.012, sg, true), m.dark, { at: cyl, pos: [0, lc - 0.008, 0] });
  if (lod === 0) {
    P.rivets(rivetRing([0, lc + 0.001, 0], r * 0.95, 'y', { count: 6 }).map((p) => { p.n = [0, 1, 0]; return p; }), { r: SPEC.rivet.veh, mat: m.steel, at: cyl });
    P.add(K.cyl(r * 0.32, r * 0.32, r * 0.7, 8), m.brass, { at: cyl, pos: [r * 1.15, c0 + 0.04, 0], rot: [0, 0, PI / 2] });
    P.add(K.cyl(r * 0.42, r * 0.42, r * 0.25, 6), m.brass, { at: cyl, pos: [r * 1.5, c0 + 0.04, 0], rot: [0, 0, PI / 2] });
  }
  clevis(P, cyl, r, 0);
  P.add(K.cyl(r * 0.45, r * 0.45, lr, P.seg(12, 5), lod > 0), m.steel, { at: rodG, pos: [0, -lr / 2 - r * 0.6, 0] });
  if (lod < 2) P.add(K.cyl(r * 0.62, r * 0.62, r * 1.0, P.seg(10, 5)), m.dark, { at: rodG, pos: [0, -r * 0.4, 0] });
  clevis(P, rodG, r * 0.85, 0);
  // pose(B, a, b): both ends from the two anchor points, in the frame the part was placed in (its bone's, before
  // o.pos / o.rot): the cylinder at a, the rod at b, both aimed from a to b, the rod sliding in the cylinder
  const pose = (B, a, b) => {
    const q = qUp(THREE, V.sub(b, a));
    B[cyl.bone].position.set(...a); B[cyl.bone].quaternion.copy(q); B[rodG.bone].position.set(...b); B[rodG.bone].quaternion.copy(q);
  };
  const out = P.done({ pose });
  Object.assign(out.info, { minLen: lc + 0.01, maxLen: lc + stroke, closed: lc, stroke });
  return out;
}
// a clevis at y in a group: two cheeks either side of the eye and a pin through them (pin along x)
function clevis(P, at, r, y) {
  const { K, m, lod } = P, w = r * 1.0;
  if (lod === 2) { P.add(K.cyl(r * 0.5, r * 0.5, w * 2.4, 4), m.dark, { at, pos: [0, y, 0], rot: [0, 0, PI / 2] }); return; }
  for (const s of [-1, 1]) P.add(cbox(K, r * 0.36, r * 1.9, r * 1.7, lod === 0 ? r * 0.12 : 0), m.dark, { at, pos: [s * w * 0.9, y + r * 0.25, 0] });
  P.add(K.cyl(r * 0.33, r * 0.33, w * 2.6, lod === 0 ? 8 : 4, lod > 0), m.steel, { at, pos: [0, y, 0], rot: [0, 0, PI / 2] });
  if (lod === 0) for (const s of [-1, 1]) P.add(K.cyl(r * 0.5, r * 0.5, r * 0.2, 8), m.steel, { at, pos: [s * w * 1.3, y, 0], rot: [0, 0, PI / 2] });
}

// ================================================================ [ENGINE-H]
// The horizontal mill engine: a single cylinder lagged in timber under brass bands with its valve chest and steam
// inlet, a cast bed on a stone foundation carrying the slide bars, the crosshead and piston rod sliding between them,
// the connecting rod to a disc crank on the end of the shaft, the shaft in its main bearing and an outboard pedestal
// with the flywheel between them, and the flyball governor belted from a pulley on the shaft (it throttles the steam:
// a rod runs from it to the valve chest).
// Layout: the crankshaft runs along z at x = 0, y = h (flywheel radius + 0.05); the cylinder lies toward -x in the
// plane z = 0.03; the flywheel at z = -0.2. o: { bore (cylinder radius 0.085), stroke (0.16), rod (0.34),
// fly (flywheel diameter 0.5) }. moving: flywheel, crank, conrod, crosshead, governor, ballL, ballR.
// pose(phase, speed01): phase 0..1 one turn of the crank (turning at constant speed: phase = t * rpm / 60), speed01
// opens the governor's balls. sockets: steamIn (valve chest), exhaust (under the cylinder), beltTop (flywheel's top).
export function engineH(K, bone, o = {}) {
  const P = part(K, bone, o, 'engineH'), { THREE, m, lod } = P;
  const cr = o.bore || 0.085, st = o.stroke || 0.16, rc = st / 2, L = o.rod || 0.34, FD = o.fly || 0.5, FR = FD / 2;
  const h = FR + 0.05, zl = 0.03, zf = -0.2, zm = -0.05, zo = -0.32;
  const xcMid = -L, xBar0 = xcMid - rc - 0.05, xBar1 = xcMid + rc + 0.05, xg = xBar0 - 0.03, cl = st + 0.09, xc0 = xg - cl;
  const sg = P.seg(24, 8);
  P.add(cbox(K, -xc0 + 0.18, 0.06, 0.24, lod < 2 ? 0.01 : 0), m.stone, { pos: [(xc0 + 0.1) / 2, 0.03, zl - 0.02] });
  P.add(cbox(K, 0.22, 0.06, 0.16, lod < 2 ? 0.01 : 0), m.stone, { pos: [0, 0.03, zo] });
  // the bed: a cast girder from the cylinder to the main bearing, its top carrying the bars
  const bedSh = [[xc0 + 0.02, 0.06], [0.08, 0.06], [0.08, h - 0.05], [0.03, h - 0.03], [xBar1 + 0.02, h - 0.06], [xBar0 - 0.02, h - 0.06], [xc0 + 0.02, h - cr - 0.02]];
  P.add(K.extrude(bedSh, 0.1, lod === 0 ? 0.006 : 0), m.dark, { pos: [0, 0, zl] });
  if (lod === 0) for (const x of [xc0 + 0.06, xBar0, xBar1, 0.04]) for (const s of [-1, 1]) P.add(K.cyl(0.008, 0.008, 0.012, 6), m.steel, { pos: [x, 0.066, zl + s * 0.065] });
  for (const dy of [-0.04, 0.04]) P.add(cbox(K, xBar1 - xBar0, 0.016, 0.06, lod === 0 ? 0.003 : 0), m.steel, { pos: [(xBar0 + xBar1) / 2, h + dy, zl] });
  if (lod < 2) for (const x of [xBar0, xBar1]) P.add(cbox(K, 0.03, 0.1, 0.07, 0), m.dark, { pos: [x, h, zl] });
  // the cylinder: timber lagging, brass bands, cast covers with their bolts, the stuffing box where the rod enters
  P.add(K.cyl(cr, cr, cl - 0.05, sg), m.wood, { pos: [xc0 + cl / 2, h, zl], rot: [0, 0, PI / 2], uv: false });
  if (lod < 2) for (const k of [0.3, 0.7]) P.add(K.cyl(cr + 0.004, cr + 0.004, 0.014, sg, true), m.brass, { pos: [xc0 + cl * k, h, zl], rot: [0, 0, PI / 2] });
  for (const [x, s] of [[xc0 + 0.012, -1], [xg - 0.012, 1]]) {
    P.add(K.cyl(cr + 0.016, cr + 0.016, 0.026, sg), m.dark, { pos: [x, h, zl], rot: [0, 0, PI / 2] });
    if (lod === 0) P.rivets(rivetRing([x + s * 0.014, h, zl], cr + 0.004, 'x', { count: 10 }).map((p) => { p.n = [s, 0, 0]; return p; }), { r: 0.007, mat: m.steel });
  }
  P.add(K.cyl(cr * 0.38, cr * 0.42, 0.04, P.seg(12, 6)), m.brass, { pos: [xg + 0.02, h, zl], rot: [0, 0, PI / 2] });
  P.add(cbox(K, cl * 0.62, 0.07, 0.1, lod < 2 ? 0.008 : 0), m.dark, { pos: [xc0 + cl / 2, h + cr + 0.03, zl] });
  P.add(cbox(K, cl * 0.68, 0.014, 0.115, 0), m.dark, { pos: [xc0 + cl / 2, h + cr + 0.07, zl] });
  P.rod([xc0 + cl * 0.4, h + cr + 0.077, zl], [xc0 + cl * 0.4, h + cr + 0.14, zl], 0.02, m.copper, { seg: P.seg(10, 5) });
  P.add(K.cyl(0.032, 0.032, 0.012, P.seg(12, 6)), m.brass, { pos: [xc0 + cl * 0.4, h + cr + 0.1, zl] });
  P.sock('steamIn', [xc0 + cl * 0.4, h + cr + 0.14, zl]);
  P.rod([xc0 + cl * 0.5, h - cr, zl], [xc0 + cl * 0.5, 0.07, zl], 0.022, m.dark, { seg: P.seg(10, 5) });
  P.sock('exhaust', [xc0 + cl * 0.5, 0.07, zl], [0, -1, 0]);
  // main bearing (on the bed) and the outboard pedestal, both with brass caps
  for (const z of [zm, zo]) {
    if (z === zo) P.add(K.extrude([[-0.08, 0.06], [0.08, 0.06], [0.04, h - 0.03], [-0.04, h - 0.03]], 0.05, lod === 0 ? 0.005 : 0), m.dark, { pos: [0, 0, z] });
    else P.add(cbox(K, 0.12, h - 0.09, 0.06, 0), m.dark, { pos: [0.02, (h - 0.03 + 0.06) / 2, z] });
    P.add(cbox(K, 0.12, 0.05, 0.065, lod < 2 ? 0.008 : 0), m.dark, { pos: [0, h - 0.02, z] });
    P.add(cbox(K, 0.075, 0.032, 0.07, lod < 2 ? 0.008 : 0), m.brass, { pos: [0, h + 0.02, z] });
  }
  // the flywheel (its own part, no stands: the bearings above carry it)
  const flyG = P.pivot('flywheel', [0, h, zf]);
  P.sub(flywheel, { bone: flyG.bone, pos: [0, 0, 0] }, { size: FD, stands: false, shaft: 0.05 }, 'fly');
  // crank: the shaft through both bearings, a disc crank with its pin, and the governor's driving pulley
  const crank = P.pivot('crank', [0, h, 0]);
  P.rod([0, 0, zo - 0.04], [0, 0, zl - 0.01], 0.022, m.steel, { at: crank, seg: P.seg(12, 6) });
  P.add(K.cyl(rc + 0.035, rc + 0.035, 0.026, P.seg(20, 8)), m.dark, { at: crank, rot: [PI / 2, 0, 0], pos: [0, 0, zl - 0.03] });
  if (lod < 2) P.add(cbox(K, 0.06, 0.05, 0.028, 0), m.dark, { at: crank, pos: [-rc - 0.01, 0, zl - 0.03] });
  P.add(K.cyl(0.016, 0.016, 0.06, P.seg(10, 5)), m.steel, { at: crank, rot: [PI / 2, 0, 0], pos: [rc, 0, zl - 0.005] });
  P.add(K.cyl(0.05, 0.05, 0.03, P.seg(16, 6)), m.dark, { at: crank, rot: [PI / 2, 0, 0], pos: [0, 0, -0.11] });
  // connecting rod: a tapered bar with a strap end at the crank pin; crosshead with its gudgeon pin and piston rod
  const conrod = P.pivot('conrod', [rc - L, h, zl]);
  P.add(K.loft([{ p: [0.02, 0, 0], rx: 0.012, ry: 0.016, n: 4 }, { p: [L - 0.03, 0, 0], rx: 0.012, ry: 0.024, n: 4 }], { seg: P.seg(10, 4) }), m.steel, { at: conrod });
  P.add(cbox(K, 0.05, 0.055, 0.03, lod < 2 ? 0.006 : 0), m.steel, { at: conrod, pos: [L, 0, 0] });
  if (lod === 0) P.add(cbox(K, 0.02, 0.06, 0.034, 0), m.brass, { at: conrod, pos: [L - 0.03, 0, 0] });
  const xh = P.pivot('crosshead', [rc - L, h, zl]);
  P.add(cbox(K, 0.06, 0.062, 0.05, lod < 2 ? 0.006 : 0), m.brass, { at: xh });
  if (lod < 2) P.add(K.cyl(0.012, 0.012, 0.07, 6), m.steel, { at: xh, rot: [PI / 2, 0, 0] });
  P.rod([-0.02, 0, 0], [-(rc + 0.16), 0, 0], 0.011, m.steel, { at: xh, seg: P.seg(8, 4) });
  // governor: a pedestal with its input pulley (belted to the shaft's), the spindle, arms and balls
  const gx = -0.3, gz = -0.11;
  P.add(cbox(K, 0.07, h + 0.04 - 0.06, 0.07, lod < 2 ? 0.008 : 0), m.dark, { pos: [gx, (h + 0.04 + 0.06) / 2, gz] });
  P.add(K.cyl(0.04, 0.04, 0.025, P.seg(14, 6)), m.dark, { pos: [gx, h, gz + 0.045], rot: [PI / 2, 0, 0] });
  if (lod < 2) for (const s of [-1, 1]) P.add(new THREE.BoxGeometry(-gx, 0.004, 0.02), m.leather, { pos: [gx / 2, h + s * 0.045, gz + 0.045], rot: [0, 0, s * Math.atan2(0.01, -gx)] });
  if (lod === 0) P.rod([gx, h + 0.14, gz], [xc0 + cl * 0.6, h + cr + 0.075, zl], 0.004, m.steel, { seg: 4 });
  const gov = P.pivot('governor', [gx, h + 0.04, gz]);
  P.rod([0, 0, 0], [0, 0.26, 0], 0.007, m.steel, { at: gov, seg: 5 });
  P.add(K.ball(0.012, 6, 4), m.brass, { at: gov, pos: [0, 0.265, 0] });
  P.add(K.cyl(0.016, 0.016, 0.03, 8), m.brass, { at: gov, pos: [0, 0.1, 0] });
  const balls = [];
  for (const s of [-1, 1]) {
    const arm = P.pivot(s > 0 ? 'ballR' : 'ballL', [0, 0.24, 0], gov);
    P.add(new THREE.BoxGeometry(0.007, 0.13, 0.007).translate(0, -0.065, 0), m.brass, { at: arm });
    P.add(K.ball(0.026, P.seg(12, 6), P.seg(8, 4)), m.brass, { at: arm, pos: [0, -0.13, 0] });
    balls.push([arm, s]);
  }
  P.sock('beltTop', [0, h + FR, zf]);
  // the rest is phase 0 (crank pin forward, crosshead at the end of its travel, balls hanging)
  function pose(B, phase, speed = 0.6) {
    const th = phase * TAU, px = rc * Math.cos(th), py = rc * Math.sin(th), xc = px - Math.sqrt(L * L - py * py);
    move.turn(B, crank.bone, 'z', th); move.turn(B, flyG.bone, 'z', th);
    move.slide(B, xh.bone, 'x', xc - (rc - L));
    move.slide(B, conrod.bone, 'x', xc - (rc - L)); move.turn(B, conrod.bone, 'z', Math.atan2(py, px - xc));
    move.turn(B, gov.bone, 'y', phase * TAU * 2.5);
    for (const [arm, s] of balls) move.turn(B, arm.bone, 'z', s * (0.35 + 0.5 * K.clamp(speed)));
  }
  return P.done({ pose });
}
