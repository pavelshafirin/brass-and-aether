// The Royal Academy (Brass Concord, view3d/roster/concord.md "Royal Academy"): infantry doctrine. A two-storey block
// of pale ashlar (2.3 x 1.5, eaves 1.50) under a hipped slate roof, a columned portico on the front with the owner's
// arms in its pediment; on the roof's ridge the observatory, a drum with pilasters and a green copper dome whose
// shutter slit opens south on the brass refractor, a brass orrery on the west slope and a glazed lantern on the east.
// Behind, the low brick laboratory wing with its tall fume flue; in the east yard the proving stand (a rail on
// trestles behind a sandbag traverse) where a test rocket goes up while a rocket research runs; clipped hedges and urns
// along the front, gas lamps. The owner's colour where a college would show it (the roofs are slate): the pediment's
// arms, the door, banners between the upper windows, the flag over the portico, the fascias.
// Clips: idle (the refractor's slow sweep, the orrery barely moving), research (the orrery turning, the refractor
// sweeping, the flue smoking, a test rocket each loop), work (as research), build (by progress, the sheet's order).
// Damage (parts/concord_town.js DMG): windows from 1; the refractor jammed and the orrery stopped at 2 (the damaged
// clips), the dome holed at 3, the refractor gone and two portico columns broken at 4.
import * as C from '../parts/concord.js';

const STAGES = { list: [] };
export const meta = {
  id: 'academy', name: 'Royal Academy', kind: 'building', faction: 'concord', class: 'building-large', size: 3, radius: 1.5, height: 2.4,
  clips: {
    idle: { dur: 12, loop: true, fps: 10 },
    research: { dur: 6, loop: true, fps: 20 },
    work: { dur: 6, loop: true, fps: 20 },
    build: { dur: 1, loop: false, frames: 61 },
    // from 40 % damage the instruments are jammed: the damaged clips hold them still
    idle_dmg: { dur: 1, loop: true, frames: 1 },
    research_dmg: { dur: 1, loop: true, frames: 1 },
    work_dmg: { dur: 1, loop: true, frames: 1 },
  },
  damagedAt: 0.4,
  variants: C.DMG.slice(),
};

