// Syndicate Blockhouse (the Nightrail Syndicate, co-op mission 1): The strongpoint of an outpost by the
// line: a low casemate of poured stone (board-form lines, pour seams) on a battered foot, gun loops along its front, an
// iron door at the side; a flat roof slab ringed with sandbags; at its centre-front a riveted iron cupola with a heavy
// gun (the `aim` channel); a lattice lamp mast at a back corner with a caged arc lamp sweeping the ground (the lookout
// that spots hidden units) and a spotter behind sandbags at its foot; the owner's colour as a slapped-on stripe round
// the brow and the cupola's band, a stencilled number. Told from the Cannon Tower by being low, poured and sandbagged.
// `attack` (1.6 s): shot, recoil, run-out. `idle`: the lamp sweeps. Damage by stages (variants dmg1..dmg4 from 0.2,
// 0.4, 0.6, 0.8): soot over the gun loops; a corner of the roof slab blown off, its rubble at the foot; the arc lamp
// smashed and dark, fires on the roof (parts/concord_town.js ruin); the cupola holed and black heaps. `death`: the
// cupola is blown off its ring and drops askew on the roof (the effects layer sinks the whole).
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const W = 1.2, D = 1.0, H = 0.85, CUP = [0, H + 0.1, 0.25], MAST = [-0.95, 0, -0.85];

export const meta = {
  id: 'blockhouse', name: 'Syndicate Blockhouse', kind: 'building', faction: 'syndicate', class: 'building-large', size: 3, radius: 1.35, height: 2.4,
  clips: {
    idle: { dur: 8, loop: true, fps: 10 },
    attack: { dur: 1.6, loop: true, fps: 24, hit: 0 },
    death: { dur: 1.6, loop: false, fps: 24 },
  },
  variants: C.DMG.slice(),
  aim: ['turret'],
  drivers: [{ bone: 'gun', channel: 'pitch', axis: [1, 0, 0], rate: -1 }],
  channels: ['aim', 'pitch'],
};

