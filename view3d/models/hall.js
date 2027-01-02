// The Town Hall (Brass Concord, view3d/roster/concord.md "Town Hall"): the civic heart and the biggest Concord
// building. Two red brick wings (two storeys, eaves 1.70, mansards in the owner's colour to 2.25) either side of a
// cream ashlar pavilion a storey higher (eaves 2.05, its darker mansard to 2.60) with a columned portico, its pediment
// bearing the gear; the clock tower (0.62 square) rising from the pavilion's roof, four dials at 2.95 with their gear
// trains behind glazed segments, a gallery with the flare mortar and a verdigris dome to the finial at 3.45; a glazed
// iron barrel vault over the council chamber across the back; copper boilers on the wing roofs, piped to the tower;
// two banded brick stacks at the back corners (3.3); timber elevator casings up the back of the wings; the aether
// receiving manifold under its glazed canopy on the west end; in the yard, coal-hole covers along both edges, gas lamps
// at the portico and the yard engine's flywheel in its railed pit at the east end.
// Clips: idle (the engine slow, the clocks, the flag), work (training or researching: the flywheel at speed, both
// stacks smoking, the whistle), build (by construction progress, the sheet's order). Damage (parts/concord_town.js
// DMG): panes broken from 1, the clock stopped at 2 (the hands hang at 3), the dome holed and a boiler venting at 3,
// the tower's top broken off at 4.
import * as C from '../parts/concord.js';

const STAGES = { list: [] };
export const meta = {
  id: 'hall', name: 'Town Hall', kind: 'building', faction: 'concord', class: 'building-large', size: 4, radius: 2, height: 3.45,
  clips: {
    // whole turns of the flywheel per loop: idle once round in 6 s, work three times in 3 s
    idle: { dur: 6, loop: true, fps: 12 },
    work: { dur: 3, loop: true, fps: 24 },
    build: { dur: 1, loop: false, frames: 61 },
  },
  variants: C.DMG.slice(),
  // the item in hand's progress (0..1, actors' 'queue' channel): the doorway's light grows as the new hand is readied
  channels: ['queue'],
};

