// The Aerodrome (Brass Concord, view3d/roster/concord.md "Aerodrome"): builds the Gyrocopters, Transport Dirigibles,
// Skywatch Aerostats and (with an Airship Dock) the Dreadnought; researches Sky Rockets. Size 4.
// Down the west side the hangar (2.25 x 3.4, the deepest building, so a Dreadnought fits inside): brick walls with
// tall arched windows, a slated barrel vault with a glazed crown and iron ribs, a band of the owner's coloured slate
// along each flank (a third of the vault in all), a brick front framing the great sliding doors (painted in the
// owner's colour) under a sunburst fanlight. On the east strip the lattice mooring mast of dark iron (its head at
// 2.4, a red lamp on top) with a dirigible riding at it and swinging to the wind, the winch house at its foot with a
// hand at the brake, the hydrogen plant (two tanks on brick saddles, gauges, a vent, the gas main to the mast), and the
// small office with a windsock.
// Clips: idle (the ship swings slowly at the mast, the sock stirs, the lamp blinks), work (the doors run open on a lit
// hangar, the winch turns, the plant vents), research (as work), build (by progress: the walls rise, the vault is
// slated, the mast goes up section by section, the ship arrives last).
// Damage: windows and fanlight from 1, the ship sagging at 2, a hole in the vault at 3, the ship down across the field
// at 4 and the vault's back two fifths burnt off to its ribs (and the library's fires and collapse from 3).
import * as C from '../parts/concord.js';
import * as DROP from './dropship.js';

const STAGES = { list: [] };
export const meta = {
  id: 'aerodrome', name: 'Aerodrome', kind: 'building', faction: 'concord', class: 'building-large', size: 4, radius: 1.9, height: 2.65,
  clips: {
    idle: { dur: 8, loop: true, fps: 12 },
    work: { dur: 4, loop: true, fps: 20 },
    research: { dur: 4, loop: true, fps: 20 },
    build: { dur: 1, loop: false, frames: 61 },
  },
  variants: C.DMG.slice(),
  // the moored ship droops tail-down as the building is hurt (about 0.25 rad when destroyed)
  drivers: [{ bone: 'droop', channel: 'damage', axis: [1, 0, 0], rate: -0.25 }],
};

