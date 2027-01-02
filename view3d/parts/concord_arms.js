// Brass Concord parts: arms. The autocannon ([BARREL-A]), the cannon in three lengths with its recoil system and
// muzzle brake ([BARREL-C]), the Gatling with its crank and Broadwell drum ([GATLING]), a ring mount with yoke and
// shield for any of them, the infantry rifle and the Marksman's ([RIFLE]), the Hale rocket tube and the Congreve
// rocket rack, the flame lance and its tank pack, the officer's revolver, the Engineer's wrench and pick.
// Guns: the origin is the trunnion axis (elevation turns about x), the barrel points +z. Hand weapons: the origin is
// the right hand's grip, the muzzle +z, top +y. See concord_core.js for the builder conventions.
import { SPEC, V, part, qUp, cbox, rivetRing, rivetLine, move } from './concord_core.js';
const TAU = Math.PI * 2, PI = Math.PI;
const Z = [PI / 2, 0, 0];     // turns a y-axis cylinder onto z

// ================================================================ [BARREL-A]
// The autocannon of the Walker (and the Landship's anti-air, the Colossus's sponsons): a copper receiver with its lid,
// side plate and ejection port, a breech block with cocking handle, a drum magazine above and behind on a feed chute,
// a ring sight; the barrel in a perforated cooling jacket with a two-baffle muzzle brake. o: { scale (1: the
// Walker's, barrel tip 0.55 ahead of the trunnion), drum: 'top' | 'none', side: 1 | -1 (the receiver's offset to +x or
// -x of the trunnion) }. moving.barrel (recoil: slides -z), moving.drum (indexes about x). pose(recoil01, drumTurn).
// sockets: muzzle, ejection (where spent cases fly out), trunnion.
export function autocannon(K, bone, o = {}) {
  const P = part(K, bone, o, 'autocannon'), { THREE, m, lod } = P, s = o.scale || 1, sd = o.side || 0, X = (x) => sd * x;
  const rx = X(0.12) * s;
  P.add(K.cyl(0.05 * s, 0.05 * s, 0.14 * s, P.seg(14, 6)), m.dark, { rot: [0, 0, PI / 2], pos: [X(0.0), 0, 0] });
  P.add(cbox(K, 0.13 * s, 0.15 * s, 0.34 * s, lod < 2 ? 0.02 * s : 0), m.copper, { pos: [rx, 0, 0] });
  if (lod < 2) {
    P.add(new THREE.BoxGeometry(0.145 * s, 0.024 * s, 0.28 * s), m.dark, { pos: [rx, 0.083 * s, 0.02 * s] });
    P.add(new THREE.BoxGeometry(0.11 * s, 0.12 * s, 0.05 * s), m.dark, { pos: [rx, -0.005 * s, -0.18 * s] });
    P.add(new THREE.BoxGeometry(0.12 * s, 0.05 * s, 0.12 * s), m.dark, { pos: [rx, -0.09 * s, -0.08 * s] });
  }
  const es = sd || 1;
  if (lod === 0) {
    P.add(new THREE.BoxGeometry(0.012 * s, 0.09 * s, 0.22 * s), m.dark, { pos: [rx + es * 0.07 * s, -0.01 * s, 0] });
    P.add(new THREE.BoxGeometry(0.014 * s, 0.04 * s, 0.06 * s), m.steel, { pos: [rx + es * 0.077 * s, 0.03 * s, 0.04 * s] });
    const rv = []; for (const z of [-0.09, 0.09]) for (const y of [-0.045, 0.025]) { const p = [rx + es * 0.078 * s, y * s, z * s]; p.n = [es, 0, 0]; rv.push(p); }
    P.rivets(rv, { r: 0.008 * s });
    P.rod([rx + es * 0.065 * s, 0, -0.17 * s], [rx + es * 0.115 * s, 0, -0.17 * s], 0.007 * s, m.steel, { seg: 6 });
    P.add(K.ball(0.014 * s, 8, 6), m.dark, { pos: [rx + es * 0.12 * s, 0, -0.17 * s] });
    P.add(new THREE.BoxGeometry(0.006 * s, 0.04 * s, 0.012 * s), m.dark, { pos: [rx + X(0.03) * s, 0.115 * s, 0.13 * s] });
    P.add(new THREE.TorusGeometry(0.022 * s, 0.004 * s, 4, 12), m.steel, { pos: [rx + X(0.03) * s, 0.15 * s, 0.13 * s] });
  }
  P.sock('ejection', [rx + es * 0.08 * s, 0.03 * s, 0.04 * s], [es, 0.5, 0]);
  // the drum, its end plates and the chute into the receiver
  const drum = P.pivot('drum', [rx, 0.1 * s, -0.17 * s]);
  if (o.drum !== 'none') {
    P.add(K.cyl(0.095 * s, 0.095 * s, 0.11 * s, P.seg(22, 8)), m.brass, { at: drum, rot: [0, 0, PI / 2] });
    if (lod === 0) for (const k of [-1, 1]) P.add(K.cyl(0.082 * s, 0.082 * s, 0.012 * s, P.seg(16, 6)), m.dark, { at: drum, rot: [0, 0, PI / 2], pos: [k * 0.058 * s, 0, 0] });
    if (lod === 0) { P.add(K.cyl(0.022 * s, 0.022 * s, 0.02 * s, 10), m.steel, { at: drum, rot: [0, 0, PI / 2], pos: [es * 0.07 * s, 0, 0] }); P.rivets(rivetRing([es * 0.066 * s, 0, 0], 0.065 * s, 'x', { count: 10 }).map((p) => { p.n = [es, 0, 0]; return p; }), { r: 0.007 * s, at: drum }); }
    if (lod < 2) P.add(K.tube([[rx, 0.07 * s, -0.08 * s], [rx, 0.07 * s, -0.04 * s], [rx, 0.09 * s, 0]], 0.026 * s, { radial: lod === 0 ? 6 : 4, seg: lod === 0 ? 6 : 3 }), m.dark);
  }
  // the barrel: jacket with cooling holes, the bore, the two baffles of the brake, a brass collar at the breech
  const barrel = P.pivot('barrel', [rx, 0, 0.17 * s]);
  P.add(K.cyl(0.05 * s, 0.05 * s, 0.3 * s, P.seg(18, 6)), m.iron, { at: barrel, pos: [0, 0, 0.15 * s], rot: Z });
  if (lod < 2) for (const z of (lod === 0 ? [0.012, 0.288] : [0.288])) P.add(K.cyl(0.058 * s, 0.058 * s, 0.024 * s, P.seg(16, 6)), m.dark, { at: barrel, pos: [0, 0, z * s], rot: Z });
  if (lod === 0) for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) { const a = (j + (i % 2) * 0.5) / 6 * TAU; P.add(new THREE.CircleGeometry(0.012 * s, 6), m.soot, { at: barrel, pos: [Math.cos(a) * 0.0505 * s, Math.sin(a) * 0.0505 * s, (0.06 + i * 0.045) * s], q: qUp(THREE, [Math.cos(a), Math.sin(a), 0], [0, 0, 1]) }); }
  P.add(K.cyl(0.026 * s, 0.028 * s, 0.2 * s, P.seg(12, 5)), m.iron, { at: barrel, pos: [0, 0, 0.39 * s], rot: Z });
  for (const z of (lod === 0 ? [0.47, 0.515] : [0.49])) P.add(K.cyl(0.044 * s, 0.044 * s, (lod === 0 ? 0.025 : 0.07) * s, P.seg(12, 5)), m.dark, { at: barrel, pos: [0, 0, z * s], rot: Z });
  if (lod === 0) P.add(K.cyl(0.03 * s, 0.03 * s, 0.07 * s, P.seg(10, 5)), m.dark, { at: barrel, pos: [0, 0, 0.495 * s], rot: Z });
  if (lod === 0) P.add(new THREE.TorusGeometry(0.052 * s, 0.01 * s, 4, 12), m.brass, { at: barrel, pos: [0, 0, 0.005 * s] });
  P.sock('muzzle', [rx, 0, (0.17 + 0.53) * s], [0, 0, 1], { at: 'barrel' }); P.sock('trunnion', [0, 0, 0], [1, 0, 0]);
  return P.done({ pose: (B, k = 0, d = 0) => { move.slide(B, barrel.bone, 'z', -0.075 * K.clamp(k) * s); move.turn(B, drum.bone, 'x', d); } });
}

