// The Aether Pump (Brass Concord, view3d/roster/concord.md "Aether Pump"): a pumpjack over an aether vent. The brick
// engine house at the back-left turns a crank and flywheel outside its east wall; two pitman arms from the crank pull
// down the back of the walking beam, which rocks on its bearing (1.45) atop an iron lattice A-frame; the horse-head at
// its front works the pump rod through a wire bridle into the brass well-head capped over the vent (front-centre). The
// drawn aether rises to the receiver (back-right: an upright vessel of glass bands between brass hoops in a riveted cradle
// painted in the owner's colour, its sight glass, gauge and relief valve) and runs down to the draw-off manifold at the front,
// where Engineers fill canisters; full ones wait on a handcart.
// The linkage is laid out from a real pumpjack: crank radius 0.18, pitman 0.9, beam 1.6 (0.6 behind the bearing, 1.0
// in front, the horse-head's face an arc about the bearing so the bridle hangs plumb). pose() solves it each frame.
// Clips: idle and work (the same stroke every 2.4 s: the pump draws whenever it stands on its vent), build (by
// progress, the sheet's order). Variants: 'dry' (the vent spent: receiver, sight glass and vent dark, the cart's canisters
// empty) and the damage levels (parts/concord_town.js DMG): the receiver's glass cracked at 2 (leaking light), the house's roof
// holed and windows broken at 3, the horse-head fallen at 4.
import * as C from '../parts/concord.js';

const STAGES = { list: [] };
export const meta = {
  id: 'pump', name: 'Aether Pump', kind: 'building', faction: 'concord', class: 'building-large', size: 3, radius: 1.5, height: 2.2,
  clips: {
    idle: { dur: 2.4, loop: true, fps: 24 },
    work: { dur: 2.4, loop: true, fps: 24 },
    build: { dur: 1, loop: false, frames: 61 },
    // from 60 % damage the beam is seized: the damaged clips hold the linkage at rest (pose() only runs idle and work)
    idle_dmg: { dur: 1, loop: true, frames: 1 },
    work_dmg: { dur: 1, loop: true, frames: 1 },
  },
  damagedAt: 0.6,
  variants: [...C.DMG, 'dry'],
};