const PI = Math.PI, TAU = PI * 2;
// the plan (plot -1.85 .. 1.85): wings either side, the pavilion between, the chamber behind, the yard in front
const WX0 = 0.62, WX1 = 1.68, WZ = -0.36, WD = 1.2, WE = 1.7;             // wing: inner and outer x, centre z, depth, eaves
const PW = 1.24, PZ = -0.32, PD = 1.36, PE = 2.05;                           // pavilion: width, centre z, depth, eaves
const PF = PZ + PD / 2, WF = WZ + WD / 2;                                    // the fronts
const TS = 0.62, TY0 = PE + 0.3, TCL = 2.95;                                 // tower: side, where it shows above the roof, dial centre
const CZ = -1.33, CD = 0.62, CW = 1.12, CE = 1.0;                            // council chamber
const ENG = [1.22, 0, 1.3];                                                  // the yard engine's flywheel pit
const FR = 0.24;                                                             // flywheel radius

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), L0 = lod === 0, L2 = lod === 2;
  const verd = K.M.copper({ color: 0x5fa08a, metal: 0.35, rough: 0.55 }), paviRoof = K.M.slate({ color: 0x8a786c, rough: 0.85 });
  const S = C.stager(K);
  // a plain pipe run (straight lengths and ball joints): the parts library's pipe() flanges every bend, more than these
  // roof-top mains need at this size
  const up = new THREE.Vector3(0, 1, 0);
  const run = (bone, pts, r, mat, label, xo = {}) => { for (let i = 0; i + 1 < pts.length; i++) {
    const a = new THREE.Vector3(...pts[i]), b = new THREE.Vector3(...pts[i + 1]), d = b.clone().sub(a), L = d.length();
    const g = K.cyl(r, r, L, L0 ? 8 : L2 ? 4 : 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize())).translate(...a.clone().add(b).multiplyScalar(0.5).toArray());
    K.mesh(g, mat, { bone, label, ...xo });
    if (i && L0) K.mesh(K.ball(r * 1.15, 8, 4), mat, { bone, pos: pts[i], label, ...xo });
  } };
  const site = S.strike('site', 0, 0.12);
  const scaf = S.strike('scaffold', 0.08, 0.9), scafT = S.strike('scaffoldT', 0.45, 0.92);
  const wings = S.sink('wings', 0.1, 0.5, { dy: WE + 0.02 });
  const pavi = S.sink('pavilion', 0.12, 0.5, { dy: PE + 0.02 });
  const tower = S.sink('tower', 0.45, 0.7, { dy: 1.1 });
  const cham = S.sink('chamber', 0.12, 0.45, { dy: CE + 0.02 });
  const vault = S.grow('vault', 0.5, 0.7, { pos: [0, CE, CZ] });
  const roofW = S.grow('roofW', 0.55, 0.8, { pos: [0, WE, WZ] });
  const roofP = S.grow('roofP', 0.6, 0.8, { pos: [0, PE, PZ] });
  const stacks = S.sink('stacks', 0.3, 0.65, { dy: 3.3 });
  const boil = S.hoist('boilers', 0.75, 0.85, { h: 0.6 });
  const dome = S.hoist('dome', 0.85, 0.95, { h: 0.5 });
  const trim = S.pop('trim', 0.95, 1);
  // moving bones: the clock's four minute hands, the flywheel and crank, the rod, the flag (banner), the flare mortar
  const faces = [[0, 1], [PI, -1], [PI / 2, 1], [-PI / 2, -1]];
  faces.forEach(([a], i) => K.bone('hands' + i, { parent: tower, pos: [Math.sin(a) * (TS / 2 + 0.03), TCL, PZ + Math.cos(a) * (TS / 2 + 0.03)], rot: [0, a, 0] }));
  K.bone('flywheel', { parent: trim, pos: [ENG[0], FR + 0.02, ENG[2]] });
  K.bone('rod', { parent: trim, pos: [ENG[0], FR + 0.02, ENG[2] - 0.05] });
  K.bone('mortar', { parent: dome, pos: [0, TCL + 0.26, PZ + TS / 2 + 0.06] });
  // what shows only while the hall works (scaled to nothing otherwise, see pose): its rooms lit (warm panes in the
  // windows of every face), the great doors swung open on the lit hall, the whistle's lever
  K.bone('lit', { parent: trim });
  K.bone('doorL', { parent: 'lit', pos: [-0.3, 0.08, PF + 0.02] });
  K.bone('doorR', { parent: 'lit', pos: [0.3, 0.08, PF + 0.02] });
  K.bone('lever', { parent: boil, pos: [1.15, WE + 0.74, WZ - 0.1] });

  // ---- the wings: brick, two storeys of sash windows, a string course, quoins
  // which front windows break at which damage (wing -1 / 1, L lower / U upper, index from the west); brokenPane below
  const BRK = { '-1U1': 'dmg1', '1L2': 'dmg1', '1U0': 'dmg2', '-1L0': 'dmg3', '1L1': 'dmg4' };
  const win = (x, y, o = {}) => ({ kind: 'window', x, y, w: 0.22, h: 0.42, ...o });
  const upr = (x, y, o = {}) => ({ kind: 'window', x, y, w: 0.2, h: 0.38, ...o });
  for (const sx of [-1, 1]) {
    const cx = sx * (WX0 + WX1) / 2, w = WX1 - WX0, dk = sx > 0 ? 1 : 0;
    // near ruin the west wing's roof burns off (its boiler fallen in with it) and its stack is shot off
    const bo = sx < 0 ? { unless: 'dmg4' } : {};
    C.block(K, wings, {
      w, d: WD, h: WE, pos: [cx, 0, WZ], strings: [0.95], cornice: 'eaves', flat: ['back', 'left', 'right'], name: 'wing' + (sx < 0 ? 'W' : 'E'),
      front: [-0.32, 0, 0.32].flatMap((x, i) => [win(x, 0.2, { fill: { dark: i === dk, unless: BRK[sx + 'L' + i] } }), upr(x, 1.12, { fill: { dark: i === 2 - dk, unless: BRK[sx + 'U' + i] } })]),
      back: [-0.32, 0.32].flatMap((x) => [win(x, 0.2), upr(x, 1.12, { fill: { dark: x < 0 } })]),
      [sx < 0 ? 'right' : 'left']: [-0.25, 0.25].flatMap((x) => [win(x, 0.2), upr(x, 1.12)]),
      [sx < 0 ? 'left' : 'right']: false,
    });
    C.roof(K, roofW, { type: 'mansard', pattern: L0 ? 'diamond' : 'band', w: w + 0.04, d: WD, h1: 0.4, pitch: 30, dormers: 2, gutters: lod < 2, pos: [cx, 0, 0], ...bo, name: 'roofW' + (sx < 0 ? 'W' : 'E') });
    if (sx < 0) C.charred(K, roofW, { w, d: WD, pos: [cx, 0, 0], pitch: 35, n: 4, seed: 2, name: 'wingWreck' });
    // the boiler on the wing's lead flat: copper, banded, its dome and safety valve; piped across to the tower
    // (built here rather than with C.boiler, whose fittings cost more than a roof-top boiler seen from the game camera can show)
    const by = WE + 0.4 + 0.15, bl = 0.52, br = 0.14;
    K.mesh(K.cyl(br, br, bl, K.seg(18, 8)), m.copper, { bone: boil, ...bo, pos: [cx, by, WZ], rot: [PI / 2, 0, 0], label: 'boiler' });
    if (!L2) for (const z of (L0 ? [-0.18, 0, 0.18] : [0])) K.mesh(K.torus(br + 0.004, 0.009, lod === 0 ? 4 : 3, K.seg(18, 8)), m.brass, { bone: boil, ...bo, pos: [cx, by, WZ + z], label: 'boiler' });
    for (const z of [-0.13, 0.13]) K.mesh(K.box(0.26, 0.11, 0.05, 0), m.paint, { bone: boil, ...bo, pos: [cx, by - br + 0.0, WZ + z], label: 'boiler' });
    if (!L2) K.mesh(K.lathe([[0.05, 0], [0.05, 0.05], [0.04, 0.08], [0, 0.095]], K.seg(10, 6)), m.brass, { bone: boil, ...bo, pos: [cx, by + br - 0.01, WZ - 0.08], label: 'boiler' });
    if (L0) K.mesh(K.cyl(0.012, 0.012, 0.09, 6), m.brass, { bone: boil, ...bo, pos: [cx, by + br + 0.04, WZ + 0.12], label: 'boiler' });
    if (lod < 2) K.mesh(K.box(0.012, 0.012, 0.12, 0), m.dark, { bone: boil, ...bo, pos: [cx, by + br + 0.085, WZ + 0.16], label: 'boiler' });
    run(boil, [[cx - sx * 0.15, WE + 0.68, WZ], [sx * (TS / 2 + 0.02), WE + 0.68, WZ], [sx * (TS / 2 + 0.02), TY0 + 0.1, PZ]], 0.016, m.copper, 'main', bo);
    // the bucket elevator's timber casing up the back of the wing, a hopper at its head
    if (lod < 2) {
      K.mesh(K.box(0.16, WE + 0.35, 0.14, 0), m.woodDark, { bone: wings, pos: [sx * 1.25, (WE + 0.35) / 2, WZ - WD / 2 - 0.08], label: 'elevator' });
      K.mesh(K.box(0.22, 0.12, 0.2, 0), m.woodDark, { bone: wings, pos: [sx * 1.25, WE + 0.38, WZ - WD / 2 - 0.08], label: 'elevator' });
    }
    // the stack at the back corner: round brick, banded (STACK-R), to 3.3
    C.stack(K, stacks, { type: 'R', height: 3.3, radius: 0.15, pos: [sx * 1.5, 0, WZ - WD / 2 - 0.22], ...bo, name: 'stack' + (sx < 0 ? 'W' : 'E') });
    if (sx < 0) C.stump(K, stacks, { pos: [sx * 1.5, 0, WZ - WD / 2 - 0.22], r: 0.15, h: 1.5, seg: 14, name: 'stackStump' });
  }
  // the steam main along the wings' fronts, lagged, on brackets
  if (lod < 2) for (const sx of [-1, 1]) run(wings, [[sx * (WX1 - 0.06), 0.86, WF + 0.04], [sx * (WX0 + 0.05), 0.86, WF + 0.04]], 0.02, m.canvas || m.cream, 'lagged main');

  // ---- the pavilion: cream ashlar, a rusticated ground floor, tall arched windows; the clock tower out of its roof
  C.block(K, pavi, {
    w: PW, d: PD, h: PE, kind: 'ashlar', pos: [0, 0, PZ], strings: [1.0], cornice: 'eaves', flat: ['back'], name: 'pav',
    front: [{ kind: 'door', x: 0, y: 0.08, w: 0.6, h: 0.9, fill: { type: 'double' } }, { kind: 'window', x: -0.42, y: 0.2, w: 0.2, h: 0.62, head: 'arch' }, { kind: 'window', x: 0.42, y: 0.2, w: 0.2, h: 0.62, head: 'arch' },
      ...[-0.36, 0, 0.36].map((x) => ({ kind: 'window', x, y: 1.14, w: 0.22, h: 0.68, head: 'arch', fill: x > 0 ? { unless: 'dmg2' } : {} }))],
    back: [-0.36, 0.36].map((x) => ({ kind: 'window', x, y: 1.14, w: 0.22, h: 0.68, head: 'arch' })),
    left: false, right: false,
  });
  // rustication: banded courses across the ground floor's front (LOD 0, 1); engaged columns between the upper windows
  if (lod === 0) for (let y = 0.18; y < 0.98; y += 0.1) for (const [a, b] of [[-PW / 2, -0.53], [-0.31, -0.32], [0.32, 0.31], [0.53, PW / 2]]) if (b - a > 0.02) K.mesh(K.box(b - a, 0.012, 0.012, 0), m.fieldstone, { bone: pavi, pos: [(a + b) / 2, y, PF + 0.004], label: 'rustication' });
  if (L0) for (const x of [-0.54, -0.18, 0.18, 0.54]) K.mesh(K.cyl(0.035, 0.035, 0.88, K.seg(12, 6)), m.ashlar, { bone: pavi, pos: [x, 1.52, PF + 0.02], label: 'columns' });
  C.roof(K, roofP, { type: 'mansard', pattern: L0 ? 'diamond' : 'band', w: PW + 0.04, d: PD, h1: 0.4, pitch: 30, dormers: 0, gutters: lod < 2, name: 'roofP' });
  // banners either side of the upper windows
  // the owner's colour where a town would fly it (the roofs are slate): long banners down the pavilion and the wings,
  // bunting along the wings under the eaves, painted clock boards, the boilers' cradles, the tympanum, the tower's flag
  for (const s of [-1, 1]) C.banner(K, pavi, { w: 0.18, h: 0.62, pos: [s * 0.54, 1.98, PF + 0.04], name: 'ban' + (s < 0 ? 'W' : 'E') });
  // a long banner down the middle of each wing's front
  for (const sx of [-1, 1]) C.banner(K, wings, { w: 0.2, h: 0.78, pos: [sx * (WX0 + WX1) / 2, WE - 0.12, WF], name: 'banW' + (sx < 0 ? 'W' : 'E') });
  for (const sx of [-1, 1]) C.bunting(K, wings, { a: [sx * (WX1 - 0.04), 1.04, WF + 0.03], b: [sx * (WX0 + 0.04), 1.04, WF + 0.03], sag: 0.05, name: 'bunt' + (sx < 0 ? 'W' : 'E') });

  // ---- the portico: steps, four columns, the entablature, a pediment with the gear
  const PO = { z: PF + 0.26, w: 0.96, d: 0.46, h: 0.9 };
  for (let i = 0; i < (L2 ? 1 : 3); i++) K.mesh(K.box(PO.w + 0.24 - i * 0.08, 0.04, PO.d + 0.16 - i * 0.08, 0), m.stone, { bone: pavi, pos: [0, 0.02 + i * 0.04, PO.z + 0.04 - i * 0.02], label: 'portico' });
  for (const x of [-0.39, -0.13, 0.13, 0.39]) {
    K.mesh(K.cyl(0.042, 0.048, PO.h, L2 ? 6 : K.seg(12, 8)), m.ashlar, { bone: pavi, pos: [x, 0.12 + PO.h / 2, PO.z + PO.d / 2 - 0.06], label: 'portico' });
    if (L0) { K.mesh(K.box(0.11, 0.035, 0.11, 0), m.stone, { bone: pavi, pos: [x, 0.12 + PO.h + 0.0175, PO.z + PO.d / 2 - 0.06], label: 'portico' }); K.mesh(K.box(0.11, 0.03, 0.11, 0), m.stone, { bone: pavi, pos: [x, 0.135, PO.z + PO.d / 2 - 0.06], label: 'portico' }); }
  }
  const ey = 0.12 + PO.h + 0.035;
  K.mesh(K.box(PO.w + 0.06, 0.1, PO.d + 0.02, 0), m.ashlar, { bone: pavi, pos: [0, ey + 0.05, PO.z], label: 'portico' });
  {
    // the pediment: a low triangle in stone with its raking cornices, the gear in the tympanum
    const ph = 0.24, sh = new THREE.Shape([[-PO.w / 2 - 0.04, 0], [PO.w / 2 + 0.04, 0], [0, ph]].map((p) => new THREE.Vector2(...p)));
    K.mesh(new THREE.ExtrudeGeometry(sh, { depth: PO.d, bevelEnabled: false }).translate(0, 0, -PO.d / 2), m.ashlar, { bone: pavi, pos: [0, ey + 0.1, PO.z], label: 'portico' });
    if (!L2) for (const s of [-1, 1]) K.mesh(K.box(Math.hypot(PO.w / 2 + 0.06, ph) + 0.02, 0.03, PO.d + 0.05, 0), paviRoof, { bone: pavi, pos: [s * (PO.w / 4 + 0.02), ey + 0.1 + ph / 2 + 0.015, PO.z], rot: [0, 0, -s * Math.atan2(ph, PO.w / 2 + 0.04)], label: 'portico' });
    K.mesh(new THREE.ShapeGeometry(new THREE.Shape([[-PO.w / 2 + 0.03, 0.02], [PO.w / 2 - 0.03, 0.02], [0, ph - 0.03]].map((p) => new THREE.Vector2(...p)))), m.paint, { bone: pavi, pos: [0, ey + 0.1, PO.z + PO.d / 2 + 0.002], label: 'tympanum' });
    C.emblem(K, pavi, { size: 0.15, pos: [0, ey + 0.1 + ph * 0.36, PO.z + PO.d / 2 + 0.005], name: 'gear' });
  }

  // ---- the clock tower: brick with quoins from the roof, the clock stage with four dials, a gallery, the dome
  const tw = (g, mat, pos, o = {}) => K.mesh(g, mat, { bone: tower, pos: [pos[0], pos[1], PZ + pos[2]], label: 'tower', ...o });
  const t0 = PE + 0.2, t1 = TCL - 0.2;
  tw(K.box(TS, t1 - t0, TS, 0), m.brick, [0, (t0 + t1) / 2, 0]);
  if (lod < 2) for (const sx of [-1, 1]) for (const sz of [-1, 1]) tw(K.box(0.07, t1 - t0, 0.07, 0), m.stone, [sx * (TS / 2 - 0.03), (t0 + t1) / 2, sz * (TS / 2 - 0.03)]);
  // louvres on the shaft's faces
  if (lod < 2) for (const [a] of faces) { const n = [Math.sin(a), 0, Math.cos(a)]; tw(K.box(0.18, 0.28, 0.02, 0), m.woodDark, [n[0] * (TS / 2 + 0.005), t0 + 0.28, n[2] * (TS / 2 + 0.005)], { rot: [0, a, 0] }); }
  // the clock stage: a stone cornice under it, the dials (lit), brass rings; stopped (2) and hanging (3) hands
  tw(K.box(TS + 0.06, 0.05, TS + 0.06, 0), m.stone, [0, t1, 0]);
  tw(K.box(TS + 0.02, 0.42, TS + 0.02, 0), m.stone, [0, TCL, 0]);
  // the dials' boards, painted
  faces.forEach(([a]) => tw(new THREE.PlaneGeometry(TS - 0.06, 0.38), m.paint, [Math.sin(a) * (TS / 2 + 0.011), TCL, Math.cos(a) * (TS / 2 + 0.011)], { rot: [0, a, 0] }));
  const dial = K.M.lamp(0xf4ead0, 0.6, 2.2, { color: 0xece4cc, rough: 0.5 });
  faces.forEach(([a], i) => {
    const n = [Math.sin(a), 0, Math.cos(a)], o = TS / 2 + 0.012;
    tw(new THREE.CircleGeometry(0.17, K.seg(24, 10)), dial, [n[0] * o, TCL, n[2] * o], { rot: [0, a, 0] });
    if (L0) tw(K.torus(0.17, 0.012, 4, 24), m.brass, [n[0] * o, TCL, n[2] * o], { rot: [0, a, 0] });
    // (the back dial, which the game camera never faces, keeps no hands below LOD 0)
    if (L2 || (i === 1 && !L0)) return;
    K.mesh(K.box(0.012, 0.15, 0.006, 0).translate(0, 0.06, 0), m.black, { bone: 'hands' + i, unless: 'dmg2', label: 'clock' });
    tw(K.box(0.016, 0.1, 0.006, 0).translate(0, 0.04, 0), m.black, [n[0] * (o + 0.012), TCL, n[2] * (o + 0.012)], { rot: [0, a, 2.1], unless: 'dmg3', label: 'clock' });
    // (the stopped and hanging hands: LOD 0 only)
    if (L0) tw(K.box(0.012, 0.15, 0.006, 0).translate(0, 0.06, 0), m.black, [n[0] * (o + 0.016), TCL, n[2] * (o + 0.016)], { rot: [0, a, -0.8], variant: 'dmg2', unless: 'dmg3', label: 'clock' });
    if (L0) tw(K.box(0.012, 0.15, 0.006, 0).translate(0, -0.06, 0), m.black, [n[0] * (o + 0.016), TCL, n[2] * (o + 0.016)], { rot: [0, a, 0.15], variant: 'dmg3', label: 'clock' });
  });
  // the gallery: a projecting cornice and railing over the clock stage, the flare mortar at its front
  K.mesh(K.box(TS + 0.14, 0.04, TS + 0.14, 0), m.stone, { bone: dome, pos: [0, TCL + 0.23, PZ], unless: 'dmg4', label: 'gallery' });
  if (L0) C.railing(K, dome, { points: [[-TS / 2 - 0.05, 0, TS / 2 + 0.05], [TS / 2 + 0.05, 0, TS / 2 + 0.05], [TS / 2 + 0.05, 0, -TS / 2 - 0.05], [-TS / 2 - 0.05, 0, -TS / 2 - 0.05], [-TS / 2 - 0.05, 0, TS / 2 + 0.05]], height: 0.16, pitch: 0.45, knobs: false, pos: [0, TCL + 0.25, PZ], unless: 'dmg4', name: 'gal' });
  K.mesh(K.cyl(0.025, 0.03, 0.1, K.seg(10, 6)), m.brass, { bone: 'mortar', pos: [0, 0.04, 0], rot: [-0.5, 0, 0], unless: 'dmg4', label: 'mortar' });
  // the dome: a drum, the verdigris dome on copper ribs, the lantern and finial (gone at damage 4: a broken stub)
  const dy0 = TCL + 0.25, domeG = K.lathe([[TS * 0.42, 0], [TS * 0.42, 0.06], [TS * 0.4, 0.1], [TS * 0.33, 0.2], [TS * 0.2, 0.28], [0.03, 0.31], [0, 0.31]], K.seg(20, 8));
  K.mesh(domeG, verd, { bone: dome, pos: [0, dy0, PZ], unless: 'dmg4', label: 'dome' });
  if (L0) for (let i = 0, n = 8; i < n; i++) { const a = i / n * TAU; K.mesh(K.box(0.014, 0.012, TS * 0.36, 0), m.copper, { bone: dome, pos: [Math.sin(a) * TS * 0.2, dy0 + 0.2, PZ + Math.cos(a) * TS * 0.2], rot: [0, a, 0], m: new THREE.Matrix4().makeRotationX(0), unless: 'dmg4', label: 'dome' }); }
  C.banner(K, dome, { kind: 'flag', pole: 0.6, w: 0.6, h: 0.38, segments: 4, pos: [0, dy0 + 0.3, PZ], unless: 'dmg4', name: 'towerFlag' });
  if (L0) K.mesh(K.ball(0.02, 8, 6), m.brass, { bone: dome, pos: [0, dy0 + 0.33, PZ], unless: 'dmg4', label: 'finial' });
  C.roofHole(K, dome, [0.06, dy0 + 0.18, PZ + 0.14], 0.07, 'dmg3', lod);
  // damage 4: the top broken away, a jagged stub of the clock stage, and the tower shot through: a ragged hole through
  // the clock stage where the front dial was, and the shaft holed lower down on the east face's side
  C.roofHole(K, tower, [0.04, TCL - 0.02, PZ + TS / 2 + 0.025], 0.26, 'dmg4', lod, 0);
  C.roofHole(K, tower, [-0.1, t0 + 0.32, PZ + TS / 2 + 0.02], 0.16, 'dmg4', lod, 0);
  tw(K.box(0.2, 0.36, 0.16, 0), m.stone, [0.33, TCL + 0.05, 0.18], { rot: [0.2, 0.3, -0.5], variant: 'dmg4', label: 'stub' });
  for (let i = 0; i < 5; i++) K.mesh(K.box(0.12, 0.08 + (i % 3) * 0.06, 0.12, 0), m.stone, { bone: tower, pos: [-0.24 + i * 0.12, TCL + 0.24, PZ + (i % 2 ? 0.25 : -0.25)], variant: 'dmg4', label: 'stub' });

  // ---- the council chamber behind, under its glazed iron vault
  C.block(K, cham, { w: CW, d: CD, h: CE, pos: [0, 0, CZ], cornice: 'eaves', quoins: false, flat: ['back', 'left', 'right'], name: 'cham', front: false,
    back: [-0.3, 0.3].map((x) => ({ kind: 'window', x, y: 0.25, w: 0.22, h: 0.45, head: 'arch' })), left: [{ kind: 'window', x: 0, y: 0.25, w: 0.22, h: 0.45, head: 'arch' }], right: [{ kind: 'window', x: 0, y: 0.25, w: 0.22, h: 0.45, head: 'arch' }] });
  C.roof(K, vault, { type: 'vault', w: CW + 0.04, d: CD + 0.04, gutters: false, rivets: false, name: 'vaultR' });

  // ---- the aether receiving manifold on the west end, under a glazed canopy, its sight glass aglow
  const MX = -WX1 + 0.04;
  if (lod < 2) {
    K.mesh(K.box(0.12, 0.012, 0.42, 0), m.glass, { bone: trim, pos: [MX - 0.06, 0.72, WZ + 0.2], rot: [0, 0, -0.25], label: 'manifold' });
    for (const z of [WZ, WZ + 0.4]) K.mesh(K.box(0.012, 0.012, 0.012, 0).scale(1, 0.1, 1), m.dark, { bone: trim, pos: [MX - 0.06, 0.7, z], label: 'manifold' });
    if (L0) run(trim, [[MX - 0.04, 0.15, WZ + 0.05], [MX - 0.04, 0.5, WZ + 0.05], [MX - 0.04, 0.5, WZ + 0.35], [MX - 0.04, 0.15, WZ + 0.35]], 0.014, m.brass, 'manifold');
  }
  K.mesh(K.cyl(0.025, 0.025, 0.2, K.seg(10, 6)), K.M.glow(K.PAL.aether, 1.6, { night: 2.6 }), { bone: trim, pos: [MX - 0.05, 0.4, WZ + 0.2], label: 'manifold' });

  // ---- the yard: setts and kerb, coal-hole covers along both edges, lamps at the portico, the engine in its pit
  C.yard(K, trim, { w: 3.4, d: 1.26, pos: [0, 0, PF + 0.76], ruts: 0, drains: [[-0.9, 0.5]], name: 'yard' });
  if (L0) for (const sx of [-1, 1]) for (const z of [0.55, 0.95, 1.35]) K.mesh(new THREE.CircleGeometry(0.06, K.seg(12, 8)), m.dark, { bone: trim, pos: [sx * 1.62, 0.014, z], rot: [-PI / 2, 0, 0], label: 'coal holes' });
  // (LOD 2: the lamps' light without the posts)
  if (!L2) for (const s of [-1, 1]) C.lampG(K, trim, { pos: [s * 0.62, 0, PO.z + PO.d / 2 + 0.12], name: 'lamp' + (s < 0 ? 'W' : 'E') });
  if (L0) C.heap(K, trim, { r: 0.22, h: 0.13, pos: [-1.3, 0, 1.15], name: 'coal' });
  if (lod === 0) C.barrel(K, trim, { pos: [-1.05, 0, 1.4], name: 'barrel' });
  // the engine: a lagged cylinder on a stone bed, the rod to the crank, the flywheel turning in its pit, a railing
  K.mesh(new THREE.PlaneGeometry(0.16, FR * 2 + 0.1), m.soot, { bone: trim, pos: [ENG[0], 0.013, ENG[2]], rot: [-PI / 2, 0, 0], label: 'engine' });
  K.mesh(K.box(0.2, 0.08, 0.55, 0), m.stone, { bone: trim, pos: [ENG[0] + 0.12, 0.04, ENG[2] - 0.2], label: 'engine' });
  K.mesh(K.cyl(0.07, 0.07, 0.22, K.seg(12, 6)), m.oak, { bone: trim, pos: [ENG[0] + 0.12, 0.16, ENG[2] - 0.38], rot: [PI / 2, 0, 0], label: 'engine' });
  if (lod < 2) for (const z of [-0.3, -0.46]) K.mesh(K.torus(0.072, 0.006, 3, K.seg(12, 6)), m.brass, { bone: trim, pos: [ENG[0] + 0.12, 0.16, ENG[2] + z], label: 'engine' });
  K.mesh(K.box(0.02, 0.02, 0.3, 0), m.steel, { bone: 'rod', pos: [0.1, 0, -0.08], label: 'engine' });
  // the flywheel turns about x (it stands in the yz plane): rim, hub, six spokes
  K.mesh(K.torus(FR, 0.022, L0 ? 6 : 3, L0 ? 28 : L2 ? 8 : 12), m.dark, { bone: 'flywheel', rot: [0, PI / 2, 0], label: 'flywheel' });
  if (!L2) K.mesh(K.cyl(0.035, 0.035, 0.07, K.seg(10, 6)), m.brass, { bone: 'flywheel', rot: [0, 0, PI / 2], label: 'flywheel' });
  for (let i = 0, n = L0 ? 6 : 3; i < n; i++) K.mesh(K.box(0.014, FR * 2, 0.022, 0), m.dark, { bone: 'flywheel', rot: [i / n * PI, 0, 0], label: 'flywheel' });
  if (L0) C.railing(K, trim, { points: [[ENG[0] - 0.16, 0, ENG[2] - FR - 0.12], [ENG[0] - 0.16, 0, ENG[2] + FR + 0.1], [ENG[0] + 0.24, 0, ENG[2] + FR + 0.1]], height: 0.3, name: 'pitRail' });

  // ---- damage: panes, a roof hole, a boiler ruptured (soot on it), rubble
  for (const [k, v] of Object.entries(BRK)) { const sx = +k.slice(0, -2), up = k[k.length - 2] === 'U', i = +k[k.length - 1];
    C.brokenPane(K, wings, [sx * (WX0 + WX1) / 2 + (i - 1) * 0.32, up ? 1.12 : 0.2, WF], up ? 0.2 : 0.22, up ? 0.38 : 0.42, v, lod); }
  C.brokenPane(K, pavi, [0.36, 1.14, PF], 0.22, 0.68, 'dmg2', lod);
  // holes in the mansards' upper slopes (shallow: they face the sky and the game camera), the east wing's then the pavilion's
  C.roofHole(K, roofW, [1.12, 0.47, 0.24], 0.2, 'dmg3', lod, 1.3);
  C.roofHole(K, roofP, [-0.25, 0.47, 0.3], 0.2, 'dmg4', lod, 1.3);
  if (!L2) K.mesh(K.ball(0.08, 6, 4), m.soot, { bone: boil, pos: [1.15, WE + 0.68, WZ + 0.1], scale: [1, 0.6, 1], variant: 'dmg3', label: 'rupture' });
  C.rubble(K, trim, { pos: [0.3, 0, PF + 0.75], r: 0.3, variant: 'dmg4', ghost: !L0, name: 'rubbleA' });
  C.rubble(K, trim, { pos: [-1.1, 0, WF + 0.3], r: 0.28, variant: 'dmg3', seed: 7, ghost: !L0, name: 'rubbleB' });

  // ---- construction: footings, pallets, scaffold screens on the fronts and round the tower
  C.site(K, site, { what: 'trench', w: 3.2, d: 1.0, pos: [0, 0, -0.4], name: 'trench' });
  C.site(K, scaf, { what: 'pallet', pos: [0.9, 0, 0.9], name: 'pallet' }); C.site(K, scaf, { what: 'pallet', pos: [-0.8, 0, 1.0], name: 'pallet2' });
  for (const sx of [-1, 1]) C.scaffoldScreen(K, scaf, { w: WX1 - WX0, h: WE, pos: [sx * (WX0 + WX1) / 2, 0, WF], lift: 0.5, name: 'scafW' + (sx < 0 ? 'W' : 'E') });
  C.scaffoldScreen(K, scaf, { w: PW + 0.1, h: PE, pos: [0, 0, PF + 0.5], lift: 0.5, decks: lod < 2, name: 'scafP' });
  for (const [a] of faces) C.scaffoldScreen(K, scafT, { w: TS + 0.1, h: TCL + 0.25 - PE, off: 0.08, pos: [Math.sin(a) * TS / 2, PE, PZ + Math.cos(a) * TS / 2], rot: [0, a, 0], decks: false, name: 'scafT' });

  // ---- at work: the rooms lit behind every window (a warm pane just proud of the glass: the panes of the lit hall
  // are a shade of lamplight even by day, brighter than any idle window at night), the doors open on the hall
  {
    const busy = K.M.lamp(0xffc878, 2.2, 4.2, { color: 0x3a2a18, rough: 0.6 });   // (bright enough to read against a sunlit wall)
    const pane = (x, y, z, w, h, a, arch) => {
      const g = arch ? new THREE.ShapeGeometry((() => { const sh = new THREE.Shape(), hs = h - w / 2; sh.moveTo(-w / 2, 0); sh.lineTo(w / 2, 0); sh.lineTo(w / 2, hs); sh.absarc(0, hs, w / 2, 0, PI, false); sh.lineTo(-w / 2, 0); return sh; })(), L0 ? 6 : 3) : new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0);
      K.mesh(g, busy, { bone: 'lit', pos: [x, y, z], rot: [0, a, 0], label: 'lit rooms' });
    };
    const ins = 0.006;   // (in front of the glass, set back 0.012 in its reveal; behind the sash bars and frame)
    for (const sx of [-1, 1]) {
      const cx = sx * (WX0 + WX1) / 2;
      for (const x of [-0.32, 0, 0.32]) { pane(cx + x, 0.22, WF - ins, 0.19, 0.38, 0); pane(cx + x, 1.14, WF - ins, 0.17, 0.34, 0); }
      for (const x of [-0.32, 0.32]) { pane(cx + x, 0.22, WZ - WD / 2 + ins, 0.19, 0.38, PI); pane(cx + x, 1.14, WZ - WD / 2 + ins, 0.17, 0.34, PI); }
      for (const z of [-0.25, 0.25]) { pane(sx * WX1 - sx * ins, 0.22, WZ + z, 0.19, 0.38, sx * PI / 2); pane(sx * WX1 - sx * ins, 1.14, WZ + z, 0.17, 0.34, sx * PI / 2); }
    }
    for (const x of [-0.42, 0.42]) pane(x, 0.22, PF - ins, 0.17, 0.58, 0, true);
    for (const x of [-0.36, 0, 0.36]) { pane(x, 1.16, PF - ins, 0.19, 0.64, 0, true); pane(x, 1.16, PZ - PD / 2 + ins, 0.19, 0.64, PI, true); }
    // the doorway: the lit hall seen past the open leaves (a warm deep, brighter low down where the lamps are)
    K.mesh(new THREE.PlaneGeometry(0.56, 0.86).translate(0, 0.43, 0), K.M.lamp(0xffb860, 2.6, 4.6, { color: 0x2a1c10 }), { bone: 'lit', pos: [0, 0.09, PF + 0.008], label: 'lit hall' });
    // the two leaves, oak with brass, swung in on their hinges (pivots at the opening's edges)
    for (const [b, s] of [['doorL', 1], ['doorR', -1]]) {
      K.mesh(K.box(0.29, 0.86, 0.025, 0).translate(s * 0.145, 0.43, -0.013), m.oak, { bone: b, label: 'doors' });
      if (!L2) K.mesh(K.box(0.24, 0.02, 0.03, 0).translate(s * 0.145, 0.62, -0.013), m.brass, { bone: b, label: 'doors' });
    }
  }
  // the whistle's lever on the east boiler, pulled while it blows
  if (!L2) K.mesh(K.box(0.014, 0.12, 0.014, 0).translate(0, 0.06, 0), m.brass, { bone: 'lever', label: 'whistle' });

  // ---- lights and emitters
  for (const s of [-1, 1]) K.light({ bone: trim, pos: [s * 0.62, 0.6, PO.z + PO.d / 2 + 0.12], color: K.PAL.lamp, size: 0.5, day: 0.05, night: 1 });
  // at work: lamplight pours out of the open doors (growing as the new hand is readied: the queue's progress), the
  // wings' rooms glow on all four sides, and the tower's lantern is lit, the hall's sign to the town that it is busy
  K.light({ bone: trim, pos: [0, 0.4, PF + 0.25], color: 0xffb860, size: 1.3, day: 0.55, night: 1.4, when: 'work', channel: 'queue', base: 0.55, chRate: 0.45, curve: { work: [0.9, 1, 0.95, 1, 0.85, 1] }, label: 'open doors' });
  K.light({ bone: trim, pos: [0, 0.5, PF + 0.55], color: 0xffc878, size: 2.0, day: 0.25, night: 0.9, when: 'work', channel: 'queue', base: 0.3, chRate: 0.7, label: 'light on the yard' });
  for (const sx of [-1, 1]) for (const [x, z] of [[0, WF + 0.08], [0, WZ - WD / 2 - 0.08], [sx * 0.55, WZ]]) K.light({ bone: trim, pos: [sx * (WX0 + WX1) / 2 + x, 0.9, z], color: 0xffc070, size: 0.8, day: 0.18, night: 0.8, when: 'work', label: 'lit rooms' });
  K.light({ bone: dome, pos: [0, dy0 + 0.22, PZ], color: 0xffd890, size: 0.9, day: 0.6, night: 1.4, when: 'work', curve: { work: [1, 0.7, 1, 0.7, 1, 0.7] }, label: 'tower lantern' });
  faces.forEach(([a]) => K.light({ bone: tower, pos: [Math.sin(a) * (TS / 2 + 0.05), TCL, PZ + Math.cos(a) * (TS / 2 + 0.05)], color: 0xfff0d0, size: 0.5, day: 0.05, night: 0.8 }));
  K.light({ bone: vault, pos: [0, 0.25, 0], color: K.PAL.lamp, size: 0.9, day: 0, night: 0.7 });
  K.light({ bone: trim, pos: [MX - 0.05, 0.4, WZ + 0.2], color: K.PAL.aether, size: 0.35, day: 0.3, night: 1 });
  // the stacks: idle, a thin wisp from the west one; at work both pour thick coal smoke, sparks flying from them by night
  for (const sx of [-1, 1]) K.emit('smoke', { bone: stacks, pos: [sx * 1.5, 3.32, WZ - WD / 2 - 0.22], rate: sx < 0 ? { idle: 0.5, work: 3.5 } : { idle: 0, work: 3.5 }, built: [1, 1], damage: sx < 0 ? [0, 0.8] : undefined, life: 4.5, size: [0.12, 0.75], speed: 0.3, rise: 0.2, color: 0x4a4440, color2: 0x8a847c });
  // the working plume (n-wing): a dense dark column from both stacks while it trains, so a working hall reads by day
  // from the game camera; the lighter chimney smoke above is its idle breath
  for (const sx of [-1, 1]) K.emit('plume', { bone: stacks, pos: [sx * 1.5, 3.36, WZ - WD / 2 - 0.22], rate: { work: 7 }, built: [1, 1], damage: [0, 0.8], size: [0.7, 1.7], color: 0x2e2a26, label: 'working plume' });
  for (const sx of [-1, 1]) K.emit('sparks', { bone: stacks, pos: [sx * 1.5, 3.34, WZ - WD / 2 - 0.22], dir: [0, 1, 0], speed: 0.9, spread: 0.35, rise: -0.5, rate: { work: 3 }, night: true, built: [1, 1], damage: [0, 0.6], life: 1.1, size: [0.05, 0.02], color: 0xffc060, color2: 0xff7020, label: 'sparks' });
  // the wing boilers blow off steam in turn while the hall works (seen from every side, over the roofs)
  for (const sx of [-1, 1]) K.emit('steam', { bone: boil, pos: [sx * (WX0 + WX1) / 2, WE + 0.72, WZ - 0.08], rate: { work: 5 }, burst: { every: 2.4, for: 0.7 }, built: [1, 1], damage: [0, 0.6], life: 1.6, size: [0.06, 0.32], speed: 0.45, rise: 0.3, label: 'boiler steam' });
  // damage: the ruptured boiler jets steam, smoke from the hole in the east wing's roof
  K.emit('steamjet', { bone: boil, pos: [1.15, WE + 0.68, WZ + 0.14], dir: [0.3, 0.5, 1], rate: 6, life: 0.8, size: [0.05, 0.25], damage: [0.6, 1] });
  K.emit('hurtsmoke', { bone: roofW, pos: [1.12, 0.5, 0.24], rate: 1.5, life: 3, size: [0.12, 0.6], damage: [0.6, 1] });
  K.emit('steam', { bone: boil, pos: [1.15, WE + 0.8, WZ - 0.1], rate: { work: 2 }, burst: { every: 3, for: 0.6 }, life: 1.2, size: [0.04, 0.2], label: 'whistle' });
  // the plot: the building owns its whole footprint, so its ground is paved or trodden out to the edge and bounded
  C.plot(K, 'root', { stager: S, flag: false, size: 4, ground: 'flags', edge: 'rail', gate: 1.2, posts: false, edgeBone: trim, name: 'plot' });
  // damage loud from the game camera by 35 % health, near ruin by 15 % (parts/concord_town.js ruin)
  C.ruin(K, 'root', { size: 4, fires: [[-1.15, 2.1, -0.36], [1.15, 2.1, -0.36], [0.3, 2.3, -0.1], [-0.3, 1.15, -1.33]], floor: [WE - 0.05, undefined, undefined, undefined], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

export function pose(P, clip, phase, o) {
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B;
  // the clocks: one minute-hand turn per idle loop (whole turns, so the loop joins)
  const k = clip === 'idle' ? phase : clip === 'work' ? phase : 0;
  for (let i = 0; i < 4; i++) if (B['hands' + i]) B['hands' + i].rotation.z = -k * TAU;
  // the engine: once round per idle loop, three times per work loop; the rod follows the crank pin
  const a = clip === 'idle' ? phase * TAU : clip === 'work' ? phase * TAU * 3 : 0;
  if (B.flywheel) B.flywheel.rotation.x = -a;
  if (B.rod) { B.rod.position.z += -0.06 * Math.cos(a); B.rod.position.y += 0.06 * Math.sin(a); }
  // at work the rooms are lit and the doors swing open (in over the loop's first fifth, then stand open); otherwise
  // all that is put away
  const lit = B.lit;
  if (lit) {
    if (clip !== 'work') lit.scale.setScalar(1e-4);
    else for (const [b, s] of [['doorL', 1], ['doorR', -1]]) if (B[b]) B[b].rotation.y = s * -1.25;
  }
  // the whistle's lever pulled at each blast (the steam's burst, every 2.4 s, is not on the clip's clock: a lean)
  if (B.lever) B.lever.rotation.z = clip === 'work' ? -0.5 * Math.max(0, Math.sin(phase * TAU * 2)) : 0;
  // the tower's flag: three waves an idle loop, two a work loop
  C.waveFlags(P, ['towerFlag'], clip === 'idle' || clip === 'work' ? phase : 0, clip === 'idle' ? 3 : 2);
}
