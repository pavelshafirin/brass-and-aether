// Aether Wagon (the Nightrail Syndicate, co-op mission 1): A tank wagon of smuggled liquid aether: a long
// riveted barrel with domed ends strapped down to timber saddles on an oxblood underframe, two four-wheel bogies on
// the game's rails (gauge 0.47, rail top 0.155), the owner's colour as hazard bands round the barrel, cyan aether
// glowing in the sight glasses, a catwalk and filler hatches on top, buffers and chain couplings, a red tail lamp.
// A plain, heavy thing, so the engine and the gun wagon stand out in the train. The bogies' wheels turn with the
// `walk` channel (tiles covered) and the bogies swing on curves with `steer`. `death`: the barrel splits along a seam (and its aether spreads in a glowing pool under it)
// in a burst of cyan, the wagon sags on its frame; the spilt aether lies as a wet dark sheen with a faint glow, a thin mist lifting off it.
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const RT = 0.155, G = 0.47, WD = 0.24, BZ = 0.75;       // rail top, gauge, bogie wheel diameter, bogie centres (z)
const FY = 0.46, BAR = 0.4, BAY = FY + 0.07 + BAR, BL = 1.9;   // frame top, barrel radius, barrel axis, barrel length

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
  id: 'wagon', name: 'Aether Wagon', kind: 'unit', faction: 'syndicate', class: 'large', radius: 1.2, height: 1.3,
  clips: {
    idle: { dur: 4, loop: true, fps: 10 },
    walk: { dur: 1, loop: true, frames: 16, dist: 1.0 },      // the body rides its springs; the wheels turn by `walk`
    death: { dur: 2.5, loop: false, fps: 30 },
  },
  drivers: [],
  channels: ['walk', 'steer'],
  trackWrap: 64,
};
for (const F of ['bf', 'br']) {
  for (const a of ['axle0', 'axle1']) meta.drivers.push({ bone: F + '.' + a, channel: 'walk', axis: [1, 0, 0], rate: 2 / WD });
  meta.drivers.push({ bone: F + '.bogie', channel: 'steer', axis: [0, 1, 0], rate: F === 'bf' ? 0.35 : -0.35 });
}