const PI = Math.PI, TAU = PI * 2;
// the linkage in the x = 0 plane (side view: z forward, y up)
const PV = { y: 1.45, z: -0.3 }, FA = 1.0, RA = 0.6;     // the bearing; front and rear arms of the beam
const CR = 0.18, PL = 0.9;                                // crank radius, pitman length
const CC = { y: PV.y - PL, z: PV.z - RA };                // the crank's centre: the pitman plumb at rest (beam level)
const WH = { z: PV.z + FA, h: 0.6, r: 0.3 };              // the well-head under the horse-head
const HX = -0.72, HZ = -0.75, HS = 0.9, HE = 0.9;         // engine house: centre x, z, side, eaves
const GX = 0.76, GZ = -0.72, GR = 0.17, GY0 = 0.3, GH = 0.62;   // the receiver: centre x, z, radius, body bottom, height
const LINK = { PV, FA, RA, CR, PL, CC };

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), L0 = lod === 0, L2 = lod === 2;
  const S = C.stager(K);
  const site = S.strike('site', 0, 0.12);
  const scaf = S.strike('scaffold', 0.05, 0.6);
  const house = S.sink('house', 0.05, 0.4, { dy: HE + 0.02 });
  const hroof = S.grow('hroof', 0.32, 0.45, { pos: [HX, HE, HZ] });
  const stack = S.sink('stack', 0.2, 0.45, { dy: 2.2 });
  const frame = S.sink('frame', 0.3, 0.6, { dy: PV.y + 0.05 });
  const lift = S.hoist('lift', 0.6, 0.75, { h: 0.7 });
  const globe = S.hoist('globe', 0.75, 0.9, { h: 0.5 });
  const well = S.sink('well', 0.88, 0.98, { dy: WH.h + 0.05 });
  const trim = S.pop('trim', 0.9, 1);
  // the moving bones: the beam on its bearing, the crank and flywheel on their shaft, the pitman arms from the crank
  // pin, the pump rod under the horse-head; the aether level in the receiver (it rises on each stroke)
  K.bone('beam', { parent: lift, pos: [0, PV.y, PV.z] });
  K.bone('crank', { parent: frame, pos: [0, CC.y, CC.z] });
  K.bone('flywheel', { parent: frame, pos: [-0.16, CC.y, CC.z] });
  K.bone('pitman', { parent: lift, pos: [0, CC.y + CR, CC.z] });
  K.bone('rod', { parent: well, pos: [0, PV.y, WH.z] });
  K.bone('glow', { parent: globe, pos: [GX, GY0 + 0.02, GZ] });

  // ---- the vent: a ring of dressed stone round a glowing mouth (kept while building: it is the ground's)
  K.mesh(K.cyl(0.46, 0.5, 0.06, K.seg(20, 10)), m.fieldstone, { bone: 'root', pos: [0, 0.03, WH.z], label: 'vent' });
  K.mesh(new THREE.CircleGeometry(0.4, K.seg(20, 10)), K.M.glow(K.PAL.aether, 1.2, { night: 2.2 }), { bone: 'root', pos: [0, 0.062, WH.z], rot: [-PI / 2, 0, 0], unless: 'dry', label: 'vent' });
  K.mesh(new THREE.CircleGeometry(0.4, K.seg(20, 10)), m.soot, { bone: 'root', pos: [0, 0.062, WH.z], rot: [-PI / 2, 0, 0], variant: 'dry', label: 'vent' });

  // ---- the engine house: brick, a door to the yard, windows lit by the firebox, a slate roof in the owner's colour
  C.block(K, house, { w: HS, d: HS, h: HE, pos: [HX, 0, HZ], cornice: 'eaves', strings: [], name: 'house', flat: ['back', 'right'],
    front: [{ kind: 'door', x: -0.16, y: 0, w: 0.32, h: 0.68, fill: { type: 'panelled' } }, { kind: 'window', x: 0.2, y: 0.28, w: 0.2, h: 0.36, fill: { unless: 'dmg3' } }],
    left: [{ kind: 'window', x: 0.12, y: 0.28, w: 0.2, h: 0.36, fill: { unless: 'dmg4' } }], right: [], back: [] });
  C.roof(K, hroof, { type: 'gable', w: HS + 0.06, d: HS + 0.06, pitch: 38, gutters: lod < 2, unless: 'dmg4', name: 'hroof' });
  // near ruin the engine house's roof burns off to its trusses and the stack is shot off above them
  C.charred(K, hroof, { w: HS, d: HS, pitch: 38, n: 3, seed: 3, name: 'roofWreck' });
  // the company's enamel sign on the engine house's east wall, in the owner's colour (the roof is slate)
  K.mesh(new THREE.PlaneGeometry(0.5, 0.26), m.paint, { bone: house, pos: [HX + HS / 2 + 0.004, 0.62, HZ + 0.05], rot: [0, PI / 2, 0], label: 'sign' });
  if (lod < 2) K.mesh(new THREE.PlaneGeometry(0.4, 0.04), m.cream, { bone: house, pos: [HX + HS / 2 + 0.006, 0.62, HZ + 0.05], rot: [0, PI / 2, 0], label: 'sign' });
  C.stack(K, stack, { type: 'R', height: 2.2, radius: 0.1, pos: [HX - 0.24, 0, HZ - 0.24], unless: 'dmg4', name: 'stack' });
  C.stump(K, stack, { pos: [HX - 0.24, 0, HZ - 0.24], r: 0.1, h: 1.15, seg: 12, name: 'stackStump' });
  if (lod < 2) C.heap(K, trim, { r: 0.22, h: 0.12, pos: [-1.05, 0, -0.12], name: 'coal' });
  // the shaft out through the east wall to the flywheel and crank, on a stone bed in a shallow pit
  K.mesh(K.box(0.5, 0.1, 0.5, 0), m.stone, { bone: frame, pos: [-0.06, 0.05, CC.z], label: 'crank bed' });
  for (const x of [-0.22, 0.1]) K.mesh(K.box(0.06, CC.y - 0.06, 0.12, 0), m.dark, { bone: frame, pos: [x, (CC.y + 0.1) / 2, CC.z], label: 'crank bed' });
  K.mesh(K.cyl(0.025, 0.025, 0.56, K.seg(10, 6)), m.steel, { bone: frame, pos: [-0.12, CC.y, CC.z], rot: [0, 0, PI / 2], label: 'shaft' });
  // flywheel (in the yz plane, turning about x) and crank web; the counterweight on the crank
  K.mesh(K.torus(0.26, 0.025, L0 ? 6 : 3, L0 ? 28 : L2 ? 8 : 12), m.dark, { bone: 'flywheel', rot: [0, PI / 2, 0], label: 'flywheel' });
  for (let i = 0, n = L2 ? 2 : 6; i < n; i++) K.mesh(K.box(0.016, 0.52, 0.024, 0), m.dark, { bone: 'flywheel', rot: [i / n * PI, 0, 0], label: 'flywheel' });
  K.mesh(K.box(0.04, CR + 0.08, 0.08, 0).translate(0, CR / 2 - 0.02, 0), m.paint, { bone: 'crank', pos: [0.04, 0, 0], label: 'crank' });
  K.mesh(K.box(0.05, 0.12, 0.18, 0), m.dark, { bone: 'crank', pos: [0.04, -0.08, 0], label: 'crank' });
  if (!L2) K.mesh(K.cyl(0.018, 0.018, 0.1, 8), m.steel, { bone: 'crank', pos: [0.06, CR, 0], rot: [0, 0, PI / 2], label: 'crank' });
  // the pitman arms (along +y from the crank pin to the beam's tail), a pair astride the beam
  for (const x of [-0.06, 0.1]) K.mesh(K.box(0.022, PL, 0.03, 0).translate(0, PL / 2, 0), m.dark, { bone: 'pitman', pos: [x, 0, 0], label: 'pitman' });
  if (!L2) K.mesh(K.box(0.2, 0.03, 0.05, 0), m.dark, { bone: 'pitman', pos: [0.02, PL, 0], label: 'pitman' });

  // ---- the A-frame: four lattice legs from a square base to the bearing, braced; the samson post's cap
  const top = [0, PV.y - 0.06, PV.z];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const foot = [sx * 0.36, 0, PV.z + sz * 0.42];
    if (L2) K.mesh(K.box(0.05, 1, 0.05, 0).translate(0, 0.5, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(top[0] - foot[0], top[1], top[2] - foot[2]).normalize())).scale(1, 1, 1), m.dark, { bone: frame, pos: foot, scale: [1, Math.hypot(top[0] - foot[0], top[1], top[2] - foot[2]), 1], label: 'aframe' });
    else C.lattice(K, frame, { a: foot, b: [top[0] + sx * 0.06, top[1], top[2] + sz * 0.05], depth: 0.1, up: [sx, 0, 0], bar: 0.01, name: 'leg' });
    K.mesh(K.box(0.14, 0.05, 0.14, 0), m.stone, { bone: frame, pos: [foot[0], 0.025, foot[2]], label: 'aframe' });
  }
  if (!L2) for (const sz of [-1, 1]) K.mesh(K.box(0.62, 0.03, 0.03, 0), m.dark, { bone: frame, pos: [0, 0.5, PV.z + sz * 0.27], label: 'aframe' });
  K.mesh(K.box(0.2, 0.1, 0.16, 0), m.dark, { bone: frame, pos: [0, PV.y - 0.05, PV.z], label: 'bearing' });
  if (!L2) K.mesh(K.cyl(0.035, 0.035, 0.22, K.seg(10, 6)), m.brass, { bone: frame, pos: [0, PV.y, PV.z], rot: [0, 0, PI / 2], label: 'bearing' });

  // ---- the walking beam: a riveted box girder painted in the owner's colour along its top flange; the horse-head
  const BL = FA + RA, bz = (FA - RA) / 2;
  K.mesh(K.box(0.07, 0.12, BL, 0), m.dark, { bone: 'beam', pos: [0, 0, bz], label: 'beam' });
  K.mesh(K.box(0.1, 0.025, BL, 0), m.paint, { bone: 'beam', pos: [0, 0.07, bz], label: 'beam' });
  K.mesh(K.box(0.1, 0.02, BL, 0), m.dark, { bone: 'beam', pos: [0, -0.07, bz], label: 'beam' });
  if (L0) for (let z = -RA + 0.1; z < FA - 0.2; z += 0.12) K.mesh(K.box(0.074, 0.1, 0.012, 0), m.iron, { bone: 'beam', pos: [0, 0, z], label: 'beam' });
  // the equaliser at the tail, where the pitman arms take hold
  K.mesh(K.box(0.24, 0.05, 0.08, 0), m.dark, { bone: 'beam', pos: [0.02, -0.09, -RA], label: 'beam' });
  // the horse-head: a curved iron plate whose face is an arc about the bearing (radius FA), 0.5 tall, webbed behind
  {
    const a0 = -0.26, a1 = 0.26, sh = new THREE.Shape(), n = L0 ? 10 : 5;
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, p = [Math.cos(a) * FA, Math.sin(a) * FA]; if (i) sh.lineTo(p[0], p[1]); else sh.moveTo(p[0], p[1]); }
    sh.lineTo(FA - 0.3, 0.1); sh.lineTo(FA - 0.3, -0.1); sh.closePath();
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -0.04).rotateY(-PI / 2);
    K.mesh(g, m.dark, { bone: 'beam', unless: 'dmg4', label: 'horsehead' });
    K.mesh(g.clone(), m.dark, { bone: trim, pos: [0.42, 0.04, 0.05], rot: [0, 0, PI / 2], variant: 'dmg4', label: 'horsehead fallen' });
  }
  // the bridle (two wires down the horse-head's face) and the pump rod into the well-head; the rod's bone rides the arc
  const rodL = PV.y - WH.h + 0.1;
  K.mesh(K.box(0.012, rodL * 0.45, 0.012, 0).translate(0, -rodL * 0.225, 0), m.steel, { bone: 'rod', unless: 'dmg4', label: 'rod' });
  K.mesh(K.box(0.06, 0.03, 0.05, 0), m.dark, { bone: 'rod', pos: [0, -rodL * 0.45, 0], unless: 'dmg4', label: 'rod' });
  K.mesh(K.cyl(0.018, 0.018, rodL * 0.55, 8).translate(0, -rodL * 0.725, 0), m.steel, { bone: 'rod', unless: 'dmg4', label: 'rod' });

  // ---- the well-head: a brass cap with an owner's band, rivets, the stuffing box, sight glass, gauge, valve wheel
  K.mesh(K.cyl(WH.r * 0.92, WH.r, WH.h - 0.1, K.seg(18, 8)), m.brass, { bone: well, pos: [0, (WH.h - 0.1) / 2 + 0.06, WH.z], label: 'wellhead' });
  K.mesh(K.cyl(WH.r + 0.008, WH.r + 0.008, 0.07, K.seg(18, 8), true), m.paint, { bone: well, pos: [0, 0.24, WH.z], label: 'wellhead' });
  K.mesh(K.lathe([[WH.r * 0.92, 0], [WH.r * 0.7, 0.08], [0.06, 0.1], [0.05, 0.16], [0, 0.16]], K.seg(18, 8)), m.brass, { bone: well, pos: [0, WH.h - 0.04, WH.z], label: 'wellhead' });
  if (L0) { const g = new THREE.Group(); void g; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; K.mesh(K.ball(0.008, 4, 3), m.dark, { bone: well, pos: [Math.sin(a) * (WH.r + 0.005), 0.12, WH.z + Math.cos(a) * (WH.r + 0.005)], label: 'rivets' }); } }
  // (LOD 2: their bones only, ghosted, so every LOD keeps one skeleton)
  C.sightGlass(K, well, { length: 0.2, pos: [0.22, 0.32, WH.z + 0.2], rot: [0, PI / 4, 0], unless: 'dry', ghost: L2, name: 'sight' });
  C.gauge(K, well, { size: 0.08, pos: [-0.21, 0.42, WH.z + 0.21], rot: [0, -PI / 4, 0], ghost: L2, name: 'gauge' });
  C.valveWheel(K, well, { size: 0.14, pos: [-WH.r - 0.03, 0.3, WH.z], rot: [0, -PI / 2, 0], ghost: L2, name: 'valve' });
  // the riser to the globe and the down-pipe to the manifold (copper; LOD 2: the riser only)
  const run = (bone, pts, r, mat, label, o = {}) => { for (let i = 0; i + 1 < pts.length; i++) {
    const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1]), d = b.clone().sub(a), Lr = d.length();
    K.mesh(K.cyl(r, r, Lr, L0 ? 8 : L2 ? 4 : 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a.clone().add(b).multiplyScalar(0.5).toArray()), mat, { bone, label, ...o });
    if (i && L0) K.mesh(K.ball(r * 1.2, 8, 4), mat, { bone, pos: pts[i], label, ...o });
  } };
  run(globe, [[0.2, 0.36, WH.z - 0.18], [0.5, 0.36, WH.z - 0.18], [0.5, 0.36, GZ], [GX - GR, 0.36, GZ]], 0.022, m.copper, 'riser');
  if (!L2) run(trim, [[0.25, 0.2, WH.z + 0.1], [0.62, 0.2, WH.z + 0.1], [0.62, 0.2, 1.02]], 0.018, m.copper, 'downpipe');

  // ---- the receiver: three glass bands between brass hoops, dished brass ends, four tie rods; the aether glows through
  // the glass, a brighter level rising inside on each stroke (bone 'glow'); a riveted cradle in the owner's colour
  const ys = (k) => GY0 + GH * k, sgR = K.seg(16, 8);
  for (const [k0, k1] of [[0.08, 0.36], [0.4, 0.64], [0.68, 0.92]]) {
    K.mesh(K.cyl(GR, GR, GH * (k1 - k0), sgR, true), K.M.glow(K.PAL.aether, 0.9, { night: 1.9, color: 0x2a6070 }), { bone: globe, pos: [GX, ys((k0 + k1) / 2), GZ], unless: 'dry', label: 'receiver glass' });
    K.mesh(K.cyl(GR, GR, GH * (k1 - k0), sgR, true), m.glassUnlit, { bone: globe, pos: [GX, ys((k0 + k1) / 2), GZ], variant: 'dry', label: 'receiver glass' });
  }
  for (const k of [0.04, 0.38, 0.66, 0.96]) K.mesh(K.cyl(GR + 0.012, GR + 0.012, k === 0.04 || k === 0.96 ? GH * 0.08 : GH * 0.04, sgR, true), m.brass, { bone: globe, pos: [GX, ys(k), GZ], label: 'receiver hoops' });
  for (const sy of [-1, 1]) K.mesh(K.lathe([[GR + 0.012, 0], [GR * 0.8, 0.05], [GR * 0.4, 0.08], [0, 0.085]], sgR), m.brass, { bone: globe, pos: [GX, sy < 0 ? ys(0) : ys(1), GZ], rot: [sy < 0 ? PI : 0, 0, 0], label: 'receiver ends' });
  if (!L2) for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; K.mesh(K.cyl(0.008, 0.008, GH, 5), m.brass, { bone: globe, pos: [GX + Math.sin(a) * (GR + 0.022), ys(0.5), GZ + Math.cos(a) * (GR + 0.022)], label: 'receiver ties' }); }
  // the aether level: a brighter column just inside the hoops, scaled up the vessel by the stroke (pose)
  K.mesh(K.cyl(GR + 0.003, GR + 0.003, GH * 0.86, sgR, true).translate(0, GH * 0.43, 0), K.M.glow(K.PAL.aether, 1.8, { night: 3 }), { bone: 'glow', unless: 'dry', label: 'receiver level' });
  // the cradle: two riveted rings on four legs, painted; a footplate
  for (const y of [ys(0.18), ys(0.02)]) K.mesh(K.cyl(GR + 0.03, GR + 0.03, 0.04, sgR, true), m.paint, { bone: globe, pos: [GX, y, GZ], label: 'cradle' });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; K.mesh(K.box(0.04, ys(0.2), 0.04, 0), m.paint, { bone: globe, pos: [GX + Math.sin(a) * (GR + 0.05), ys(0.2) / 2, GZ + Math.cos(a) * (GR + 0.05)], label: 'cradle' }); }
  K.mesh(K.box(GR * 2 + 0.16, 0.04, GR * 2 + 0.16, 0), m.stone, { bone: globe, pos: [GX, 0.02, GZ], label: 'cradle' });
  // the fittings: sight glass up the front, pressure gauge, the relief valve on top with its escape pipe
  C.sightGlass(K, globe, { length: GH * 0.7, pos: [GX - 0.06, ys(0.15), GZ + GR + 0.03], unless: 'dry', ghost: L2, name: 'rsight' });
  C.gauge(K, globe, { size: 0.09, pos: [GX + 0.08, ys(0.72), GZ + GR + 0.03], ghost: L2, name: 'rgauge' });
  C.safetyValve(K, globe, { pos: [GX, ys(1) + 0.08, GZ], ghost: L2, name: 'relief' });
  // damage 2: a glass band cracked (a dark star on it) and a spill of light at the cradle's foot
  K.mesh(new THREE.CircleGeometry(0.07, 7), m.soot, { bone: globe, pos: [GX + 0.1, ys(0.52), GZ + GR * 0.82], rot: [0, 0.6, 0], variant: 'dmg2', label: 'crack' });
  K.mesh(new THREE.CircleGeometry(0.22, K.seg(12, 6)), K.M.glow(K.PAL.aether, 0.8, { night: 1.6 }), { bone: globe, pos: [GX, 0.012, GZ + 0.1], rot: [-PI / 2, 0, 0], variant: 'dmg2', unless: 'dry', label: 'spill' });

  // ---- the draw-off manifold at the front: a brass header with three cocks, a drip tray; the handcart of canisters
  K.mesh(K.cyl(0.03, 0.03, 0.5, K.seg(10, 6)), m.brass, { bone: trim, pos: [0.62, 0.2, 1.04], rot: [0, 0, PI / 2], label: 'manifold' });
  for (const x of [0.44, 0.62, 0.8]) { K.mesh(K.box(0.03, 0.08, 0.03, 0), m.brass, { bone: trim, pos: [x, 0.14, 1.06], label: 'manifold' }); if (!L2) K.mesh(K.box(0.06, 0.012, 0.012, 0), m.dark, { bone: trim, pos: [x, 0.22, 1.08], label: 'manifold' }); }
  for (const x of [0.4, 0.84]) K.mesh(K.box(0.04, 0.2, 0.04, 0), m.dark, { bone: trim, pos: [x, 0.1, 1.04], label: 'manifold' });
  if (!L2) K.mesh(K.box(0.5, 0.02, 0.1, 0), m.dark, { bone: trim, pos: [0.62, 0.01, 1.12], label: 'manifold' });
  {
    // the handcart: a flat bed on two wheels, handles forward; six canisters standing in it (glowing unless dry)
    const cx = -0.62, cz = 0.92;
    K.mesh(K.box(0.36, 0.03, 0.26, 0), m.oak, { bone: trim, pos: [cx, 0.16, cz], label: 'cart' });
    for (const s of [-1, 1]) { K.mesh(K.cyl(0.11, 0.11, 0.02, K.seg(12, 6)), m.woodDark, { bone: trim, pos: [cx + s * 0.2, 0.11, cz], rot: [0, 0, PI / 2], label: 'cart' }); K.mesh(K.box(0.02, 0.02, 0.32, 0), m.oak, { bone: trim, pos: [cx + s * 0.12, 0.16, cz + 0.26], rot: [0.25, 0, 0], label: 'cart' }); }
    for (let i = 0; i < 6; i++) { const p = [cx - 0.1 + (i % 3) * 0.1, 0.24, cz - 0.05 + Math.floor(i / 3) * 0.1];
      K.mesh(K.cyl(0.032, 0.032, 0.13, K.seg(10, 6)), m.brass, { bone: trim, pos: p, label: 'canisters' });
      if (!L2) K.mesh(K.box(0.02, 0.07, 0.006, 0), K.M.glow(K.PAL.aether, 1.2, { night: 2 }), { bone: trim, pos: [p[0], p[1], p[2] + 0.032], unless: 'dry', label: 'canisters' }); }
  }
  C.lampG(K, trim, { pos: [1.08, 0, 0.98], name: 'lamp' });
  C.yard(K, trim, { w: 2.6, d: 0.5, pos: [0, 0, 1.03], ruts: 0, name: 'yard' });

  // ---- damage: the house's window broken (3, 4), its roof holed (3), rubble (4)
  C.brokenPane(K, house, [HX + 0.2, 0.28, HZ + HS / 2], 0.2, 0.36, 'dmg3', lod);
  C.roofHole(K, hroof, [0.15, 0.17, 0.2], 0.16, 'dmg3', lod, 0.9, 'dmg4');
  C.rubble(K, trim, { pos: [-0.2, 0, 0.55], r: 0.28, variant: 'dmg4', name: 'rubble' });

  // ---- construction: footings, a pallet, the scaffold round the house
  C.site(K, site, { what: 'trench', w: HS - 0.1, d: HS - 0.1, pos: [HX, 0, HZ], name: 'trench' });
  C.site(K, site, { what: 'pallet', pos: [0.6, 0, 0.3], name: 'pallet' });
  C.scaffoldScreen(K, scaf, { w: HS + 0.1, h: HE, pos: [HX, 0, HZ + HS / 2], lift: 0.4, name: 'scafF' });
  C.scaffoldScreen(K, scaf, { w: HS + 0.1, h: HE, pos: [HX + HS / 2, 0, HZ], rot: [0, PI / 2, 0], lift: 0.4, decks: false, name: 'scafE' });

  // ---- lights and emitters
  // (the receiver's light brightens on each stroke, as the level rises in it)
  K.light({ bone: globe, pos: [GX, ys(0.6), GZ + GR + 0.05], color: K.PAL.aether, size: 0.9, day: 0.3, night: 1.2, unless: 'dry', curve: { idle: [0.55, 0.8, 1, 0.7, 0.55, 0.5], work: [0.55, 0.8, 1, 0.7, 0.55, 0.5] } });
  K.light({ bone: globe, pos: [GX, 0.1, GZ + 0.1], color: K.PAL.aether, size: 0.5, day: 0.2, night: 0.8, variant: 'dmg2', unless: 'dry' });
  K.light({ bone: 'root', pos: [0, 0.2, WH.z], color: K.PAL.aether, size: 0.8, day: 0.2, night: 0.9, unless: 'dry' });
  K.light({ bone: house, pos: [HX + 0.2, 0.45, HZ + HS / 2 + 0.05], color: K.PAL.fire || 0xff9a40, size: 0.4, day: 0.05, night: 0.8, flicker: 0.3 });
  K.light({ bone: trim, pos: [1.08, 0.62, 0.98], color: K.PAL.lamp, size: 0.5, day: 0.05, night: 1 });
  K.emit('smoke', { bone: stack, pos: [HX - 0.24, 2.22, HZ - 0.24], rate: { idle: 1.2, work: 1.6 }, built: [1, 1], damage: [0, 0.8], life: 3.5, size: [0.08, 0.45], speed: 0.15, rise: 0.15 });
  K.emit('steam', { bone: well, pos: [0, WH.h + 0.1, WH.z], rate: 1.2, life: 1.2, size: [0.03, 0.15], color: 0xbfefff, unless: 'dry', label: 'shimmer over the vent' });
  K.emit('hurtsmoke', { bone: hroof, pos: [0.15, 0.2, 0.2], rate: 1.5, life: 3, size: [0.08, 0.4], damage: [0.6, 1] });
  // a canvas awning over the engine house's door in the owner's colour (the door is tall for the men as the game draws them)
  C.awning(K, house, { w: 0.62, d: 0.26, drop: 0.1, pos: [HX, 0.8, HZ + HS / 2], name: 'awning' });
  // the plot: the building owns its whole footprint, so its ground is paved or trodden out to the edge and bounded
  C.plot(K, 'root', { stager: S, size: 3, ground: 'earth', edge: 'rail', gate: 0.6, edgeBone: trim, flagPole: 0.95, flagW: 0.46, flagH: 0.29, name: 'plot' });
  // damage loud from the game camera by 35 % health, near ruin by 15 % (parts/concord_town.js ruin)
  C.ruin(K, 'root', { size: 3, fires: [[-0.72, 1.2, -0.75], [0, 0.6, 0.7]], floor: [HE - 0.05, null], name: 'ruin' });   // (the second fire is on the engine's frame in the open: no heap)
  STAGES.list = S.list;
  return { data: { stages: S.list, link: LINK } };
}

