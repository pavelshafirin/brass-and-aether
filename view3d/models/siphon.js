// Aether Siphon (the Cinder Combine, co-op mission 2): An old cable-tool drilling rig sunk into a hot
// aether spring, filling cells for the Colossus's ward: a four-legged timber derrick over the glowing bore and its iron
// wellhead, a walking beam rocking on its Samson post in front of it (the horsehead and the drill string down the bore
// at one end; at the other the pitman, driven by the crank pin on the big timber band wheel), the engine shed with its
// stack, whose line shaft turns the band wheel by a belt, a pipe run from the wellhead along the pad to a valve with a
// hand wheel in the owner's colour and on to two upright cells banded in the owner's colour, their sight glasses
// filling with cyan light (each fills over about 12 s, is drawn off, and fills again). Told from the Concord's Aether
// Pump by the derrick and the timber Samson post. Clips: idle and work (a stroke every 3 s, the band wheel and the
// belt turning, the cells filling), death (the cells burst, the derrick and the beam go down, played while the effects
// layer sinks the rig). Damage: parts/concord_town.js ruin (fires in the shed and on the pad from 0.6, black
// heaps from 0.8); a cell's glass cracked and leaking aether from 0.6, the other's from 0.8.
import * as C from '../parts/concord.js';

const PI = Math.PI, TAU = PI * 2, BORE = [0.3, 0, -0.45], POST = [0.3, 0, 0.25], WHEEL = [0.3, 0.45, 0.95];
const BL = 0.75, CR = 0.12, BX = 0.47;                                  // half the beam, crank radius, belt plane x
const PUL = [BX, 0.16, 1.24], PR = 0.09, WR = 0.19;                     // the engine's pulley, its radius; the wheel's belt pulley
const CELLS = [-0.78, -0.2], CZ = -0.85, SG = [0.1, 0.62];               // cell x, z; sight glass bottom and height

export const meta = {
  id: 'siphon', name: 'Aether Siphon', kind: 'building', faction: 'combine', class: 'building-large', size: 3, radius: 1.4, height: 2.6,
  clips: { idle: { dur: 3, loop: true, fps: 20 }, work: { dur: 3, loop: true, fps: 20 }, death: { dur: 1.5, loop: false, fps: 24 } },
  variants: C.DMG.slice(),
};

const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
// a rod bone at a, its unit length along +z stretched to reach b (y, z)
function reach(B, name, a, b) {
  const dy = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dy, dz);
  B[name].position.y = a[0]; B[name].position.z = a[1]; B[name].rotation.x = -Math.atan2(dy, dz); B[name].scale.z = Math.max(1e-3, L);
}