const PI = Math.PI, TAU = PI * 2;
const HX = -0.66, HW = 2.25, HD = 3.4, HH = 1.5, RISE = 0.92;         // the hangar: centre x, span, depth, eaves, vault rise
const HR = ((HW / 2) ** 2 + RISE * RISE) / (2 * RISE), HA = Math.asin(HW / 2 / HR), HCY = HH + RISE - HR;
const MX = 1.22, MZ = 0.78, MH = 2.3;                                 // the mast: foot, head height
const SS = 0.9, SL = 1.86 * SS, SR = 0.44 * SS;                       // the moored ship: the Dropship at 0.9, its envelope
const TX = 1.22, TZ = -0.55;                                          // the hydrogen tanks
const OX = 1.24, OZ = -1.42;                                          // the office

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), M = K.M, L0 = lod === 0, L2 = lod === 2, b = C.blockKit(K, lod);
  const S = C.stager(K);
  const site = S.strike('site', 0, 0.12);
  const scaf = S.strike('scaffold', 0.08, 0.8);
  const hang = S.sink('hangar', 0.1, 0.45, { dy: HH + 0.05 });
  const ends = S.sink('ends', 0.35, 0.55, { dy: HH + RISE });
  const vault = S.grow('vault', 0.5, 0.75, { pos: [HX, HH, 0] });
  const mast = S.sink('mast', 0.3, 0.7, { dy: MH + 0.3 });
  const plant = S.hoist('plant', 0.55, 0.7, { h: 1.2 });
  const office = S.sink('office', 0.2, 0.45, { dy: 0.8 });
  const kit = S.pop('kit', 0.85, 0.9);
  const ship = S.hoist('ship', 0.88, 1.0, { h: 1.5, parent: mast, pos: [MX, MH, MZ] });
  K.bone('doorL', { parent: hang, pos: [HX - 0.42, 0, HD / 2 + 0.07] });
  K.bone('doorR', { parent: hang, pos: [HX + 0.42, 0, HD / 2 + 0.07] });
  K.bone('drum', { parent: mast, pos: [MX + 0.38, 0.2, MZ + 0.05] });
  K.bone('sock', { parent: office, pos: [OX + 0.42, 0.95, OZ - 0.2], rot: [0, 2.4, 0] });
  K.bone('sway', { parent: ship, pos: [0, 0, 0] });
  K.bone('droop', { parent: 'sway', pos: [0, 0, 0] });
  K.bone('shipBody', { parent: 'droop', pos: [0, -0.02, -SL / 2 - 0.05], scale: SS });

  // ---- the hangar: brick walls with tall arched windows, the front's great opening (1.7 x 1.3)
  const win = (x, o = {}) => ({ kind: 'window', x, y: 0.35, w: 0.22, h: 0.8, head: 'arch', ...o });
  const BRK = { '-1.1': 'dmg1', '0.4': 'dmg3' };
  C.block(K, hang, {
    w: HW, d: HD, h: HH, pos: [HX, 0, 0], strings: [], cornice: 'eaves', name: 'hang', flat: ['back', 'left', 'right'],
    front: [{ kind: 'door', x: 0, y: 0, w: 1.7, h: 1.3, fill: false }],
    back: [-0.55, 0.55].map((x) => win(x)),
    left: [-1.1, -0.4, 0.4, 1.1].map((x) => win(x)),
    right: [-1.1, -0.4, 0.4, 1.1].map((x) => win(x, { fill: { unless: BRK[x] } })),
  });
  // the dark hangar behind the doors (a box seen from inside) and its floor
  K.mesh(K.box(HW - 0.26, HH - 0.02, HD - 0.3, 0), m.black, { bone: hang, pos: [HX, HH / 2, 0], side: 'back', label: 'inside' });
  // the doors: two sliding leaves of painted plate with dark ribs, on a dark track; they run open while it works
  for (const [nm, s] of [['doorL', -1], ['doorR', 1]]) {
    K.mesh(K.box(0.86, 1.28, 0.04, 0), m.platePaint, { bone: nm, pos: [0, 0.64, 0], label: 'doors' });
    if (!L2) for (let i = 0; i < 3; i++) K.mesh(K.box(0.86, 0.03, 0.05, 0), m.dark, { bone: nm, pos: [0, 0.2 + i * 0.45, 0.005], label: 'doors' });
    if (!L2) K.mesh(K.box(0.04, 1.28, 0.05, 0), m.dark, { bone: nm, pos: [s * -0.41, 0.64, 0.005], label: 'doors' });
  }
  if (!L2) K.mesh(K.box(2.1, 0.05, 0.06, 0), m.dark, { bone: hang, pos: [HX, 1.33, HD / 2 + 0.07], label: 'door track' });

  // ---- the gable ends: the vault's segment in brick over the walls, the front one with the sunburst fanlight
  {
    const pts = []; const n = L2 ? 6 : 14;
    for (let i = 0; i <= n; i++) { const a = -HA + 2 * HA * i / n; pts.push(new THREE.Vector2(HR * Math.sin(a), HCY + HR * Math.cos(a) - HH)); }
    for (const sz of [-1, 1]) {
      const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 0.12, bevelEnabled: false, curveSegments: 1 }); g.translate(0, 0, -0.06);
      K.mesh(g, m.brick, { bone: ends, pos: [HX, HH, sz * (HD / 2 - 0.06)], label: 'gable' });
    }
    // the fanlight: a half wheel of glass with radiating bars (the sunburst), a painted arch round it
    const FR = 0.62, fz = HD / 2 + 0.005;
    K.mesh(new THREE.CircleGeometry(FR, L2 ? 6 : 16, 0, PI), m.glass, { bone: ends, pos: [HX, HH, fz], label: 'fanlight', unless: 'dmg1' });
    K.mesh(new THREE.CircleGeometry(FR, 8, 0, PI), m.black, { bone: ends, pos: [HX, HH, fz - 0.002], label: 'fanlight' });
    if (!L2) K.mesh(new THREE.RingGeometry(FR, FR + 0.07, L0 ? 16 : 8, 1, 0, PI), m.paint, { bone: ends, pos: [HX, HH, fz + 0.002], label: 'fanlight' });
    if (L0) for (let i = 1; i < 8; i++) { const a = i / 8 * PI; K.mesh(K.box(FR, 0.015, 0.01, 0).translate(FR / 2, 0, 0), m.dark, { bone: ends, pos: [HX, HH, fz + 0.004], rot: [0, 0, a], label: 'fanlight', unless: 'dmg1' }); }
    if (L0) K.mesh(new THREE.RingGeometry(0.16, 0.19, 8, 1, 0, PI), m.dark, { bone: ends, pos: [HX, HH, fz + 0.004], label: 'fanlight' });
    // a broken fanlight (dmg1): a few shards left, the rest dark
    if (!L2) K.mesh(new THREE.CircleGeometry(FR * 0.5, 5, 0.3, 1.2), m.glass, { bone: ends, pos: [HX, HH, fz], variant: 'dmg1', label: 'fanlight' });
    // the name board over the doors, in the owner's colour
    K.mesh(K.box(1.1, 0.12, 0.03, 0), m.paint, { bone: ends, pos: [HX, HH + 0.82, fz + 0.01], label: 'name board' });
    if (!L2) K.mesh(K.box(0.9, 0.04, 0.035, 0), m.cream, { bone: ends, pos: [HX, HH + 0.82, fz + 0.012], label: 'name board' });
  }

  // ---- the vault: slate over the whole arc, a band of the owner's slate along each flank (each about a ninth of the arc,
  // slate above and below it), the glazed crown, iron ribs; the vault's origin at the eaves
  {
    const ns = L2 ? 8 : L0 ? 24 : 12;
    // (an arc of the vault from f0 to f1 over z0..z1; near ruin the back two fifths burn off to the bare ribs, the hangar
    // black inside, so each arc is laid in two lengths, the back one gone at 4; LOD 2 lays it whole)
    const ZB = -HD / 2 + HD * 0.42;
    const arc1 = (f0, f1, mat, ext, z0, z1, segs, o = {}) => {
      const g = new THREE.CylinderGeometry(HR + ext, HR + ext, z1 - z0, segs || ns, 1, true, PI - HA + f0 * 2 * HA, (f1 - f0) * 2 * HA);
      g.rotateX(PI / 2); g.translate(0, HCY - HH, (z0 + z1) / 2);
      K.mesh(g, mat, { bone: vault, side: 'double', label: 'vault', ...o });
    };
    const arc = (f0, f1, mat, ext, len, segs) => {
      if (L2) return arc1(f0, f1, mat, ext, -len / 2, len / 2, segs);
      arc1(f0, f1, mat, ext, ZB, len / 2, segs); arc1(f0, f1, mat, ext, -len / 2, ZB, segs, { unless: 'dmg4' });
    };
    arc(0, 1, m.roof, 0, HD + 0.12);
    // (f runs from the east eaves, 0, to the west, 1)
    for (const [f0, f1] of [[0.17, 0.28], [0.72, 0.83]]) arc(f0, f1, m.roofTC, 0.006, HD + 0.12, L2 ? 2 : 5);
    arc(0.44, 0.56, L2 ? m.glassMatt : m.glass, 0.01, HD - 0.1, 3);
    if (!L2) {
      // the burnt-out back: black inside the walls, a few charred plates still hanging off the ribs
      K.mesh(new THREE.PlaneGeometry(HW - 0.1, ZB + HD / 2 - 0.05).rotateX(-PI / 2), m.soot, { bone: vault, pos: [0, -0.35, (ZB - HD / 2) / 2], variant: 'dmg4', label: 'gutted' });
      arc1(0.05, 0.16, m.roof, 0.004, ZB - 0.45, ZB, 3, { variant: 'dmg4' });
      arc1(0.86, 0.95, m.roof, 0.004, -HD / 2 + 0.3, -HD / 2 + 0.75, 3, { variant: 'dmg4' });
    }
    if (!L2) {
      const nr = L0 ? 6 : 3;
      for (let i = 0; i <= nr; i++) K.mesh(new THREE.TorusGeometry(HR + 0.012, 0.016, 3, L0 ? 16 : 8, 2 * HA).rotateZ(PI / 2 - HA), m.dark, { bone: vault, pos: [0, HCY - HH, -HD / 2 + 0.06 + (HD - 0.12) * i / nr], label: 'ribs' });
      // the crown's ridge vent, a painted roll along the top
      K.mesh(K.cyl(0.025, 0.025, HD + 0.1, 6).rotateX(PI / 2), m.paint, { bone: vault, pos: [0, RISE + 0.03, 0], label: 'ridge' });
    }
    C.roofHole(K, vault, [0.45, RISE * 0.75, -0.6], 0.26, 'dmg3', lod, 1.0, 'dmg4');
  }

  // ---- the mooring mast: four legs of dark iron tapering to the head, rings and braces, the turntable and its cone
  {
    const lv = [0, 0.6, 1.2, 1.75, MH - 0.08], hw = (y) => 0.3 - 0.22 * y / MH, P = (sx, sz, y) => [MX + sx * hw(y), y, MZ + sz * hw(y)];
    const t = L2 ? 0.05 : 0.04, mt = m.dark;
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) b.bar(P(sx, sz, 0), P(sx, sz, MH - 0.08), t, mt, { bone: mast, label: 'mast' });
    const faces = [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]];
    for (let j = 1; j < lv.length; j++) {
      if (L2 && j % 2) continue;
      for (const [a, c] of faces) b.bar(P(a[0], a[1], lv[j]), P(c[0], c[1], lv[j]), 0.025, mt, { bone: mast, label: 'mast' });
    }
    if (!L2) for (let j = 0; j < lv.length - 1; j++) for (const [a, c] of faces) {
      b.bar(P(a[0], a[1], lv[j]), P(c[0], c[1], lv[j + 1]), 0.014, mt, { bone: mast, label: 'mast' });
      if (L0) b.bar(P(c[0], c[1], lv[j]), P(a[0], a[1], lv[j + 1]), 0.014, mt, { bone: mast, label: 'mast' });
    }
    // the ladder up one face (LOD 0)
    if (L0) b.bar([MX + 0.02, 0, MZ + 0.31], [MX + 0.02, MH - 0.1, MZ + 0.1], 0.03, m.wood, { bone: mast, label: 'ladder' });
    // the head: a platform with a painted rail, the turntable, the lamp
    K.mesh(K.cyl(0.17, 0.17, 0.04, L2 ? 6 : 12), m.dark, { bone: mast, pos: [MX, MH - 0.06, MZ], label: 'head' });
    K.mesh(K.cyl(0.17, 0.17, 0.08, L2 ? 6 : 12, true), m.paint, { bone: mast, pos: [MX, MH - 0.0, MZ], side: 'double', label: 'head rail' });
    K.mesh(K.cyl(0.03, 0.03, 0.22, 6), m.dark, { bone: mast, pos: [MX, MH + 0.11, MZ], label: 'head' });
    K.mesh(K.ball(0.04, L2 ? 4 : 8, L2 ? 3 : 6), M.glow(0xff3020, 1.4, { night: 3 }), { bone: mast, pos: [MX, MH + 0.25, MZ], label: 'lamp' });
    // the winch house at the foot: a little iron box, the drum turning when the ship is worked, a hand at the brake
    K.mesh(K.box(0.3, 0.32, 0.36, 0), m.plateGrey, { bone: mast, pos: [MX + 0.42, 0.16, MZ - 0.1], label: 'winch' });
    K.mesh(K.box(0.34, 0.03, 0.4, 0), m.paint, { bone: mast, pos: [MX + 0.42, 0.335, MZ - 0.1], label: 'winch' });
    K.mesh(K.cyl(0.08, 0.08, 0.22, L2 ? 6 : 12).rotateZ(PI / 2), m.dark, { bone: 'drum', pos: [0, 0, 0], label: 'drum' });
    if (!L2) K.mesh(K.box(0.24, 0.02, 0.02, 0), m.brass, { bone: 'drum', pos: [0, 0.08, 0], label: 'drum' });
    if (!L2) b.bar([MX + 0.38, 0.28, MZ + 0.05], [MX, MH - 0.1, MZ], 0.008, m.dark, { bone: mast, label: 'cable' });
    // (30 Dec, the owner: no figures; the winchman at the brake went, the brake lever stands alone)
    if (!L2) K.mesh(K.box(0.02, 0.22, 0.02, 0), m.dark, { bone: mast, pos: [MX + 0.42, 0.44, MZ + 0.08], rot: [0.35, 0, 0], label: 'winch' });
  }

  // ---- the moored ship: the Transport Dirigible itself (models/dropship.js, a LOD coarser than the building), hung
  // from the head by its nose on the bone sway (it swings round the mast) under droop (it sags tail-down as the
  // building is hurt); its skin rent at 2, down across the field at 4
  C.embed(K, DROP, { bone: 'shipBody', prefix: 'ship.', lod: Math.min(2, lod + 1), unless: 'dmg4', omit: ['ladder', 'cables', 'winch', 'sling', 'blur_l', 'blur_r'] });
  {
    const crumple = new THREE.SphereGeometry(1, L2 ? 6 : 12, L2 ? 3 : 6, 0, TAU, 0, PI / 2).scale(0.34, 0.18, 0.9);
    K.mesh(crumple, C.dope(K, C.DOPE.buff), { bone: kit, pos: [MX - 0.05, 0.04, -0.2], rot: [0, 0.3, 0.15], variant: 'dmg4', label: 'wreck' });
    if (!L2) K.mesh(K.box(0.7, 0.02, 0.07, 0), m.paint, { bone: kit, pos: [MX - 0.08, 0.16, -0.1], rot: [0, 0.3 + PI / 2, 0], variant: 'dmg4', label: 'wreck' });
  }

  // ---- the hydrogen plant: two tanks on brick saddles, their gauges and vent, the gas main to the mast
  for (const dx of [-0.2, 0.2]) {
    K.mesh(K.cyl(0.15, 0.15, 0.82, L2 ? 6 : 14).rotateX(PI / 2), m.plateGrey, { bone: plant, pos: [TX + dx, 0.24, TZ], label: 'tanks' });
    for (const s of [-1, 1]) K.mesh(new THREE.SphereGeometry(0.15, L2 ? 6 : 12, L2 ? 2 : 4, 0, TAU, 0, PI / 2).rotateX(s * PI / 2), m.plateGrey, { bone: plant, pos: [TX + dx, 0.24, TZ + s * 0.41], label: 'tanks' });
    for (const dz of [-0.26, 0.26]) K.mesh(K.box(0.24, 0.12, 0.08, 0), m.brick, { bone: plant, pos: [TX + dx, 0.06, TZ + dz], label: 'saddles' });
    if (!L2) for (const dz of [-0.2, 0, 0.2]) K.mesh(K.cyl(0.156, 0.156, 0.025, L0 ? 14 : 8, true).rotateX(PI / 2), m.dark, { bone: plant, pos: [TX + dx, 0.24, TZ + dz], label: 'tank bands' });
    C.gauge(K, plant, { ghost: !L0, pos: [TX + dx, 0.42, TZ + 0.3], name: 'gauge' + (dx < 0 ? 'W' : 'E') });
  }
  if (!L2) {
    b.bar([TX, 0.4, TZ], [TX, 0.62, TZ], 0.03, m.dark, { bone: plant, label: 'vent' });
    K.mesh(K.cone(0.05, 0.06, 6), m.dark, { bone: plant, pos: [TX, 0.66, TZ], label: 'vent' });
    b.bar([TX + 0.2, 0.1, TZ + 0.45], [MX + 0.2, 0.06, MZ - 0.3], 0.03, m.dark, { bone: plant, label: 'gas main' });
  }

  // ---- the office: brick, a gable of slate with a coloured band, a lit window, the windsock on its pole
  C.block(K, office, { w: 0.6, d: 0.46, h: 0.55, pos: [OX, 0, OZ], strings: [], cornice: 'eaves', name: 'off', flat: ['front', 'back', 'left', 'right'],
    front: [{ kind: 'door', x: -0.12, y: 0, w: 0.14, h: 0.34 }, { kind: 'window', x: 0.12, y: 0.2, w: 0.14, h: 0.2 }], back: [], left: [], right: [] });
  C.roof(K, office, { type: 'gable', pattern: 'band', w: 0.66, d: 0.5, pitch: 38, pos: [OX, 0.55, OZ], gutters: false, name: 'offRoof' });
  C.stack(K, office, { type: 'S', height: 0.25, radius: 0.04, pos: [OX - 0.2, 0.62, OZ - 0.08], name: 'offChim' });
  b.bar([OX + 0.42, 0, OZ - 0.2], [OX + 0.42, 0.97, OZ - 0.2], 0.02, m.dark, { bone: office, label: 'sock pole' });
  for (let i = 0; i < 3; i++) {
    const r0 = 0.07 - i * 0.015, r1 = 0.07 - (i + 1) * 0.015;
    K.mesh(new THREE.CylinderGeometry(r1, r0, 0.12, L2 ? 4 : 8, 1, true).rotateZ(PI / 2).translate(0.06 + i * 0.12, 0, 0), i % 2 ? m.cream : m.paint, { bone: 'sock', side: 'double', label: 'windsock' });
  }

  // ---- the yard: a lamp at the gate, crates and barrels
  C.lampG(K, kit, { pos: [0.55, 0, 1.62], name: 'lamp' });
  if (!L2) { C.crate(K, kit, { pos: [0.75, 0, -1.6], name: 'crateA' }); C.barrel(K, kit, { pos: [0.66, 0, -1.35], name: 'barrelA' }); }
  // (30 Dec, the owner: no figures) where the second hand stood at the doors, a barrel and a crate set down by them
  if (!L2) { C.barrel(K, kit, { pos: [0.74, 0, 1.38], name: 'barrelB' }); C.crate(K, kit, { pos: [0.92, 0, 1.18], name: 'crateB' }); }

  // ---- construction
  C.site(K, site, { what: 'trench', w: HW - 0.2, d: HD - 0.2, pos: [HX, 0, 0], name: 'trench' });
  C.site(K, site, { what: 'pallet', pos: [0.9, 0, 1.3], name: 'pallet' });
  C.scaffoldScreen(K, scaf, { w: HW + 0.1, h: HH + RISE, pos: [HX, 0, HD / 2 + 0.12], lift: 0.5, name: 'scafF' });
  C.scaffoldScreen(K, scaf, { w: HD + 0.1, h: HH, pos: [HX + HW / 2, 0, 0], rot: [0, PI / 2, 0], lift: 0.5, off: 0.06, decks: false, name: 'scafE' });

  // ---- lights and emitters
  K.light({ bone: mast, pos: [MX, MH + 0.25, MZ], color: 0xff3020, size: 0.6, day: 0.25, night: 1.2, built: [1, 1], curve: { idle: [1, 1, 0, 0, 0, 0, 0, 0], work: [1, 0, 1, 0], research: [1, 0, 1, 0] } });
  K.light({ bone: hang, pos: [HX, 0.8, HD / 2 - 0.4], color: K.PAL.lamp, size: 1.6, day: 0.5, night: 1.2, when: 'work', built: [1, 1] });   // (n-wing: by day too)
  K.emit('sparks', { bone: hang, pos: [HX, 0.4, HD / 2 - 0.3], area: [0.4, 0.2, 0.1], rate: { work: 6, idle: 0 }, built: [1, 1], life: 0.4, size: [0.01, 0.02], color: 0xffc060, label: 'riveting in the hangar' });
  K.light({ bone: hang, pos: [HX, 1.0, 0], color: K.PAL.lamp, size: 1.0, day: 0, night: 0.5, built: [1, 1], label: 'windows' });
  K.light({ bone: office, pos: [OX + 0.12, 0.3, OZ + 0.3], color: K.PAL.lamp, size: 0.4, day: 0, night: 0.8 });
  K.emit('steam', { bone: plant, pos: [TX, 0.7, TZ], rate: { work: 4, research: 4, idle: 0.4 }, built: [1, 1], life: 1.6, size: [0.04, 0.25], speed: 0.4, rise: 0.3 });
  K.emit('smoke', { bone: office, pos: [OX - 0.2, 0.9, OZ - 0.08], rate: 0.5, built: [1, 1], life: 3, size: [0.04, 0.25], speed: 0.1, rise: 0.12 });
  K.emit('hurtsmoke', { bone: vault, pos: [0.45, RISE * 0.8, -0.6], rate: 1.5, life: 3, size: [0.1, 0.5], damage: [0.6, 1] });
  C.plot(K, 'root', { stager: S, size: 4, ground: 'earth', edge: 'fence', gate: 1.0, gateX: 0.9, edgeBone: kit, flagAt: [1.45, 1.84], name: 'plot' });
  C.ruin(K, 'root', { size: 4, fires: [[HX - 0.3, HH + 0.6, -0.8], [HX + 0.4, HH + 0.5, 0.7], [TX, 0.5, TZ]], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

export function pose(P, clip, phase, o) {
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, busy = clip === 'work' || clip === 'research', build = clip === 'build';
  C.waveFlags(P, ['plotFlag'], build ? 0 : phase, busy ? 2 : 4);
  // the ship swings round the mast to the wind, once out and back a loop
  if (B.sway) B.sway.rotation.y = build ? 0 : 0.22 * Math.sin(phase * TAU);
  if (B.sock) { B.sock.rotation.y += 0.25 * Math.sin(phase * TAU * (busy ? 2 : 4)); B.sock.rotation.z += -0.15 + 0.05 * Math.sin(phase * TAU * 4); }
  // the doors run open while it works
  const open = busy ? 0.38 : 0;
  if (B.doorL) B.doorL.position.x -= open;
  if (B.doorR) B.doorR.position.x += open;
  if (B.drum) B.drum.rotation.x = busy ? -phase * TAU * 2 : 0;
}