// the beam's angle (front up positive) for a crank angle a: the tail must sit PL from the crank pin
function beamAngle(a) {
  const py = CC.y + CR * Math.cos(a), pz = CC.z + CR * Math.sin(a);
  let lo = -0.7, hi = 0.7;
  const f = (t) => { const ty = PV.y - RA * Math.sin(t), tz = PV.z - RA * Math.cos(t); return Math.hypot(ty - py, tz - pz) - PL; };
  // the distance grows as the tail lifts (t falls): bisect on the sign
  for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if ((f(mid) > 0) === (f(lo) > 0)) lo = mid; else hi = mid; }
  return [(lo + hi) / 2, py, pz];
}

export function pose(P, clip, phase, o) {
  C.waveFlags(P, ['plotFlag'], clip === 'build' ? 0 : phase, 2);
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, run = clip === 'idle' || clip === 'work';
  const a = run ? phase * TAU : 0, [th, py, pz] = beamAngle(a);
  // (rotation about x turns +z toward -y, so the beam's front rises with a negative angle)
  if (B.beam) B.beam.rotation.x = -th;
  if (B.crank) B.crank.rotation.x = a;
  if (B.flywheel) B.flywheel.rotation.x = a;
  if (B.pitman) {
    B.pitman.position.y += py - (CC.y + CR); B.pitman.position.z += pz - CC.z;
    const ty = PV.y - RA * Math.sin(th), tz = PV.z - RA * Math.cos(th);
    B.pitman.rotation.x = Math.atan2(tz - pz, ty - py);
  }
  if (B.rod) B.rod.position.y += FA * Math.sin(th);
  // the aether level in the receiver rises as the stroke draws (the beam's front at its lowest: the rod pushed home)
  if (B.glow) B.glow.scale.y = 0.55 + 0.45 * Math.max(0, Math.min(1, 0.5 - Math.sin(th) / (2 * Math.sin(0.35))));
}