// ================================================================ [BARREL-C]
// A cannon: a tapered tube with reinforcing hoops over the chamber, a breech ring with an interrupted-screw block and
// its lever, trunnions on a cradle, and the recoil system: o.recoil 'sleeve' (the barrel slides back inside a sleeve on
// the cradle, the Ironclad's quick-firer) or 'twin' (two buffer cylinders over the barrel, rods to the breech ring);
// o.brake 'slotted' (a slotted brake) | 'swell' (a muzzle swell) | 'none'. o: { length: 'short' (0.45) | 'mid' (0.7) |
// 'long' (1.0) | number (tube length ahead of the trunnion), bore (0.03), recoil, brake, travel (recoil length) }.
// moving.barrel (the tube and breech: slides -z); pose(recoil01). sockets: muzzle, breech, trunnion.
export function cannon(K, bone, o = {}) {
  const P = part(K, bone, o, 'cannon'), { THREE, m, lod } = P;
  const Lf = typeof o.length === 'number' ? o.length : { short: 0.45, mid: 0.7, long: 1.0 }[o.length || 'mid'];
  const b = o.bore || 0.03, r0 = b * 2.3, r1 = b * 1.45, Lb = Lf * 0.38, travel = o.travel || Math.min(0.2, Lf * 0.25), sg = P.seg(18, 6);
  const recoil = o.recoil || 'sleeve', brake = o.brake || 'slotted';
  // the cradle (fixed to the trunnions): trunnion pins, cheeks, and the sleeve or the buffer cylinders
  P.add(K.cyl(b * 0.9, b * 0.9, r0 * 3.2, P.seg(12, 6)), m.steel, { rot: [0, 0, PI / 2] });
  for (const s of [-1, 1]) P.add(cbox(K, 0.016, r0 * 1.6, r0 * 2.6, lod < 2 ? 0.004 : 0), m.dark, { pos: [s * (r0 * 1.05 + 0.008), 0, 0] });
  if (recoil === 'sleeve') {
    P.add(K.cyl(r0 * 1.12, r0 * 1.12, Lf * 0.42, sg, lod > 0), m.dark, { pos: [0, 0, Lf * 0.12], rot: Z });
    if (lod < 2) for (const z of [-0.08, 0.32]) P.add(K.cyl(r0 * 1.2, r0 * 1.2, 0.02, sg, true), m.brass, { pos: [0, 0, z * Lf], rot: Z });
    if (lod === 0) P.rivets(rivetLine([0, r0 * 1.13, -Lf * 0.06], [0, r0 * 1.13, Lf * 0.3], [0, 1, 0]), { r: SPEC.rivet.veh, mat: m.dark });
  } else {
    for (const s of [-1, 1]) {
      P.add(K.cyl(b * 0.75, b * 0.75, Lf * 0.4, P.seg(12, 5)), m.brass, { pos: [s * r0 * 0.75, r0 * 1.1, Lf * 0.12], rot: Z });
      if (lod < 2) P.add(K.cyl(b * 0.85, b * 0.85, 0.016, P.seg(12, 5)), m.dark, { pos: [s * r0 * 0.75, r0 * 1.1, Lf * 0.32], rot: Z });
    }
    P.add(cbox(K, r0 * 2.4, 0.02, Lf * 0.3, 0), m.dark, { pos: [0, r0 * 0.95, Lf * 0.1] });
  }
  // the barrel: tube, hoops, breech ring and block
  const bar = P.pivot('barrel');
  P.add(K.lathe([[r0, -Lb], [r0, -Lb * 0.2], [r0 * 0.92, 0], [r1 * 1.05, Lf * 0.6], [r1, Lf], [b, Lf], [b, Lf - 0.01]], sg), m.iron, { at: bar, rot: Z, uv: false });
  if (lod < 2) for (const k of [-0.75, -0.1, 0.35]) P.add(K.cyl(r0 * 1.06, r0 * 1.06, 0.018, sg, true), m.dark, { at: bar, pos: [0, 0, k * (k < 0 ? Lb : Lf)], rot: Z });
  P.add(lod < 2 ? cbox(K, r0 * 2.3, r0 * 2.3, Lb * 0.35, 0.008) : new THREE.BoxGeometry(r0 * 2.2, r0 * 2.2, Lb * 0.35), m.dark, { at: bar, pos: [0, 0, -Lb + Lb * 0.17] });
  if (lod < 2) P.add(K.cyl(r0 * 0.8, r0 * 0.8, 0.012, P.seg(16, 6)), m.steel, { at: bar, pos: [0, 0, -Lb - 0.004], rot: Z });
  if (lod === 0) {
    for (let i = 0; i < 6; i++) P.add(new THREE.BoxGeometry(0.004, r0 * 0.7, 0.004).translate(0, r0 * 0.4, 0), m.dark, { at: bar, pos: [0, 0, -Lb - 0.011], rot: [0, 0, i / 6 * PI * 2] });
    P.add(cbox(K, 0.012, 0.012, 0.1, 0.002), m.brass, { at: bar, pos: [r0 * 0.9, -r0 * 0.3, -Lb - 0.04], rot: [0.3, 0.5, 0] });
    P.add(K.ball(0.014, 8, 6), m.brass, { at: bar, pos: [r0 * 1.3, -r0 * 0.5, -Lb - 0.08] });
  }
  if (brake === 'slotted') {
    P.add(cbox(K, r1 * 2.8, r1 * 2.2, b * 3.2, lod < 2 ? 0.005 : 0), m.dark, { at: bar, pos: [0, 0, Lf + b * 1.4] });
    if (lod === 0) for (const s of [-1, 1]) for (const k of [-0.6, 0.6]) P.add(new THREE.BoxGeometry(0.002, r1 * 1.4, b * 0.7), m.soot, { at: bar, pos: [s * (r1 * 1.4 + 0.0012), 0, Lf + b * 1.4 + k * b * 1.0] });
    if (lod === 1) for (const s of [-1, 1]) P.add(new THREE.PlaneGeometry(b * 2.4, r1 * 1.4), m.soot, { at: bar, pos: [s * (r1 * 1.4 + 0.002), 0, Lf + b * 1.4], rot: [0, s * PI / 2, 0] });
  } else if (brake === 'swell') P.add(K.lathe([[r1, 0], [r1 * 1.35, b * 1.5], [r1 * 1.3, b * 2.2], [b, b * 2.2]], sg), m.iron, { at: bar, pos: [0, 0, Lf - 0.005], rot: Z });
  const tip = Lf + (brake === 'slotted' ? b * 3 : brake === 'swell' ? b * 2.2 : 0);
  P.sock('muzzle', [0, 0, tip], [0, 0, 1], { at: 'barrel' }); P.sock('breech', [0, 0, -Lb], [0, 0, -1], { at: 'barrel' }); P.sock('trunnion', [0, 0, 0], [1, 0, 0]);
  return P.done({ pose: (B, k = 0) => move.slide(B, bar.bone, 'z', -travel * K.clamp(k)), travel });
}

