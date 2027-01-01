// Gun Wagon (the Nightrail Syndicate, co-op mission 1): An armoured box on an oxblood underframe and two
// four-wheel bogies on the game's rails: sloped black-leaded plate with doubler patches, firing slits, the owner's
// colour as hazard bands and the turret's roof; a riveted turret forward of centre with its cannon in a recoil sleeve
// (the `aim` channel, the gun on `pitch`), and aft on the fighting deck a shut flak gun-house on its pedestal, twin
// barrels through its shield, laid by a small steam servo at its back (turned by its own channel, `aim0`, if the
// engine feeds the wagon's second turret); no crew on show, the deck hatch shut. A short donkey-engine exhaust at the
// back. `attack` (2.2 s): the shot, recoil, the car rocking on its springs, run-out. `attack_flak`
// (0.5 s loop). `death`: an ammunition blast lifts the turret off and drops it askew.
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const RT = 0.155, G = 0.47, WD = 0.24, BZ = 0.75, FY = 0.46, ROOF = 1.12;
// The turret and the flak gun-house both turn the full circle in play (the simulation turns each onto its own marks,
// all round the car), so they are set far enough apart, and the gun-house high enough on its pedestal, that the
// cannon swings under the gun-house's floor and stops short of its pedestal at every bearing (they stood 1.04 apart
// with the house level with the barrel, which ran 7 cm into it when laid aft and 11 at 16 degrees down).
const TUR = [0, ROOF, 0.4], FLK_UP = 0.1, FLK = [0, ROOF - 0.12 + FLK_UP, -0.87];

// A light four-wheel bogie for rolling stock that comes ten at a time (the library's bogie is a hero part): plate
// side frames outside the wheels with axle boxes and a leaf spring over each, the bolster across the middle, two axles
// of flanged wheels. Bones: <name>.bogie (turns on its pivot by `steer`), <name>.axle0 / axle1 (turn by `walk`).
function railBogie(K, C, name, z, lod, mats) {
  const THREE = K.THREE, R = WD / 2, wb = 0.5, seg = [12, 8, 6][lod], xo = G / 2 + 0.06;
  K.bone(name + '.bogie', { parent: 'body', pos: [0, RT, z] });
  for (const k of [0, 1]) K.bone(name + '.axle' + k, { parent: name + '.bogie', pos: [0, R, (k ? 1 : -1) * wb / 2] });
  const Bg = C.part(K, name + '.bogie', {}, name + 'B');
  for (const k of [0, 1]) {
    const Ax = C.part(K, name + '.axle' + k, {}, name + 'A' + k);
    for (const sd of [1, -1]) {
      Ax.add(K.cyl(R, R, 0.04, seg, lod === 2), mats.wheel, { rot: [0, 0, Math.PI / 2], pos: [sd * G / 2, 0, 0], uv: false });
      if (lod === 0) Ax.add(K.cyl(R + 0.018, R + 0.018, 0.012, seg, true), mats.steel, { rot: [0, 0, Math.PI / 2], pos: [sd * (G / 2 - 0.025), 0, 0], uv: false });
    }
    if (lod < 2) Ax.add(K.cyl(0.015, 0.015, G, 5), mats.steel, { rot: [0, 0, Math.PI / 2], uv: false });
  }
  for (const sd of [1, -1]) {
    Bg.add(C.cbox(K, 0.02, 0.08, wb + 0.3, 0), mats.frame, { pos: [sd * xo, R + 0.01, 0], uv: false });
    if (lod < 2) for (const k of [-1, 1]) {
      Bg.add(C.cbox(K, 0.05, 0.07, 0.07, 0), mats.dark, { pos: [sd * (xo + 0.01), R, k * wb / 2], uv: false });
      if (lod === 0) Bg.add(C.cbox(K, 0.035, 0.025, 0.22, 0), mats.steel, { pos: [sd * (xo + 0.01), R + 0.07, k * wb / 2], uv: false });
    }
  }
  Bg.add(C.cbox(K, 2 * xo + 0.04, 0.06, 0.12, 0), mats.frame, { pos: [0, R + 0.08, 0], uv: false });
}
export const meta = {
  id: 'gunwagon', name: 'Gun Wagon', kind: 'unit', faction: 'syndicate', class: 'large', radius: 1.2, height: 1.7,
  clips: {
    idle: { dur: 4, loop: true, fps: 10 },
    walk: { dur: 1, loop: true, frames: 16, dist: 1.0 },      // the body rides its springs; the wheels turn by `walk`
    attack: { dur: 2.2, loop: true, fps: 24, hit: 0 },
    attack_flak: { dur: 0.5, loop: true, fps: 30, hit: 0 },
    death: { dur: 2.5, loop: false, fps: 30 },
  },
  aim: [{ bone: 'turret', share: 1 }],
  // (the view asks up to 42 degrees down for a mark at the car's side; laid that low the barrel ran into the roof and
  // under the flak pedestal aft, so the drawn lay is held to 8 degrees down, and level at most: it fires at ground
  // only; a mark closer in is shot from the muzzle at that lay)
  pitchLim: [-0.14, 0.02],
  drivers: [{ bone: 'gun', channel: 'pitch', axis: [1, 0, 0], rate: -1 }, { bone: 'flak', channel: 'aim0', axis: [0, 1, 0], rate: 1 }],
  channels: ['aim', 'pitch', 'aim0', 'walk', 'steer'],
  trackWrap: 64,
};
for (const F of ['bf', 'br']) {
  for (const a of ['axle0', 'axle1']) meta.drivers.push({ bone: F + '.' + a, channel: 'walk', axis: [1, 0, 0], rate: 2 / WD });
  meta.drivers.push({ bone: F + '.bogie', channel: 'steer', axis: [0, 1, 0], rate: F === 'bf' ? 0.35 : -0.35 });
}

