// Syndicate Blockhouse (the Nightrail Syndicate, co-op mission 1): The strongpoint of an outpost by the
// line: a low casemate of poured stone (board-form lines, pour seams) on a battered foot, gun loops along its front, an
// iron door at the side; a flat roof slab ringed with sandbags; at its centre-front a riveted iron cupola with a heavy
// gun (the `aim` channel); a lattice lamp mast at a back corner with a caged arc lamp sweeping the ground (the lookout
// that spots hidden units) and a hooded roof hatch behind sandbags at its foot (no figures, 30 Dec); the owner's colour as a slapped-on stripe round
// the brow and the cupola's band, a stencilled number. Told from the Cannon Tower by being low, poured and sandbagged.
// `attack` (1.6 s): shot, recoil, run-out. `idle`: the lamp sweeps. Damage by stages (variants dmg1..dmg4 from 0.2,
// 0.4, 0.6, 0.8): soot over the gun loops; a corner of the roof slab blown off, its rubble at the foot; the arc lamp
// smashed and dark, fires on the roof (parts/concord_town.js ruin); the cupola holed and black heaps. `death`: the
// cupola is blown off its ring and drops askew on the roof (the effects layer sinks the whole).
// n-wing (dressed): the walls are poured in bays between buttress ribs, the board-form lines and pour seams cast in;
// each gun loop has a concrete visor over it; the roof slab is tarred, with a drain, ventilators and a stove pipe, an
// ammunition hatch and a stack of shell boxes; the bags are hessian brown, not white; the cupola has a riveted skirt,
// a periscope and a hood over the gun; a coil of barbed wire on stakes runs along the front at the foot.
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
const lerp = (a, b, t) => a + (b - a) * t;
const W = 1.2, D = 1.0, H = 0.85, RISE = 0.08, CUP = [0, H + 0.1 + RISE, 0.25], MAST = [-0.95, 0, -0.85];

