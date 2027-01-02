// Nightrail Engine (the Nightrail Syndicate, co-op mission 1): the armoured aether locomotive that heads each train.
// An 0-6-0 tank engine in the Syndicate's dialect (roster/concord.md F.0 and "Nightrail Engine"): black-leaded boiler
// plate with oxblood primer on the frames and on the doubler patches riveted over old holes, the owner's colour
// slapped on (hazard chevrons on the plough, a painted cab roof with a stencilled number, bands on the tanks), cyan
// aether glowing in glass feed pipes and the bunker's canisters, a harsh arc headlamp in a caged reflector.
// From the front: the wedge plough over the buffer beam; outside cylinders with their valve chests; the smokebox with
// the headlamp, chimney and lamp irons; the boiler with sand box, dome, safety valves, whistle and handrails between
// the two pannier tanks (filler caps, hazard bands); the armoured cab with vision slits, roof hatch and vents; the gatling
// cupola on the cab roof, shut (its gun laid from inside: the hatch lid down, lit vision slits round the drum and a
// periscope through the lid that looks round); the bunker of aether canisters behind. No crew shows outside.
//
// Running gear that works (the camera sees the top, so the valances stop at the footplate and the motion is in the
// open): three coupled drivers a side, quartered (the right side leads by a quarter turn), coupling rods carried round
// on the crank pins, main rods from the crossheads on their slide bars to the middle pins, and Walschaerts valve gear
// (the return crank, the eccentric rod to the swinging expansion link, the radius rod forward to the combination lever
// on the crosshead), all solved from the wheel angle in pose(). It runs on the game's rails: gauge 0.47 (R.rails,
// env/built.js track), the rail top 0.155 above the ground (so the bake notes it "floats": it stands on the rails).
//
// `walk` turns the wheels by distance (one cycle per driver turn, 2 pi x 0.22 tiles), the chimney beating four times
// a turn. `attack` (0.5 s loop): the cupola's barrels spin and flash. `death`: the boiler bursts and the engine rolls
// off the rails onto its side.
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const RT = 0.155, G = 0.47;                               // rail top above the ground, the gauge
const WR = 0.22, AY = RT + WR, AZ = [0.56, 0.09, -0.38]; // driving wheels: radius, axle height, axles (z)
const CR = 0.1, RX = 0.37, MX = 0.41, ML = 0.7;          // crank throw; coupling rods' and main rods' x; main rod length
const ER = 0.055, LINK = [AY + 0.1, AZ[1] + 0.36];       // the return crank's throw; the expansion link's pivot (y, z)
const VY = AY + 0.17, VZ = AZ[1] + ML + 0.42;            // the valve spindle (y, its z at mid-gear)
const FP = 0.62, BW = 0.5;                                // footplate height, half-width
const BY = 0.96, BR = 0.3;                                // boiler axis height, radius
const CAB = [-0.18, -0.86], CABH = 1.5;                   // the cab (z from, to) and its roof
const CUP = [0, CABH, -0.52];                             // the cupola's ring

export const meta = {
  id: 'engine', name: 'Nightrail Engine', kind: 'unit', faction: 'syndicate', class: 'large', radius: 1.4, height: 1.85,
  clips: {
    idle: { dur: 4, loop: true, fps: 10 },
    walk: { dur: 1, loop: true, frames: 32, dist: TAU * WR },
    attack: { dur: 0.5, loop: true, fps: 30, hit: 0 },
    death: { dur: 3, loop: false, fps: 30 },
  },
  aim: [{ bone: 'cupola', share: 1 }],
  channels: ['aim'],
};

function state(clip, phase, o) {
  const t = (o && o.t) || 0, s = { a: 0, spin: 0, flash: 0, rock: 0, look: 0, die: -1 };
  if (clip === 'walk') { s.a = phase * TAU; s.rock = 0.004 * Math.sin(phase * TAU * 2); }
  else if (clip === 'idle') { s.rock = 0.002 * Math.sin(t * 9); s.look = 0.8 * Math.sin(t * 0.7); }
  else if (clip === 'attack') { s.spin = phase * 2; s.flash = (phase * 6) % 1 < 0.35 ? 1 : 0; }
  else if (clip === 'death') s.die = phase;
  return s;
}
// a rod bone at a, its unit length along +z stretched to reach b (y, z in the body's frame)
function reach(B, name, a, b) {
  const dy = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dy, dz);
  B[name].position.y = a[0]; B[name].position.z = a[1]; B[name].rotation.x = -Math.atan2(dy, dz); B[name].scale.z = Math.max(1e-3, L);
}