export function pose(P, clip, phase, o) {
  const B = P.B;
  if (clip === 'death') {
    const k = smooth(phase / 0.3), f = smooth((phase - 0.2) / 0.6);
    B.barrel.scale.set(1 + 0.12 * k, 1 - 0.1 * f, 1); B.body.position.y -= 0.12 * f; B.body.rotation.z = 0.08 * f;
    B.pool.scale.setScalar(Math.max(1e-4, smooth((phase - 0.15) / 0.7)));
  } else B.pool.scale.setScalar(1e-4);
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L0 = lod === 0, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  // dark gunmetal with the plate's seams and rivets (projected UVs), oxblood primer, soot on top, worn bright edges
  const black = M.plate({ color: 0x7a7c80, metal: 0.4, rough: 0.55 }), ox = M.plate({ color: 0x6a2a20, metal: 0.25, rough: 0.75 });
  const soot = M.soot({ color: 0x1c1a18 }), edge = M.steel({ color: 0xb8b4aa, metal: 0.9, rough: 0.3 });
  const white = M.paint(0xd8d4c8, { team: 0 }), tc = m.platePaint, aeth = M.glow(0x48e4ff, 3.6, { night: 7 }), red = M.glow(0xff2a10, 1.4, { night: 3 });
  K.bone('body');
  K.bone('pool', { pos: [0.15, 0.015, 0] });             // the spilt aether, spreading on the ground in death
  K.bone('barrel', { parent: 'body', pos: [0, BAY, 0] });
  for (const [F, z] of [['bf', BZ], ['br', -BZ]]) railBogie(K, C, F, z, lod, { wheel: M.iron({ color: 0x3c3a36, metal: 0.7, rough: 0.45 }), steel: m.steel, dark: m.dark, frame: M.plate({ color: 0x4e1914, metal: 0.2, rough: 0.8 }) });
  const Bd = C.part(K, 'body', {}, 'body'), Ba = C.part(K, 'barrel', {}, 'brl');
  const PL = new Set([black, ox, tc]), add = (P, g, mat, t) => P.add(g, mat, { uv: PL.has(mat) ? 2.4 : false, ...t });
  const box = (P, w, h, d, mat, pos, rot) => add(P, C.cbox(K, w, h, d, 0), mat, { pos, rot });
  // the underframe: two solebars, headstocks with buffers and couplings, the timber saddles and their straps
  for (const sd of [1, -1]) box(Bd, 0.06, 0.12, 2.3, ox, [sd * 0.42, FY - 0.06, 0]);
  box(Bd, 0.9, 0.05, 2.3, ox, [0, FY - 0.01, 0]);
  for (const z of [1.15, -1.15]) {
    box(Bd, 1.0, 0.16, 0.06, ox, [0, FY - 0.05, z]);
    if (!L2) for (const sd of [1, -1]) add(Bd, K.cyl(0.045, 0.045, 0.14, seg(10, 5)), m.steel, { rot: [PI / 2, 0, 0], pos: [sd * 0.3, FY - 0.04, z + Math.sign(z) * 0.1] });
    box(Bd, 0.06, 0.04, 0.12, m.dark, [0, FY - 0.05, z + Math.sign(z) * 0.09]);
  }
  for (const z of [0.55, -0.55]) {
    box(Bd, 0.86, 0.14, 0.16, m.woodDark, [0, FY + 0.07, z]);
    if (L0) add(Bd, K.cyl(BAR + 0.012, BAR + 0.012, 0.04, seg(24, 8), true), m.dark, { rot: [PI / 2, 0, 0], pos: [0, BAY, z] });
  }
  // the barrel: domed ends, the owner's hazard bands, sight glasses, hatches, relief valve, the catwalk
  add(Ba, K.cyl(BAR, BAR, BL - 0.3, seg(28, 8)), black, { rot: [PI / 2, 0, 0] });
  for (const sd of [1, -1]) add(Ba, new THREE.SphereGeometry(BAR, seg(28, 8), seg(10, 4), 0, TAU, 0, PI / 2), black, { rot: [sd * PI / 2, 0, 0], pos: [0, 0, sd * (BL / 2 - 0.15)], scale: [1, 0.38, 1] });
  for (const z of [0.25, -0.25]) add(Ba, K.cyl(BAR + 0.008, BAR + 0.008, 0.12, seg(28, 8), true), tc, { rot: [PI / 2, 0, 0], pos: [0, 0, z] });
  for (const sd of [1, -1]) for (const z of [0.72, -0.72]) {
    add(Ba, K.cyl(0.025, 0.025, 0.3, L2 ? 4 : 6, L2), aeth, { pos: [sd * (BAR + 0.03), -0.05, z] });
    if (L0) box(Ba, 0.01, 0.34, 0.06, m.dark, [sd * (BAR + 0.055), -0.05, z]);
  }
  if (!L2) for (const z of [0.42, -0.42]) add(Ba, K.cyl(0.09, 0.1, 0.08, seg(12, 5)), m.dark, { pos: [0, BAR + 0.02, z] });
  if (!L2) add(Ba, K.cyl(0.03, 0.04, 0.12, 6), m.steel, { pos: [0, BAR + 0.06, 0] });
  if (!L2) { box(Ba, 0.26, 0.02, 1.4, m.dark, [0, BAR + 0.03, 0]); for (const sd of [1, -1]) box(Ba, 0.012, 0.012, 1.4, m.steel, [sd * 0.14, BAR + 0.2, 0]); }
  add(Bd, K.ball(0.03, L2 ? 4 : 6, L2 ? 2 : 4), red, { pos: [0.36, FY + 0.12, -1.2] });
  // soot along the barrel's crown (the engine's smoke), bright worn edges on the solebars
  add(Ba, C.cbox(K, 0.3, 0.006, BL - 0.4, 0), soot, { pos: [0, BAR + 0.002, 0] });
  if (L0) for (const sd of [1, -1]) box(Bd, 0.012, 0.012, 2.3, edge, [sd * 0.452, FY, 0]);
  if (!L2) {
    // the straps over the barrel at the saddles, the brake wheel on its column, chain couplings, the catwalk's ladder
    if (L0) for (const z of [0.55, -0.55]) add(Ba, K.cyl(BAR + 0.014, BAR + 0.014, 0.035, seg(24, 8), true), m.steel, { rot: [PI / 2, 0, 0], pos: [0, 0, z] });
    Bd.rod([-0.36, FY, -1.12], [-0.36, FY + 0.45, -1.12], 0.012, m.dark, { seg: 4 });
    add(Bd, K.cyl(0.08, 0.08, 0.015, seg(12, 6), true), m.dark, { pos: [-0.36, FY + 0.46, -1.12] });
    for (const z of [1.22, -1.22]) add(Bd, K.cyl(0.02, 0.02, 0.1, 5), m.dark, { rot: [PI / 2, 0, 0], pos: [0, FY - 0.05, z + Math.sign(z) * 0.05] });
    for (const k of [0, 1]) Bd.rod([0.3 + k * 0.1, FY, 1.13], [0.3 + k * 0.1, BAY + BAR, 0.95], 0.008, m.steel, { seg: 3 });
    // seam bands and the end rings of the barrel; a white stencilled number and the owner's band on each end
    if (L0) for (const z of [0.85, -0.85]) add(Ba, K.cyl(BAR + 0.006, BAR + 0.006, 0.02, seg(24, 8), true), m.dark, { rot: [PI / 2, 0, 0], pos: [0, 0, z] });
    for (const sd of [1, -1]) for (let k = 0; k < 3; k++) add(Ba, C.cbox(K, 0.004, 0.1, 0.05, 0), white, { pos: [sd * (BAR + 0.004), 0.12, -0.05 + k * 0.07] });
    // the drain cock under the belly, a doubler patch and a rust run
    add(Ba, K.cyl(0.025, 0.025, 0.12, 6), m.dark, { pos: [0, -BAR - 0.04, 0] });
    add(Ba, C.cbox(K, 0.2, 0.2, 0.012, 0), ox, { pos: [0.29, -0.28, 0.0], rot: [0, PI / 2, 0.8] });
  }
  K.light({ bone: 'barrel', pos: [0, 0, 0], color: 0x48e4ff, size: 0.8, day: 0, night: 0.45 });
  // the pool: spilt aether is no paint. A wet sheen on the ground, dark and glossy (it takes the sky and the fires),
  // in a few overlapping lobes, a faint cold glow in it that is strongest where it lies deepest, and a thin glowing mist
  // lifting off it (below). (A flat bright-cyan disc 2.5 across read as a puddle of paint.)
  const Pl = C.part(K, 'pool', {}, 'pool');
  const wet = M.custom({ name: 'wagon.wet', color: 0x0e1c20, rough: 0.06, metal: 0.6, emissive: 0x2a9fb8, glow: 0.12, night: 0.5, grime: 0, ao: 0, flat: true });
  for (const [x, z, r, sx] of [[0, 0, 0.8, 1.2], [0.55, 0.2, 0.45, 1], [-0.5, -0.15, 0.4, 1.1], [0.1, -0.35, 0.35, 1.3]].slice(0, L2 ? 1 : 4))
    Pl.add(new THREE.CircleGeometry(r, L2 ? 6 : 12).scale(sx, 1, 0.8), wet, { uv: false, rot: [-PI / 2, 0, 0], pos: [x, 0.002 * (1 + Math.abs(x)), z] });
  if (!L2) Pl.add(new THREE.CircleGeometry(0.3, 10), M.glow(0x6ad8ec, 0.35, { night: 1.3 }), { uv: false, rot: [-PI / 2, 0, 0], pos: [0.15, 0.006, 0.05] });
  K.emit('smoke', { bone: 'pool', pos: [0, 0.05, 0], rate: { death: 9 }, life: 3, speed: 0.04, spread: 0.5, rise: 0.06, size: [0.12, 0.5], color: 0x7ad8e6, color2: 0xc8f2f6, alpha: 0.1, label: 'aether mist' });
  K.emit('motes', { bone: 'barrel', pos: [0, 0.2, 0], rate: { death: 30 }, life: 1.6, size: [0.06, 0.2], color: 0x48e4ff });
}