export function pose(P, clip, phase, o) {
  const B = P.B;
  if (clip === 'attack') {
    const u = phase * 2.2, r = u < 0.04 ? u / 0.04 : u < 0.16 ? 1 : 1 - smooth((u - 0.16) / 0.7);
    B.barrel.position.z -= 0.12 * r; B.flash.scale.setScalar(u < 0.08 ? 1 - u / 0.08 : 1e-4);
    B.body.rotation.x = -0.03 * Math.exp(-u * 3) * Math.sin(u * 14);
  } else B.flash.scale.setScalar(1e-4);
  if (clip === 'attack_flak') { const k = (phase * 2) % 1; B.flak_guns.position.z -= 0.03 * (k < 0.3 ? 1 - k / 0.3 : 0); B.fflash.scale.setScalar(k < 0.25 ? 1 : 1e-4); }
  else B.fflash.scale.setScalar(1e-4);
  if (clip === 'death') {
    const k = smooth(phase / 0.3), f = smooth((phase - 0.15) / 0.6);
    B.turret.position.y += 0.8 * k - 0.85 * f; B.turret.position.x += 0.4 * f; B.turret.rotation.z = 0.6 * f;
    B.body.position.y -= 0.08 * f; B.body.rotation.z = -0.06 * f;
    // the blast throws the flak gun-house over on the roof
    const g = smooth((phase - 0.05) / 0.3); B.flak.rotation.z = 1.35 * g; B.flak.rotation.x = -0.3 * g; B.flak.position.x -= 0.18 * g; B.flak.position.y -= 0.05 * g;
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L0 = lod === 0, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  // dark gunmetal with the plate's seams and rivets (projected UVs), oxblood primer, soot on top, worn bright edges
  const black = M.plate({ color: 0x7a7c80, metal: 0.4, rough: 0.55 }), ox = M.plate({ color: 0x6a2a20, metal: 0.25, rough: 0.75 });
  const soot = M.soot({ color: 0x1c1a18 }), edge = M.steel({ color: 0xb8b4aa, metal: 0.9, rough: 0.3 });
  const white = M.paint(0xd8d4c8, { team: 0 }), tc = m.platePaint, slit = M.lamp(0xffd8a0, 0.05, 0.8, { color: 0x100c08 }), red = M.glow(0xff2a10, 1.4, { night: 3 });
  const flash = M.glow(0xffc070, 3, { ao: 0 }), gmB = m.brass;
  K.bone('body');
  K.bone('turret', { parent: 'body', pos: TUR });
  K.bone('gun', { parent: 'turret', pos: [0, 0.16, 0.28] });
  K.bone('barrel', { parent: 'gun' });
  K.bone('flash', { parent: 'barrel', pos: [0, 0, 0.82] });
  K.bone('flak', { parent: 'body', pos: FLK });
  K.bone('flak_guns', { parent: 'flak', pos: [0, 0.38, 0.05] });
  K.bone('fflash', { parent: 'flak_guns', pos: [0, 0, 0.5] });
  for (const [F, z] of [['bf', BZ], ['br', -BZ]]) railBogie(K, C, F, z, lod, { wheel: M.iron({ color: 0x3c3a36, metal: 0.7, rough: 0.45 }), steel: m.steel, dark: m.dark, frame: M.plate({ color: 0x4e1914, metal: 0.2, rough: 0.8 }) });
  const Bd = C.part(K, 'body', {}, 'body'), Tu = C.part(K, 'turret', {}, 'tur'), Gn = C.part(K, 'barrel', {}, 'gun'), Fk = C.part(K, 'flak', {}, 'flk'), Fg = C.part(K, 'flak_guns', {}, 'fg');
  const PL = new Set([black, ox, tc]), add = (P, g, mat, t) => P.add(g, mat, { uv: PL.has(mat) ? 2.4 : false, ...t });
  const box = (P, w, h, d, mat, pos, rot) => add(P, C.cbox(K, w, h, d, 0), mat, { pos, rot });
  // underframe, buffers
  for (const sd of [1, -1]) box(Bd, 0.06, 0.12, 2.3, ox, [sd * 0.42, FY - 0.06, 0]);
  for (const z of [1.15, -1.15]) {
    box(Bd, 1.0, 0.16, 0.06, ox, [0, FY - 0.05, z]);
    if (!L2) for (const sd of [1, -1]) add(Bd, K.cyl(0.045, 0.045, 0.14, seg(10, 5)), m.steel, { rot: [PI / 2, 0, 0], pos: [sd * 0.3, FY - 0.04, z + Math.sign(z) * 0.1] });
  }
  // the armoured box: sloped sides and ends, the fighting deck aft lower than the turret's roof
  const w0 = 0.52, w1 = 0.4;
  add(Bd, C.hull(THREE, [[w0, FY, 1.12], [-w0, FY, 1.12], [w0, FY, -1.12], [-w0, FY, -1.12],
    [w1, ROOF, 0.9], [-w1, ROOF, 0.9], [w1, ROOF, -0.3], [-w1, ROOF, -0.3], [w1, ROOF - 0.12, -0.35], [-w1, ROOF - 0.12, -0.35], [w1, ROOF - 0.12, -1.0], [-w1, ROOF - 0.12, -1.0]]), black, {});
  for (const sd of [1, -1]) {
    // hazard bands slapped on the flanks (diagonals), a doubler patch, the firing slits
    for (const z of (L2 ? [0.6] : [0.75, 0.45])) box(Bd, 0.012, 0.42, L2 ? 0.2 : 0.09, tc, [sd * (w0 - 0.045), FY + 0.3, z], [0.5, 0, sd * -0.18]);
    if (!L2) box(Bd, 0.014, 0.2, 0.3, ox, [sd * (w0 - 0.05), FY + 0.3, -0.5], [0, 0, sd * -0.18]);
    if (L0) for (const z of [0.1, -0.2, -0.75]) box(Bd, 0.012, 0.03, 0.14, slit, [sd * (w0 - 0.07), FY + 0.5, z], [0, 0, sd * -0.18]);
  }
  add(Bd, K.cyl(0.035, 0.035, 0.35, L2 ? 4 : 6, L2), m.dark, { pos: [0.22, ROOF, -1.0] });
  add(Bd, K.ball(0.03, L2 ? 4 : 6, L2 ? 2 : 4), red, { pos: [0.36, FY + 0.12, -1.18] });
  if (!L2) {
    // the roof: a hatch, a periscope, the owner's colour slapped on the fighting deck's edge, ammunition lockers aft
    add(Bd, K.cyl(0.1, 0.1, 0.03, seg(12, 6)), m.dark, { pos: [0, ROOF + 0.015, -0.12] });
    // (the periscope low on the roof's front corner, under the cannon's sweep)
    add(Bd, C.cbox(K, 0.04, 0.05, 0.04, 0), m.dark, { pos: [0.3, ROOF + 0.025, 0.84] });
    add(Bd, C.cbox(K, 0.8, 0.02, 0.05, 0), tc, { pos: [0, ROOF - 0.11, -0.33] });
    for (const sd of [1, -1]) add(Bd, C.cbox(K, 0.16, 0.12, 0.3, 0), ox, { pos: [sd * 0.27, ROOF - 0.06, -0.85] });
    // the stencilled number on each flank, rivet lines along the plate seams, a ladder at the back, couplings
    for (const sd of [1, -1]) {
      if (L0) for (let k = 0; k < 3; k++) add(Bd, C.cbox(K, 0.004, 0.1, 0.05, 0), white, { pos: [sd * (w0 - 0.035), FY + 0.42, -0.05 - k * 0.07], rot: [0, 0, sd * -0.18] });
      add(Bd, C.cbox(K, 0.006, 0.012, 2.0, 0), m.dark, { pos: [sd * (w0 - 0.012), FY + 0.1, 0] });
      add(Bd, C.cbox(K, 0.006, 0.012, 1.7, 0), m.dark, { pos: [sd * (w1 + 0.03), ROOF - 0.12, 0.1], rot: [0, 0, sd * -0.18] });
    }
    for (const x of [-0.12, 0.12]) Bd.rod([x, FY, -1.15], [x, ROOF - 0.12, -1.02], 0.008, m.steel, { seg: 3 });
    for (const z of [1.22, -1.22]) add(Bd, K.cyl(0.02, 0.02, 0.1, 5), m.dark, { rot: [PI / 2, 0, 0], pos: [0, FY - 0.05, z + Math.sign(z) * 0.05] });
    // the turret's rivets and vision slit, the mantlet's bolts
    add(Tu, C.cbox(K, 0.2, 0.02, 0.01, 0), slit, { pos: [0, 0.24, 0.335] });
    if (L0) for (let k = 0; k < 10; k++) add(Tu, C.cbox(K, 0.012, 0.012, 0.012, 0), m.dark, { pos: [Math.cos(k / 10 * TAU) * 0.335, 0.2, Math.sin(k / 10 * TAU) * 0.335] });
  }
  // the turret: a riveted drum with a sloped roof in the owner's colour, the mantlet and cannon
  add(Tu, K.cyl(0.32, 0.35, 0.26, seg(20, 8)), black, { pos: [0, 0.13, 0] });
  add(Tu, K.cyl(0.2, 0.32, 0.1, seg(20, 8)), L2 ? tc : soot, { pos: [0, 0.31, 0] });
  if (!L2) add(Tu, K.cyl(0.335, 0.335, 0.05, seg(20, 8), true), tc, { pos: [0, 0.2, 0] });
  // soot on the roof and bright worn edges along the box's shoulders
  if (!L2) add(Bd, C.cbox(K, 0.6, 0.006, 1.1, 0), soot, { pos: [0, ROOF + 0.003, 0.3] });
  if (!L2) for (const sd of [1, -1]) box(Bd, 0.014, 0.014, 1.2, edge, [sd * w1, ROOF, 0.3]);
  box(Tu, 0.26, 0.18, 0.1, m.dark, [0, 0.16, 0.33]);
  add(Gn, K.cyl(0.05, 0.06, 0.8, seg(12, 6)), m.dark, { rot: [PI / 2, 0, 0], pos: [0, 0, 0.4] });
  if (!L2) add(Gn, K.cyl(0.075, 0.075, 0.25, seg(12, 6)), black, { rot: [PI / 2, 0, 0], pos: [0, 0, 0.12] });
  add(C.part(K, 'flash', {}, 'fl'), K.ball(0.08, 6, 4), flash, { scale: [1, 1, 1.8] });
  // the flak gun-house: a pedestal and turntable, the raked shield with a lit sight slit, cheeks and a roof plate (the
  // owner's colour on its rim), the twin barrels through the shield's slot; at its back the steam servo that lays it (a
  // cylinder, its gear case and the steam pipe down into the turntable) where a gunner stood before
  add(Fk, K.cyl(0.07, 0.12, 0.32 + FLK_UP, seg(12, 6), L2), m.dark, { pos: [0, (0.32 - FLK_UP) / 2, 0] });
  add(Fk, K.cyl(0.17, 0.17, 0.04, seg(14, 6)), black, { pos: [0, 0.3, 0.02] });
  add(Fk, L2 ? new THREE.PlaneGeometry(0.4, 0.26) : C.cbox(K, 0.4, 0.26, 0.02, 0), black, { pos: [0, 0.42, 0.18], rot: [-0.2, 0, 0], ...(L2 ? { side: "double" } : {}) });
  for (const sd of [1, -1]) box(Fk, 0.02, 0.22, 0.3, black, [sd * 0.19, 0.42, 0.03]);
  box(Fk, 0.4, 0.02, 0.28, black, [0, 0.535, 0.02], [-0.1, 0, 0]);
  if (!L2) { box(Fk, 0.41, 0.022, 0.03, tc, [0, 0.54, 0.16], [-0.1, 0, 0]); add(Fk, C.cbox(K, 0.12, 0.016, 0.01, 0), slit, { pos: [0.11, 0.5, 0.198], rot: [-0.2, 0, 0] }); }
  add(Fk, K.cyl(0.05, 0.05, 0.16, seg(10, 5)), m.dark, { pos: [0, 0.42, -0.2], rot: [0, 0, PI / 2] });
  if (!L2) {
    box(Fk, 0.1, 0.1, 0.06, gmB, [0.1, 0.42, -0.16]);
    for (const sd of [1, -1]) add(Fk, K.cyl(0.054, 0.054, 0.012, seg(10, 5)), gmB, { pos: [sd * 0.08, 0.42, -0.2], rot: [0, 0, PI / 2] });
    Fk.rod([-0.06, 0.42, -0.2], [-0.05, 0.31, -0.12], 0.012, m.steel, { seg: 4 });
  }
  for (const sd of [1, -1]) add(Fg, K.cyl(0.018, 0.018, 0.5, 6), m.dark, { rot: [PI / 2, 0, 0], pos: [sd * 0.06, 0, 0.25] });
  if (!L2) for (const sd of [1, -1]) add(Fg, K.cyl(0.028, 0.028, 0.14, 6), m.steel, { rot: [PI / 2, 0, 0], pos: [sd * 0.06, 0, 0.2] });
  add(Fg, C.cbox(K, 0.16, 0.1, 0.16, 0), m.dark, {});
  add(C.part(K, 'fflash', {}, 'ff'), K.ball(0.05, 5, 3), flash, { scale: [1.8, 1, 1.6] });
  // the deck hatch between the turret and the gun-house, shut, with its hinge and grab handle
  if (!L2) { add(Bd, K.cyl(0.075, 0.08, 0.025, seg(12, 6)), m.dark, { pos: [0, ROOF - 0.105, -0.46] }); box(Bd, 0.1, 0.015, 0.02, gmB, [0, ROOF - 0.085, -0.535]);
    if (L0) Bd.rod([-0.03, ROOF - 0.09, -0.43], [0.03, ROOF - 0.09, -0.43], 0.006, m.steel, { seg: 3 }); }
  K.light({ bone: 'flash', color: 0xffc070, size: 1, when: 'shot' });
  // muzzles for the effects layer, each tagged with the data's weapon so a shot leaves only from the gun that fired:
  // the turret's cannon, and the flak pedestal's twin barrels (the data's aa weapon, `mg`), which take turns
  K.emit('muzzle', { bone: 'flash', pos: [0, 0, 0.02], dir: [0, 0, 1], when: 'shot', size: [0.15, 0.5], color: 0xfff0c0, weapon: 'cannon' });
  for (const sd of [1, -1]) K.emit('muzzle', { bone: 'flak_guns', pos: [sd * 0.06, 0, 0.5], dir: [0, 0, 1], when: 'shot', size: [0.06, 0.18], color: 0xfff0c0, weapon: 'mg' });
  K.emit('smoke', { bone: 'body', pos: [0.22, ROOF + 0.2, -1.0], rate: 1, life: 1.5, size: [0.05, 0.2] });
  K.emit('fire', { bone: 'body', pos: [0, ROOF, 0], rate: { death: 14 }, life: 1.4, size: [0.15, 0.5] });
}