// ================================================================ [GATLING]
// A real Gatling: six barrels round a central shaft, held by a muzzle plate and a middle plate, entering the brass
// breech casing; a crank on the right turning them through the casing's gears; the Broadwell drum on top dropping
// cartridges into the feed hopper by gravity (its twenty columns indexed round by hand); trunnions on the casing.
// o: { length (barrels 0.55), crankSide: 1 | -1, drum (true) }. moving.barrels (spin about z), moving.crank (about x),
// moving.drum (indexes about y). pose(turns, drumIndex): turns of the barrel cluster (the crank turns at 4 to 1).
// sockets: muzzle (the bottom barrel's, where it fires), trunnion, crank (the handle).
export function gatling(K, bone, o = {}) {
  const P = part(K, bone, o, 'gatling'), { THREE, m, lod } = P;
  const L = o.length || 0.55, rb = 0.034, br = 0.0105, cs = o.crankSide || 1, cr = 0.072, cl = 0.2;
  // the breech casing: a brass drum from z = -cl to 0 with a cascabel behind and the trunnions
  P.add(K.cyl(cr, cr, cl, P.seg(20, 8)), m.brass, { pos: [0, 0, -cl / 2], rot: Z });
  if (lod < 2) {
    for (const z of [-cl + 0.01, -0.01]) P.add(K.cyl(cr + 0.006, cr + 0.006, 0.014, P.seg(20, 8), true), m.dark, { pos: [0, 0, z], rot: Z });
    P.add(K.lathe([[cr * 0.85, 0], [cr * 0.6, 0.03], [cr * 0.25, 0.05], [cr * 0.3, 0.07], [0, 0.075]], P.seg(14, 6)), m.brass, { pos: [0, 0, -cl], rot: [-PI / 2, 0, 0] });
  }
  P.add(K.cyl(0.018, 0.018, cr * 2 + 0.06, P.seg(10, 5)), m.steel, { pos: [0, 0, -cl * 0.45], rot: [0, 0, PI / 2] });
  // the feed hopper on top of the casing
  P.add(cbox(K, 0.06, 0.05, 0.06, lod < 2 ? 0.006 : 0), m.dark, { pos: [0, cr + 0.02, -cl * 0.55] });
  // barrels, plates, central shaft
  const bars = P.pivot('barrels');
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, x = Math.cos(a) * rb, y = Math.sin(a) * rb;
    if (lod === 2 && i % 2) continue;
    P.add(K.cyl(br, br, L, P.seg(10, 4), lod > 0), m.iron, { at: bars, pos: [x, y, L / 2], rot: Z });
    if (lod === 0) P.add(new THREE.CircleGeometry(br * 0.5, 6), m.soot, { at: bars, pos: [x, y, L + 0.0015] });
  }
  if (lod < 2) {
    for (const z of [L * 0.45, L - 0.02]) P.add(K.cyl(rb + br + 0.006, rb + br + 0.006, 0.02, P.seg(16, 6)), m.brass, { at: bars, pos: [0, 0, z], rot: Z });
    P.add(K.cyl(0.012, 0.012, L, 6), m.dark, { at: bars, pos: [0, 0, L / 2], rot: Z });
  } else P.add(K.cyl(rb + br, rb + br, 0.02, 6), m.brass, { at: bars, pos: [0, 0, L - 0.02], rot: Z });
  // the crank on its boss
  P.add(K.cyl(0.025, 0.025, 0.03, P.seg(12, 5)), m.brass, { pos: [cs * (cr + 0.015), 0, -cl * 0.6], rot: [0, 0, PI / 2] });
  const crank = P.pivot('crank', [cs * (cr + 0.035), 0, -cl * 0.6]);
  P.add(cbox(K, 0.012, 0.09, 0.016, lod < 2 ? 0.003 : 0), m.dark, { at: crank, pos: [0, 0.035, 0] });
  if (lod < 2) P.rod([0, 0.075, 0], [cs * 0.06, 0.075, 0], 0.008, m.walnut, { at: crank, seg: 6 });
  P.sock('crank', [cs * (cr + 0.095), 0.075, -cl * 0.6], [cs, 0, 0], { at: 'crank' });
  // the Broadwell drum on its spindle over the hopper
  const drum = P.pivot('drum', [0, cr + 0.1, -cl * 0.55]);
  if (o.drum !== false) {
    P.add(K.cyl(0.11, 0.11, 0.07, P.seg(24, 8)), m.brass, { at: drum });
    if (lod < 2) for (const y of [-0.035, 0.035]) P.add(K.cyl(0.113, 0.113, 0.008, P.seg(24, 8)), m.dark, { at: drum, pos: [0, y, 0] });
    if (lod === 0) for (let i = 0; i < 20; i++) P.add(new THREE.BoxGeometry(0.004, 0.06, 0.012), m.dark, { at: drum, pos: [Math.cos(i / 20 * TAU) * 0.111, 0, Math.sin(i / 20 * TAU) * 0.111], rot: [0, -i / 20 * TAU, 0] });
    P.add(K.cyl(0.02, 0.02, 0.06, 8), m.steel, { at: drum, pos: [0, -0.06, 0] });
    if (lod < 2) P.add(K.ball(0.016, 8, 6), m.brass, { at: drum, pos: [0, 0.045, 0] });
  }
  P.sock('muzzle', [0, -rb, L], [0, 0, 1]); P.sock('trunnion', [0, 0, -cl * 0.45], [1, 0, 0]);
  return P.done({ pose: (B, turns = 0, d = 0) => { move.turn(B, bars.bone, 'z', turns * TAU); move.turn(B, crank.bone, 'x', turns * TAU * 4 * cs); move.turn(B, drum.bone, 'y', d * TAU / 20); } });
}

