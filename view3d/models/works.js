// The Engineering Works (Brass Concord, view3d/roster/concord.md "Engineering Works"): machine doctrine. A brick
// workshop (2.0 x 1.6, eaves 1.15) under a slate roof with a glazed ridge lantern; on its front a train of three
// brass gears carries the drive from the engine up to the line shafting, beside a roller door half up on the dark
// shop (lathes, a belt, a steam hammer just inside); the engine in its lean-to at the back with its stack; at the
// front-right the iron dynamo house, hazard-striped in the owner's colour and black, carrying the experimental coil on
// its mast (copper windings, the brass toroid at 2.45); racks of Leyden jars on the shop roof that charge it; in the
// yard a spider prototype hangs from a hoist frame while its governor valves are fitted.
// The owner's colour where a works would show it (the roof is slate): the dynamo house's stripes, the roller door,
// banners, the fascias, a band on the stack, the lantern's little roof along the ridge.
// n-wing (the roof dressed): plain Welsh slate as on the Town Hall and the Tenement (no coloured band), glazed roof
// lights set into both slopes (lit from the shop at night), two louvred ventilators on the ridge, lead flashing along
// the ridge, and a roof ladder up the front slope to the lantern.
// Clips: idle (the gears slow, a crackle at the coil now and then), research (gears at speed, arcs from the toroid to
// its grounding rod, the jars aglow, the prototype twitching), work (as research), build (by progress, the sheet's
// order). Damage: windows from 1, the jars shattered at 2, the coil spitting short arcs at 3, the prototype fallen at 4.
import * as C from '../parts/concord.js';

const STAGES = { list: [] };
export const meta = {
  id: 'works', name: 'Engineering Works', kind: 'building', faction: 'concord', class: 'building-large', size: 3, radius: 1.5, height: 2.5,
  clips: {
    idle: { dur: 8, loop: true, fps: 12 },
    research: { dur: 4, loop: true, fps: 24 },
    work: { dur: 4, loop: true, fps: 24 },
    build: { dur: 1, loop: false, frames: 61 },
  },
  variants: C.DMG.slice(),
};