export function pose(P, clip, phase, o) {
  const B = P.B, s = state(clip, phase, o);
  B.body.rotation.z = s.rock;
  for (const [S, lead] of [['l', 0], ['r', PI / 2]]) {
    const a = s.a + lead, dy = -CR * Math.sin(a), dz = CR * Math.cos(a);
    for (let i = 0; i < 3; i++) B['wh_' + S + i].rotation.x = a;
    // the coupling rod is carried round by the pins without turning; the main rod from the crosshead to the middle pin
    B['crod_' + S].position.y += dy; B['crod_' + S].position.z += dz;
    const pz = AZ[1] + dz, py = AY + dy, xz = pz + Math.sqrt(ML * ML - dy * dy);
    B['xhead_' + S].position.z = xz;
    B['mrod_' + S].rotation.x = Math.asin(dy / ML);
    // Walschaerts: the return crank a quarter turn behind the main pin drives the eccentric rod to the link's foot; the
    // link swings; the radius rod takes the link's top forward to the combination lever, which the crosshead rocks
    const ea = a - PI / 2, ey = AY - ER * Math.sin(ea), ez = AZ[1] + ER * Math.cos(ea);
    const phi = 0.32 * Math.cos(ea), foot = [LINK[0] - 0.1 * Math.cos(phi), LINK[1] - 0.1 * Math.sin(phi)];
    reach(B, 'ecc_' + S, [ey, ez], foot);
    B['link_' + S].rotation.x = phi;
    const top = [LINK[0] + 0.06 * Math.cos(phi), LINK[1] + 0.06 * Math.sin(phi)], vz = VZ + 0.6 * (top[1] - LINK[1]) + 0.25 * (xz - AZ[1] - ML);
    reach(B, 'rrod_' + S, top, [VY - 0.02, vz]);
    reach(B, 'comb_' + S, [VY, vz], [AY - 0.06, xz]);
  }
  B.barrels.rotation.z = s.spin * TAU;
  B.flash.scale.setScalar(Math.max(1e-4, s.flash));
  // the cupola is shut: whoever lays the gun looks round through the periscope in its lid
  B.scope.rotation.y = s.look * 0.6;
  if (s.die >= 0) {
    const k = smooth(s.die / 0.5), f = smooth((s.die - 0.15) / 0.6);
    B.body.position.y += 0.15 * k - 0.15 * f; B.body.position.x += 0.55 * f; B.body.rotation.z = -1.35 * f * f;
    B.cupola.position.y += 0.6 * k - 0.4 * f; B.cupola.rotation.x = 0.8 * k;
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L0 = lod === 0, L1 = lod === 1, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  // dark gunmetal rather than black lead, so the plate's seams, rivets and worn edges catch the light from the game
  // camera; oxblood primer; soot on the top surfaces; the owner's colour in weathered bands, never whole lids
  const black = M.plate({ color: 0x7a7c80, metal: 0.4, rough: 0.55 }), ox = M.plate({ color: 0x6a2a20, metal: 0.25, rough: 0.75 });
  const soot = M.soot({ color: 0x1c1a18 }), edge = M.steel({ color: 0xb8b4aa, metal: 0.9, rough: 0.3 });
  const tc = m.platePaint, gm = M.iron({ color: 0x3c3a36, metal: 0.7, rough: 0.45 }), rod = M.steel ? M.steel({ rough: 0.3 }) : m.steel;
  const aeth = M.glow(0x48e4ff, 3.6, { night: 7 }), arc = M.lamp(0xe6f2ff, 0.4, 3.5), red = M.glow(0xff2a10, 1.4, { night: 3 });
  const fireB = M.glow(0x9ad8ff, 1.8, { night: 4, flicker: 0.6 }), flash = M.glow(0xffc070, 3, { ao: 0 }), white = M.paint(0xd8d4c8, { team: 0 });
  const slit = M.lamp(0xb8e8ff, 0.05, 1.2, { color: 0x0c1014 });
  K.bone('body');
  for (const [S, sd] of [['l', 1], ['r', -1]]) {
    for (let i = 0; i < 3; i++) K.bone('wh_' + S + i, { parent: 'body', pos: [sd * G / 2, AY, AZ[i]] });
    K.bone('crod_' + S, { parent: 'body', pos: [sd * RX, AY, (AZ[0] + AZ[2]) / 2] });
    K.bone('xhead_' + S, { parent: 'body', pos: [sd * MX, AY, AZ[1] + ML] });
    K.bone('mrod_' + S, { parent: 'xhead_' + S });
    for (const r of ['ecc_', 'rrod_', 'comb_']) K.bone(r + S, { parent: 'body', pos: [sd * (MX + (r === 'ecc_' ? 0.03 : 0.0)), AY, 0] });
    K.bone('link_' + S, { parent: 'body', pos: [sd * (MX + 0.0), LINK[0], LINK[1]] });
  }
  K.bone('cupola', { parent: 'body', pos: CUP });
  K.bone('barrels', { parent: 'cupola', pos: [0, 0.2, 0.14] });
  K.bone('flash', { parent: 'barrels', pos: [0, 0, 0.44] });
  K.bone('scope', { parent: 'cupola', pos: [0.03, 0.315, -0.08] });
  const Bd = C.part(K, 'body', {}, 'body'), Cu = C.part(K, 'cupola', {}, 'cup');
  const PL = new Set([black, ox, tc]), add = (P, g, mat, t) => P.add(g, mat, { uv: PL.has(mat) ? 2.4 : false, ...t });
  const box = (P, w, h, d, mat, pos, rot) => add(P, C.cbox(K, w, h, d, 0), mat, { pos, rot });
  const zc = (r, l, n) => K.cyl(r, r, l, seg(n, 6));
  const RZ = [PI / 2, 0, 0], RX_ = [0, 0, PI / 2];
  // ================================================================ running gear
  for (const [S, sd] of [['l', 1], ['r', -1]]) {
    for (let i = 0; i < 3; i++) {
      const W = C.part(K, 'wh_' + S + i, {}, 'w' + S + i);
      add(W, zc(WR, 0.05, 18), gm, { rot: RX_ });
      if (!L2) add(W, K.cyl(WR + 0.022, WR + 0.022, 0.016, seg(16, 6), true), m.steel, { rot: RX_, pos: [-sd * 0.03, 0, 0] });   // the flange
      if (!L2) {
        add(W, zc(WR * 0.3, 0.07, 8), m.dark, { rot: RX_, pos: [sd * 0.015, 0, 0] });
        if (L0) for (let k = 0; k < 3; k++) add(W, C.cbox(K, 0.014, WR * 1.8, 0.024, 0), m.dark, { pos: [sd * 0.028, 0, 0], rot: [k / 3 * PI, 0, 0] });
        add(W, C.cbox(K, 0.022, 0.07, 0.16, 0), ox, { pos: [sd * 0.03, 0, -CR * 1.3] });                // the counterweight
      }
      if (!L2) add(W, K.cyl(0.022, 0.022, 0.16, 6), m.steel, { rot: RX_, pos: [sd * 0.09, 0, CR] });             // the crank pin
    }
    const Cr = C.part(K, 'crod_' + S, {}, 'cr' + S);
    add(Cr, C.cbox(K, 0.022, 0.04, AZ[0] - AZ[2] + 0.08, 0), rod, {});
    if (!L2) for (const z of [AZ[0], AZ[1], AZ[2]]) add(Cr, zc(0.035, 0.03, 6), rod, { rot: RX_, pos: [0, 0, z - (AZ[0] + AZ[2]) / 2] });
    const Xh = C.part(K, 'xhead_' + S, {}, 'xh' + S), Mr = C.part(K, 'mrod_' + S, {}, 'mr' + S);
    add(Xh, C.cbox(K, 0.05, 0.07, 0.08, 0), rod, {});
    add(Xh, K.cyl(0.014, 0.014, 0.32, 6), rod, { rot: RZ, pos: [0, 0, 0.16] });                          // the piston rod
    add(Mr, C.cbox(K, 0.026, 0.05, ML, 0), rod, { pos: [sd * 0.02, 0, -ML / 2] });
    if (!L2) {
      // the valve gear's rods: each a unit length along +z, stretched in pose()
      add(C.part(K, 'ecc_' + S, {}, 'ec' + S), C.cbox(K, 0.016, 0.022, 1, 0), rod, { pos: [0, 0, 0.5] });
      add(C.part(K, 'rrod_' + S, {}, 'rr' + S), C.cbox(K, 0.014, 0.02, 1, 0), rod, { pos: [0, 0, 0.5] });
      add(C.part(K, 'comb_' + S, {}, 'cb' + S), C.cbox(K, 0.014, 0.02, 1, 0), rod, { pos: [sd * 0.015, 0, 0.5] });
      const Lk = C.part(K, 'link_' + S, {}, 'lk' + S);
      add(Lk, C.cbox(K, 0.02, 0.2, 0.03, 0), m.dark, { pos: [0, -0.02, 0] });
      add(Bd, C.cbox(K, 0.03, 0.06, 0.24, 0), ox, { pos: [sd * (MX - 0.06), LINK[0] + 0.02, LINK[1] + 0.06] });   // the link's bracket
    } else for (const r of ['ecc_', 'rrod_', 'comb_', 'link_']) C.part(K, r + S, {}, r + S + 'g');
    for (const y of [0.045, -0.045]) box(Bd, 0.02, 0.014, 0.34, m.steel, [sd * MX, AY + y, AZ[1] + ML + 0.02]);
    // the cylinder and its valve chest above it, the drain cocks
    add(Bd, zc(0.11, 0.32, 16), black, { rot: RZ, pos: [sd * MX, AY + 0.01, AZ[1] + ML + 0.37] });
    if (!L2) { add(Bd, C.cbox(K, 0.12, 0.1, 0.3, 0), black, { pos: [sd * (MX - 0.01), AY + 0.15, AZ[1] + ML + 0.37] }); for (const z of [0.25, 0.5]) add(Bd, zc(0.115, 0.02, 10), gm, { rot: RZ, pos: [sd * MX, AY + 0.01, AZ[1] + ML + z] }); }
  }
  // ================================================================ frames, footplate, short valances, buffers, plough
  for (const sd of [1, -1]) box(Bd, 0.035, 0.28, 2.3, ox, [sd * 0.15, AY + 0.04, 0.08]);
  // the footplate full width over the cylinders and under the cab and bunker, but only a narrow walk over the coupled
  // wheels, so the rods and valve gear are open to the camera above (the pannier tanks hang clear of them)
  for (const [z0, z1, w] of [[0.86, 1.3, BW], [-0.16, 0.86, 0.27], [-1.25, -0.16, BW]]) {
    box(Bd, 2 * w, 0.035, z1 - z0, ox, [0, FP, (z0 + z1) / 2]);
    if (w === BW) for (const sd of [1, -1]) { box(Bd, 0.025, 0.07, z1 - z0, black, [sd * BW, FP - 0.035, (z0 + z1) / 2]); box(Bd, 0.027, 0.025, z1 - z0, tc, [sd * (BW + 0.002), FP - 0.012, (z0 + z1) / 2]); }
  }
  for (const sd of [1, -1]) {
  }
  for (const sd of [1, -1]) {
    add(Bd, zc(0.05, 0.14, 10), m.steel, { rot: RZ, pos: [sd * 0.33, AY + 0.1, -1.33] });
    add(Bd, zc(0.07, 0.02, 10), m.steel, { rot: RZ, pos: [sd * 0.33, AY + 0.1, -1.41] });
  }
  box(Bd, 1.0, 0.24, 0.06, ox, [0, AY + 0.1, -1.27]);
  if (!L2) box(Bd, 0.06, 0.04, 0.14, m.dark, [0, AY + 0.08, -1.36]);
  // the plough: a wedge of boiler plate over the buffer beam, hazard chevrons in the owner's colour, a white number
  add(Bd, C.hull(THREE, [[0.55, 0.64, 1.22], [-0.55, 0.64, 1.22], [0.55, RT + 0.03, 1.2], [-0.55, RT + 0.03, 1.2], [0, RT + 0.03, 1.52], [0, 0.58, 1.44]]), black, {});
  for (const sd of [1, -1]) for (const k of (L2 ? [0] : [0, 1])) add(Bd, C.cbox(K, 0.012, 0.3, 0.07, 0), tc, { pos: [sd * (0.17 + k * 0.17), 0.37, 1.335 - k * 0.075], rot: [0.12, -sd * 0.88, sd * 0.55] });
  if (!L2) { add(Bd, C.cbox(K, 0.5, 0.02, 0.16, 0), m.steel, { pos: [0, RT + 0.06, 1.36] }); }
  // ================================================================ the boiler and smokebox
  add(Bd, zc(BR, 1.0, 22), black, { rot: RZ, pos: [0, BY, 0.36] });
  add(Bd, zc(BR + 0.015, 0.3, 22), m.dark, { rot: RZ, pos: [0, BY, 1.0] });
  add(Bd, K.cyl(BR * 0.85, BR + 0.015, 0.04, seg(26, 8)), m.dark, { rot: RZ, pos: [0, BY, 1.17] });
  if (!L2) for (const z of [-0.05, 0.3, 0.65]) add(Bd, K.cyl(BR + 0.008, BR + 0.008, 0.03, seg(22, 8), true), gm, { rot: RZ, pos: [0, BY, z] });
  // the doubler patches on the barrel (oxblood primer over the old holes) and a rust run under one
  if (!L2) for (const [a, z, w] of [[0.5, 0.15, 0.18], [-0.9, 0.55, 0.14], [1.4, 0.75, 0.12]]) add(Bd, C.cbox(K, w, 0.012, w * 1.2, 0), ox, { pos: [Math.sin(a) * (BR + 0.004), BY + Math.cos(a) * (BR + 0.004), z], rot: [0, 0, -a] });
  // the boiler top, what the camera sees: chimney with its capuchon, sand box, dome, safety valves, whistle, top feed,
  // the handrails along both sides, the cyan feed pipes from the bunker
  add(Bd, K.lathe([[0.1, 0], [0.085, 0.3], [0.08, 0.42], [0.12, 0.5], [0.125, 0.56], [0.09, 0.56], [0.09, 0.45]], seg(12, 6)), black, { pos: [0, BY + BR - 0.05, 1.03] });
  if (!L2) add(Bd, C.cbox(K, 0.06, 0.06, 0.05, 0), black, { pos: [0, BY + BR + 0.54, 1.12] });
  add(Bd, C.cbox(K, 0.2, 0.1, 0.24, 0), black, { pos: [0, BY + BR + 0.02, 0.72] });               // sand box
  add(Bd, K.lathe([[0.13, 0], [0.12, 0.08], [0.09, 0.16], [0.03, 0.19], [0, 0.19]], seg(14, 6)), black, { pos: [0, BY + BR - 0.03, 0.42] });
  if (!L2) {
    for (const x of [0.045, -0.045]) add(Bd, K.cyl(0.022, 0.03, 0.1, 6), gm, { pos: [x, BY + BR + 0.04, 0.02] });
    add(Bd, K.cyl(0.012, 0.012, 0.12, 6), m.brass, { pos: [0.1, BY + BR + 0.05, 0.02] });           // the whistle (brass where it works)
    add(Bd, C.cbox(K, 0.1, 0.05, 0.08, 0), gm, { pos: [0, BY + BR + 0.02, 0.2] });                  // top feed
    for (const sd of [1, -1]) Bd.rod([sd * 0.22, BY + 0.22, 1.0], [sd * 0.22, BY + 0.22, -0.12], 0.008, m.steel, { seg: 4 });
  }
  // the smokebox door: dogs, the arc headlamp in its cage, lamp irons, a white stencilled number
  add(Bd, zc(0.08, 0.1, 12), m.dark, { rot: RZ, pos: [0, BY + 0.06, 1.23] });
  add(Bd, new THREE.CircleGeometry(0.068, seg(12, 6)), arc, { pos: [0, BY + 0.06, 1.282] });
  if (!L2) { for (const a of [-0.6, 0, 0.6]) add(Bd, C.cbox(K, 0.006, 0.14, 0.006, 0), m.dark, { pos: [Math.sin(a) * 0.05, BY + 0.06, 1.285], rot: [0, 0, a] }); for (let k = 0; k < 2; k++) add(Bd, C.cbox(K, 0.05, 0.008, 0.002, 0), white, { pos: [-0.04 + k * 0.08, BY - 0.12, 1.19] }); }
  // ================================================================ the pannier tanks: filler caps, bands, stencils
  for (const sd of [1, -1]) {
    add(Bd, C.hull(THREE, [[sd * 0.25, FP + 0.1, -0.16], [sd * 0.31, FP + 0.1, -0.16], [sd * 0.25, FP + 0.1, 0.82], [sd * 0.31, FP + 0.1, 0.82],
      [sd * 0.27, 1.12, -0.16], [sd * 0.35, 1.12, -0.16], [sd * 0.27, 1.12, 0.8], [sd * 0.35, 1.12, 0.8]]), black, {});
    if (!L2) for (const z of [0.0, 0.66]) box(Bd, 0.06, 0.1, 0.04, ox, [sd * 0.27, FP + 0.06, z]);
    if (!L2) for (const z of [0.66, 0.5]) add(Bd, C.cbox(K, 0.012, 0.3, 0.06, 0), tc, { pos: [sd * 0.335, 0.9, z], rot: [0.55, 0, -sd * 0.04] });
    add(Bd, C.cbox(K, 0.08, 0.012, 0.94, 0), soot, { pos: [sd * 0.31, 1.125, 0.32] });               // the tank tops sooted, a band across
    add(Bd, C.cbox(K, 0.086, 0.014, 0.1, 0), tc, { pos: [sd * 0.31, 1.126, 0.55] });
    if (!L2) add(Bd, C.cbox(K, 0.012, 0.016, 0.96, 0), edge, { pos: [sd * 0.352, 1.12, 0.32] });
    if (!L2) {
      add(Bd, zc(0.035, 0.04, 8), gm, { pos: [sd * 0.31, 1.14, 0.68] });
      add(Bd, C.cbox(K, 0.012, 0.2, 0.26, 0), ox, { pos: [sd * 0.338, 0.85, 0.05], rot: [0, 0, -sd * 0.04] });   // a doubler patch
      for (let k = 0; k < 3; k++) add(Bd, C.cbox(K, 0.003, 0.08, 0.04, 0), white, { pos: [sd * 0.346, 0.85, 0.28 - k * 0.06], rot: [0, 0, -sd * 0.04] });
    }
    add(Bd, K.cyl(0.018, 0.018, 1.15, 6), aeth, { rot: RZ, pos: [sd * 0.25, BY + 0.2, 0.25] });         // the aether feed
  }
  // ================================================================ the cab: sloped armour, slits, roof in the owner's colour
  const [c0, c1] = CAB;
  add(Bd, C.hull(THREE, [[BW, FP, c0], [-BW, FP, c0], [BW, FP, c1], [-BW, FP, c1], [0.42, CABH, c0 - 0.06], [-0.42, CABH, c0 - 0.06], [0.42, CABH, c1 + 0.04], [-0.42, CABH, c1 + 0.04]]), black, {});
  box(Bd, 0.86, 0.022, c0 - c1 - 0.08, soot, [0, CABH + 0.011, (c0 + c1) / 2]);
  box(Bd, 0.87, 0.026, 0.14, tc, [0, CABH + 0.012, c0 - 0.16]);
  if (!L2) for (const sd of [1, -1]) box(Bd, 0.014, 0.03, c0 - c1, edge, [sd * 0.425, CABH, (c0 + c1) / 2 - 0.01]);
  if (!L2) for (let k = 0; k < 2; k++) box(Bd, 0.05, 0.004, 0.12, white, [-0.3 + k * 0.08, CABH + 0.024, c1 + 0.35]);
  // soot along the boiler's top from the chimney back
  box(Bd, 0.18, 0.006, 1.0, soot, [0, BY + BR + 0.001, 0.45]);
  for (const sd of [1, -1]) {
    box(Bd, 0.02, 0.25, 0.5, tc, [sd * 0.475, 1.0, (c0 + c1) / 2], [0, 0, -sd * 0.08]);
    box(Bd, 0.012, 0.025, 0.3, slit, [sd * 0.45, 1.3, (c0 + c1) / 2], [0, 0, -sd * 0.08]);
    if (!L2) for (let k = 0; k < 2; k++) box(Bd, 0.003, 0.12, 0.06, white, [sd * 0.488, 1.0, (c0 + c1) / 2 + 0.04 - k * 0.09], [0, 0, -sd * 0.08]);
  }
  box(Bd, 0.5, 0.025, 0.012, slit, [0, 1.32, c0 - 0.01]);
  if (!L2) { box(Bd, 0.18, 0.05, 0.14, black, [0.25, CABH + 0.035, c1 + 0.16]); add(Bd, zc(0.04, 0.12, 8), m.dark, { pos: [-0.28, CABH + 0.06, c1 + 0.12] }); }
  // the cab's step and handrail at the back corner (a man of 0.91 climbs here: the rail stands 0.5 above the step)
  if (!L2) for (const sd of [1, -1]) { Bd.rod([sd * 0.46, FP - 0.25, c1 - 0.02], [sd * 0.46, FP + 0.5, c1 - 0.02], 0.008, m.steel, { seg: 4 }); box(Bd, 0.12, 0.012, 0.08, m.steel, [sd * 0.46, FP - 0.25, c1 - 0.02]); }
  // ================================================================ the bunker: a rack of aether canisters under a lashed tarpaulin
  add(Bd, C.hull(THREE, [[BW - 0.04, FP, c1], [-BW + 0.04, FP, c1], [BW - 0.04, FP, -1.25], [-BW + 0.04, FP, -1.25], [0.4, 1.06, c1], [-0.4, 1.06, c1], [0.4, 1.0, -1.25], [-0.4, 1.0, -1.25]]), black, {});
  for (const [x, z] of L2 ? [[-0.2, -1.0], [0.2, -1.0]] : [[-0.26, -0.98], [0, -0.98], [0.26, -0.98], [-0.13, -1.15], [0.13, -1.15]]) {
    add(Bd, zc(0.07, 0.22, 10), aeth, { pos: [x, 1.12, z] });
    if (!L2) add(Bd, K.cyl(0.074, 0.074, 0.03, seg(10, 6), true), m.dark, { pos: [x, 1.2, z] });
  }
  if (!L2) add(Bd, C.hull(THREE, [[0.42, 1.04, -0.88], [-0.42, 1.04, -0.88], [0.42, 1.04, -1.0], [-0.42, 1.04, -1.0], [0.38, 1.26, -0.9], [-0.38, 1.26, -0.9]]), m.canvas || M.cloth(0x6a6250), {});
  for (const sd of [1, -1]) add(Bd, K.ball(0.03, 6, 4), red, { pos: [sd * 0.38, 1.02, -1.27] });
  // the firebox glow under the cab (the ashpan between the frames)
  box(Bd, 0.24, 0.05, 0.3, fireB, [0, AY + 0.02, -0.45]);
  // ================================================================ the gatling cupola: a squat riveted drum, sloped roof
  // in the owner's colour, the six barrels in their mantlet, a drum feed; the hatch on top shut, lit vision slits round
  // the drum's front half, a periscope through the lid
  add(Cu, K.cyl(0.2, 0.22, 0.22, seg(18, 7)), black, { pos: [0, 0.11, 0] });
  add(Cu, K.cyl(0.11, 0.2, 0.08, seg(18, 7)), black, { pos: [0, 0.26, 0] });
  add(Cu, K.cyl(0.205, 0.205, 0.05, seg(18, 7), true), tc, { pos: [0, 0.17, 0] });
  box(Cu, 0.16, 0.12, 0.08, m.dark, [0, 0.2, 0.2]);
  if (!L2) add(Cu, zc(0.06, 0.05, 10), gm, { rot: RX_, pos: [0.11, 0.24, 0.1] });                       // the feed drum
  add(Cu, K.cyl(0.1, 0.1, 0.02, seg(12, 6), true), m.dark, { pos: [0, 0.3, -0.05] });
  add(Cu, K.cyl(0.085, 0.095, 0.025, seg(12, 6)), black, { pos: [0, 0.315, -0.05] });
  if (!L2) {
    add(Cu, K.cyl(0.03, 0.03, 0.012, 8), gm, { pos: [0, 0.333, -0.05] });                                // the lid's boss
    box(Cu, 0.1, 0.022, 0.03, gm, [0, 0.31, -0.15]);                                                    // its hinge
    for (const d of (L0 ? [-1.35, -0.95, -0.55, 0.55, 0.95, 1.35] : [-1.1, -0.6, 0.6, 1.1])) { const a = PI / 2 + d; box(Cu, 0.05, 0.016, 0.01, slit, [Math.cos(a) * 0.207, 0.19, Math.sin(a) * 0.207], [0, -a + PI / 2, 0]); }
  }
  if (L0) Cu.rod([-0.04, 0.335, -0.02], [-0.04, 0.335, 0.03], 0.005, m.steel, { seg: 3 });             // the grab handle
  // the periscope through the lid: a short square head with its lit window, turned by the idle
  const Sc = C.part(K, 'scope', {}, 'scope');
  box(Sc, 0.035, 0.07, 0.035, gm, [0, 0.035, 0]);
  if (!L2) box(Sc, 0.028, 0.016, 0.004, slit, [0, 0.055, 0.019]);
  const Br = C.part(K, 'barrels', {}, 'barrels');
  for (let i = 0; i < (L2 ? 3 : 6); i++) { const a = i / (L2 ? 3 : 6) * TAU; add(Br, K.cyl(0.011, 0.011, 0.42, 5), m.dark, { rot: RZ, pos: [Math.cos(a) * 0.034, Math.sin(a) * 0.034, 0.21] }); }
  if (!L2) for (const z of [0.18, 0.4]) add(Br, zc(0.05, 0.015, 10), gm, { rot: RZ, pos: [0, 0, z] });
  add(C.part(K, 'flash', {}, 'fl'), K.ball(0.07, 6, 4), flash, { scale: [1, 1, 1.8] });
  // ================================================================ lights, smoke, the muzzle
  K.light({ bone: 'body', pos: [0, BY + 0.06, 1.32], color: 0xe6f2ff, size: 1.2, day: 0.15, night: 1, label: 'headlamp' });
  K.light({ bone: 'body', pos: [0, AY, -0.45], color: 0x9ad8ff, size: 0.5, day: 0, night: 0.6, flicker: 0.5 });
  K.light({ bone: 'body', pos: [0, 1.15, -1.06], color: 0x48e4ff, size: 0.6, day: 0, night: 0.5 });
  K.light({ bone: 'flash', color: 0xffc070, size: 0.8, when: 'shot' });
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.02], dir: [0, 0, 1], when: 'shot', size: [0.1, 0.3], color: 0xfff0c0, weapon: 'gatling' });
  K.emit('smoke', { bone: 'body', pos: [0, BY + BR + 0.55, 1.03], rate: { idle: 1.5, walk: 8 }, life: 2.2, size: [0.12, 0.5], rise: 0.6 });
  for (const sd of [1, -1]) K.emit('steam', { bone: 'body', pos: [sd * MX, AY - 0.08, AZ[1] + ML + 0.45], dir: [sd * 0.5, -0.3, 0.6], rate: { walk: 3, idle: 0.5 }, life: 0.8, size: [0.05, 0.25] });
  K.emit('fire', { bone: 'body', pos: [0, BY + 0.3, 0.3], rate: { death: 12 }, life: 1.4, size: [0.15, 0.5] });
  K.emit('steam', { bone: 'body', pos: [0, BY + 0.3, 0.3], rate: { death: 20 }, life: 1.6, size: [0.2, 0.8] });
}