// ================================================================ the mount
// A ring mount for a gun: a fixed base ring toothed on its outside (the traverse worm bites on it), the turntable with
// two yoke cheeks carrying the trunnions, a gunner's seat and the traverse handwheel behind, and optionally a curved
// gun shield with a sight slot. o: { radius (0.3), height (trunnion height above the ring, 0.3), shield (true), seat
// (true), shieldTC (paint the shield's face in the team colour), seatH (the seat's top, default 0.55 of height; higher
// for a crewman drawn larger than the model, CREW), shieldH (the shield's middle, default 1.5 of height) }. moving.turret (aim: turns about y);
// pose(yaw). sockets: trunnion (on the turret: put a gun's origin here), seat (a crewman), base.
export function gunMount(K, bone, o = {}) {
  const P = part(K, bone, o, 'gunMount'), { THREE, m, lod } = P;
  const R = o.radius || 0.3, H = o.height || 0.3, sg = P.seg(36, 10);
  // the base ring with its teeth (cast as a gear: the traverse is a worm)
  if (lod === 0) { const sh = new THREE.Shape(), T = Math.round(TAU * R / 0.022); for (let i = 0; i < T; i++) for (const [k, r] of [[0, R], [0.3, R + 0.012], [0.5, R + 0.012], [0.8, R]]) { const a = (i + k) / T * TAU; (i || k) ? sh.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const hole = new THREE.Path(); hole.absarc(0, 0, R - 0.05, 0, TAU, true); sh.holes.push(hole); const g = new THREE.ExtrudeGeometry(sh, { depth: 0.035, bevelEnabled: false, curveSegments: 4 }); P.add(g, m.dark, { rot: [-PI / 2, 0, 0] }); }
  else P.add(K.cyl(R + 0.008, R + 0.008, 0.035, sg), m.dark, { pos: [0, 0.0175, 0] });
  if (lod === 0) P.rivets(rivetRing([0, 0.036, 0], R - 0.025, 'y', { count: 16 }).map((p) => { p.n = [0, 1, 0]; return p; }), { r: SPEC.rivet.veh * 1.4, mat: m.steel });
  const tur = P.pivot('turret', [0, 0.035, 0]);
  P.add(K.cyl(R * 0.92, R * 0.95, 0.03, sg), m.brass, { at: tur, pos: [0, 0.015, 0] });
  for (const s of [-1, 1]) P.add(K.extrude([[-0.08, 0], [0.08, 0], [0.04, H - 0.035], [-0.04, H - 0.035]], 0.025, lod === 0 ? 0.005 : 0), m.dark, { at: tur, pos: [s * R * 0.42, 0.03, 0], rot: [0, PI / 2, 0] });
  if (lod < 2) for (const s of [-1, 1]) P.add(K.cyl(0.032, 0.032, 0.04, P.seg(12, 5)), m.brass, { at: tur, pos: [s * R * 0.42, H - 0.035, 0], rot: [0, 0, PI / 2] });
  P.sock('trunnion', [0, H, 0], [0, 0, 1], { at: 'turret' });
  // the traverse: a handwheel on a column at the gunner's right, the worm box down at the ring
  if (lod < 2) {
    P.rod([R * 0.3, 0.03, -R * 0.55], [R * 0.3, H * 0.75, -R * 0.55], 0.012, m.dark, { at: tur, seg: 6 });
    P.add(new THREE.TorusGeometry(0.045, 0.006, 4, P.seg(14, 6)), m.red, { at: tur, pos: [R * 0.3, H * 0.75, -R * 0.55 - 0.02] });
    P.add(cbox(K, 0.06, 0.05, 0.08, 0.005), m.dark, { at: tur, pos: [R * 0.3, 0.05, -R * 0.75] });
  }
  if (o.seat !== false) {
    const sy = o.seatH || H * 0.55;
    P.rod([0, 0.03, -R * 0.65], [0, sy, -R * 0.65], 0.014, m.dark, { at: tur, seg: 6 });
    P.add(K.cyl(0.07, 0.065, 0.02, P.seg(14, 6)), m.leather, { at: tur, pos: [0, sy, -R * 0.65] });
    P.sock('seat', [0, sy + 0.01, -R * 0.65], [0, 1, 0], { at: 'turret' });
  }
  if (o.shield !== false) {
    // a shield curved round the front, taller in the middle, a sight slot, rivets along its edges, two stays back
    const w = R * 2.1, hs = o.shieldH || H * 1.5, n = lod === 0 ? 12 : 6, pos = [], idx = [], rr = R * 1.05;
    for (let i = 0; i <= n; i++) { const a = (i / n - 0.5) * w / rr, x = Math.sin(a) * rr, z = Math.cos(a) * rr * 0.7 + 0.04, top = hs * (1 - 0.25 * Math.abs(i / n - 0.5) * 2); pos.push(x, 0.03, z, x, top, z); }
    for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const thick = K.BGU.mergeGeometries([g.toNonIndexed(), g.clone().translate(0, 0, -0.012).toNonIndexed()]);
    // flip the inner skin so both faces show
    const ip = thick.attributes.position, half = ip.count / 2; for (let i = half; i < ip.count; i += 3) { const t = [ip.getX(i + 1), ip.getY(i + 1), ip.getZ(i + 1)]; ip.setXYZ(i + 1, ip.getX(i + 2), ip.getY(i + 2), ip.getZ(i + 2)); ip.setXYZ(i + 2, ...t); }
    thick.computeVertexNormals();
    P.add(thick, o.shieldTC === false ? m.plateGrey : m.platePaint, { at: tur });
    P.add(new THREE.BoxGeometry(0.1, 0.03, 0.03), m.soot, { at: tur, pos: [0, hs * 0.78, rr * 0.7 + 0.04] });
    if (lod === 0) { const pts = []; for (let i = 0; i <= n; i += 1) { const a = (i / n - 0.5) * w / rr; for (const y of [0.06, hs * (1 - 0.25 * Math.abs(i / n - 0.5) * 2) - 0.03]) { const p = [Math.sin(a) * (rr + 0.006), y, Math.cos(a) * (rr * 0.7 + 0.006) + 0.04]; p.n = [Math.sin(a), 0, Math.cos(a)]; pts.push(p); } } P.rivets(pts, { r: SPEC.rivet.veh * 1.3, mat: m.dark, at: tur }); }
    if (lod < 2) for (const s of [-1, 1]) P.rod([s * R * 0.42, H * 0.7, 0], [s * R * 0.5, H * 0.9, rr * 0.55], 0.008, m.dark, { at: tur, seg: 5 });
  }
  P.sock('base', [0, 0, 0], [0, -1, 0]);
  return P.done({ pose: (B, yaw = 0) => move.turn(B, tur.bone, 'y', yaw) });
}

// ================================================================ [RIFLE]
// Frames follow view3d/anim/humanoid.js's PROPS (rifle, longgun, launcher, lance, wrench, pick): the origin is the
// prop bone, the grips and muzzles where the clips expect them. Barrels are blued iron (M.iron), not bright steel,
// which reads blue and glossy from above.
// The infantry rifle, a Martini-type breech-loader: walnut butt with a brass butt plate, the steel receiver box with
// its lever behind the trigger guard (the lever drops the block), the forestock with two bands, barrel, foresight,
// ladder rear sight and a leather sling hanging between its swivels; o.bayonet fixes a socket bayonet. o.long gives the Marksman's: a heavier barrel,
// 0.70 long, a telescope high over the barrel on ring mounts, a cheek piece. Origin: the right hand on the wrist of the stock.
// Its length is the rig's at prop scale 1 (0.51): built into a figure of the rig's soldier preset (0.61 tall) with
// o.m = a uniform scale of preset.h / 0.7 it is 0.445 tiles, the length G.7 asks for.
// o: { length (0.51; long 0.70), long, sling (true), slingMat (the sling's material), bolt (a turning bolt on the receiver's right in place of the
// lever: moving.bolt, origin at the bolt's axis over the wrist, the handle out to -x), brake (a muzzle brake with side
// ports), bright (the infantryman's: a stock of light oiled wood, barrel bands and nose cap in brass, and the sling of whitened buff
// leather drawn at LOD 1 too, as the regiments pipeclayed theirs; from the game camera a dark rifle on a dark coat did
// not read at any thickness, a pale line and a glint of brass do) }. moving.lever (turns about x at its front pivot;
// pose(open01)).
// sockets: muzzle, fore (left hand), butt (the shoulder), grip (origin), slingA / slingB.
export function rifle(K, bone, o = {}) {
  const P = part(K, bone, o, o.long ? 'longRifle' : 'rifle'), { THREE, m, lod } = P;
  const band = o.bright ? m.brass : m.steel, buff = o.slingMat || (o.bright ? K.M.hide({ color: 0xe6dcc4, rough: 0.75 }) : m.leather);
  // ([fig18] the infantryman's at the far levels, the game camera's: on sunlit grass the light stock was the grass's own
  // tone and the dark barrel its shadows, so the rifle at rest did not read where it did on snow. There, the stock a
  // paler wood and a quarter thicker, the barrel a third thicker in pale polished steel: a bright line along it)
  const far = o.bright && lod > 0, fs = far ? 1.25 : 1;
  const stock = o.bright ? K.M.wood({ color: far ? 0xcfa46c : 0xb08250, rough: 0.5 }) : m.walnut;
  const zb = o.long ? -0.17 : -0.15, L = o.length || (o.long ? 0.70 : 0.51), zr = 0.03, zm = zb + L, bR = (o.long ? 0.0075 : 0.006) * (far ? 1.35 : 1);
  // butt: a loft from the butt plate to the wrist
  P.add(K.loft([{ p: [0, -0.03, zb], rx: 0.011 * fs, ry: 0.032, n: 3 }, { p: [0, -0.016, zb + 0.06], rx: 0.01 * fs, ry: 0.024 * fs, n: 3 }, { p: [0, -0.004, -0.01], rx: 0.008 * fs, ry: 0.012 * fs, n: 2.5 }], { seg: P.seg(10, 4) }), stock);
  if (lod < 2) P.add(new THREE.BoxGeometry(0.023, 0.065, 0.004), m.brass, { pos: [0, -0.03, zb - 0.001] });
  if (o.long && lod < 2) P.add(cbox(K, 0.006, 0.02, 0.05, 0.002), m.walnut, { pos: [-0.012, -0.012, zb + 0.06] });
  // receiver and the forestock with its bands, the barrel, sights
  P.add(cbox(K, 0.016, 0.03, zr + 0.02, lod < 2 ? 0.003 : 0), m.dark, { pos: [0, -0.002, (zr - 0.02) / 2] });
  P.add(K.loft([{ p: [0, -0.008, zr], rx: 0.009 * fs, ry: 0.012 * fs, n: 3 }, { p: [0, -0.006, zm - 0.12], rx: 0.007 * fs, ry: 0.009 * fs, n: 3 }], { seg: P.seg(8, 4) }), stock);
  P.add(K.cyl(bR, bR * 0.85, zm - zr, P.seg(8, 4)), far ? K.M.steel({ color: 0xe2e6ea, metal: 0.5, rough: 0.3 }) : m.iron, { pos: [0, 0.006, (zm + zr) / 2], rot: Z });
  if (lod < 2) for (const z of [zm - 0.13, zm - 0.24]) P.add(K.cyl(0.0105, 0.0105, o.bright ? 0.012 : 0.008, 6), band, { pos: [0, -0.002, z], rot: Z });
  // (the nose cap where the forestock ends under the barrel, in brass)
  if (o.bright && lod < 2) P.add(K.cyl(0.0095, 0.0095, 0.014, 6), band, { pos: [0, -0.004, zm - 0.115], rot: Z });
  if (lod === 0) {
    P.add(new THREE.BoxGeometry(0.002, 0.007, 0.006), m.steel, { pos: [0, 0.015, zm - 0.008] });
    P.add(new THREE.BoxGeometry(0.008, 0.006, 0.025), m.steel, { pos: [0, 0.013, zr + 0.06] });
    P.add(new THREE.TorusGeometry(0.011, 0.0018, 3, 8, PI), m.steel, { pos: [0, -0.017, -0.012], rot: [0, PI / 2, 0] });
  }
  if (o.long) {
    // the telescope: a long tube of blued steel with brass ends, carried high over the barrel on two ring mounts (a
    // shade to the left, as the period's were, clear of the bolt on the right), the objective's bell forward over the
    // fore end and the eyepiece's cup over the wrist (30 Dec, the owner: the sight belongs on the Marksman's rifle and
    // must read: from the game camera a thin brass line along the barrel's side did not)
    const sx = -0.005, sy = 0.03, sr = 0.0085, z0 = zr - L * 0.1, z1 = zr + L * 0.5;
    P.add(K.cyl(sr, sr, z1 - z0, P.seg(12, 6)), m.dark, { pos: [sx, sy, (z0 + z1) / 2], rot: Z });
    P.add(K.lathe([[sr, 0], [sr * 1.5, 0.03], [sr * 1.55, 0.05], [sr * 1.3, 0.052]], P.seg(12, 6)), m.brass, { pos: [sx, sy, z1 - 0.002], rot: Z });
    P.add(K.lathe([[sr * 1.25, 0], [sr * 1.3, 0.004], [sr * 1.05, 0.028], [sr, 0.03]], P.seg(12, 6)), m.brass, { pos: [sx, sy, z0 - 0.026], rot: Z });
    for (const z of [zr + 0.035, zr + L * 0.33]) {
      if (lod < 2) P.add(K.cyl(sr * 1.25, sr * 1.25, 0.01, P.seg(10, 5)), m.brass, { pos: [sx, sy, z], rot: Z });
      P.add(new THREE.BoxGeometry(0.008, sy - 0.006, 0.01), m.dark, { pos: [sx * 0.5, (sy + 0.006) / 2, z] });
    }
    if (lod === 0) P.add(K.cyl(0.0035, 0.0035, 0.012, 6), m.brass, { pos: [sx, sy + sr + 0.004, zr + L * 0.18] });
  }
  // the lever: from its pivot at the front of the trigger guard back along the wrist; or the bolt: a cylinder along
  // the receiver's top with its handle and knob out to the right
  const lever = o.bolt ? null : P.pivot('lever', [0, -0.018, 0.012]);
  if (lever) {
    P.add(cbox(K, 0.006, 0.006, 0.075, 0), m.dark, { at: lever, pos: [0, -0.004, -0.04], rot: [0.12, 0, 0] });
    if (lod < 2) P.add(cbox(K, 0.007, 0.012, 0.012, 0), m.dark, { at: lever, pos: [0, -0.013, -0.078] });
  }
  const bolt = o.bolt ? P.pivot('bolt', [0, 0.012, 0.0]) : null;
  if (bolt) {
    if (lod < 2) P.add(K.cyl(0.006, 0.006, 0.05, P.seg(8, 4)), m.steel, { at: bolt, pos: [0, 0, 0.02], rot: Z });
    P.add(K.cyl(0.0025, 0.0025, 0.03, 4), m.steel, { at: bolt, pos: [-0.015, -0.007, -0.002], rot: [0, 0, PI / 2 - 0.35] });
    if (lod < 2) P.add(K.ball(0.005, P.seg(6, 4), 3), m.steel, { at: bolt, pos: [-0.03, -0.013, -0.002] });
  }
  if (o.brake) {
    P.add(K.cyl(bR * 1.6, bR * 1.6, 0.035, P.seg(8, 4)), m.iron, { pos: [0, 0.006, zm - 0.012], rot: Z });
    if (lod === 0) for (const s of [-1, 1]) for (const k of [0, 1]) P.add(new THREE.BoxGeometry(0.003, 0.005, 0.007), m.black, { pos: [s * bR * 1.55, 0.006, zm - 0.02 + k * 0.014] });
  }
  // ([fig15] o.bayonet: the socket bayonet fixed, a bright three-edged steel spike as long as a third of the rifle
  // beside the muzzle, on a socket round the barrel (not at LOD 2, over its triangle budget). The owner asked for weapons that read from the game camera; the
  // rifle at the order or the port is end-on or under the body from above, and a pale spike past the muzzle is the
  // part of it that shows, as a glint over the shoulder.)
  if (o.bayonet) {
    const bl = 0.165, by = -0.0085;
    if (lod < 2) P.add(K.cyl(0.0085, 0.0085, 0.024, P.seg(8, 5)), m.steel, { pos: [0, 0.002, zm - 0.008], rot: Z });
    if (lod < 2) P.add(cbox(K, 0.004, 0.007, 0.012, 0), m.steel, { pos: [0, by + 0.003, zm + 0.004] });
    if (lod < 2) P.add(K.cyl(0.0006, 0.0042, bl, 3), m.steel, { pos: [0, by, zm + 0.008 + bl / 2], rot: Z });
  }
  // the sling, hanging in a slack curve between the band swivel and the butt swivel
  const sA = [0, -0.018, zm - 0.24], sB = [0, -0.055, zb + 0.05];
  if (o.sling !== false && lod < 2) P.add(K.tube([sA, [0, -0.06, (sA[2] + sB[2]) * 0.55], sB], o.bright ? 0.005 : 0.004, { seg: lod === 0 ? 10 : 5, radial: 3 }), buff, { scale: [1.8, 1, 1] });
  P.sock('muzzle', [0, 0.006, zm], [0, 0, 1]); P.sock('fore', [0, -0.012, zm - 0.18], [0, -1, 0]); P.sock('butt', [0, -0.03, zb], [0, 0, -1]);
  P.sock('grip', [0, 0, 0]); P.sock('slingA', sA); P.sock('slingB', sB);
  return P.done({ pose: (B, k = 0) => { if (lever) move.turn(B, lever.bone, 'x', 0.7 * K.clamp(k)); } });
}

// A Hale rocket: a sheet-iron case with a cast head, and three curved vents at the tail that spin it (no stick).
// Along +z from its tail at the origin. o: { length (0.14), radius (0.016), nose (the warhead's material: a key of
// mats() such as 'red', or a material; default dark iron) }.
export function haleRocket(K, bone, o = {}) {
  const P = part(K, bone, o, 'haleRocket'), { m, lod } = P, L = o.length || 0.14, r = o.radius || 0.016;
  const nose = typeof o.nose === 'string' ? m[o.nose] : o.nose || m.dark;
  P.add(K.cyl(r, r, L * 0.72, P.seg(10, 5)), m.grey, { pos: [0, 0, L * 0.36], rot: Z });
  P.add(K.lathe([[r * 1.02, 0], [r * 0.85, L * 0.15], [r * 0.3, L * 0.27], [0, L * 0.28]], P.seg(10, 5)), nose, { pos: [0, 0, L * 0.72], rot: Z });
  if (lod < 2) for (let i = 0; i < 3; i++) P.add(cbox(K, 0.003, r * 0.9, L * 0.12, 0), m.dark, { pos: [Math.cos(i / 3 * TAU) * r * 0.6, Math.sin(i / 3 * TAU) * r * 0.6, L * 0.05], rot: [0, 0.4, i / 3 * TAU] });
  P.sock('tail', [0, 0, 0], [0, 0, -1]); P.sock('nose', [0, 0, L], [0, 0, 1]);
  return P.done();
}
// The Rocketeer's shoulder tube, for Hale rockets: an iron tube with a flared blast cone behind, two brass bands, a
// leather shoulder pad, a pistol grip with a percussion lock and trigger, a folding front sight. Origin: on the tube's
// axis above the pistol grip (PROPS.launcher); the tube runs over the shoulder along +z. o: { length (0.55), radius
// (0.024), body (the
// tube's material: a key of mats() such as 'brass', or a material; default dark iron), nose (the rocket's warhead, as
// haleRocket's), round ('nose': only the round's warhead is built, as only it shows at the muzzle), venturi (true: the blast cone on its own hinge at the breech's left, moving.venturi, turned about y
// to swing it aside for loading) }. moving.rocket (a Hale rocket
// in the tube, its nose at the muzzle: hide it after the shot). sockets: muzzle, breech, shoulder, fore.
export function rocketTube(K, bone, o = {}) {
  const P = part(K, bone, o, 'rocketTube'), { THREE, m, lod } = P, L = o.length || 0.55, r = o.radius || 0.024, z0 = -0.27, y = 0;
  const body = typeof o.body === 'string' ? m[o.body] : o.body || m.dark;
  P.add(K.cyl(r, r, L, P.seg(14, 6), true), body, { pos: [0, y, z0 + L / 2], rot: Z });
  const vent = o.venturi ? P.pivot('venturi', [r * 1.75, y, z0]) : null;
  P.add(K.lathe([[r, 0], [r * 1.7, 0.05], [r * 1.75, 0.055]], P.seg(14, 6)), m.dark, vent ? { at: vent, pos: [-r * 1.75, 0, 0], rot: [-PI / 2, 0, 0] } : { pos: [0, y, z0], rot: [-PI / 2, 0, 0] });
  if (lod < 2) for (const z of [z0 + 0.06, z0 + L - 0.03]) P.add(K.cyl(r * 1.12, r * 1.12, 0.014, P.seg(14, 6), true), m.brass, { pos: [0, y, z], rot: Z });
  P.add(cbox(K, 0.032, 0.025, 0.09, lod < 2 ? 0.006 : 0), m.leather, { pos: [0, y - r - 0.008, z0 + 0.12] });
  P.add(cbox(K, 0.014, 0.06, 0.022, lod < 2 ? 0.004 : 0), m.walnut, { pos: [0, y - 0.05, 0.0], rot: [0.25, 0, 0] });
  if (lod === 0) { P.add(cbox(K, 0.01, 0.016, 0.03, 0.002), m.brass, { pos: [0.016, y - r + 0.002, 0.0] }); P.add(new THREE.BoxGeometry(0.003, 0.02, 0.004), m.steel, { pos: [0, y + r + 0.009, z0 + L - 0.05] }); }
  const rk = P.pivot('rocket', [0, y, z0 + L - 0.13]);
  // o.round 'nose': only the warhead showing at the muzzle (the rest of the round is inside the tube)
  if (o.round === 'nose') { const nm = typeof o.nose === 'string' ? m[o.nose] : o.nose || m.dark; P.add(K.lathe([[0.0163, 0], [0.0136, 0.021], [0.0048, 0.038], [0, 0.039]], P.seg(10, 5)), nm, { at: rk, pos: [0, 0, 0.1], rot: Z }); }
  else P.sub(haleRocket, { bone: rk.bone, pos: [0, 0, 0] }, { nose: o.nose }, 'hale');
  P.sock('muzzle', [0, y, z0 + L], [0, 0, 1]); P.sock('breech', [0, y, z0], [0, 0, -1]); P.sock('shoulder', [0, y - r - 0.02, z0 + 0.12], [0, -1, 0]); P.sock('fore', [0, y - r, z0 + L * 0.7], [0, -1, 0]);
  return P.done();
}
// A Congreve rocket rack (the Gyrocopter's Sky Rockets, launch frames): o.count troughs side by side on a cradle that
// elevates, each a V channel carrying a stick-guided Congreve rocket: an iron case with a conical head, its guide stick
// running back from the case. o: { count (4), length (trough length 0.3), spacing (0.05) }. moving.cradle (elevation
// about x), moving.rocket0.. (each rocket: hide or slide it off on firing). Hide the whole root when the research is
// not done. sockets: front0.. (each trough's mouth).
export function rocketRack(K, bone, o = {}) {
  const P = part(K, bone, o, 'rocketRack'), { THREE, m, lod } = P, n = o.count || 4, L = o.length || 0.3, sp = o.spacing || 0.05;
  const cr = P.pivot('cradle');
  P.add(K.cyl(0.008, 0.008, n * sp + 0.04, 6), m.steel, { at: cr, rot: [0, 0, PI / 2] });
  for (const z of [-L * 0.3, L * 0.3]) P.add(cbox(K, n * sp + 0.02, 0.008, 0.016, 0), m.dark, { at: cr, pos: [0, -0.006, z] });
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * sp;
    // the trough: two angle irons in a V
    for (const s of [-1, 1]) P.add(new THREE.BoxGeometry(0.018, 0.0025, L), m.dark, { at: cr, pos: [x + s * 0.0065, 0.004, 0], rot: [0, 0, s * 0.75] });
    const rk = P.pivot('rocket' + i, [x, 0.016, -L * 0.1], cr);
    P.add(K.cyl(0.011, 0.011, 0.09, P.seg(8, 4)), m.grey, { at: rk, pos: [0, 0, 0.09], rot: Z });
    P.add(K.cone(0.0115, 0.035, P.seg(8, 4)), m.dark, { at: rk, pos: [0, 0, 0.152], rot: Z });
    P.add(K.cyl(0.0025, 0.0025, L * 0.55, 4), m.wood, { at: rk, pos: [0, 0, 0.045 - L * 0.275], rot: Z });
    if (lod === 0) P.add(K.cyl(0.0115, 0.0115, 0.008, 8), m.paint, { at: rk, pos: [0, 0, 0.12], rot: Z });
    P.sock('front' + i, [x, 0.016, L / 2], [0, 0, 1], { at: 'cradle' });
  }
  return P.done({ pose: (B, el = 0) => move.turn(B, cr.bone, 'x', -el) });
}