export function pose(P, clip, phase, o) {
  const B = P.B, t = (o && o.t) || 0;
  B.lamp.rotation.y = 0.9 * Math.sin(t * 0.8) + 0.6;
  if (clip === 'attack') {
    const u = phase * 1.6, r = u < 0.04 ? u / 0.04 : u < 0.14 ? 1 : 1 - smooth((u - 0.14) / 0.6);
    B.barrel.position.z -= 0.14 * r; B.flash.scale.setScalar(u < 0.08 ? 1 - u / 0.08 : 1e-4);
  } else B.flash.scale.setScalar(1e-4);
  if (clip === 'death') {
    const up = smooth(phase / 0.25), dn = smooth((phase - 0.25) / 0.45);
    B.turret.position.y += 0.7 * up - 0.75 * dn; B.turret.position.x += 0.35 * dn; B.turret.rotation.z = -0.7 * dn; B.turret.rotation.x = 0.3 * up;
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  const conc = M.stone({ color: 0x8c8a84, rough: 0.95 }), iron = M.plate({ color: 0x6a6c70, metal: 0.45, rough: 0.55 });
  const tc = m.paint, loop = M.lamp(0xffd8a0, 0.05, 0.8, { color: 0x100c08 }), arc = M.lamp(0xe6f2ff, 0.4, 3.5), flash = M.glow(0xffc070, 3, { ao: 0 });
  K.bone('base');
  K.bone('turret', { parent: 'base', pos: CUP });
  K.bone('gun', { parent: 'turret', pos: [0, 0.2, 0.3] });
  K.bone('barrel', { parent: 'gun' });
  K.bone('flash', { parent: 'barrel', pos: [0, 0, 0.75] });
  K.bone('lamp', { parent: 'base', pos: [MAST[0], 2.3, MAST[2]] });
  const Bs = C.part(K, 'base', {}, 'base'), Tu = C.part(K, 'turret', {}, 'tur'), Gn = C.part(K, 'barrel', {}, 'gun'), Lp = C.part(K, 'lamp', {}, 'lamp');
  // stone and plate get projected UVs, so their joints, seams and rivets show from the game camera
  const PL = new Set([conc, iron]), add = (P, g, mat, t) => P.add(g, mat, { uv: PL.has(mat) ? 1.8 : false, ...t });
  // the casemate on its battered foot, the roof slab, the brow stripe, loops and door
  add(Bs, C.hull(THREE, [[W + 0.12, 0, D + 0.12], [-W - 0.12, 0, D + 0.12], [W + 0.12, 0, -D - 0.12], [-W - 0.12, 0, -D - 0.12],
    [W, 0.3, D], [-W, 0.3, D], [W, 0.3, -D], [-W, 0.3, -D]]), conc, {});
  add(Bs, C.cbox(K, 2 * W, H - 0.3, 2 * D, 0), conc, { pos: [0, 0.3 + (H - 0.3) / 2, 0] });
  add(Bs, C.cbox(K, 2 * W + 0.1, 0.1, 2 * D + 0.1, 0), conc, { pos: [0, H + 0.05, 0] });
  add(Bs, C.cbox(K, 2 * W + 0.02, 0.08, 2 * D + 0.02, 0), tc, { pos: [0, H - 0.12, 0] });
  for (const x of [-0.8, -0.4, 0.4, 0.8]) add(Bs, C.cbox(K, 0.18, 0.06, 0.02, 0), loop, { pos: [x, 0.55, D + 0.005] });
  add(Bs, C.cbox(K, 0.02, 0.5, 0.3, 0), iron, { pos: [W + 0.005, 0.25 + 0.3, -0.3] });
  if (!L2) for (let i = 0; i < 4; i++) add(Bs, C.cbox(K, 0.012, 0.18, 0.012, 0), m.cream, { pos: [W + 0.01, 0.55, 0.15 + i * 0.07] });
  // sandbags round the roof's edge (a gap at the front for the gun) and round the spotter
  if (!L2) {
    for (const [x, z, a, l] of [[0, -D + 0.08, 0, 2 * W - 0.2], [-W + 0.08, 0, PI / 2, 2 * D - 0.2], [W - 0.08, 0, PI / 2, 2 * D - 0.2], [-0.75, D - 0.08, 0, 0.7], [0.75, D - 0.08, 0, 0.7]])
      C.sandbags(K, 'base', { length: l, rows: 2, pos: [x, H + 0.1, z], rot: [0, a, 0] });
  } else for (const [x, z, w, d] of [[0, -D + 0.08, 2 * W, 0.14], [-W + 0.08, 0, 0.14, 2 * D], [W - 0.08, 0, 0.14, 2 * D]]) add(Bs, C.cbox(K, w, 0.1, d, 0), m.canvas, { pos: [x, H + 0.15, z] });
  // the cupola, its band in the owner's colour, the gun
  add(Tu, K.cyl(0.36, 0.4, 0.3, seg(20, 8)), iron, { pos: [0, 0.15, 0] });
  add(Tu, new THREE.SphereGeometry(0.36, seg(20, 8), seg(8, 3), 0, TAU, 0, PI / 2), iron, { pos: [0, 0.3, 0], scale: [1, 0.45, 1] });
  add(Tu, K.cyl(0.405, 0.405, 0.07, seg(20, 8), true), tc, { pos: [0, 0.22, 0] });
  add(Gn, K.cyl(0.055, 0.065, 0.72, seg(12, 6)), m.dark, { rot: [PI / 2, 0, 0], pos: [0, 0, 0.36] });
  add(C.part(K, 'flash', {}, 'fl'), K.ball(0.08, 6, 4), flash, { scale: [1, 1, 1.8] });
  // the lamp mast: a lattice pole, the caged arc lamp, a spotter at its foot, a flag
  for (const [dx, dz] of [[0.08, 0.08], [-0.08, 0.08], [0.08, -0.08], [-0.08, -0.08]]) Bs.rod([MAST[0] + dx * 1.6, H + 0.1, MAST[2] + dz * 1.6], [MAST[0] + dx * 0.6, 2.25, MAST[2] + dz * 0.6], 0.015, iron, { seg: 4 });
  if (!L2) for (let y = H + 0.3; y < 2.2; y += 0.3) add(Bs, C.cbox(K, 0.2 - (y - H) * 0.06, 0.012, 0.2 - (y - H) * 0.06, 0), iron, { pos: [MAST[0], y, MAST[2]] });
  add(Lp, K.cyl(0.08, 0.1, 0.14, seg(12, 6)), iron, { rot: [PI / 2, 0, 0] });
  add(Lp, new THREE.CircleGeometry(0.075, seg(12, 6)), arc, { pos: [0, 0, 0.071], unless: 'dmg3' });
  add(Lp, new THREE.CircleGeometry(0.075, seg(12, 6)), m.soot, { pos: [0, 0, 0.071], variant: 'dmg3' });
  // the stages of damage: soot over the loops; the roof's front-left corner blown off and its rubble; the cupola holed
  if (!L2) for (const x of [-0.8, 0.4]) add(Bs, new THREE.PlaneGeometry(0.3, 0.4), m.sootStain, { pos: [x, 0.75, D + 0.012], variant: x < 0 ? 'dmg1' : 'dmg2' });
  add(Bs, C.cbox(K, 0.42, 0.3, 0.36, 0), m.soot, { pos: [-W + 0.15, H - 0.05, D - 0.12], variant: 'dmg2' });
  add(Bs, new THREE.IcosahedronGeometry(0.3, 0).scale(1.3, 0.45, 1), conc, { pos: [-W + 0.12, 0.1, D + 0.2], variant: 'dmg2' });
  if (!L2) for (let k = 0; k < 3; k++) add(Bs, C.cbox(K, 0.12, 0.08, 0.1, 0), conc, { pos: [-W + 0.35 - k * 0.15, 0.05, D + 0.4 + k * 0.03], rot: [0, k, 0], variant: 'dmg2' });
  add(Tu, C.cbox(K, 0.2, 0.16, 0.06, 0), m.soot, { pos: [0.22, 0.3, 0.24], rot: [0, 0.7, 0], variant: 'dmg4' });
  C.ruin(K, 'base', { size: 3, fires: [[0.6, H + 0.15, -0.45], [-0.6, H + 0.15, 0.4]], name: 'ruin' });
  C.figCrew(K, 'base', { name: 'spot', pos: [MAST[0] + 0.35, H + 0.1, MAST[2] + 0.3], rot: [0, 0.6, 0], ghost: L2 });
  add(Bs, C.cbox(K, 0.3, 0.12, 0.005, 0), tc, { pos: [MAST[0] + 0.15, 2.0, MAST[2]] });
  K.light({ bone: 'lamp', pos: [0, 0, 0.1], color: 0xe6f2ff, size: 1.0, day: 0.1, night: 1, label: 'arc lamp', unless: 'dmg3' });
  K.light({ bone: 'flash', color: 0xffc070, size: 1, when: 'shot' });
}