const PI = Math.PI, TAU = PI * 2;
const SX = -0.2, SZ = -0.2, SW = 2.0, SD = 1.6, SE = 1.15, FZ = SZ + SD / 2;   // the shop; its front face
const DX = 0.95, DZ = 0.85, DS = 0.66, DE = 0.78;                              // the dynamo house
const CT = 2.42;                                                               // the coil's toroid
const GM = 0.015, GT = [48, 28, 16];                                           // gear module and teeth
const HF = { x: -1.0, z: 1.02, h: 1.0 };                                       // the hoist frame

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), L0 = lod === 0, L2 = lod === 2, M = K.M;
  const S = C.stager(K);
  const site = S.strike('site', 0, 0.12);
  const scaf = S.strike('scaffold', 0.08, 0.85);
  const shop = S.sink('shop', 0.1, 0.5, { dy: SE + 0.02 });
  const dyn = S.sink('dynamo', 0.3, 0.55, { dy: DE + 0.02 });
  const lean = S.sink('leanto', 0.2, 0.5, { dy: 0.72 });
  const stack = S.sink('stack', 0.3, 0.55, { dy: 2.1 });
  const roof = S.grow('roof', 0.5, 0.75, { pos: [SX, SE, SZ] });
  const coil = S.grow('coil', 0.7, 0.9, { pos: [DX, DE, DZ] });
  const gears = S.pop('gears', 0.85, 0.95);
  const kit = S.pop('kit', 0.9, 1);
  K.bone('door', { parent: shop, pos: [SX - 0.55, 0, FZ + 0.01] });
  K.bone('prototype', { parent: kit, pos: [HF.x, HF.h - 0.04, HF.z] });
  for (let i = 0; i < 3; i++) K.bone('arc' + i, { parent: coil, pos: [0, CT - DE, 0] });

  // ---- the shop: brick, tall windows, the roller door opening (0.6 x 0.8) on the west of the front
  const win = (x, y, o = {}) => ({ kind: 'window', x, y, w: 0.22, h: 0.6, head: 'arch', ...o });
  C.block(K, shop, {
    w: SW, d: SD, h: SE, pos: [SX, 0, SZ], strings: [], cornice: 'eaves', name: 'shop', flat: ['back', 'left', 'right'],
    front: [{ kind: 'door', x: -0.55, y: 0, w: 0.62, h: 0.82, fill: false }, win(-0.94, 0.25, { fill: { unless: 'dmg1' } })],
    back: [-0.6, 0, 0.6].map((x) => win(x, 0.25)), right: [-0.4, 0.4].map((x) => win(x, 0.25)), left: [-0.4, 0.4].map((x) => win(x, 0.25, { fill: { unless: x > 0 ? 'dmg3' : undefined } })),
  });
  C.roof(K, roof, { type: 'gable', tc: false, w: SW + 0.06, d: SD + 0.04, pitch: 39, gutters: lod < 2, name: 'roofG' });
  // n-wing: the slopes' furniture. A point on slope s (+1 the front) a fraction f of the way up, at x, lifted `out`
  {
    const p = 39 * PI / 180, HD = (SD + 0.04) / 2, RH = HD * Math.tan(p);
    const at = (sd, f, x, out = 0) => [x, f * RH + out * Math.cos(p), sd * (HD * (1 - f) + out * Math.sin(p))];
    const rot = (sd) => [sd * p, 0, 0];
    // roof lights: a glazed light in a dark iron frame, its glass lit from the shop at night (the front's three clear
    // of the jar racks, two at the back)
    const lights = [[1, 0.66, -0.75], [1, 0.66, 0.15], [1, 0.42, 0.72], [-1, 0.5, -0.5], [-1, 0.5, 0.5]];
    for (const [sd, f, x] of lights) {
      K.mesh(K.box(0.3, 0.025, 0.28, L0 ? 0.006 : 0), m.dark, { bone: roof, pos: at(sd, f, x, 0.012), rot: rot(sd), label: 'roof lights', unless: x < 0 ? 'dmg4' : undefined });
      K.mesh(K.box(0.25, 0.01, 0.23, 0), L2 ? m.glassMatt : m.glass, { bone: roof, pos: at(sd, f, x, 0.026), rot: rot(sd), label: 'roof lights', unless: x < 0 ? 'dmg4' : undefined });
      if (!L2) for (const dx of [-0.042, 0.042]) K.mesh(K.box(0.01, 0.012, 0.23, 0), m.dark, { bone: roof, pos: at(sd, f, x + dx, 0.032), rot: rot(sd), label: 'roof lights', unless: x < 0 ? 'dmg4' : undefined });
    }
    // lead flashing along the ridge either side of the lantern, and two louvred ventilators
    for (const x of [-0.82, 0.82]) {
      K.mesh(K.box(0.36, 0.035, 0.1, 0), m.lead, { bone: roof, pos: [x, RH + 0.01, 0], label: 'ridge' });
      K.mesh(K.box(0.14, 0.14, 0.14, 0), m.lead, { bone: roof, pos: [x, RH + 0.1, 0], label: 'ventilator' });
      if (!L2) for (let k = 0; k < 3; k++) for (const sd of [-1, 1]) K.mesh(K.box(0.12, 0.01, 0.03, 0), m.dark, { bone: roof, pos: [x, RH + 0.06 + k * 0.04, sd * 0.072], rot: [sd * 0.6, 0, 0], label: 'ventilator' });
      K.mesh(new THREE.ConeGeometry(0.13, 0.08, 4).rotateY(PI / 4), m.lead, { bone: roof, pos: [x, RH + 0.21, 0], label: 'ventilator' });
    }
    // the roof ladder up the front slope, from the gutter to the lantern
    if (!L2) {
      const x = 0.42; for (const dx of [-0.06, 0.06]) { const a = at(1, 0.04, x + dx, 0.02), b = at(1, 0.84, x + dx, 0.02), d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(); K.mesh(K.box(0.014, 0.014, len, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), m.oak, { bone: roof, label: 'roof ladder' }); }
      for (let k = 0; k < (L0 ? 8 : 4); k++) K.mesh(K.box(0.13, 0.012, 0.016, 0), m.oak, { bone: roof, pos: at(1, 0.1 + k * (0.7 / (L0 ? 7 : 3)), x, 0.03), rot: rot(1), label: 'roof ladder' });
    }
  }
  // the glazed lantern along the ridge: glass sides (lit from the shop at night) between glazing bars, under its own
  // small roof of coloured slate with a painted ridge (a long team line along the top of the works)
  K.mesh(K.box(1.1, 0.14, 0.24, 0), m.glass, { bone: roof, pos: [0, 0.71, 0], unless: 'dmg4', label: 'lantern' });
  if (!L2) for (let i = 0; i <= 9; i++) for (const s of [-1, 1]) K.mesh(K.box(0.012, 0.14, 0.006, 0), m.dark, { bone: roof, pos: [-0.55 + i * 0.1222, 0.71, s * 0.122], unless: 'dmg4', label: 'lantern' });
  for (const s of [-1, 1]) K.mesh(K.box(1.18, 0.012, 0.2, 0), m.roofTC, { bone: roof, pos: [0, 0.82, s * 0.085], rot: [s * 0.5, 0, 0], unless: 'dmg4', label: 'lantern' });
  K.mesh(K.box(1.18, 0.03, 0.03, 0), m.paint, { bone: roof, pos: [0, 0.865, 0], unless: 'dmg4', label: 'lantern' });
  // the shop inside the door: dark, a belt down from the shafting, a lathe, the hammer's frame
  K.mesh(K.box(0.6, 0.8, 0.5, 0), m.soot, { bone: shop, pos: [SX - 0.55, 0.4, FZ - 0.28], label: 'interior', side: 'double' });
  if (!L2) {
    K.mesh(K.box(0.03, 0.62, 0.008, 0), m.leather || m.rope, { bone: shop, pos: [SX - 0.42, 0.5, FZ - 0.2], rot: [0.08, 0, 0], label: 'interior' });
    K.mesh(K.box(0.3, 0.12, 0.08, 0), m.dark, { bone: shop, pos: [SX - 0.62, 0.32, FZ - 0.25], label: 'interior' });
  }
  if (L0) K.mesh(K.box(0.1, 0.5, 0.1, 0), m.dark, { bone: shop, pos: [SX - 0.75, 0.25, FZ - 0.35], label: 'interior' });
  // the roller door: a slatted steel shutter half up, painted, its drum box over the opening
  K.mesh(K.box(0.66, 0.38, 0.03, 0), m.paint, { bone: 'door', pos: [0, 0.62, 0.015], label: 'door' });
  if (!L2) for (let i = 0; i < 6; i++) K.mesh(K.box(0.66, 0.006, 0.034, 0), m.dark, { bone: 'door', pos: [0, 0.45 + i * 0.06, 0.016], label: 'door' });
  K.mesh(K.box(0.7, 0.1, 0.1, 0), m.dark, { bone: shop, pos: [SX - 0.55, 0.87, FZ + 0.05], label: 'door' });

  // ---- the gear train on the front wall: three meshing brass wheels on a bearing bracket, carrying the drive up
  const R = GT.map((t) => C.pitchR(t, GM));
  const g0 = [SX + 0.42, 0.45], a1 = PI * 0.75, g1 = [g0[0] + Math.cos(a1) * (R[0] + R[1]), g0[1] + Math.sin(a1) * (R[0] + R[1])], a2 = 0.44, g2 = [g1[0] + Math.cos(a2) * (R[1] + R[2]), g1[1] + Math.sin(a2) * (R[1] + R[2])];
  [g0, g1, g2].forEach((g, i) => {
    C.gear(K, gears, { teeth: GT[i], module: GM, thick: 0.035, pos: [g[0], g[1], FZ + 0.07], rot: [0, 0, i === 1 ? PI / GT[1] : 0], name: 'gear_' + (i + 1) });
    K.mesh(K.cyl(0.02, 0.02, 0.1, 8), m.steel, { bone: gears, pos: [g[0], g[1], FZ + 0.04], rot: [PI / 2, 0, 0], label: 'axles' });
  });
  if (!L2) { K.mesh(K.box(0.06, g2[1] - g0[1] + 0.1, 0.03, 0), m.dark, { bone: gears, pos: [(g0[0] + g2[0]) / 2 + 0.05, (g0[1] + g2[1]) / 2, FZ + 0.02], rot: [0, 0, -0.2], label: 'bracket' }); }

  // ---- the lean-to at the back with the engine; its stack with a painted band
  C.block(K, lean, { w: 1.3, d: 0.26, h: 0.7, pos: [SX - 0.2, 0, SZ - SD / 2 - 0.13], strings: [], cornice: false, quoins: false, name: 'lean', flat: ['back', 'left', 'right'], front: false, back: [{ kind: 'window', x: 0.3, y: 0.2, w: 0.2, h: 0.3 }], left: [], right: [] });
  C.roof(K, lean, { type: 'leanto', w: 1.34, d: 0.3, pitch: 20, pos: [SX - 0.2, 0.7, SZ - SD / 2 - 0.13], gutters: false, rot: [0, PI, 0], name: 'leanRoof' });
  C.stack(K, stack, { type: 'R', height: 2.1, radius: 0.1, pos: [SX - 0.78, 0, SZ - SD / 2 - 0.15], unless: 'dmg4', name: 'stack' });
  C.stump(K, stack, { pos: [SX - 0.78, 0, SZ - SD / 2 - 0.15], r: 0.1, h: 1.0, seg: 12, fall: [0.45, 0.1], fallLen: 0.6, name: 'stackStump' });

  // ---- the dynamo house: riveted iron, hazard stripes (the owner's colour and black), a low iron roof
  const dw = (g, mat, pos, o = {}) => K.mesh(g, mat, { bone: dyn, pos: [DX + pos[0], pos[1], DZ + pos[2]], label: 'dynamo', ...o });
  dw(K.box(DS, DE, DS, 0), m.plateGrey, [0, DE / 2, 0]);
  dw(K.box(DS + 0.06, 0.04, DS + 0.06, 0), m.dark, [0, DE + 0.02, 0]);
  // the stripes: a band round the house's foot, alternate panels in the owner's colour and black
  for (const [n, rot] of [[[0, 0, 1], 0], [[1, 0, 0], PI / 2], [[0, 0, -1], PI], [[-1, 0, 0], -PI / 2]]) {
    const nb = L2 ? 1 : 6;
    for (let i = 0; i < nb; i++) {
      const u = (i + 0.5) / nb - 0.5, mat = L2 ? m.paint : (i % 2 ? m.black : m.paint);
      dw(new THREE.PlaneGeometry(DS / nb, 0.2).applyMatrix4(new THREE.Matrix4().makeShear(0, 0, 0.6, 0, 0, 0)), mat, [n[0] * (DS / 2 + 0.003) + Math.cos(rot) * u * DS, 0.55, n[2] * (DS / 2 + 0.003) - Math.sin(rot) * u * DS], { rot: [0, rot, 0] });
    }
  }
  if (!L2) dw(K.box(0.24, 0.42, 0.02, 0), m.dark, [-0.12, 0.21, DS / 2 + 0.01]);
  C.gauge(K, dyn, { size: 0.08, pos: [DX + 0.15, 0.3, DZ + DS / 2 + 0.01], ghost: !L0, name: 'dgauge' });
  // ---- the coil: the mast from the roof, the copper winding, the brass toroid; the grounding rod and the jars' lead
  K.mesh(K.cyl(0.03, 0.04, CT - DE - 0.1, 8), m.dark, { bone: coil, pos: [0, (CT - DE) / 2, 0], label: 'mast' });
  K.mesh(K.cyl(0.08, 0.08, 1.0, K.seg(14, 8)), M.copper({ color: 0xc87a4a, layer: L2 ? 'none' : 'links', rep: [1, 6], metal: 0.8, rough: 0.35 }), { bone: coil, pos: [0, 0.75, 0], label: 'winding' });
  for (const y of [0.25, 1.25]) K.mesh(K.cyl(0.1, 0.1, 0.03, K.seg(14, 8)), m.dark, { bone: coil, pos: [0, y, 0], label: 'winding' });
  K.mesh(K.torus(0.13, 0.045, K.seg(10, 5), K.seg(20, 10)), m.brass, { bone: coil, pos: [0, CT - DE, 0], rot: [PI / 2, 0, 0], label: 'toroid' });
  K.mesh(K.cyl(0.008, 0.008, 1.2, 5), m.copper, { bone: dyn, pos: [DX + 0.3, 0.6, DZ + 0.3], label: 'ground rod' });
  // the arcs: three thin jagged bolts from the toroid, shown for a frame or two at a time by pose (kept thin: bloom)
  const arcMat = M.glow(0xd8e8ff, 2.2, { night: 3.5 });
  const RNG = K.rng(17);
  for (let i = 0; i < 3; i++) {
    const end = i === 0 ? [0.3, -(CT - 0.6) + 0.55, 0.3] : [Math.cos(i * 2.4) * 0.5, -0.25 - i * 0.1, Math.sin(i * 2.4) * 0.5], n = L0 ? 7 : 4, pts = [];
    for (let k = 0; k <= n; k++) { const t = k / n, j = k && k < n ? 0.05 : 0; pts.push(new THREE.Vector3(end[0] * t + (RNG() - 0.5) * j, end[1] * t + (RNG() - 0.5) * j, end[2] * t + (RNG() - 0.5) * j)); }
    for (let k = 0; k < n; k++) { const a = pts[k], b = pts[k + 1], d = b.clone().sub(a), L = d.length();
      K.mesh(K.cyl(0.004, 0.004, L, 3).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a.clone().add(b).multiplyScalar(0.5).toArray()), arcMat, { bone: 'arc' + i, label: 'arc' }); }
  }

  // ---- the Leyden jars on the shop's front slope: two racks of six (one strip at LOD 1-2), shattered at 2
  {
    const sl = Math.atan2(0.65, SD / 2), y0 = SE + 0.22, z0 = SZ + SD / 2 - 0.3;
    for (const rx of [-0.75, 0.15]) {
      K.mesh(K.box(0.5, 0.03, 0.14, 0), m.oak, { bone: roof, pos: [rx + 0.03, 0.2, 0.5], label: 'jar racks' });
      if (L0) for (let i = 0; i < 6; i++) {
        const p = [rx - 0.18 + i * 0.07, 0.26, 0.5];
        K.mesh(K.cyl(0.026, 0.026, 0.09, 8), M.glow(0x9fd0ff, 0.25, { night: 1.0, color: 0x3a4a58 }), { bone: roof, pos: p, unless: 'dmg2', label: 'jars' });
        K.mesh(K.cyl(0.012, 0.012, 0.03, 5), m.brass, { bone: roof, pos: [p[0], p[1] + 0.06, p[2]], unless: 'dmg2', label: 'jars' });
      } else K.mesh(K.box(0.44, 0.09, 0.06, 0), M.glow(0x9fd0ff, 0.25, { night: 1.0, color: 0x3a4a58 }), { bone: roof, pos: [rx + 0.03, 0.26, 0.5], unless: 'dmg2', label: 'jars' });
      if (!L2) K.mesh(K.box(0.4, 0.02, 0.08, 0), m.soot, { bone: roof, pos: [rx + 0.03, 0.225, 0.5], variant: 'dmg2', label: 'jars' });
    }
    void sl; void y0; void z0;
  }

  // ---- the yard: setts, the hoist frame and the prototype spider (fallen at 4), crates, lamps
  C.yard(K, kit, { w: 1.5, d: 0.45, pos: [-0.5, 0, 1.02], ruts: 0, line: false, name: 'yard' });
  for (const s of [-1, 1]) { K.mesh(K.box(0.04, HF.h, 0.04, 0), m.dark, { bone: kit, pos: [HF.x + s * 0.26, HF.h / 2, HF.z], rot: [0, 0, s * 0.08], label: 'hoist' }); }
  K.mesh(K.box(0.6, 0.05, 0.05, 0), m.dark, { bone: kit, pos: [HF.x, HF.h, HF.z], label: 'hoist' });
  {
    const sp = (g, mat, o = {}) => K.mesh(g, mat, { bone: 'prototype', label: 'prototype', ...o });
    sp(K.box(0.008, 0.2, 0.008, 0).translate(0, -0.1, 0), m.steel, { unless: 'dmg4' });
    const body = (o) => {
      sp(new THREE.SphereGeometry(0.11, K.seg(12, 6), K.seg(6, 4), 0, TAU, 0, PI / 2).scale(1, 0.6, 1.2), m.paint, o(-0.3));
      sp(K.box(0.2, 0.05, 0.24, 0), m.dark, o(-0.32));
      for (let i = 0; i < (L2 ? 2 : 8); i++) { const a = (i % 4 - 1.5) * 0.45 + (i < 4 ? 0 : PI), s = i < 4 ? 1 : -1; sp(K.box(0.18, 0.014, 0.014, 0).translate(0.09, 0, 0), m.brass, { ...o(-0.33), rot: [0, a + (s < 0 ? 0 : 0), -0.6 * (o.fallen ? -0.2 : 1)] }); }
    };
    body((dy) => ({ pos: [0, dy, 0], unless: 'dmg4' }));
    body(Object.assign((dy) => ({ pos: [0.1, dy + 0.98, 0.05], rot: [0.3, 0.6, 2.6], variant: 'dmg4' }), { fallen: true }));
  }
  if (!L2) { C.crate(K, kit, { pos: [0.1, 0, 1.0], name: 'crateA' }); C.crate(K, kit, { pos: [0.22, 0, 1.1], rot: [0, 0.4, 0], name: 'crateB' }); }
  C.lampG(K, kit, { pos: [0.4, 0, 1.15], name: 'lamp' });
  for (const x of [SX - 0.94, SX + 0.85]) C.banner(K, shop, { w: 0.13, h: 0.42, pos: [x, SE - 0.08, FZ], name: 'ban' + (x < SX ? 'W' : 'E') });

  // ---- damage and construction
  C.brokenPane(K, shop, [SX - 0.94, 0.25, FZ], 0.22, 0.6, 'dmg1', lod);
  C.roofHole(K, roof, [-0.5, 0.35, 0.35], 0.2, 'dmg3', lod, 0.7);
  // near ruin: the ridge lantern gone, the roof's west half fallen in front and back, the stack shot off
  for (const z of [0.4, -0.4]) C.roofHole(K, roof, [-0.4, 0.33, z], 0.5, 'dmg4', lod, z > 0 ? 0.9 : PI - 0.9);
  C.rubble(K, kit, { pos: [-0.15, 0, 0.82], r: 0.22, variant: 'dmg4', name: 'rubble' });
  C.site(K, site, { what: 'trench', w: SW - 0.2, d: SD - 0.2, pos: [SX, 0, SZ], name: 'trench' });
  C.site(K, site, { what: 'pallet', pos: [0.2, 0, 1.0], name: 'pallet' });
  C.scaffoldScreen(K, scaf, { w: SW + 0.1, h: SE, pos: [SX, 0, FZ + 0.12], lift: 0.5, name: 'scafF' });
  C.scaffoldScreen(K, scaf, { w: SD + 0.1, h: SE, pos: [SX - SW / 2, 0, SZ], rot: [0, -PI / 2, 0], lift: 0.5, off: 0.06, decks: false, name: 'scafW' });

  // ---- lights and emitters
  // the lantern glowing at night along the ridge
  K.light({ bone: roof, pos: [0, 0.75, 0], color: K.PAL.lamp, size: 0.8, day: 0, night: 0.6, built: [1, 1] });
  K.light({ bone: shop, pos: [SX - 0.55, 0.5, FZ - 0.1], color: K.PAL.fire || 0xff9a40, size: 0.5, day: 0.1, night: 0.8, flicker: 0.4 });
  K.light({ bone: coil, pos: [0, CT - DE, 0], color: 0xbcd4ff, size: 1.0, day: 0.2, night: 1.2, flicker: 1, when: 'research', curve: { research: [1, 0.2, 0.9, 0, 0.6, 1, 0.1, 0.7] } });
  K.light({ bone: kit, pos: [0.4, 0.6, 1.15], color: K.PAL.lamp, size: 0.5, day: 0.05, night: 1 });
  // n-wing: the shop's forge roaring and welding at its door while it builds
  K.light({ bone: shop, pos: [SX - 0.55, 0.5, FZ + 0.05], color: 0xff8a30, size: 1.1, day: 0.5, night: 1.2, flicker: 0.5, when: 'work', built: [1, 1], label: 'forge roaring' });
  K.light({ bone: shop, pos: [SX - 0.2, 0.35, FZ + 0.12], color: 0xcfe0ff, size: 0.5, day: 0.4, night: 1, flicker: 1, when: 'work', built: [1, 1], curve: { work: [1, 0.1, 0.8, 0, 1, 0.2, 0, 0.9] }, label: 'welding' });
  K.emit('sparks', { bone: shop, pos: [SX - 0.2, 0.35, FZ + 0.12], rate: { work: 8, idle: 0 }, built: [1, 1], life: 0.4, size: [0.01, 0.02], color: 0xffd080, label: 'welding' });
  K.emit('smoke', { bone: stack, pos: [SX - 0.78, 2.12, SZ - SD / 2 - 0.15], rate: { idle: 0.8, research: 1.8, work: 1.8 }, built: [1, 1], damage: [0, 0.8], life: 3.5, size: [0.08, 0.45], speed: 0.15, rise: 0.15 });
  K.emit('sparks', { bone: coil, pos: [0, CT - DE, 0], rate: { research: 6, work: 6, idle: 0.6 }, built: [1, 1], life: 0.3, size: [0.01, 0.02], color: 0xcfe0ff });
  K.emit('sparks', { bone: coil, pos: [0, CT - DE - 0.1, 0], rate: 4, damage: [0.6, 1], life: 0.2, size: [0.01, 0.02], color: 0xcfe0ff, label: 'short arcs' });
  K.emit('hurtsmoke', { bone: roof, pos: [-0.5, 0.4, 0.35], rate: 1.5, life: 3, size: [0.1, 0.5], damage: [0.6, 1] });
  // the plot: the building owns its whole footprint, so its ground is paved or trodden out to the edge and bounded
  C.plot(K, 'root', { stager: S, size: 3, ground: 'setts', edge: 'wall', gate: 0.9, edgeBone: kit, name: 'plot' });
  // damage loud from the game camera by 35 % health, near ruin by 15 % (parts/concord_town.js ruin)
  C.ruin(K, 'root', { size: 3, fires: [[-0.6, 1.7, -0.2], [0.3, 1.7, -0.2], [0.95, 0.85, 0.85]], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

export function pose(P, clip, phase, o) {
  C.waveFlags(P, ['plotFlag'], clip === 'build' ? 0 : phase, 2);
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, busy = clip === 'research' || clip === 'work', idle = clip === 'idle';
  // the gears: the big wheel once round per loop (busy: three times), the others by their teeth
  const a = idle ? phase * TAU : busy ? phase * TAU * 3 : 0;
  const g = [B['gear_1.gear'], B['gear_2.gear'], B['gear_3.gear']];
  if (g[0]) g[0].rotation.z = a; if (g[1]) g[1].rotation.z = -a * GT[0] / GT[1]; if (g[2]) g[2].rotation.z = a * GT[0] / GT[2];
  // the arcs: each on for a few frames of the loop (busy), one now and then at idle
  for (let i = 0; i < 3; i++) if (B['arc' + i]) {
    const f = Math.floor(phase * (busy ? 24 : 12)), on = busy ? ((f * 7 + i * 5) % 6 === 0) : (i === 1 && f % 12 === 5);
    B['arc' + i].scale.setScalar(on ? 1 : 1e-4); B['arc' + i].rotation.y = busy ? f * 1.7 + i : 0;
  }
  // the prototype swings on its chain (twitching when busy)
  if (B.prototype) { B.prototype.rotation.z = 0.06 * Math.sin(phase * TAU * (busy ? 2 : 1)); B.prototype.rotation.x = busy ? 0.04 * Math.sin(phase * TAU * 8) : 0; }
  // the roller door rides up a little while the works is busy
  if (B.door) B.door.position.y += busy ? 0.06 : 0;
}
