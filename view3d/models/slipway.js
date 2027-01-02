// The Landship Slipway (Brass Concord, view3d/roster/concord.md "Landship Slipway"): the boss building (size 4,
// 1,800 hp): "Complete the Landship" (120 s) turns it into the Landship. Down the middle the way: granite kerbs, a
// planked floor on rows of keel blocks. Over it two rows of lattice gantry legs of dark iron (each a pair of chords
// with its web along the way) carry the runway girders, and on them the bridge crane (box girders with their faces in
// the owner's colour, the cab under one end, the crab and its hook). Across the back the erecting shop: brick, slate
// with a coloured band, a stack, the forge glowing through three great arches. At the front-left the donkey engine (a
// vertical boiler and its winch) with its driver; at the front-right the smiths' hearth. The Landship grows on the way
// through the stages s1..s4, variant bits the game sets from the queue's progress (actors.js INSTANCE: s1 the keel and
// floors from the start, s2 the horns' inner plates at 30 %, s3 the outer plates, the belts, the roof and the owner's
// colour along the plates at 60 %, s4 the Landship itself at 85 %: models/landship.js at 0.78); with
// no Landship in hand the way is empty.
// Clips: idle (the crane parked, the forge breathing), work (the crane runs the length of the way, its hook dipping, rivet
// sparks along the hull, the donkey engine's flywheel turning), build (by progress: the shop, the way, the gantry legs,
// the girders, the crane last).
// Damage: the shop's windows from 1, the crane's bridge hanging askew at 2, a hole in the shop roof at 3; near ruin
// (4) the front gantry leg down with its runway hanging, the shop's roof burnt off (and the library's fires and
// collapse from 3).
import * as C from '../parts/concord.js';
import * as LAND from './landship.js';

const STAGES = { list: [] };
export const meta = {
  id: 'slipway', name: 'Landship Slipway', kind: 'building', faction: 'concord', class: 'building-large', size: 4, radius: 1.9, height: 2.7,
  clips: {
    idle: { dur: 8, loop: true, fps: 12 },
    work: { dur: 8, loop: true, fps: 20 },
    build: { dur: 1, loop: false, frames: 61 },
  },
  variants: [...C.DMG, 's1', 's2', 's3', 's4'],
};