// ================================================================ the Flame Trooper's gear
// The flame lance: a copper pipe with two walnut grips, a valve lever under the rear grip, a brass nozzle cone, and the
// pilot burner beside the nozzle whose flame burns at every hour; the hose leaves from its rear. Origin: the right hand
// on the rear grip, pointing +z. o: { length (0.285: the nozzle at 0.34), bright (the pipe in polished brass and the
// nozzle a third larger: the Flame Trooper's, so the lance catches the light from the game camera) }. sockets: nozzle
// (where the flame leaves), pilot (the pilot light), hose (where the hose from the tank pack joins), fore (left hand).
export function flameLance(K, bone, o = {}) {
  const P = part(K, bone, o, 'flameLance'), { m, lod } = P, L = o.length || 0.285, z0 = -0.06, nk = o.bright ? 1.35 : 1;
  const pipe = o.bright ? K.M.brass({ rough: 0.22 }) : m.copper;
  P.add(K.cyl(0.009, 0.009, L, P.seg(10, 5)), pipe, { pos: [0, 0.02, z0 + L / 2], rot: Z });
  P.add(cbox(K, 0.022, 0.05, 0.035, lod < 2 ? 0.006 : 0), m.walnut, { pos: [0, -0.008, 0], rot: [0.2, 0, 0] });
  P.add(K.cyl(0.015, 0.015, 0.07, P.seg(10, 5)), m.walnut, { pos: [0, 0.02, z0 + L * 0.62], rot: Z });
  if (lod < 2) P.add(cbox(K, 0.005, 0.03, 0.008, 0), m.brass, { pos: [0, -0.012, 0.025], rot: [0.6, 0, 0] });
  P.add(K.lathe([[0.01, 0], [0.018 * nk, 0.03], [0.012 * nk, 0.05], [0.007 * nk, 0.055]], P.seg(10, 5)), o.bright ? pipe : m.brass, { pos: [0, 0.02, z0 + L], rot: Z });
  P.add(K.cyl(0.004, 0.004, 0.06, 5), m.brass, { pos: [0, 0.035, z0 + L - 0.01], rot: Z });
  P.add(K.ball(0.006, 6, 4), m.fire, { pos: [0, 0.035, z0 + L + 0.022] });
  P.sock('nozzle', [0, 0.02, z0 + L + 0.055], [0, 0, 1]); P.sock('pilot', [0, 0.035, z0 + L + 0.022]); P.sock('hose', [0, 0.02, z0], [0, 0, -1]); P.sock('fore', [0, 0.02, z0 + L * 0.62], [0, -1, 0]);
  return P.done();
}
// The tank pack: two tall copper fuel tanks with domed ends rising past the wearer's head, the small pressure bottle
// between them, a brass manifold with a valve wheel and gauge, all on a harness frame with shoulder straps. Origin: the
// middle of the wearer's back at the shoulder blades; the pack stands out along -z and rises along +y.
// o: { height (0.42: tank tops at about 0.86 on a 0.60 figure whose back is at 0.45) }. sockets: hose (manifold
// outlet), gauge.
export function tankPack(K, bone, o = {}) {
  const P = part(K, bone, o, 'tankPack'), { THREE, m, lod } = P, H = o.height || 0.42, r = 0.042, sg = P.seg(14, 6);
  for (const s of [-1, 1]) {
    P.add(K.lathe([[0, 0], [r * 0.6, 0.004], [r, r * 0.45], [r, H - r * 0.45], [r * 0.6, H - 0.004], [0, H]], sg), m.copper, { pos: [s * (r + 0.004), -H * 0.42, -0.06] });
    if (lod < 2) for (const k of [0.25, 0.75]) P.add(K.cyl(r + 0.003, r + 0.003, 0.012, sg, true), m.brass, { pos: [s * (r + 0.004), -H * 0.42 + H * k, -0.06] });
  }
  P.add(K.lathe([[0, 0], [0.018, 0.006], [0.02, 0.02], [0.02, H * 0.55], [0.012, H * 0.6], [0, H * 0.6]], P.seg(10, 5)), m.grey, { pos: [0, -H * 0.3, -0.115] });
  P.add(cbox(K, 0.12, 0.03, 0.03, lod < 2 ? 0.006 : 0), m.brass, { pos: [0, -H * 0.42 + 0.03, -0.06] });
  if (lod < 2) {
    for (const x of [-0.05, 0.05]) P.add(cbox(K, 0.012, H * 0.85, 0.012, 0), m.dark, { pos: [x, -H * 0.05, -0.014] });
    for (const y of [-H * 0.3, H * 0.25]) P.add(cbox(K, 0.15, 0.014, 0.014, 0), m.dark, { pos: [0, y, -0.016] });
    for (const s of [-1, 1]) P.add(K.tube([[s * 0.045, 0.05, -0.01], [s * 0.05, 0.07, 0.035], [s * 0.055, 0.02, 0.07], [s * 0.05, -0.08, 0.055]], 0.006, { seg: 10, radial: 3 }), m.leather, { scale: [1, 1, 1] });
    P.add(new THREE.TorusGeometry(0.014, 0.003, 3, 8), m.red, { pos: [0.03, -H * 0.42 + 0.057, -0.06], rot: [PI / 2, 0, 0] });
  }
  P.sock('hose', [-0.06, -H * 0.42 + 0.03, -0.06], [-1, 0, 0]); P.sock('gauge', [0, -H * 0.42 + 0.05, -0.04], [0, 0, 1]);
  return P.done();
}