const PI = Math.PI, TAU = PI * 2;
const BW = 2.3, BD = 1.5, BZ = -0.22, E1 = 0.85, EAVES = 1.5, FZ = BZ + BD / 2;   // the block; its front face
const RP = 31;                                                                    // roof pitch: the ridge at ~1.95
const DR = 0.35, DY = EAVES + 0.3, DH = 0.3;                                      // observatory drum: radius, base, height
const LW = { x0: 0.25, x1: 1.12, z0: -1.24, z1: BZ - BD / 2, h: 0.62 };          // laboratory wing
const FL = [0.95, -1.18];                                                         // the fume flue (x, z)
const PS = { x: 0.98, z: 0.98, a: 0.75 };                                         // proving stand: place, rail's elevation
const PO = { w: 0.9, d: 0.4, h: 0.82 };                                           // portico

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), L0 = lod === 0, L2 = lod === 2, M = K.M;
  const verd = M.copper({ color: 0x5fa08a, metal: 0.35, rough: 0.55 });
  const hedge = M.custom({ name: 'hedge', color: 0x2c4a2a, rough: 1, layer: 'rough', bump: 4 });
  const gravel = M.custom({ name: 'gravel', color: 0xb8ab90, rough: 1, layer: 'rough', bump: 2 });
  const S = C.stager(K);
  const site = S.strike('site', 0, 0.12);
  const scaf = S.strike('scaffold', 0.08, 0.88);
  const walls = S.sink('walls', 0.1, 0.5, { dy: EAVES + 0.02 });
  const lab = S.sink('lab', 0.15, 0.45, { dy: LW.h + 0.02 });
  const chim = S.sink('chimneys', 0.45, 0.6, { dy: 0.5 });
  const flue = S.sink('flue', 0.45, 0.65, { dy: 2.45 });
  const roof = S.grow('roof', 0.5, 0.75, { pos: [0, EAVES, BZ] });
  const obs = S.hoist('observatory', 0.75, 0.9, { h: 0.6 });
  const inst = S.pop('instruments', 0.9, 1);
  const trim = S.pop('trim', 0.92, 1);
  K.bone('shutter', { parent: obs, pos: [0, DY + DH, BZ] });
  K.bone('refractor', { parent: obs, pos: [0, DY + 0.16, BZ] });
  K.bone('orrery', { parent: inst, pos: [-0.62, EAVES + 0.3, BZ + 0.05] });
  K.bone('rocket', { parent: trim, pos: [PS.x - 0.22, 0.18, PS.z] });

  // ---- the block: pale ashlar, two storeys of tall sashes, a string course; windows break from damage 1
  const win = (x, y, h, o = {}) => ({ kind: 'window', x, y, w: 0.2, h, ...o });
  const BRK = { 'f-0.82': 'dmg1', 'b0.3': 'dmg2', 'f0.82': 'dmg3' };
  const row = (face, xs) => xs.flatMap((x) => [win(x, 0.16, 0.56, { fill: { unless: BRK[face + x] } }), win(x, E1 + 0.1, 0.42, { fill: { unless: BRK[face + x + 'u'] } })]);
  C.block(K, walls, {
    w: BW, d: BD, h: EAVES, kind: 'ashlar', pos: [0, 0, BZ], strings: [E1], cornice: 'eaves', name: 'blk', flat: ['back', 'left', 'right'],
    front: [{ kind: 'door', x: 0, y: 0.08, w: 0.5, h: 0.85 - 0.08, fill: { type: 'double' } }, ...row('f', [-0.82, -0.5, 0.5, 0.82]), win(0, E1 + 0.1, 0.42), win(-0.22, E1 + 0.1, 0.42), win(0.22, E1 + 0.1, 0.42)],
    back: row('b', [-0.8, -0.3, 0.3, 0.8]),
    left: row('l', [-0.35, 0.35]), right: row('r', [-0.35, 0.35]),
  });
  // (the band kept low: the observatory hides the slope's upper half from the game camera, and the slate must show
  // above the band as well as below it)
  C.roof(K, roof, { type: 'hip', pattern: 'band', bands: [[0.14, 0.34]], w: BW + 0.04, d: BD, pitch: RP, gutters: lod < 2, name: 'roofH' });
  // near ruin the west half of the front slope falls in
  C.roofHole(K, roof, [-0.55, 0.2, 0.42], 0.42, 'dmg4', lod, 1.0);
  for (const x of [-0.85, 0.85]) C.stack(K, chim, { type: 'S', height: 0.5, radius: 0.08, pos: [x, EAVES + 0.12, BZ - 0.3], name: 'chim' + (x < 0 ? 'W' : 'E') });
  // banners between the upper windows either side of the portico
  for (const x of [-0.66, 0.66]) C.banner(K, walls, { w: 0.14, h: 0.44, pos: [x, EAVES - 0.1, FZ], name: 'ban' + (x < 0 ? 'W' : 'E') });

  // ---- the portico: steps, four columns, entablature, pediment with the arms (the owner's colour round the gear)
  const pz = FZ + PO.d / 2;
  for (let i = 0; i < (L2 ? 1 : 3); i++) K.mesh(K.box(PO.w + 0.22 - i * 0.07, 0.04, PO.d + 0.14 - i * 0.06, 0), m.ashlar, { bone: walls, pos: [0, 0.02 + i * 0.04, pz + 0.03 - i * 0.02], label: 'portico' });
  [-0.36, -0.12, 0.12, 0.36].forEach((x, i) => {
    const broken = i === 0 || i === 2, o = { bone: walls, label: 'portico' };
    K.mesh(K.cyl(0.04, 0.046, PO.h, L2 ? 6 : K.seg(12, 8)), m.ashlar, { ...o, pos: [x, 0.12 + PO.h / 2, pz + PO.d / 2 - 0.06], unless: broken ? 'dmg4' : undefined });
    if (broken) K.mesh(K.cyl(0.042, 0.046, PO.h * 0.35, L2 ? 6 : K.seg(12, 8)), m.ashlar, { ...o, pos: [x, 0.12 + PO.h * 0.175, pz + PO.d / 2 - 0.06], variant: 'dmg4' });
    if (L0) K.mesh(K.box(0.1, 0.03, 0.1, 0), m.ashlar, { ...o, pos: [x, 0.12 + PO.h + 0.015, pz + PO.d / 2 - 0.06] });
  });
  const ey = 0.12 + PO.h + 0.03, ph = 0.22;
  K.mesh(K.box(PO.w + 0.06, 0.1, PO.d + 0.02, 0), m.ashlar, { bone: walls, pos: [0, ey + 0.05, pz], label: 'portico' });
  {
    const sh = new THREE.Shape([[-PO.w / 2 - 0.04, 0], [PO.w / 2 + 0.04, 0], [0, ph]].map((p) => new THREE.Vector2(...p)));
    K.mesh(new THREE.ExtrudeGeometry(sh, { depth: PO.d, bevelEnabled: false }).translate(0, 0, -PO.d / 2), m.ashlar, { bone: walls, pos: [0, ey + 0.1, pz], label: 'portico' });
    if (!L2) for (const s of [-1, 1]) K.mesh(K.box(Math.hypot(PO.w / 2 + 0.06, ph) + 0.02, 0.03, PO.d + 0.05, 0), m.roof, { bone: walls, pos: [s * (PO.w / 4 + 0.02), ey + 0.1 + ph / 2 + 0.015, pz], rot: [0, 0, -s * Math.atan2(ph, PO.w / 2 + 0.04)], label: 'portico' });
    K.mesh(new THREE.ShapeGeometry(new THREE.Shape([[-PO.w / 2 + 0.03, 0.02], [PO.w / 2 - 0.03, 0.02], [0, ph - 0.03]].map((p) => new THREE.Vector2(...p)))), m.paint, { bone: walls, pos: [0, ey + 0.1, pz + PO.d / 2 + 0.002], label: 'tympanum' });
    C.emblem(K, walls, { size: 0.14, pos: [0, ey + 0.1 + ph * 0.36, pz + PO.d / 2 + 0.006], name: 'arms' });
    C.banner(K, walls, { kind: 'flag', pole: 0.65, w: 0.54, h: 0.33, segments: 4, pos: [0, ey + 0.1 + ph, pz], name: 'flag' });
  }

  // ---- the observatory: a drum with pilasters on the ridge, the dome (holed at 3), its shutter slit, the refractor
  K.mesh(K.cyl(DR, DR + 0.02, DH + 0.3, K.seg(20, 10), true), m.ashlar, { bone: obs, pos: [0, DY + DH / 2 - 0.15, BZ], label: 'drum' });
  K.mesh(K.cyl(DR + 0.035, DR + 0.035, 0.04, K.seg(20, 10), true), m.ashlar, { bone: obs, pos: [0, DY + DH, BZ], label: 'drum' });
  if (!L2) for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; K.mesh(K.box(0.04, DH, 0.02, 0), m.ashlar, { bone: obs, pos: [Math.sin(a) * (DR + 0.008), DY + DH / 2, BZ + Math.cos(a) * (DR + 0.008)], rot: [0, a, 0], label: 'drum' }); }
  {
    // the dome turns on the shutter bone (the slit faces +z at rest); its slit is a dark band, the leaves either side
    const segs = K.seg(20, 10), dome = new THREE.SphereGeometry(DR, segs, K.seg(10, 5), 0.18 + PI / 2, TAU - 0.36, 0, PI / 2);
    // (near ruin the dome is blown off: everything on the shutter goes, the drum left open and black inside)
    const gone = { unless: 'dmg4' };
    K.mesh(dome, verd, { bone: 'shutter', label: 'dome', side: 'double', ...gone });
    K.mesh(new THREE.SphereGeometry(DR - 0.01, 6, K.seg(10, 5), PI / 2 - 0.18, 0.36, 0, PI / 2), M.lamp(K.PAL.lamp, 0.1, 1.6, { color: 0x1a1612 }), { bone: 'shutter', label: 'slit', ...gone });
    if (!L2) for (const s of [-1, 1]) K.mesh(K.box(0.02, 0.012, DR * 1.5, 0), m.copper, { bone: 'shutter', pos: [s * 0.08, DR * 0.72, DR * 0.42], rot: [-0.85, 0, 0], label: 'dome', ...gone });
    if (L0) for (let i = 1; i < 8; i++) { const a = i / 8 * TAU; K.mesh(new THREE.TorusGeometry(DR + 0.004, 0.006, 3, 12, PI / 2).rotateZ(0).rotateY(a + PI / 2), m.copper, { bone: 'shutter', rot: [0, 0, 0], label: 'dome', ...gone }); }
    K.mesh(K.ball(0.025, 8, 6), m.brass, { bone: 'shutter', pos: [0, DR + 0.01, 0], label: 'dome', ...gone });
    C.roofHole(K, 'shutter', [-0.2, DR * 0.6, -0.2], 0.12, 'dmg3', lod, 0.8, 'dmg4');
    K.mesh(new THREE.CircleGeometry(DR + 0.01, K.seg(20, 10)).rotateX(-PI / 2), m.soot, { bone: obs, pos: [0, DY + DH + 0.025, BZ], variant: 'dmg4', label: 'drum open' });
    // a piece of the dome come down on the front slope
    K.mesh(new THREE.SphereGeometry(DR, K.seg(10, 5), K.seg(6, 3), 0, PI * 0.8, 0, PI / 2), verd, { bone: obs, pos: [0.55, EAVES + 0.12, BZ + 0.45], rot: [0.9, 0.4, 0.3], side: 'double', variant: 'dmg4', label: 'dome fallen' });
  }
  // the refractor: a brass tube on a fork mount, its objective end up through the slit (gone at 4)
  K.mesh(K.cyl(0.03, 0.04, 0.12, 8), m.dark, { bone: 'refractor', pos: [0, -0.06, 0], unless: 'dmg4', label: 'refractor' });
  K.mesh(K.cyl(0.032, 0.026, 0.5, K.seg(10, 6)).rotateX(-0.75).translate(0, 0.15, 0.18), m.brass, { bone: 'refractor', unless: 'dmg4', label: 'refractor' });

  // ---- the orrery on the west slope: a plinth, the sun, five planets on arms (three at LOD 1, one at LOD 2)
  K.mesh(K.box(0.2, 0.18, 0.2, 0), m.ashlar, { bone: inst, pos: [-0.62, EAVES + 0.2, BZ + 0.05], label: 'orrery' });
  K.mesh(K.ball(0.045, 10, 8), K.M.glow(0xffc860, 0.6, { night: 1.6, color: 0xc89030 }), { bone: 'orrery', pos: [0, 0.08, 0], label: 'orrery' });
  K.mesh(K.cyl(0.008, 0.008, 0.08, 5), m.brass, { bone: 'orrery', pos: [0, 0.04, 0], label: 'orrery' });
  const PL = [[0.08, 0.014, 0x8a8a80], [0.12, 0.02, 0xc8a060], [0.16, 0.02, 0x4a78b0], [0.2, 0.016, 0xb05030], [0.25, 0.032, 0xc8b080]];
  PL.slice(0, L0 ? 5 : L2 ? 1 : 3).forEach(([r, s, c], i) => {
    const a = i * 2.2;
    K.mesh(K.box(r, 0.006, 0.006, 0).translate(r / 2, 0, 0), m.brass, { bone: 'orrery', pos: [0, 0.07 - i * 0.006, 0], rot: [0, a, 0], label: 'orrery' });
    K.mesh(K.ball(s, L0 ? 8 : 5, L0 ? 6 : 4), M.custom({ name: 'planet' + i, color: c, rough: 0.5 }), { bone: 'orrery', pos: [Math.cos(a) * r, 0.07 - i * 0.006, -Math.sin(a) * r], label: 'orrery' });
  });
  // the glazed lantern on the east slope
  K.mesh(K.box(0.24, 0.14, 0.24, 0), m.glass, { bone: inst, pos: [0.62, EAVES + 0.26, BZ + 0.05], label: 'lantern' });
  K.mesh(K.cone(0.18, 0.1, 4).rotateY(PI / 4), m.roofTC, { bone: inst, pos: [0.62, EAVES + 0.38, BZ + 0.05], label: 'lantern' });

  // ---- the laboratory wing behind, brick, its fume flue with a cowl (to 2.4)
  C.block(K, lab, { w: LW.x1 - LW.x0, d: LW.z1 - LW.z0, h: LW.h, pos: [(LW.x0 + LW.x1) / 2, 0, (LW.z0 + LW.z1) / 2], cornice: 'eaves', quoins: false, name: 'lab', flat: ['back', 'left', 'right'],
    back: [-0.2, 0.2].map((x) => ({ kind: 'window', x, y: 0.15, w: 0.2, h: 0.34 })), right: [{ kind: 'window', x: 0, y: 0.15, w: 0.16, h: 0.34 }], left: false, front: false });
  C.roof(K, lab, { type: 'leanto', w: LW.x1 - LW.x0 + 0.04, d: LW.z1 - LW.z0 + 0.04, pitch: 20, pos: [(LW.x0 + LW.x1) / 2, LW.h, (LW.z0 + LW.z1) / 2], gutters: false, name: 'labRoof' });
  K.mesh(K.cyl(0.05, 0.06, 2.3, K.seg(10, 6), true), m.iron, { bone: flue, pos: [FL[0], 1.15, FL[1]], label: 'flue' });
  if (!L2) for (const y of [0.9, 1.6]) K.mesh(K.box(0.04, 0.012, 0.3, 0), m.dark, { bone: flue, pos: [FL[0], y, FL[1] + 0.15], label: 'flue' });
  K.mesh(K.cone(0.11, 0.1, K.seg(10, 6)), m.iron, { bone: flue, pos: [FL[0], 2.38, FL[1]], label: 'flue' });
  if (!L2) K.mesh(K.cyl(0.07, 0.07, 0.05, K.seg(10, 6), true), m.paint, { bone: flue, pos: [FL[0], 2.2, FL[1]], label: 'flue' });

  // ---- the proving stand: a rail on two trestles, angled up eastward, behind a sandbag traverse; the test rocket
  {
    const L = 0.55, c = Math.cos(PS.a), s = Math.sin(PS.a), x0 = PS.x - 0.22, y0 = 0.18;
    K.mesh(K.box(L, 0.02, 0.04, 0).translate(L / 2, 0, 0), m.dark, { bone: trim, pos: [x0, y0, PS.z], rot: [0, 0, PS.a], label: 'stand' });
    for (const [k, h] of [[0.1, y0 + 0.05], [0.7, y0 + L * 0.7 * s]]) K.mesh(K.box(0.03, h, 0.12, 0), m.oak, { bone: trim, pos: [x0 + L * k * c, h / 2, PS.z], label: 'stand' });
    C.sandbags(K, trim, { length: 0.5, rows: 4, pos: [PS.x - 0.1, 0, PS.z - 0.25], name: 'traverse' });
    K.mesh(K.cyl(0.018, 0.018, 0.16, 6).rotateZ(-PI / 2).translate(0.1, 0.03, 0), m.paint, { bone: 'rocket', rot: [0, 0, PS.a], label: 'rocket' });
    K.mesh(K.cone(0.018, 0.04, 6).rotateZ(-PI / 2).translate(0.2, 0.03, 0), m.dark, { bone: 'rocket', rot: [0, 0, PS.a], label: 'rocket' });
  }

  // ---- the front: a gravel walk, clipped hedges and urns either side, lamps; damage parts; the site kit
  C.yard(K, trim, { w: 0.8, d: 0.3, pos: [0, 0, pz + PO.d / 2 + 0.15], ruts: 0, line: false, name: 'walk' });
  K.mesh(new THREE.PlaneGeometry(2.5, 0.55), gravel, { bone: trim, pos: [0, 0.006, FZ + 0.35], rot: [-PI / 2, 0, 0], label: 'gravel' });
  for (const s of [-1, 1]) {
    K.mesh(K.box(0.62, 0.16, 0.12, L0 ? 0.03 : 0), hedge, { bone: trim, pos: [s * 0.82, 0.08, FZ + 0.42], label: 'hedge' });
    if (!L2) for (const x of [0.48, 1.16]) {
      K.mesh(K.lathe([[0.05, 0], [0.04, 0.03], [0.02, 0.05], [0.06, 0.12], [0.065, 0.14], [0, 0.14]], K.seg(10, 6)), m.ashlar, { bone: trim, pos: [s * x, 0.12, FZ + 0.42], label: 'urns' });
      K.mesh(K.box(0.1, 0.12, 0.1, 0), m.ashlar, { bone: trim, pos: [s * x, 0.06, FZ + 0.42], label: 'urns' });
    }
    C.lampG(K, trim, { pos: [s * 0.36, 0, pz + PO.d / 2 + 0.3], name: 'lamp' + (s < 0 ? 'W' : 'E') });
  }
  for (const [k, v] of Object.entries(BRK)) { const f = k[0], x = parseFloat(k.slice(1)); if (f === 'f') C.brokenPane(K, walls, [x, 0.16, FZ], 0.2, 0.56, v, lod); }
  C.brokenPane(K, walls, [0.3, 0.16, BZ - BD / 2], 0.2, 0.56, 'dmg2', lod);
  C.roofHole(K, roof, [-0.55, 0.22, 0.38], 0.18, 'dmg3', lod, 1.0);
  C.rubble(K, trim, { pos: [-0.3, 0, pz + PO.d / 2 + 0.02], r: 0.22, variant: 'dmg4', name: 'rubble' });
  C.site(K, site, { what: 'trench', w: BW - 0.2, d: BD - 0.2, pos: [0, 0, BZ], name: 'trench' });
  C.site(K, site, { what: 'pallet', pos: [-0.9, 0, 0.9], name: 'pallet' });
  C.scaffoldScreen(K, scaf, { w: BW + 0.1, h: EAVES, pos: [0, 0, FZ + 0.42], lift: 0.5, name: 'scafF' });
  for (const s of [-1, 1]) C.scaffoldScreen(K, scaf, { w: BD + 0.1, h: EAVES, pos: [s * BW / 2, 0, BZ], rot: [0, s * PI / 2, 0], lift: 0.5, off: 0.06, decks: false, name: 'scafS' + (s < 0 ? 'W' : 'E') });

  // ---- lights and emitters
  for (const s of [-1, 1]) K.light({ bone: trim, pos: [s * 0.36, 0.6, pz + PO.d / 2 + 0.3], color: K.PAL.lamp, size: 0.5, day: 0.05, night: 1 });
  K.light({ bone: 'shutter', pos: [0, DR * 0.5, DR * 0.8], color: K.PAL.lamp, size: 0.4, day: 0, night: 0.8 });
  K.light({ bone: lab, pos: [(LW.x0 + LW.x1) / 2, 0.3, LW.z0 - 0.05], color: 0xffd090, size: 0.4, day: 0, night: 0.7, when: 'research' });
  // n-wing: lecture lamps lit in the lab and at the doors while it trains or researches, by day too
  for (const w of ['work', 'research']) { K.light({ bone: lab, pos: [(LW.x0 + LW.x1) / 2, 0.35, LW.z0 - 0.08], color: 0xffd090, size: 0.8, day: 0.4, night: 0.6, when: w, built: [1, 1], label: 'lab lit' });
    K.light({ bone: trim, pos: [0, 0.45, pz + PO.d / 2 + 0.2], color: K.PAL.lamp, size: 0.8, day: 0.35, night: 0.8, when: w, built: [1, 1], label: 'doors lit' }); }
  K.emit('steam', { bone: flue, pos: [FL[0], 2.4, FL[1]], rate: { research: 2, work: 2, idle: 0 }, built: [1, 1], life: 1.2, size: [0.03, 0.2], speed: 0.4, rise: 0.3, label: 'flue steam' });
  K.emit('smoke', { bone: flue, pos: [FL[0], 2.45, FL[1]], rate: { research: 1.6, work: 1.6, idle: 0 }, built: [1, 1], life: 3, size: [0.05, 0.35], speed: 0.2, rise: 0.15, color: 0xe8e4dc });
  for (const x of [-0.85, 0.85]) K.emit('smoke', { bone: chim, pos: [x, EAVES + 0.64, BZ - 0.3], rate: { idle: 0.4 }, built: [1, 1], life: 3, size: [0.05, 0.3], speed: 0.12, rise: 0.12 });
  // the test rocket's flame and smoke while it climbs (the first third of the research loop)
  K.emit('fire', { bone: 'rocket', pos: [0, 0.03, 0], rate: { research: 20 }, curve: { research: [1, 1, 0, 0, 0, 0, 0, 0, 0] }, life: 0.25, size: [0.03, 0.08], label: 'rocket flame' });
  K.emit('smoke', { bone: 'rocket', pos: [0, 0.03, 0], rate: { research: 10 }, curve: { research: [1, 1, 0.3, 0, 0, 0, 0, 0, 0] }, life: 1.6, size: [0.04, 0.25], speed: 0.05, rise: 0.05, color: 0xd8d4cc, label: 'rocket trail' });
  K.emit('hurtsmoke', { bone: roof, pos: [-0.55, 0.25, 0.38], rate: 1.5, life: 3, size: [0.1, 0.5], damage: [0.6, 1] });
  // the plot: the building owns its whole footprint, so its ground is paved or trodden out to the edge and bounded
  C.plot(K, 'root', { stager: S, flag: false, size: 3, ground: 'gravel', edge: 'rail', gate: 0.7, edgeBone: trim, name: 'plot' });
  // damage loud from the game camera by 35 % health, near ruin by 15 % (parts/concord_town.js ruin)
  C.ruin(K, 'root', { size: 3, fires: [[-0.6, 1.75, -0.22], [0.6, 1.75, -0.22], [0.68, 0.7, -0.8], [0, DY + DH, BZ]], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

export function pose(P, clip, phase, o) {
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, busy = clip === 'research' || clip === 'work', idle = clip === 'idle';
  // the dome turns the slit to and fro and the refractor sweeps with it; the orrery turns (once a loop when busy)
  if (B.shutter) B.shutter.rotation.y = idle || busy ? 0.6 * Math.sin(phase * TAU) : 0;
  if (B.refractor) { B.refractor.rotation.y = idle || busy ? 0.6 * Math.sin(phase * TAU) : 0; B.refractor.rotation.x = busy ? 0.15 * Math.sin(phase * TAU * 2) : 0; }
  if (B.orrery) B.orrery.rotation.y = busy ? phase * TAU : 0;
  // the test rocket: up its rail and away in the first third of the research loop, back on the rail from the half
  if (B.rocket) {
    const k = busy ? phase * 3 : 2;
    if (k < 1) { const d = 0.5 * k * k * 6; B.rocket.position.x += Math.cos(0.75) * d; B.rocket.position.y += Math.sin(0.75) * d; if (k > 0.5) B.rocket.scale.setScalar(Math.max(1e-4, (1 - k) * 2)); }
    else if (k < 1.5) B.rocket.scale.setScalar(1e-4);
  }
  C.waveFlags(P, ['flag'], idle || busy ? phase : 0, idle ? 4 : 2);
}
