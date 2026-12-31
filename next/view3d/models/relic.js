// The Relic Engine (neutral, capturable, size 2, never built or destroyed: hp 1 and the simulation never lets it be
// harmed, so it has no construction and no damage stages). A mill engine of an age before both factions, half sunk in
// its own spoil: on a cracked and mossy flagstone pad, a horizontal engine on a long iron bed, its cylinder at the east
// end gone half under a mound of earth and turf, its great flywheel (1.0 across, six spokes, bronze gone green) at the
// west end on a stone pedestal, a crank pin on the wheel's face driving the connecting rod to a crosshead sliding in
// its guides, the piston rod into the cylinder; a fly-ball governor on the cylinder's back, a sight port in the
// cylinder's flank over its core; a broken boiler drum lies almost wholly buried behind; two old lamp posts at the
// front, a bare mast at the back. Pitted iron and verdigris, moss in the joints, vines up the pedestal.
// Unheld it idles (the owner, 30 Dec: "relic engines are too dark, and too unnoticable"): pale weathered iron and bright
// verdigris rather than near-black metal, so it stands off the ground by day; the flywheel turning over slowly (a turn in
// twelve seconds, the rods and the governor with it), a thread of steam from the cylinder, and the old engine's own
// amber light still in its lamps and behind the sight port, a warm point that reads at night; a grey rag furled on the
// mast. (Amber is the minimap's mark for a relic nobody holds, game.js minimapBase.) Held (variant `held`, clip `held`, as the Ancient Spire: actors.js INSTANCE gives the bit and the
// clip while the snapshot's extra.ctrl names a holder, and draws it in the holder's colour), the wheel turns, the
// crosshead runs, the governor spins with its balls flung out, the lamps and the core burn in the holder's colour, a
// pennant in that colour flies from the mast and motes rise from the port as it yields its tribute.
// Clips: idle (unheld, loop, 12 s: one slow turn of the wheel), held (loop, 4 s: two turns of the wheel, the pennant flying).
import * as C from '../parts/concord.js';

export const meta = {
  id: 'relic', name: 'Relic Engine', kind: 'building', faction: 'neutral', class: 'building-small', size: 2,
  radius: 0.9, height: 1.8,
  clips: {
    idle: { dur: 12, loop: true, fps: 8 },
    held: { dur: 4, loop: true, fps: 20 },
  },
  variants: ['held'],
};

const PI = Math.PI, TAU = PI * 2;
const W = [-0.42, 0.62, 0.06], WR = 0.5, CR = 0.2, ZC = 0.17, LC = 0.56;   // the wheel's centre and radius; crank radius, the rods' plane, conrod
const CYL = [0.5, 0.86], CY = W[1], CYR = 0.2, GOV = [0.74, CY + CYR, ZC - 0.12];  // the cylinder's ends, its radius; the governor
const MAST = [0.62, 0, -0.62];

export function pose(P, clip, phase, o) {
  const B = P.B, held = clip === 'held', t = (o && o.t) || 0;
  const a = held ? -phase * TAU * 2 : 0.6 - phase * TAU;          // unheld: one slow turn a loop (12 s)
  B.wheel.rotation.z = a;
  const px = W[0] + CR * Math.cos(a), py = W[1] + CR * Math.sin(a), xh = px + Math.sqrt(LC * LC - (py - W[1]) ** 2);
  B.conrod.position.x = px; B.conrod.position.y = py; B.conrod.rotation.z = Math.atan2(W[1] - py, xh - px);
  B.xhead.position.x = xh;
  B.gov.rotation.y = held ? phase * TAU * 6 : phase * TAU * 2;
  const f = held ? 0.95 : 0.3;
  B.govL.rotation.z = f; B.govR.rotation.z = -f;
  for (let i = 0; i < 3; i++) B['pen' + i].rotation.y = held ? 0.3 * Math.sin(phase * TAU * 3 - i * 0.9) * (1 + i * 0.4) : 0;
}