export function pose(P, clip, phase, o) {
  const B = P.B, t = (o && o.t) || 0, die = clip === 'death';
  const a = die ? 0 : phase * TAU, th = 0.16 * Math.sin(a);
  B.band_wheel.rotation.x = a;
  B.pulley.rotation.x = a * WR / PR;
  B.beam.rotation.x = th;
  B.rod.position.y += BL * Math.sin(th);
  // the pitman from the crank pin (a quarter of the wheel's face, CR out) to the beam's tail
  reach(B, 'pitman', [WHEEL[1] - CR * Math.sin(a), WHEEL[2] + CR * Math.cos(a)], [0.95 - BL * Math.sin(th), POST[2] + BL * Math.cos(th)]);
  // the belt's lacing rides round: along the top run, then the bottom one
  const top = [[WHEEL[1] + WR, WHEEL[2]], [PUL[1] + PR, PUL[2]]], bot = [[PUL[1] - PR, PUL[2]], [WHEEL[1] - WR, WHEEL[2]]];
  const s = (phase * 2) % 1, run = s < 0.5 ? top : bot, k = (s % 0.5) / 0.5;
  B.lace.position.y = run[0][0] + (run[1][0] - run[0][0]) * k; B.lace.position.z = run[0][1] + (run[1][1] - run[0][1]) * k;
  // the cells fill over about 12 s each, out of step, and are drawn off at the top
  CELLS.forEach((_, i) => { const f = die ? 0.05 : ((t / 12 + i * 0.45) % 1); B['fill' + i].scale.y = Math.max(0.03, f); });
  if (die) {
    const k1 = cl(phase / 0.2), f = cl((phase - 0.1) / 0.7);
    CELLS.forEach((_, i) => { const c = B['cell' + i]; c.scale.set(1 + 0.25 * k1, 1 - 0.5 * f, 1 + 0.25 * k1); c.rotation.z = (i ? -0.5 : 0.6) * f; c.position.y += 0.4 * k1 * (1 - f); });
    B.derrick.rotation.x = 1.3 * f * f; B.beam.rotation.x = -0.4 * f; B.pitman.scale.z *= 1 - 0.6 * f;
  }
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L0 = lod === 0, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  const aeth = M.glow(0x48e4ff, 2.4, { night: 4.5 }), aethHi = M.glow(0x7af0ff, 3.4, { night: 6 }), tc = m.paint, timber = m.woodDark;
  const iron = M.plate({ color: 0x5e6064, metal: 0.4, rough: 0.6 }), conc = M.stone({ color: 0x8a847a, rough: 0.95 });
  const glassD = m.glassDark, belt = M.custom({ name: 'belt', color: 0x3a2a1e, rough: 0.6, metal: 0 }), pipe = m.copper;
  K.bone('derrick', { pos: [BORE[0], 0.06, BORE[2] - 0.5] });             // it falls back from its rear legs' foot
  K.bone('beam', { pos: [POST[0], 0.95, POST[2]] });
  K.bone('rod', { pos: [BORE[0], 0.95, BORE[2]] });
  K.bone('band_wheel', { pos: WHEEL });
  K.bone('pulley', { pos: PUL });
  K.bone('pitman', { pos: [WHEEL[0] + 0.1, WHEEL[1], WHEEL[2] + CR] });
  K.bone('lace', { pos: [BX, WHEEL[1] + WR, WHEEL[2]] });
  CELLS.forEach((x, i) => { K.bone('cell' + i, { pos: [x, 0.06, CZ] }); K.bone('fill' + i, { parent: 'cell' + i, pos: [0, SG[0], 0.262] }); });
  const Bs = C.part(K, 'root', {}, 'base');
  // stone and plate get projected UVs, so their joints, seams and rivets show from the game camera
  const PL = new Set([iron, conc]), add = (P, g, mat, t) => P.add(g, mat, { uv: PL.has(mat) ? 1.8 : false, ...t });
  add(Bs, C.cbox(K, 2.8, 0.06, 2.8, 0.02), conc, { pos: [0, 0.03, 0] });

  // ---- the bore, its wellhead and the derrick over it
  add(Bs, K.cyl(0.26, 0.29, 0.06, seg(14, 6)), aeth, { pos: [BORE[0], 0.08, BORE[2]] });
  add(Bs, K.cyl(0.32, 0.32, 0.05, seg(14, 6), true), iron, { pos: [BORE[0], 0.085, BORE[2]] });
  add(Bs, K.cyl(0.08, 0.1, 0.3, seg(10, 5)), iron, { pos: [BORE[0], 0.24, BORE[2]] });
  if (!L2) for (const y of [0.12, 0.38]) add(Bs, K.cyl(0.13, 0.13, 0.035, seg(10, 5)), m.dark, { pos: [BORE[0], y, BORE[2]] });
  const Dk = C.part(K, 'derrick', { pos: [-BORE[0], -0.06, -BORE[2] + 0.5] }, 'derrick');
  const dl = (sx, sz, y) => { const k = y / 2.5, a = 0.5 * (1 - k) + 0.08 * k; return [BORE[0] + sx * a, y, BORE[2] + sz * a]; };
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) Dk.rod(dl(sx, sz, 0.06), dl(sx, sz, 2.5), 0.04, timber, { seg: 4 });
  for (const y of L2 ? [1.0] : [0.6, 1.2, 1.8]) for (const [ax, az, bx, bz] of [[1, 1, -1, 1], [-1, 1, -1, -1], [-1, -1, 1, -1], [1, -1, 1, 1]]) Dk.rod(dl(ax, az, y), dl(bx, bz, y), 0.02, timber, { seg: 3 });
  if (L0) for (const [y0, y1] of [[0.06, 0.6], [0.6, 1.2], [1.2, 1.8]]) for (const [ax, az, bx, bz] of [[1, -1, -1, -1], [-1, 1, -1, -1], [1, 1, 1, -1]]) Dk.rod(dl(ax, az, y0), dl(bx, bz, y1), 0.012, timber, { seg: 3 });
  add(Dk, C.cbox(K, 0.28, 0.1, 0.28, 0), timber, { pos: [BORE[0], 2.5, BORE[2]] });
  add(Dk, K.cyl(0.08, 0.08, 0.05, seg(10, 5)), iron, { rot: [0, 0, PI / 2], pos: [BORE[0], 2.42, BORE[2]] });
  if (!L2) Dk.rod([BORE[0], 2.4, BORE[2]], [BORE[0] + 0.02, 1.05, BORE[2]], 0.005, m.dark, { seg: 3 });   // the bull rope down to the string
  add(Dk, C.cbox(K, 0.24, 0.18, 0.012, 0), tc, { pos: [BORE[0], 1.3, BORE[2] + 0.33] });

  // ---- the Samson post and the walking beam with its horsehead; the drill string; the pitman
  add(Bs, C.cbox(K, 0.14, 0.9, 0.14, 0), timber, { pos: [POST[0], 0.45, POST[2]] });
  if (!L2) for (const s of [-1, 1]) Bs.rod([POST[0], 0.06, POST[2] + s * 0.35], [POST[0], 0.8, POST[2]], 0.03, timber, { seg: 4 });
  const Bm = C.part(K, 'beam', {}, 'bm');
  add(Bm, C.cbox(K, 0.09, 0.11, BL * 2, 0), timber, { pos: [0, 0.05, 0] });
  add(Bm, C.hull(THREE, [[0.05, 0.2, -BL], [-0.05, 0.2, -BL], [0.05, -0.15, -BL], [-0.05, -0.15, -BL], [0.05, 0.12, -BL + 0.12], [-0.05, 0.12, -BL + 0.12], [0.05, -0.05, -BL + 0.12], [-0.05, -0.05, -BL + 0.12]]), iron, {});
  add(Bm, C.cbox(K, 0.16, 0.06, 0.14, 0), m.dark, { pos: [0, 0, 0] });
  const Rd = C.part(K, 'rod', {}, 'rd');
  add(Rd, K.cyl(0.018, 0.018, 0.75, 5), m.steel, { pos: [0, -0.5, 0] });
  add(Rd, C.cbox(K, 0.16, 0.03, 0.04, 0), m.dark, { pos: [0, -0.1, 0] });
  Rd.rod([-0.06, -0.1, 0], [0, 0.18, 0], 0.004, m.dark, { seg: 3 }); Rd.rod([0.06, -0.1, 0], [0, 0.18, 0], 0.004, m.dark, { seg: 3 });
  add(C.part(K, 'pitman', {}, 'pm'), C.cbox(K, 0.05, 0.05, 1, 0), timber, { pos: [0, 0, 0.5] });

  // ---- the band wheel with its crank pin and belt pulley; the engine shed, its line shaft and pulley; the belt
  const Wh = C.part(K, 'band_wheel', {}, 'bw');
  add(Wh, K.cyl(0.38, 0.38, 0.06, seg(20, 8), true), timber, { rot: [0, 0, PI / 2] });
  for (let i = 0; i < (L2 ? 2 : 4); i++) add(Wh, C.cbox(K, 0.03, 0.74, 0.04, 0), timber, { rot: [i * PI / (L2 ? 2 : 4), 0, 0] });
  add(Wh, C.cbox(K, 0.04, 0.04, CR + 0.05, 0), m.dark, { pos: [0.05, 0, CR / 2] });
  add(Wh, K.cyl(0.02, 0.02, 0.08, 5), m.steel, { rot: [0, 0, PI / 2], pos: [0.09, 0, CR] });
  add(Wh, K.cyl(0.03, 0.03, BX - WHEEL[0] + 0.06, 6), m.dark, { rot: [0, 0, PI / 2], pos: [(BX - WHEEL[0]) / 2, 0, 0] });
  add(Wh, K.cyl(WR, WR, 0.06, seg(14, 6)), m.dark, { rot: [0, 0, PI / 2], pos: [BX - WHEEL[0], 0, 0] });
  for (const s of [-1, 1]) add(Bs, C.cbox(K, 0.08, WHEEL[1], 0.12, 0), timber, { pos: [WHEEL[0] + s * 0.12 + (s > 0 ? 0.1 : 0), WHEEL[1] / 2, WHEEL[2]] });
  const Pu = C.part(K, 'pulley', {}, 'pu');
  add(Pu, K.cyl(PR, PR, 0.07, seg(12, 6)), m.dark, { rot: [0, 0, PI / 2] });
  add(Pu, C.cbox(K, 0.02, PR * 1.8, 0.02, 0), m.steel, { pos: [0.036, 0, 0] });
  // the belt: the two straight runs between the pulleys
  for (const [a, b] of [[[WHEEL[1] + WR, WHEEL[2]], [PUL[1] + PR, PUL[2]]], [[WHEEL[1] - WR, WHEEL[2]], [PUL[1] - PR, PUL[2]]]]) Bs.rod([BX, a[0], a[1]], [BX, b[0], b[1]], 0.012, belt, { seg: 3, r2: 0.012 });
  add(C.part(K, 'lace', {}, 'lace'), C.cbox(K, 0.05, 0.03, 0.05, 0), m.steel, {});
  // the shed: timber, a slate roof, its stack; the line shaft out of its wall
  const SH = [-0.6, 0.85];
  add(Bs, C.cbox(K, 0.8, 0.7, 0.7, 0), M.wood({ color: 0x5a4a3a }), { pos: [SH[0], 0.35, SH[1]], uv: L2 ? false : 1.6 });
  add(Bs, C.hull(THREE, [[0.46, 0.7, 0.4], [-0.46, 0.7, 0.4], [0.46, 0.7, -0.4], [-0.46, 0.7, -0.4], [0.46, 0.92, 0], [-0.46, 0.92, 0]]), m.slate, { pos: [SH[0], 0, SH[1]] });
  add(Bs, K.cyl(0.06, 0.07, 0.7, seg(8, 4)), m.dark, { pos: [SH[0] - 0.25, 1.15, SH[1] + 0.1] });
  add(Bs, C.cbox(K, 0.22, 0.4, 0.01, 0), m.dark, { pos: [SH[0] + 0.1, 0.2, SH[1] + 0.355] });
  add(Bs, C.cbox(K, 0.22, 0.12, 0.01, 0), M.lamp(K.PAL.lamp, 0.3, 2), { pos: [SH[0] - 0.2, 0.42, SH[1] + 0.355] });
  Bs.rod([SH[0] + 0.4, PUL[1], PUL[2]], [BX + 0.06, PUL[1], PUL[2]], 0.02, m.dark, { seg: 5 });
  add(Bs, C.cbox(K, 0.06, PUL[1], 0.08, 0), timber, { pos: [BX + 0.1, PUL[1] / 2, PUL[2]] });

  // ---- the pipe run: wellhead to the valve, on to the cells
  const py = 0.14, vx = 0.0, vz = -0.45;
  Bs.rod([BORE[0] - 0.08, 0.24, BORE[2]], [BORE[0] - 0.2, py, BORE[2]], 0.035, pipe, { seg: 6 });
  Bs.rod([BORE[0] - 0.2, py, BORE[2]], [vx, py, vz], 0.035, pipe, { seg: 6 });
  add(Bs, C.cbox(K, 0.12, 0.12, 0.1, 0.01), iron, { pos: [vx, py, vz] });
  add(Bs, K.cyl(0.02, 0.02, 0.18, 5), m.steel, { pos: [vx, py + 0.12, vz] });
  add(Bs, new THREE.TorusGeometry(0.08, 0.014, 4, seg(12, 6)), tc, { rot: [PI / 2, 0, 0], pos: [vx, py + 0.21, vz] });
  if (!L2) for (let i = 0; i < 2; i++) add(Bs, C.cbox(K, 0.15, 0.015, 0.015, 0), tc, { rot: [0, i * PI / 2, 0], pos: [vx, py + 0.21, vz] });
  Bs.rod([vx, py, vz], [CELLS[0], py, vz], 0.035, pipe, { seg: 6 });
  for (const x of CELLS) Bs.rod([x, py, vz], [x, py, CZ + 0.22], 0.03, pipe, { seg: 6 });
  if (!L2) for (const [x, z] of [[BORE[0] - 0.2, BORE[2]], [vx - 0.3, vz], [CELLS[0], vz], [CELLS[1], vz]]) add(Bs, K.cyl(0.05, 0.05, 0.03, seg(8, 5)), m.dark, { rot: [0, 0, PI / 2], pos: [x, py, z] });
  for (const x of [0.15, -0.45]) add(Bs, C.cbox(K, 0.08, py, 0.08, 0), conc, { pos: [x, py / 2, vz] });

  // ---- the two cells, banded in the owner's colour, sight glasses filling with light; cracked by damage
  CELLS.forEach((x, i) => {
    const Cl = C.part(K, 'cell' + i, {}, 'cell' + i), dv = i ? 'dmg4' : 'dmg3';
    add(Cl, K.cyl(0.26, 0.27, 1.2, seg(16, 6)), iron, { pos: [0, 0.6, 0] });
    add(Cl, K.ball(0.26, seg(16, 6), 4, 0, TAU, 0, PI / 2), iron, { pos: [0, 1.2, 0] });
    for (const y of [0.3, 0.95]) add(Cl, K.cyl(0.275, 0.275, 0.08, seg(16, 6), true), tc, { pos: [0, y, 0] });
    add(Cl, C.cbox(K, 0.075, SG[1] + 0.04, 0.02, 0), m.dark, { pos: [0, SG[0] + SG[1] / 2, 0.258] });
    add(Cl, C.cbox(K, 0.055, SG[1], 0.01, 0), glassD, { pos: [0, SG[0] + SG[1] / 2, 0.268] });
    add(Cl, C.cbox(K, 0.06, 0.05, 0.03, 0), aethHi, { pos: [0, 1.33, 0], unless: dv });
    if (!L2) { add(Cl, K.cyl(0.04, 0.04, 0.12, 6), m.brass, { pos: [0.12, 1.4, 0] }); add(Cl, C.cbox(K, 0.12, 0.08, 0.01, 0), m.soot, { pos: [-0.1, 0.62, 0.266], rot: [0, -0.4, 0] }); }
    // cracked: the glass shattered black, a split down the side
    add(Cl, C.cbox(K, 0.02, 0.5, 0.012, 0), aeth, { pos: [0.18, 0.62, 0.19], rot: [0, 0.75, 0.1], variant: dv });
    add(C.part(K, 'fill' + i, {}, 'fill' + i), C.cbox(K, 0.05, SG[1], 0.012, 0), aeth, { pos: [0, SG[1] / 2, 0.012], unless: dv });
    K.emit('motes', { bone: 'cell' + i, pos: [0.2, 0.7, 0.2], damage: [i ? 0.8 : 0.6, 1], rate: 8, life: 1.2, size: [0.04, 0.12], color: 0x48e4ff });
  });
  C.ruin(K, 'root', { size: 3, fires: [[SH[0], 0.95, SH[1]], [-0.55, 0.15, 0.05]], name: 'ruin' });

  K.light({ bone: 'root', pos: [BORE[0], 0.35, BORE[2]], color: 0x48e4ff, size: 1.2, day: 0.2, night: 1, label: 'bore' });
  K.light({ bone: 'root', pos: [(CELLS[0] + CELLS[1]) / 2, 0.6, CZ + 0.45], color: 0x48e4ff, size: 0.8, day: 0.1, night: 0.7, label: 'cells' });
  K.emit('steam', { bone: 'root', pos: [BORE[0], 0.42, BORE[2]], rate: 2, life: 1.6, size: [0.1, 0.4] });
  K.emit('smoke', { bone: 'root', pos: [SH[0] - 0.25, 1.52, SH[1] + 0.1], rate: { work: 2, idle: 0.6 }, life: 2, size: [0.08, 0.35] });
}