// ================================================================ small arms and tools
// The officer's revolver (Landship's officer, the Marksman's sidearm): frame, cylinder, barrel, bird's-head grip.
// Origin: the grip; muzzle +z. sockets: muzzle.
export function revolver(K, bone, o = {}) {
  const P = part(K, bone, o, 'revolver'), { m, lod } = P;
  P.add(cbox(K, 0.012, 0.03, 0.05, lod < 2 ? 0.003 : 0), m.dark, { pos: [0, 0.018, 0.02] });
  P.add(K.cyl(0.011, 0.011, 0.022, P.seg(8, 5)), m.steel, { pos: [0, 0.022, 0.025], rot: Z });
  P.add(K.cyl(0.004, 0.004, 0.06, P.seg(6, 4)), m.dark, { pos: [0, 0.027, 0.075], rot: Z });
  P.add(cbox(K, 0.011, 0.04, 0.018, lod < 2 ? 0.004 : 0), m.walnut, { pos: [0, -0.008, -0.004], rot: [0.35, 0, 0] });
  P.sock('muzzle', [0, 0.027, 0.105], [0, 0, 1]);
  return P.done();
}
// The Engineer's wrench: an iron handle 0.34 long, brass jaws 0.08 across with the adjusting screw, a hammer poll on
// the back of the head (he hammers rivets home with it). Origin: the hand, near the handle's end; the handle runs
// along +z to the head at 0.24 (PROPS.wrench), the jaws open toward +x.
// sockets: head (the striking face), jaws.
export function wrench(K, bone, o = {}) {
  const P = part(K, bone, o, 'wrench'), { THREE, m, lod } = P, L = o.length || 0.34;
  // drawn standing along +y, turned onto +z for the hand
  P.M0.multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.025).multiply(new THREE.Matrix4().makeRotationX(PI / 2)));
  P.add(cbox(K, 0.016, L * 0.82, 0.01, lod < 2 ? 0.003 : 0), m.dark, { pos: [0, L * 0.35, 0] });
  if (lod < 2) P.add(cbox(K, 0.02, 0.07, 0.014, 0.004), m.leather, { pos: [0, 0.0, 0] });
  // the head: a fixed jaw and a sliding jaw, open toward +x, the knurled screw between
  P.add(cbox(K, 0.05, 0.03, 0.016, lod < 2 ? 0.004 : 0), m.brass, { pos: [0.006, L * 0.78, 0] });
  P.add(cbox(K, 0.016, 0.04, 0.016, lod < 2 ? 0.004 : 0), m.brass, { pos: [0.035, L * 0.8 + 0.02, 0] });
  P.add(cbox(K, 0.016, 0.03, 0.016, lod < 2 ? 0.004 : 0), m.brass, { pos: [0.035, L * 0.8 - 0.035, 0] });
  if (lod < 2) P.add(K.cyl(0.008, 0.008, 0.016, 8), m.steel, { pos: [0.018, L * 0.74, 0] });
  P.add(K.cyl(0.011, 0.013, 0.035, P.seg(8, 4)), m.dark, { pos: [-0.032, L * 0.78, 0], rot: [0, 0, PI / 2] });
  P.sock('head', [-0.05, L * 0.78, 0], [-1, 0, 0]); P.sock('jaws', [0.045, L * 0.8, 0], [1, 0, 0]);
  return P.done();
}
// The miner's pick for coal: an ash haft 0.26 long and an iron head with a point and a chisel blade. Origin: the
// right hand at the origin, the haft along +z to the head at 0.1 (PROPS.pick), the point downward (-y). o.bright: a
// pale ash haft and a head of bright steel (the Engineer's, so it reads against his dark coat from the game camera).
export function pick(K, bone, o = {}) {
  const P = part(K, bone, o, 'pick'), { THREE, m } = P, L = o.length || 0.26;
  P.M0.multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.1 - L).multiply(new THREE.Matrix4().makeRotationX(PI / 2)));
  P.add(K.cyl(0.008, 0.01, L, P.seg(8, 4)), o.bright ? K.M.wood({ color: 0xc9a878 }) : m.wood, { pos: [0, L / 2, 0] });
  P.add(K.loft([{ p: [0, L - 0.01, -0.08], rx: 0.003, ry: 0.012, n: 3 }, { p: [0, L, 0], rx: 0.009, ry: 0.014, n: 3 }, { p: [0, L - 0.012, 0.09], rx: 0.002, ry: 0.002, n: 3 }], { seg: P.seg(8, 4) }), o.bright ? m.steel : m.dark);
  P.sock('point', [0, L - 0.012, 0.09], [0, 0, 1]);
  return P.done();
}