export const meta = {
  id: 'blockhouse', name: 'Syndicate Blockhouse', kind: 'building', faction: 'syndicate', class: 'building-large', size: 3, radius: 1.35, height: 2.4,
  clips: {
    idle: { dur: 8, loop: true, fps: 10 },
    attack: { dur: 1.6, loop: true, fps: 24, hit: 0 },
    death: { dur: 1.6, loop: false, fps: 24 },
  },
  variants: C.DMG.slice(),
  aim: ['turret'],
  // (the lay swept clean of the roof's sandbags, ventilators, stove pipe and stores all round, down to 7 degrees: see
  // build's RISE; a mark closer than the range is shot from the muzzle at that lay)
  pitchLim: [-0.12, 0.35],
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
  // n-wing: the hessian of the sandbags darker and browner than the parts' pale canvas (every sandbag part recorded
  // while this model builds passes through here)
  { const m0 = K.mesh; K.mesh = function (g, mat, o2) { if (o2 && /sandbags/.test(o2.label || '') && g && g.attributes && g.attributes.color) { const Cc = g.attributes.color; for (let i = 0; i < Cc.count; i++) Cc.setXYZ(i, Cc.getX(i) * 0.66, Cc.getY(i) * 0.58, Cc.getZ(i) * 0.46); Cc.needsUpdate = true; } return m0.call(this, g, mat, o2); }; }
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
  // n-wing: buttress ribs dividing the walls into bays, a pour seam round each bay, the board-form lines between
  {
    const ribs = [[-W, D, 0], [-0.6, D, 0], [0, D, 0], [0.6, D, 0], [W, D, 0], [-W, -D, 0], [-0.4, -D, 0], [0.4, -D, 0], [W, -D, 0], [-W, 0, 1], [W, 0, 1]];
    for (const [x, z, side] of ribs) {
      const sx = side ? Math.sign(x) : 0, sz = side ? 0 : Math.sign(z);
      add(Bs, C.hull(THREE, [[x - 0.06 * (1 - Math.abs(sx)), 0.28, z - 0.06 * (1 - Math.abs(sz))], [x + 0.06 * (1 - Math.abs(sx)), 0.28, z + 0.06 * (1 - Math.abs(sz))], [x - 0.06 * (1 - Math.abs(sx)), H, z - 0.06 * (1 - Math.abs(sz))], [x + 0.06 * (1 - Math.abs(sx)), H, z + 0.06 * (1 - Math.abs(sz))],
        [x - 0.06 * (1 - Math.abs(sx)) + sx * 0.12, 0.28, z - 0.06 * (1 - Math.abs(sz)) + sz * 0.12], [x + 0.06 * (1 - Math.abs(sx)) + sx * 0.12, 0.28, z + 0.06 * (1 - Math.abs(sz)) + sz * 0.12], [x - 0.06 * (1 - Math.abs(sx)) + sx * 0.04, H, z - 0.06 * (1 - Math.abs(sz)) + sz * 0.04], [x + 0.06 * (1 - Math.abs(sx)) + sx * 0.04, H, z + 0.06 * (1 - Math.abs(sz)) + sz * 0.04]]), conc, {});
    }
    if (!L2) {
      // the board-form lines (darker grooves where the shutter boards met) and a pour seam at mid height
      const seam = M.stone({ color: 0x5c5a56, rough: 1 });
      for (const y of [0.42, 0.62]) { add(Bs, C.cbox(K, 2 * W + 0.004, 0.012, 0.004, 0), seam, { pos: [0, y, D + 0.002] }); add(Bs, C.cbox(K, 2 * W + 0.004, 0.012, 0.004, 0), seam, { pos: [0, y, -D - 0.002] }); add(Bs, C.cbox(K, 0.004, 0.012, 2 * D + 0.004, 0), seam, { pos: [W + 0.002, y, 0] }); add(Bs, C.cbox(K, 0.004, 0.012, 2 * D + 0.004, 0), seam, { pos: [-W - 0.002, y, 0] }); }
    }
    // a visor of poured concrete over each loop
    for (const x of [-0.8, -0.4, 0.4, 0.8]) add(Bs, C.hull(THREE, [[x - 0.14, 0.62, D], [x + 0.14, 0.62, D], [x - 0.14, 0.68, D], [x + 0.14, 0.68, D], [x - 0.12, 0.63, D + 0.1], [x + 0.12, 0.63, D + 0.1], [x - 0.12, 0.66, D + 0.1], [x + 0.12, 0.66, D + 0.1]]), conc, {});
    // the iron door's frame and steps
    add(Bs, C.cbox(K, 0.03, 0.56, 0.38, 0), iron, { pos: [W + 0.012, 0.56, -0.3] });
    for (let k = 0; k < 2; k++) add(Bs, C.cbox(K, 0.12 - k * 0.04, 0.08, 0.42, 0), conc, { pos: [W + 0.14 - k * 0.04, 0.04 + k * 0.08 + 0.2, -0.3] });
  }
  // n-wing: the roof: a tarred skin over the slab, a drain, two ventilators, a stove pipe, the ammunition hatch, shell boxes
  {
    const tar = M.custom({ name: 'blockhouse.tar', color: 0x34322e, rough: 0.85, layer: 'rough', bump: 1 });
    add(Bs, C.cbox(K, 2 * W - 0.1, 0.01, 2 * D - 0.1, 0), tar, { pos: [0, H + 0.105, 0] });
    if (!L2) {
      for (const [x, z] of [[0.75, -0.55], [-0.45, -0.78]]) { add(Bs, K.cyl(0.05, 0.05, 0.16, seg(10, 6)), iron, { pos: [x, H + 0.19, z] }); add(Bs, K.cyl(0.08, 0.06, 0.05, seg(10, 6)), iron, { pos: [x, H + 0.29, z] }); }
      add(Bs, K.cyl(0.03, 0.03, 0.45, seg(8, 5)), m.dark, { pos: [0.96, H + 0.33, 0.8] });
      add(Bs, K.cyl(0.05, 0.03, 0.05, seg(8, 5)), m.dark, { pos: [0.96, H + 0.57, 0.8] });
      add(Bs, C.cbox(K, 0.34, 0.05, 0.26, 0.01), iron, { pos: [-0.75, H + 0.135, 0.3] });
      add(Bs, C.cbox(K, 0.3, 0.01, 0.02, 0), m.dark, { pos: [-0.75, H + 0.162, 0.3] });
      for (let k = 0; k < 5; k++) add(Bs, C.cbox(K, 0.16, 0.08, 0.1, 0.006), m.woodDark || m.wood, { pos: [0.55 + (k % 3) * 0.17, H + 0.15 + Math.floor(k / 3) * 0.08, -0.1 + (k % 2) * 0.02], rot: [0, (k % 2) * 0.1, 0] });
      add(Bs, C.cbox(K, 0.08, 0.04, 0.08, 0), m.dark, { pos: [W - 0.15, H + 0.12, -D + 0.25] });
    }
  }
  // n-wing: a coil of barbed wire on iron stakes along the front, a little out from the foot
  if (!L2) {
    const n = lod ? 70 : 140, pts = []; for (let i = 0; i <= n; i++) { const t = i / n, x = lerp(-W - 0.1, W + 0.1, t), a = t * 34 * TAU; pts.push([x + Math.cos(a) * 0.015, 0.09 + Math.sin(a) * 0.08, D + 0.42 + Math.cos(a) * 0.08]); }
    Bs.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n * 2, 0.005, 3, false), m.dark, { uv: false });
    for (let k = 0; k < 6; k++) Bs.rod([lerp(-W, W, k / 5), 0, D + 0.42], [lerp(-W, W, k / 5) + 0.02, 0.22, D + 0.44], 0.008, m.dark, { seg: 3 });
  }
  // sandbags round the roof's edge (a gap at the front for the gun) and round the hatch
  if (!L2) {
    for (const [x, z, a, l] of [[0, -D + 0.08, 0, 2 * W - 0.2], [-W + 0.08, 0, PI / 2, 2 * D - 0.2], [W - 0.08, 0, PI / 2, 2 * D - 0.2], [-0.75, D - 0.08, 0, 0.7], [0.75, D - 0.08, 0, 0.7]])
      C.sandbags(K, 'base', { length: l, rows: 2, pos: [x, H + 0.1, z], rot: [0, a, 0] });
  } else for (const [x, z, w, d] of [[0, -D + 0.08, 2 * W, 0.14], [-W + 0.08, 0, 0.14, 2 * D], [W - 0.08, 0, 0.14, 2 * D]]) add(Bs, C.cbox(K, w, 0.1, d, 0), m.canvas, { pos: [x, H + 0.15, z] });
  // the cupola, its band in the owner's colour, the gun; it turns on a low iron ring RISE over the roof (on the roof
  // itself the gun's lay was level with the sandbags, the ventilators and the stove pipe, and ran 4 cm into them)
  add(Bs, K.cyl(0.38, 0.42, RISE + 0.02, seg(20, 8)), iron, { pos: [CUP[0], H + 0.1 + RISE / 2 - 0.01, CUP[2]] });
  add(Tu, K.cyl(0.36, 0.4, 0.3, seg(20, 8)), iron, { pos: [0, 0.15, 0] });
  add(Tu, new THREE.SphereGeometry(0.36, seg(20, 8), seg(8, 3), 0, TAU, 0, PI / 2), iron, { pos: [0, 0.3, 0], scale: [1, 0.45, 1] });
  add(Tu, K.cyl(0.405, 0.405, 0.07, seg(20, 8), true), tc, { pos: [0, 0.22, 0] });
  // n-wing: the cupola's riveted skirt, a periscope and a hood over the gun
  if (!L2) { for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; add(Tu, K.ball(0.009, 4, 3), m.dark, { pos: [Math.sin(a) * 0.402, 0.08, Math.cos(a) * 0.402] }); }
    add(Tu, K.cyl(0.025, 0.025, 0.14, 6), iron, { pos: [-0.14, 0.46, -0.08] }); add(Tu, C.cbox(K, 0.05, 0.04, 0.07, 0), iron, { pos: [-0.14, 0.54, -0.06] }); }
  add(Tu, C.hull(THREE, [[-0.16, 0.08, 0.3], [0.16, 0.08, 0.3], [-0.16, 0.34, 0.28], [0.16, 0.34, 0.28], [-0.13, 0.12, 0.44], [0.13, 0.12, 0.44], [-0.13, 0.3, 0.42], [0.13, 0.3, 0.42]]), iron, {});
  add(Gn, K.cyl(0.055, 0.065, 0.72, seg(12, 6)), m.dark, { rot: [PI / 2, 0, 0], pos: [0, 0, 0.36] });
  add(C.part(K, 'flash', {}, 'fl'), K.ball(0.08, 6, 4), flash, { scale: [1, 1, 1.8] });
  // the lamp mast: a lattice pole, the caged arc lamp, a flag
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
  // (30 Dec, the owner: no figures; the lookout on the roof went) a hooded roof hatch where he stood, the lamp worked from inside
  add(Bs, C.cbox(K, 0.26, 0.08, 0.26, 0), m.dark, { pos: [MAST[0] + 0.35, H + 0.04, MAST[2] + 0.3], unless: 'dmg4' });
  if (!L2) add(Bs, C.cbox(K, 0.28, 0.025, 0.2, 0), m.plateGrey || m.dark, { pos: [MAST[0] + 0.35, H + 0.17, MAST[2] + 0.2], rot: [-1.1, 0, 0], unless: 'dmg4' });
  add(Bs, C.cbox(K, 0.3, 0.12, 0.005, 0), tc, { pos: [MAST[0] + 0.15, 2.0, MAST[2]] });
  K.light({ bone: 'lamp', pos: [0, 0, 0.1], color: 0xe6f2ff, size: 1.0, day: 0.1, night: 1, label: 'arc lamp', unless: 'dmg3' });
  K.light({ bone: 'flash', color: 0xffc070, size: 1, when: 'shot' });
}