const PI = Math.PI, TAU = PI * 2;
const WZ0 = -0.98, WZ1 = 1.76, WX = 0.95;                       // the way: from the shop's front to the plot's edge, kerbs at x
const LX = 1.3, LZ = [-0.9, 0.38, 1.62], LH = 2.4;             // gantry legs: x, stations along z, height
const SZ = -1.38, SD = 0.76, SW = 3.52, SE = 1.05;              // the erecting shop
const HZ = 0.3, HLn = 2.3, HB = 0.3;                           // the hull: centre z, length (the keel plate), bottom
const LS_S = 0.78, LS_Y = 0.075;                               // the Landship on the way: its scale and height
const HDk = LS_Y + 1.42 * LS_S;                                // its roof

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), M = K.M, L0 = lod === 0, L2 = lod === 2, b = C.blockKit(K, lod);
  const S = C.stager(K);
  const site = S.strike('site', 0, 0.12);
  const scaf = S.strike('scaffold', 0.08, 0.55);
  const shop = S.sink('shop', 0.1, 0.4, { dy: SE + 0.02 });
  const roof = S.grow('roof', 0.4, 0.55, { pos: [0, SE, SZ] });
  const way = S.sink('way', 0.15, 0.35, { dy: 0.2 });
  const legs = S.sink('legs', 0.45, 0.7, { dy: LH + 0.1 });
  const girders = S.hoist('girders', 0.7, 0.82, { h: 0.8 });
  const crane = S.hoist('crane', 0.82, 0.92, { h: 0.8, pos: [0, LH, 0] });
  const kit = S.pop('kit', 0.88, 0.95);
  K.bone('hook', { parent: crane, pos: [0.2, 0, 0] });
  K.bone('fly', { parent: kit, pos: [-1.46, 0.22, 1.3] });
  const hull = 'hull'; K.bone(hull, { parent: way, pos: [0, 0, HZ] });

  // ---- the way: granite kerbs, the planked floor, keel blocks
  for (const s of [-1, 1]) K.mesh(K.box(0.16, 0.12, WZ1 - WZ0, 0), m.stoneDark, { bone: way, pos: [s * WX, 0.06, (WZ0 + WZ1) / 2], label: 'kerbs' });
  const planks = M.custom({ name: 'wayPlanks', color: 0x6a5238, rough: 0.9, layer: 'rough', bump: 1.5 });
  K.mesh(new THREE.PlaneGeometry(2 * WX - 0.16, WZ1 - WZ0).rotateX(-PI / 2), planks, { bone: way, pos: [0, 0.07, (WZ0 + WZ1) / 2], label: 'floor' });
  if (!L2) for (let i = 0; i < (L0 ? 8 : 4); i++) { const z = WZ0 + 0.2 + (WZ1 - WZ0 - 0.4) * i / (L0 ? 7 : 3); K.mesh(K.box(2 * WX - 0.2, 0.008, 0.02, 0), m.woodDark, { bone: way, pos: [0, 0.075, z], label: 'floor seams' }); }
  for (let i = 0; i < 5; i++) { const z = HZ - HLn / 2 + 0.2 + (HLn - 0.4) * i / 4; for (const x of L2 ? [0] : [-0.35, 0, 0.35]) K.mesh(K.box(0.14, HB - 0.07, 0.16, 0), m.woodDark, { bone: way, pos: [x, 0.07 + (HB - 0.07) / 2, z], label: 'keel blocks' }); }

  // ---- the Landship on the way, by stages
  {
    // (s1..s3 are the slipway's own plates and frames, laid out on the Landship's own lines (LAND.SHAPE: its horns'
    // rhomboid side outline, plates and belt) at the scale it stands on the way; at s4 the Landship itself stands
    // there, models/landship.js at 0.78 and a LOD coarser, so the finished machine is that model whatever its author
    // changes; at LOD 2 the slipway's own simple boiler, funnels, turrets and gun stand in for it)
    const H = (g, mat, o) => { if (o.variant === 's4' && !L2) return null; return K.mesh(g, mat, { bone: hull, label: 'hull', ...(L2 ? {} : { unless: 's4' }), ...o }); };
    // (the plates in grey shop primer, lighter than the finished Landship's gunmetal, so they read against the dark way)
    const plate = M.plate({ color: 0x8d8f8c, metal: 0.35, rough: 0.6 });
    const LS = LAND.SHAPE, k = LS_S, y0 = LS_Y, at = (y) => y0 + y * k;
    // a horn's plate: the rhomboid outline (scaled to the way) extruded th thick, centred on x
    const side = (pts, th) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z * k, y0 + y * k))), { depth: th, bevelEnabled: false, curveSegments: 1 }).translate(0, 0, -th / 2).rotateY(-PI / 2);
    const step = L2 ? 0.3 : 0.15, plateL = LS.outline(step, 0.047), beltL = LS.outline(step, -0.025);
    // s1: the keel plate and the floors (U-frames of steel every 0.25, as wide as the horns, up to the roof)
    H(K.box(2 * LS.XO * k, 0.05, HLn, 0), plate, { pos: [0, HB + 0.025, 0], variant: 's1' });
    const nf = L2 ? 4 : L0 ? 11 : 6;
    for (let i = 0; i < nf; i++) {
      const z = -HLn / 2 + 0.12 + (HLn - 0.24) * i / (nf - 1);
      for (const s of [-1, 1]) H(K.box(0.035, at(LS.ROOF) - HB, 0.035, 0), m.steel, { pos: [s * LS.BW * k, (HB + at(LS.ROOF)) / 2, z], variant: 's1', unless: 's3' });
      if (!L2) H(K.box(2 * LS.XO * k, 0.035, 0.035, 0), m.steel, { pos: [0, at(LS.ROOF), z], variant: 's1', unless: 's3' });
    }
    // s2: the horns' inner plates (the hull's walls) up on the way
    for (const s of [-1, 1]) H(side(plateL, 0.02), plate, { pos: [s * LS.XI * k, 0, 0], variant: 's2' });
    // s3: the outer plates, the belts in the channels between, the roof, the casemate's face, the owner's colour on
    // the plates' top edges
    for (const s of [-1, 1]) {
      H(side(plateL, 0.02), plate, { pos: [s * LS.XO * k, 0, 0], variant: 's3' });
      H(side(beltL, LS.TW * k), m.black, { pos: [s * LS.XS * k, 0, 0], variant: 's3', label: 'belts' });
      H(K.box(0.012, 0.05, 1.6, 0), m.platePaint, { pos: [s * (LS.XO * k + 0.012), at(1.45), -0.05], variant: 's3', label: 'strake' });
    }
    H(K.box(2 * LS.BW * k, 0.03, 2.25 * k, 0), plate, { pos: [0, at(LS.ROOF), -0.2 * k], variant: 's3', label: 'roof' });
    H(K.box(2 * LS.BW * k, 0.75 * k, 0.03, 0), plate, { pos: [0, at(0.95), 1.47 * k], rot: [-0.2, 0, 0], variant: 's3', label: 'casemate' });
    // s4 (LOD 2 only, standing in for the embedded Landship): the boiler, two funnels banded in the owner's colour, the
    // anti-air turrets, the short heavy gun
    H(K.cyl(0.26 * k, 0.26 * k, 0.78 * k, 8).rotateX(PI / 2), m.dark, { pos: [0, at(1.4), 0.03 * k], variant: 's4', label: 'boiler' });
    for (const s of [-1, 1]) { H(K.cyl(0.1 * k, 0.1 * k, 0.56 * k, 6), m.black, { pos: [s * 0.15 * k, at(1.86), -0.27 * k], variant: 's4', label: 'funnels' }); H(K.cyl(0.105 * k, 0.105 * k, 0.1 * k, 6, true), m.paint, { pos: [s * 0.15 * k, at(1.9), -0.27 * k], variant: 's4', side: 'double', label: 'funnel band' }); }
    for (const s of [-1, 1]) H(K.cyl(0.13 * k, 0.135 * k, 0.12 * k, 6), m.dark, { pos: [s * 0.39 * k, at(1.74), -0.7 * k], variant: 's4', label: 'aa turrets' });
    H(K.cyl(0.13 * k, 0.15 * k, 0.6 * k, 6).rotateX(PI / 2), m.dark, { pos: [0, at(0.86), 1.7 * k], variant: 's4', label: 'gun' });
    K.bone('landship', { parent: hull, pos: [0, y0, 0], scale: k });
    C.embed(K, LAND, { bone: 'landship', prefix: 'ls.', lod: Math.min(2, lod + 1), keep: L2 ? [] : undefined, omit: ['flash'], variant: 's4' });
  }

  // ---- the gantry: six lattice legs of dark iron, the runway girders on them, the crane
  for (const x of [-LX, LX]) for (const z of LZ) {
    const fallen = x > 0 && z === LZ[2];
    C.lattice(K, legs, { a: [x, 0, z], b: [x, LH, z], depth: 0.16, up: [0, 0, 1], bar: 0.014, mat: m.dark, unless: fallen ? 'dmg4' : undefined, name: 'leg' + (x < 0 ? 'W' : 'E') + LZ.indexOf(z) });
  }
  // the front-right leg down across the way (dmg4)
  b.bar([LX, 0.08, LZ[2]], [LX - 2.1, 0.5, LZ[2] - 0.9], 0.14, m.dark, { bone: legs, variant: 'dmg4', label: 'fallen leg' });
  for (const x of [-LX, LX]) C.lattice(K, girders, { a: [x, LH, LZ[0] - 0.05], b: [x, LH, LZ[2] + 0.05], depth: 0.16, bar: 0.014, mat: m.dark, unless: x > 0 ? 'dmg4' : undefined, name: 'runway' + (x < 0 ? 'W' : 'E') });
  // near ruin the east runway, its front leg gone, stands to the middle leg and hangs from it to the ground
  C.lattice(K, girders, { a: [LX, LH, LZ[0] - 0.05], b: [LX, LH, LZ[1]], depth: 0.16, bar: 0.014, mat: m.dark, variant: 'dmg4', name: 'runwayE4' });
  b.bar([LX, LH, LZ[1]], [LX - 0.15, 0.15, LZ[2] + 0.05], 0.12, m.dark, { bone: girders, variant: 'dmg4', label: 'runway fallen' });
  // the bridge crane: two box girders across, their faces painted, the cab under the west end, the crab and hook;
  // hanging askew from one end at damage 2
  const bridge = (o, rot) => {
    for (const dz of [-0.08, 0.08]) {
      K.mesh(K.box(2 * LX + 0.2, 0.14, 0.06, 0), m.dark, { bone: crane, pos: [0, 0.22, dz], rot, label: 'bridge', ...o });
      K.mesh(K.box(2 * LX + 0.1, 0.11, 0.006, 0), m.paint, { bone: crane, pos: [0, 0.22, dz + Math.sign(dz) * 0.034], rot, label: 'bridge face', ...o });
    }
  };
  bridge({ unless: 'dmg2' }, [0, 0, 0]);
  bridge({ variant: 'dmg2' }, [0, 0, -0.35]);
  K.mesh(K.box(0.24, 0.22, 0.24, 0), m.platePaint, { bone: crane, pos: [-LX + 0.3, 0.02, 0], unless: 'dmg2', label: 'cab' });
  if (!L2) K.mesh(K.box(0.245, 0.07, 0.15, 0), m.glass, { bone: crane, pos: [-LX + 0.3, 0.06, 0], unless: 'dmg2', label: 'cab' });
  K.mesh(K.box(0.2, 0.08, 0.26, 0), m.dark, { bone: 'hook', pos: [0, 0.33, 0], unless: 'dmg2', label: 'crab' });
  if (!L2) K.mesh(K.box(0.008, 1.0, 0.008, 0), m.dark, { bone: 'hook', pos: [0, -0.2, 0], unless: 'dmg2', label: 'rope' });
  K.mesh(K.box(0.07, 0.1, 0.05, 0), m.dark, { bone: 'hook', pos: [0, -0.72, 0], unless: 'dmg2', label: 'hook' });

  // ---- the erecting shop: brick, three great arches on the way with the forge's glow, slate with a band, a stack
  const big = (x) => ({ kind: 'door', x, y: 0, w: 0.62, h: 0.85, fill: false });
  const win = (x, o = {}) => ({ kind: 'window', x, y: 0.3, w: 0.2, h: 0.5, head: 'arch', ...o });
  C.block(K, shop, { w: SW, d: SD, h: SE, pos: [0, 0, SZ], strings: [], cornice: 'eaves', name: 'shop', flat: ['back', 'left', 'right'],
    front: [big(-0.85), big(0), big(0.85), win(-1.45, { fill: { unless: 'dmg1' } }), win(1.45)], back: [-1, 0, 1].map((x) => win(x)), left: [], right: [] });
  K.mesh(K.box(SW - 0.3, SE - 0.04, SD - 0.24, 0), m.black, { bone: shop, pos: [0, SE / 2, SZ], side: 'back', label: 'inside' });
  // the arches' sliding doors, run aside, painted in the owner's colour with dark ribs
  for (const x of [-0.85, 0, 0.85]) for (const s of [-1, 1]) {
    K.mesh(K.box(0.3, 0.82, 0.03, 0), m.platePaint, { bone: shop, pos: [x + s * 0.47, 0.41, SZ + SD / 2 + 0.03], label: 'shop doors' });
    if (!L2) K.mesh(K.box(0.3, 0.03, 0.035, 0), m.dark, { bone: shop, pos: [x + s * 0.47, 0.5, SZ + SD / 2 + 0.03], label: 'shop doors' });
  }
  for (const x of [-0.85, 0, 0.85]) K.mesh(new THREE.PlaneGeometry(0.56, 0.6), M.glow(0xff6a20, 1.0, { night: 2.2 }), { bone: shop, pos: [x, 0.3, SZ - 0.05], label: 'forge glow' });
  C.brokenPane(K, shop, [-1.45, 0.3, SZ + SD / 2], 0.2, 0.5, 'dmg1', lod);
  C.roof(K, roof, { type: 'gable', pattern: 'double', w: SW + 0.06, d: SD + 0.06, pitch: 32, gutters: lod < 2, unless: 'dmg4', name: 'shopRoof' });
  C.roofHole(K, roof, [0.7, 0.16, 0.12], 0.18, 'dmg3', lod, 0.8, 'dmg4');
  // near ruin the shop's roof burns off to its trusses
  C.charred(K, roof, { w: SW, d: SD, pitch: 32, n: 8, seed: 12, name: 'roofWreck' });
  C.stack(K, shop, { type: 'R', height: 1.4, radius: 0.09, pos: [-1.35, SE, SZ - 0.15], tc: true, name: 'stack' });

  // ---- the donkey engine (front-left): a vertical boiler, the winch and its flywheel, its coal
  K.mesh(K.cyl(0.11, 0.12, 0.5, L2 ? 6 : 12), m.dark, { bone: kit, pos: [-1.62, 0.25, 1.48], label: 'donkey boiler' });
  if (!L2) K.mesh(K.cyl(0.115, 0.115, 0.05, 12, true), m.brass, { bone: kit, pos: [-1.62, 0.38, 1.48], side: 'double', label: 'donkey boiler' });
  K.mesh(K.cyl(0.03, 0.03, 0.35, 6), m.dark, { bone: kit, pos: [-1.62, 0.67, 1.48], label: 'donkey boiler' });
  K.mesh(K.box(0.3, 0.16, 0.22, 0), m.dark, { bone: kit, pos: [-1.36, 0.08, 1.3], label: 'winch' });
  K.mesh(K.cyl(0.07, 0.07, 0.24, L2 ? 6 : 10).rotateX(PI / 2), m.dark, { bone: kit, pos: [-1.36, 0.22, 1.3], label: 'winch drum' });
  K.mesh(new THREE.TorusGeometry(0.14, 0.018, 3, L2 ? 6 : 14).rotateY(PI / 2), m.dark, { bone: 'fly', pos: [-0.12, 0, 0], label: 'flywheel' });
  if (!L2) for (let i = 0; i < 3; i++) K.mesh(K.box(0.01, 0.27, 0.015, 0), m.dark, { bone: 'fly', pos: [-0.12, 0, 0], rot: [i / 3 * PI, 0, 0], label: 'flywheel' });
  // (30 Dec, the owner: no figures; the engine's driver went) a coal bunker where he stood
  K.mesh(K.box(0.22, 0.12, 0.18, 0), m.dark, { bone: kit, pos: [-1.3, 0.06, 1.62], label: 'bunker' });
  if (!L2) K.mesh(K.box(0.18, 0.04, 0.14, 0), M.custom({ name: 'coal', color: 0x1a1816, rough: 0.9 }), { bone: kit, pos: [-1.3, 0.13, 1.62], label: 'bunker' });
  // the smiths' hearth (front-right): a brick hearth, its glowing fire, the hood, the anvil
  K.mesh(K.box(0.36, 0.28, 0.3, 0), m.brick, { bone: kit, pos: [1.55, 0.14, 1.42], label: 'hearth' });
  K.mesh(K.box(0.24, 0.02, 0.18, 0), M.glow(0xff7a28, 1.5, { night: 3 }), { bone: kit, pos: [1.55, 0.29, 1.42], label: 'hearth fire' });
  if (!L2) K.mesh(K.cone(0.2, 0.22, 4).rotateY(PI / 4), m.dark, { bone: kit, pos: [1.55, 0.62, 1.42], label: 'hood' });
  K.mesh(K.box(0.04, 0.4, 0.04, 0), m.dark, { bone: kit, pos: [1.55, 0.9, 1.42], label: 'hood' });
  K.mesh(K.box(0.14, 0.12, 0.07, 0), m.dark, { bone: kit, pos: [1.38, 0.06, 1.12], label: 'anvil' });
  // (30 Dec, the owner: no figures; the smith went) his hammer and tongs left on the anvil
  if (!L2) { K.mesh(K.box(0.02, 0.02, 0.16, 0), m.dark, { bone: kit, pos: [1.36, 0.13, 1.12], rot: [0, 0.4, 0], label: 'anvil' }); K.mesh(K.box(0.05, 0.03, 0.03, 0), m.dark, { bone: kit, pos: [1.33, 0.135, 1.05], label: 'anvil' }); }
  C.lampG(K, kit, { pos: [-1.0, 0, 1.72], name: 'lamp' });
  if (!L2) { C.heap(K, kit, { pos: [1.5, 0, 0.6], name: 'plates' }); C.crate(K, kit, { pos: [-1.55, 0, 0.5], name: 'crateA' }); }

  // ---- construction
  C.site(K, site, { what: 'trench', w: SW - 0.3, d: SD - 0.2, pos: [0, 0, SZ], name: 'trench' });
  C.site(K, site, { what: 'pallet', pos: [1.2, 0, 0.9], name: 'pallet' });
  C.scaffoldScreen(K, scaf, { w: SW + 0.1, h: SE, pos: [0, 0, SZ + SD / 2 + 0.12], lift: 0.5, name: 'scafF' });

  // ---- lights and emitters
  K.light({ bone: shop, pos: [0, 0.5, SZ + SD / 2 + 0.3], color: 0xff7a30, size: 1.4, day: 0.3, night: 1.1, flicker: 0.3, built: [1, 1], label: 'forge' });
  for (const z of [-0.3, 1.0]) K.light({ bone: girders, pos: [0, LH - 0.15, z], color: 0xe8f0ff, size: 1.0, day: 0.35, night: 0.8, when: 'work', built: [1, 1], label: 'arc lamps' });   // (n-wing: by day too)
  K.light({ bone: kit, pos: [1.55, 0.45, 1.42], color: 0xff8a30, size: 0.5, day: 0.2, night: 1, flicker: 0.6, label: 'hearth' });
  K.emit('sparks', { bone: hull, pos: [0.57, HDk - 0.3, 0.3], rate: { work: 10, idle: 0 }, built: [1, 1], life: 0.4, size: [0.01, 0.02], color: 0xffc060, label: 'riveting' });
  K.emit('sparks', { bone: hull, pos: [-0.57, HB + 0.3, -0.6], rate: { work: 6, idle: 0 }, built: [1, 1], life: 0.35, size: [0.01, 0.02], color: 0xffc060, label: 'riveting' });
  K.emit('smoke', { bone: shop, pos: [-1.35, SE + 1.45, SZ - 0.15], rate: { idle: 1, work: 2.5 }, built: [1, 1], life: 4, size: [0.08, 0.5], speed: 0.15, rise: 0.15 });
  K.emit('steam', { bone: kit, pos: [-1.62, 0.86, 1.48], rate: { work: 4, idle: 0.3 }, built: [1, 1], life: 1.2, size: [0.03, 0.2], speed: 0.3, rise: 0.3 });
  K.emit('hurtsmoke', { bone: roof, pos: [0.7, 0.2, 0.1], rate: 1.5, life: 3, size: [0.1, 0.5], damage: [0.6, 1] });
  C.plot(K, 'root', { stager: S, size: 4, ground: 'setts', edge: 'wall', gate: 1.9, edgeBone: kit, flagAt: [-1.84, 1.84], skip: ['back'], name: 'plot' });
  C.ruin(K, 'root', { size: 4, fires: [[-0.6, SE + 0.3, SZ], [0.9, SE + 0.2, SZ], [0, HDk, HZ]], floor: [SE - 0.05, SE - 0.05, undefined], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

export function pose(P, clip, phase, o) {
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, busy = clip === 'work', build = clip === 'build';
  C.waveFlags(P, ['plotFlag'], build ? 0 : phase, 2);
  // the crane runs the length of the way while it works (out and back a loop), parked over the shop's front at idle;
  // its crab crosses and the hook dips to the hull
  if (B.crane && !build) B.crane.position.z += busy ? HZ + 0.95 * Math.sin(phase * TAU) : LZ[0] + 0.2;
  if (B.hook) { B.hook.position.x += busy ? 0.4 * Math.sin(phase * TAU * 2) : 0; B.hook.position.y += busy ? 0.12 * Math.sin(phase * TAU * 4) : 0.25; }
  if (B.fly) B.fly.rotation.x = busy ? -phase * TAU * 8 : 0;
}