export function build(K, { lod }) {
  const THREE = K.THREE, M = K.M, L0 = lod === 0, L2 = lod === 2, m = C.mats(K);
  const seg = (n, min = 4) => Math.max(min, Math.round(n * [1, 0.5, 0.28][lod]));
  // (pale: at 0x4c4844 iron and 0x5f8a72 bronze, half metal, the engine was a dark lump on any ground from the game's camera)
  const iron = M.plate({ color: 0x8a847c, metal: 0.3, rough: 0.7 }), ironD = M.custom({ name: 'relic.iron', color: 0x625c55, metal: 0.35, rough: 0.65, layer: 'metal', bump: 0.8 });
  const bronze = M.custom({ name: 'relic.bronze', color: 0x86c4a2, rough: 0.5, metal: 0.4, layer: 'metal', bump: 0.5 });
  const bronzeD = M.custom({ name: 'relic.bronzeD', color: 0x5e9478, rough: 0.55, metal: 0.4, layer: 'metal', bump: 0.5 });
  // (the paving round it is most of what the game's camera sees: M.stone's colour multiplies its texture, which is
  // already mid grey, so the paving is near white here to read as pale worn flags rather than a dark octagon)
  const stone = M.stone({ color: 0xf2eadb, rough: 0.95 }), stoneD = M.stone({ color: 0xe0d6c0, rough: 1 });
  // (the mound covers most of it from above: at 0x4a4034 earth and 0x44522e turf it stayed a dark lump on snow and sand
  // even with the metal lightened, so the spoil is a paler, drier earth)
  const earth = M.custom({ name: 'relic.earth', color: 0x7a6a54, rough: 1, metal: 0 }), turf = M.custom({ name: 'relic.turf', color: 0x66763f, rough: 1, metal: 0 });
  const moss = M.custom({ name: 'relic.moss', color: 0x56683a, rough: 1, metal: 0 }), vine = M.custom({ name: 'relic.vine', color: 0x2c3a1c, rough: 0.9, metal: 0 });
  // (the lamps unheld: the engine's own amber, faint by day and a clear warm point by night)
  const dead = M.custom({ name: 'relic.dead', color: 0x8a6a30, rough: 0.25, metal: 0.1, emissive: 0xffb040, glow: 0.35, night: 2.2, flat: true, grime: 0, ao: 0 }), rag = M.cloth(0x8a857a);
  const live = M.custom({ name: 'relic.live', color: 0xffffff, team: 0.8, rough: 0.1, emissive: 0xffffff, teamGlow: true, glow: 0.9, night: 2.8, flat: true, grime: 0, ao: 0 });
  const pen = M.cloth({ color: 0x8a8a8a, team: 1 });
  const ember = M.custom({ name: 'relic.ember', color: 0x8a5a2a, rough: 0.25, metal: 0.1, emissive: 0xff9a38, glow: 0.6, night: 2.4, flat: true, grime: 0, ao: 0 });
  K.bone('base');
  K.bone('wheel', { pos: W });
  K.bone('conrod', { pos: [W[0] + CR, W[1], ZC] });
  K.bone('xhead', { pos: [W[0] + CR + LC, W[1], ZC] });
  K.bone('gov', { pos: GOV });
  K.bone('govL', { parent: 'gov', pos: [0.03, 0.4, 0] });
  K.bone('govR', { parent: 'gov', pos: [-0.03, 0.4, 0] });
  K.bone('pen0', { pos: [MAST[0], 1.62, MAST[2]] });
  for (let i = 1; i < 3; i++) K.bone('pen' + i, { parent: 'pen' + (i - 1), pos: [0, 0, 0.14] });
  const Bs = C.part(K, 'base', {}, 'base');
  const PL = new Set([iron, stone, stoneD]), add = (P, g, mat, t) => P.add(g, mat, { uv: PL.has(mat) ? 1.6 : false, ...t });

  // ---- the pad: cracked flagstones, moss in the cracks; the pit under the wheel
  add(Bs, new THREE.CircleGeometry(0.93, seg(24, 8)), stoneD, { rot: [-PI / 2, 0, 0], pos: [0, 0.012, 0] });
  if (!L2) for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.3, r = 0.35 + (i % 3) * 0.17; add(Bs, C.cbox(K, 0.3, 0.025, 0.22, 0.01), i % 4 ? stone : moss, { pos: [Math.cos(a) * r, 0.02, Math.sin(a) * r], rot: [0, a + 0.4 * (i % 2), 0] }); }
  add(Bs, C.cbox(K, 0.24, 0.02, 0.5, 0), m.soot, { pos: [W[0], 0.024, W[2]] });

  // ---- the bed: a long iron frame from the pedestal to the cylinder, the crosshead guides on it
  add(Bs, C.cbox(K, 1.2, 0.16, 0.3, 0.02), iron, { pos: [0.24, 0.3, ZC - 0.06] });
  add(Bs, C.cbox(K, 1.24, 0.05, 0.36, 0.01), ironD, { pos: [0.24, 0.4, ZC - 0.06] });
  for (const dy of [-0.07, 0.07]) add(Bs, C.cbox(K, 0.52, 0.03, 0.04, 0), m.steel, { pos: [0.2, CY + dy, ZC] });
  for (const x of [-0.06, 0.44]) add(Bs, C.cbox(K, 0.05, 0.24, 0.1, 0), iron, { pos: [x, CY - 0.06, ZC] });
  // ---- the pedestal: stone, a bronze bearing cap, vines up it; the axle
  add(Bs, C.cbox(K, 0.34, W[1] - 0.04, 0.3, 0.02), stone, { pos: [W[0], (W[1] - 0.04) / 2, W[2] - 0.22] });
  add(Bs, C.cbox(K, 0.22, 0.12, 0.24, 0.02), bronze, { pos: [W[0], W[1], W[2] - 0.22] });
  add(Bs, K.cyl(0.05, 0.05, 0.5, seg(10, 5)), m.steel, { rot: [PI / 2, 0, 0], pos: [W[0], W[1], W[2] - 0.05] });
  if (!L2) for (const [x0, z0, x1, y1] of [[-0.62, -0.05, -0.55, 0.5], [-0.3, -0.05, -0.36, 0.42]]) Bs.rod([x0, 0, z0 - 0.1], [x1, y1, z0 - 0.04], 0.012, vine, { seg: 3 });

  // ---- the flywheel: a heavy rim, six spokes, the hub; the crank pin on its face
  const Wh = C.part(K, 'wheel', {}, 'wheel');
  // the rim: a heavy flat band (outer and inner faces, the two side faces), cast with a raised lip
  const rs = seg(36, 12), RI = WR - 0.1;
  add(Wh, new THREE.CylinderGeometry(WR, WR, 0.14, rs, 1, true), bronze, { rot: [PI / 2, 0, 0] });
  add(Wh, new THREE.CylinderGeometry(RI, RI, 0.14, rs, 1, true), bronzeD, { rot: [PI / 2, 0, 0], side: 'double' });
  for (const sz of [1, -1]) add(Wh, new THREE.RingGeometry(RI, WR, rs, 1), bronze, { pos: [0, 0, sz * 0.07], rot: [sz > 0 ? 0 : PI, 0, 0] });
  if (L0) add(Wh, new THREE.TorusGeometry(WR, 0.012, 4, rs), bronzeD, { pos: [0, 0, 0.06] });
  for (let i = 0; i < (L2 ? 4 : 6); i++) { const a = i / (L2 ? 4 : 6) * TAU; Wh.rod([Math.cos(a) * 0.08, Math.sin(a) * 0.08, 0], [Math.cos(a) * (RI + 0.01), Math.sin(a) * (RI + 0.01), 0], 0.035, bronzeD, { seg: L2 ? 4 : 6, r2: 0.025 }); }
  add(Wh, K.cyl(0.11, 0.11, 0.16, seg(14, 6)), bronzeD, { rot: [PI / 2, 0, 0] });
  add(Wh, K.cyl(0.05, 0.06, 0.1, seg(8, 4)), ironD, { rot: [PI / 2, 0, 0], pos: [CR, 0, ZC - W[2] - 0.04] });
  if (!L2) add(Wh, C.cbox(K, CR + 0.08, 0.08, 0.04, 0.01), ironD, { pos: [CR / 2, 0, 0.1] });
  // ---- the connecting rod (unit length along +x, stretched by the pose) and the crosshead with the piston rod
  add(C.part(K, 'conrod', {}, 'conrod'), C.cbox(K, LC, 0.05, 0.04, 0.01), ironD, { pos: [LC / 2, 0, 0] });
  const Xh = C.part(K, 'xhead', {}, 'xhead');
  add(Xh, C.cbox(K, 0.12, 0.12, 0.1, 0.01), bronzeD, {});
  Xh.rod([0, 0, 0], [CYL[0] - (W[0] + CR + LC) + 0.15, 0, 0], 0.025, m.steel, { seg: 6 });

  // ---- the cylinder, half under its mound; the sight port over the core; the governor on its back
  add(Bs, K.cyl(CYR, CYR, CYL[1] - CYL[0], seg(18, 6)), iron, { rot: [0, 0, PI / 2], pos: [(CYL[0] + CYL[1]) / 2, CY, ZC] });
  for (const x of CYL) add(Bs, K.cyl(CYR + 0.03, CYR + 0.03, 0.05, seg(18, 6)), bronzeD, { rot: [0, 0, PI / 2], pos: [x, CY, ZC] });
  if (L0) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; add(Bs, K.ball(0.014, 4, 3), bronze, { pos: [CYL[0] - 0.03, CY + Math.cos(a) * (CYR + 0.015), ZC + Math.sin(a) * (CYR + 0.015)] }); }
  add(Bs, K.cyl(0.08, 0.08, 0.03, seg(12, 6)), bronze, { rot: [PI / 2, 0, 0], pos: [0.7, CY + 0.02, ZC + CYR - 0.005] });
  // (unheld, the core still smoulders behind the port: a low amber glow at night and a little of it spilled on the
  // cylinder and the bed, so the old engine keeps its shape in the dark instead of sinking into a black lump)
  add(Bs, new THREE.CircleGeometry(0.075, seg(12, 6)), ember, { pos: [0.7, CY + 0.02, ZC + CYR + 0.012], unless: 'held' });
  K.light({ bone: 'base', pos: [0.7, CY + 0.02, ZC + CYR + 0.12], color: 0xff9a3a, size: 1.1, day: 0.12, night: 0.9, flicker: 0.2, unless: 'held' });
  add(Bs, new THREE.CircleGeometry(0.06, seg(12, 6)), live, { pos: [0.7, CY + 0.02, ZC + CYR + 0.012], variant: 'held' });
  // the mound: spoil heaped over the cylinder's far end and the bed, turf and moss on it
  // (domes, lumped by a little noise, so nothing reaches below the ground)
  const dome = (r, sx, sy, sz, seed) => { const g = new THREE.SphereGeometry(r, seg(14, 6), seg(6, 3), 0, TAU, 0, PI / 2), P = g.attributes.position, R = K.rng(seed);
    const k = []; for (let i = 0; i < 9; i++) k.push(0.9 + R() * 0.2);
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), a = Math.atan2(z, x), f = k[Math.floor(((a + PI) / TAU) * 9) % 9]; P.setXYZ(i, x * sx * f, y * sy * (0.9 + 0.2 * f - 0.1), z * sz * f); }
    g.computeVertexNormals(); return g; };
  add(Bs, dome(0.4, 0.9, 1.25, 1.1, 471), earth, { pos: [0.56, 0, ZC - 0.1] });
  add(Bs, dome(0.3, 1.0, 0.55, 1.0, 473), turf, { pos: [0.56, 0.36, ZC - 0.22] });
  if (!L2) { add(Bs, dome(0.18, 1.4, 0.5, 1, 475), moss, { pos: [0.15, 0.42, ZC - 0.15] }); for (const [x, z, r] of [[0.82, 0.3, 0.06], [0.4, -0.18, 0.05], [0.9, -0.05, 0.05]]) add(Bs, new THREE.IcosahedronGeometry(r, 0), stone, { pos: [x, 0.25 + r, z] }); }
  const Gv = C.part(K, 'gov', {}, 'gov');
  Gv.rod([0, 0, 0], [0, 0.48, 0], 0.016, m.steel, { seg: 5 });
  add(Gv, K.cyl(0.04, 0.04, 0.05, seg(8, 4)), bronze, { pos: [0, 0.44, 0] });
  for (const [nm, sd] of [['govL', 1], ['govR', -1]]) {
    const Ar = C.part(K, nm, {}, nm);
    Ar.rod([0, 0, 0], [0, -0.2, 0], 0.008, m.steel, { seg: 3 });
    add(Ar, K.ball(0.045, L2 ? 4 : seg(10, 5), L2 ? 3 : seg(6, 4)), bronze, { pos: [0, -0.22, 0] });
  }
  // the governor's spindle stands on a little bracket on the cylinder
  add(Bs, C.cbox(K, 0.1, 0.04, 0.1, 0.01), ironD, { pos: [GOV[0], GOV[1] + 0.01, GOV[2]] });

  // ---- the old boiler drum behind, almost wholly sunk
  // (the upper half of a drum along x: theta 0..PI of a cylinder turned onto its side is the half above its axis)
  add(Bs, new THREE.CylinderGeometry(0.26, 0.26, 0.9, seg(16, 6), 1, false, 0, PI), iron, { rot: [0, 0.15, PI / 2], order: 'YXZ', pos: [0.05, 0, -0.6] });
  if (!L2) { add(Bs, new THREE.CylinderGeometry(0.275, 0.275, 0.05, seg(16, 6), 1, false, 0, PI), ironD, { rot: [0, 0.15, PI / 2], order: 'YXZ', pos: [-0.36, 0, -0.54] }); add(Bs, dome(0.2, 1.6, 0.5, 0.8, 477), moss, { pos: [0.2, 0.2, -0.62] }); }

  // ---- the lamps at the front (dead grey glass, or the holder's light), the mast at the back with rag or pennant
  for (const sx of [-1, 1]) {
    const x = sx * 0.7, z = 0.55, h = 0.78;
    Bs.rod([x, 0, z], [x, h, z], 0.022, ironD, { seg: 5 });
    add(Bs, C.cbox(K, 0.1, 0.03, 0.1, 0), bronzeD, { pos: [x, h, z] });
    add(Bs, (L2 ? C.cbox(K, 0.1, 0.1, 0.1, 0) : K.ball(0.06, seg(10, 5), seg(8, 4))), dead, { pos: [x, h + 0.08, z], unless: 'held' });
    add(Bs, (L2 ? C.cbox(K, 0.1, 0.1, 0.1, 0) : K.ball(0.06, seg(10, 5), seg(8, 4))), live, { pos: [x, h + 0.08, z], variant: 'held' });
    if (!L2) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; Bs.rod([x + Math.cos(a) * 0.065, h + 0.02, z + Math.sin(a) * 0.065], [x + Math.cos(a) * 0.02, h + 0.17, z + Math.sin(a) * 0.02], 0.005, bronzeD, { seg: 3 }); }
    add(Bs, K.cyl(0.001, 0.04, 0.05, seg(8, 4)), bronzeD, { pos: [x, h + 0.19, z] });
    K.light({ bone: 'base', pos: [x, h + 0.08, z], color: 0xffffff, team: true, size: 0.9, day: 0.15, night: 1, variant: 'held' });
    K.light({ bone: 'base', pos: [x, h + 0.08, z], color: 0xffb048, size: 0.8, day: 0.08, night: 0.7, flicker: 0.12, unless: 'held' });
  }
  Bs.rod([MAST[0], 0, MAST[2]], [MAST[0], 1.66, MAST[2]], 0.02, ironD, { seg: 5 });
  add(Bs, K.ball(0.035, 6, 4), bronze, { pos: [MAST[0], 1.69, MAST[2]] });
  add(Bs, K.cyl(0.03, 0.025, 0.3, seg(8, 4)), rag, { pos: [MAST[0] + 0.03, 1.45, MAST[2]], unless: 'held' });
  for (let i = 0; i < 3; i++) add(C.part(K, 'pen' + i, {}, 'pen' + i), C.cbox(K, 0.006, 0.26 - i * 0.05, 0.14, 0), pen, { pos: [0, -0.13 + i * 0.025, 0.07], variant: 'held' });
  K.light({ bone: 'base', pos: [0.7, CY + 0.02, ZC + CYR + 0.1], color: 0xffffff, team: true, size: 1.2, day: 0.2, night: 1, variant: 'held' });
  K.emit('motes', { bone: 'base', pos: [0.7, CY + 0.06, ZC + CYR + 0.05], rate: 4, life: 2.5, speed: 0.05, spread: 0.1, rise: 0.5, size: [0.03, 0.01], color: 0xffffff, team: true, alpha: 0.8, variant: 'held' });
  K.emit('steam', { bone: 'base', pos: [CYL[0] + 0.02, CY + 0.1, ZC], rate: 1.5, life: 1.2, size: [0.04, 0.15], variant: 'held' });
  K.emit('steam', { bone: 'base', pos: [CYL[0] + 0.02, CY + 0.1, ZC], rate: 0.5, life: 1.6, size: [0.03, 0.12], unless: 'held' });
}
