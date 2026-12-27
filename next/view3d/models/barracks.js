// The Barracks (Brass Concord, view3d/roster/concord.md "Barracks"): the infantry depot. A brick block across the back
// of the plot (two storeys, eaves 1.05) under a mansard in the owner's colour with dormers and chimney stacks, between
// two round crenellated towers (0.55 across, parapets at 1.75, slate caps in the owner's colour; the east one carries
// the searchlight); the stone gatehouse projecting forward in the middle, its rusticated arch closed by the portcullis
// the trained units march out under (opening 1.12 tall x 0.70 wide), the drill clock over it, banners either side, a
// merloned parapet at 1.85 and the siren on its post (2.1); in front the sanded drill square with a rifle rack,
// ammunition boxes and a powder keg, two straw butts on easels at the back of the range, two practice dummies on posts,
// sandbags at a corner, and the armoury door with its crossed rifles on the west wing.
// Clips: idle (colours flying, clock, the searchlight sweeping), work (training: the dummies rock in turn as if struck
// in bayonet drill, and the portcullis lifts for a recruit at the end of each round), build (by construction progress,
// the sheet's order). Damage by variants (parts/concord_town.js DMG): panes broken from 1, the dummies knocked flat
// at 2, the searchlight smashed and a tower's merlons broken at 3, the gatehouse's parapet breached at 4.
import * as C from '../parts/concord.js';

const STAGES = { list: [] };
const WORK = 4;
export const meta = {
  id: 'barracks', name: 'Barracks', kind: 'building', faction: 'concord', class: 'building-large', size: 3, radius: 1.5, height: 2.1,
  clips: {
    idle: { dur: 8, loop: true, fps: 12 },
    work: { dur: WORK, loop: true, fps: 20 },
    build: { dur: 1, loop: false, frames: 41 },
  },
  variants: C.DMG.slice(),
};

const PI = Math.PI, TAU = PI * 2;
// the plan (plot 2.7 square, -1.35 .. 1.35): the block at the back, the towers at its ends, the gatehouse forward
const BW = 2.0, BD = 0.95, BZ = -0.77, EAVES = 1.05, FZ = BZ + BD / 2;
const TR = 0.275, TX = 1.02, TZ = BZ + 0.05, TH = 1.6;
// (the arch passes a Rifleman as the game draws him, about 0.95 tall, with room over his cap; the gatehouse is raised
// to keep the clock and parapet over it)
const GW = 0.82, GD = 0.78, GZ = FZ + 0.12, GH = 1.85, AW = 0.7, AH = 1.12, CY = GH - 0.32;   // gatehouse: width, depth, centre z, wall height; arch; the clock
const SQ = { z0: GZ + GD / 2 + 0.06, z1: 1.3 };                                 // the drill square's depth

export function build(K, { lod }) {
  const THREE = K.THREE, m = C.mats(K), L0 = lod === 0, L2 = lod === 2;
  const sand = K.M.custom({ name: 'sand', color: 0xd6c290, rough: 1, layer: 'rough', bump: 1.5 }), straw = K.M.cloth(0xc9a85a, { rough: 1 });
  const S = C.stager(K);
  const site = S.strike('site', 0, 0.16);
  const scaf = S.strike('scaffold', 0.08, 0.86);
  const walls = S.sink('walls', 0.1, 0.5, { dy: EAVES + 0.02 });
  const towers = S.sink('towers', 0.1, 0.55, { dy: TH + 0.02 });
  const gate = S.sink('gate', 0.3, 0.6, { dy: GH + 0.02 });
  const chim = S.sink('chimneys', 0.5, 0.65, { dy: 0.7 });
  const roof = S.grow('roof', 0.6, 0.85, { pos: [0, EAVES, BZ] });
  const caps = S.grow('caps', 0.62, 0.85, { pos: [0, TH + 0.15, 0] });
  const port = S.pop('portc', 0.85, 0.9, { pos: [0, 0, GZ + GD / 2 - 0.06] });
  const kit = S.pop('kit', 0.9, 1);
  const siren = S.hoist('siren', 0.95, 1, { h: 0.3 });
  K.bone('portcullis', { parent: port });
  K.bone('hands', { parent: gate, pos: [0, CY, GZ + GD / 2 + 0.012] });
  K.bone('hour', { parent: 'hands' });
  K.bone('searchlight', { parent: towers, pos: [TX, TH + 0.33, TZ] });
  const DUM = [[-0.75, 0.95], [-0.35, 1.05]];
  DUM.forEach(([x, z], i) => K.bone('dummy_' + (i + 1), { parent: kit, pos: [x, 0.06, z] }));

  // ---- the block: brick, a string course at the first floor; the armoury door on the west (-x) end of the front
  const win = (x, y, o = {}) => ({ kind: 'window', x, y, w: 0.2, h: 0.32, ...o });
  const front = [];
  for (const x of [-0.82, -0.58, 0.58, 0.82]) { front.push(win(x, 0.15, x === 0.82 ? { fill: { dark: true } } : {})); front.push(win(x, 0.64, { fill: { dark: x === -0.58, unless: x === 0.58 ? 'dmg1' : x === -0.82 ? 'dmg2' : undefined } })); }
  front[0] = { kind: 'door', x: -0.82, y: 0, w: 0.3, h: 0.5, fill: { type: 'panelled' } };   // (painted in the owner's colour)
  C.block(K, walls, {
    w: BW, d: BD, h: EAVES, pos: [0, 0, BZ], strings: [0.55], cornice: 'eaves', quoins: false, name: 'blk', front,
    back: [-0.7, -0.25, 0.25, 0.7].flatMap((x) => [win(x, 0.15, x === 0.25 ? { fill: { dark: true } } : {}), win(x, 0.64)]),
    left: false, right: false,
  });
  // crossed rifles over the armoury door
  if (lod < 2) for (const s of [-1, 1]) K.mesh(K.box(0.012, 0.22, 0.012, 0), m.walnut, { bone: walls, pos: [-0.82, 0.6, FZ + 0.02], rot: [0, 0, s * 0.6], label: 'armoury' });
  C.roof(K, roof, { type: 'mansard', pattern: 'double', w: BW + 0.1, d: BD, h1: 0.3, pitch: 40, dormers: 3, gutters: lod < 2, unless: 'dmg4', name: 'mansard' });
  // near ruin the block's roof burns off to its trusses
  C.charred(K, roof, { w: BW, d: BD, pitch: 40, n: 6, seed: 6, name: 'roofWreck' });
  for (const x of [-0.5, 0.5]) C.stack(K, chim, { type: 'S', height: 0.7, radius: 0.09, pos: [x, EAVES, BZ - BD / 2 + 0.12], name: 'chim' + (x < 0 ? 'W' : 'E') });

  // ---- the towers: brick drums with arrow slits, a corbel course, crenellations, a slate cap
  for (const sx of [-1, 1]) {
    const x = sx * TX, tw = (g, mat, pos, o = {}) => K.mesh(g, mat, { bone: towers, pos: [x + pos[0], pos[1], TZ + pos[2]], label: 'tower', ...o });
    tw(K.cyl(TR, TR + 0.02, TH, K.seg(20, 8), true), m.brick, [0, TH / 2, 0]);
    if (!L2) tw(K.cyl(TR + 0.03, TR + 0.03, 0.1, K.seg(20, 8), true), m.stone, [0, 0.05, 0]);
    tw(K.cyl(TR + 0.045, TR, 0.06, K.seg(20, 8), true), m.stone, [0, TH - 0.03, 0]);
    // the parapet: a ring and eight merlons (one quarter of the west tower's broken from damage 3)
    tw(K.cyl(TR + 0.045, TR + 0.045, 0.08, K.seg(20, 8), true), m.brick, [0, TH + 0.04, 0]);
    if (!L2) tw(K.cyl(TR + 0.01, TR + 0.01, 0.075, K.seg(20, 8), true), m.brick, [0, TH + 0.04, 0]);
    for (let i = 0; i < 8; i++) {
      // (near ruin half the west tower's merlons are down)
      const a = (i + 0.5) / 8 * TAU, broken = sx < 0 && (i === 1 || i === 2), gone = broken ? 'dmg3' : sx < 0 && i < 6 ? 'dmg4' : undefined;
      tw(K.box(0.1, 0.07, 0.05, 0), m.brick, [Math.cos(a) * (TR + 0.02), TH + 0.115, Math.sin(a) * (TR + 0.02)], { rot: [0, -a + PI / 2, 0], unless: gone });
      if (lod < 2) tw(K.box(0.104, 0.012, 0.054, 0), m.stone, [Math.cos(a) * (TR + 0.02), TH + 0.156, Math.sin(a) * (TR + 0.02)], { rot: [0, -a + PI / 2, 0], unless: gone });
    }
    // arrow slits facing out and front
    if (lod < 2) for (const a of [PI / 2 - sx * 0.6, PI / 2, sx > 0 ? 0 : PI]) for (const y of [0.55, 1.15]) tw(new THREE.PlaneGeometry(0.025, 0.16), m.soot, [Math.cos(a) * (TR + 0.012), y, Math.sin(a) * (TR + 0.012)], { rot: [0, -a + PI / 2, 0] });
    // the cap: a cone of slate, a lead finial
    // (near ruin the west tower's cap is shot off and lies at its foot, the tower open and black inside)
    K.mesh(K.cone(TR - 0.01, 0.3, K.seg(20, 8)), m.roofTC, { bone: caps, pos: [x, 0, TZ], unless: sx < 0 ? 'dmg4' : undefined, label: 'cap' });
    if (sx < 0) { K.mesh(K.cone(TR - 0.01, 0.3, K.seg(20, 8)).rotateZ(1.9), m.roofTC, { bone: towers, pos: [x - 0.05, 0.2, TZ + 0.62], rot: [0, 0.5, 0], variant: 'dmg4', label: 'cap fallen' }); K.mesh(new THREE.CircleGeometry(TR, K.seg(20, 8)).rotateX(-PI / 2), m.soot, { bone: towers, pos: [x, TH + 0.06, TZ], variant: 'dmg4', label: 'tower open' }); }
    if (sx > 0) K.mesh(K.cyl(0.006, 0.01, 0.08, 5), m.lead, { bone: caps, pos: [x, 0.18, TZ], label: 'cap' });
    else C.banner(K, caps, { kind: 'flag', pole: 0.5, w: 0.36, h: 0.22, segments: 4, pos: [x, 0.16, TZ], unless: 'dmg4', name: 'towerFlag' });
  }
  // the searchlight on the east tower's cap: a brass drum on a yoke, the glass forward (smashed from damage 3)
  K.mesh(K.box(0.012, 0.06, 0.012, 0), m.dark, { bone: towers, pos: [TX, TH + 0.3, TZ], label: 'searchlight' });
  K.mesh(K.cyl(0.04, 0.045, 0.09, K.seg(12, 6)), m.brass, { bone: 'searchlight', pos: [0, 0.01, 0], rot: [PI / 2, 0, 0], label: 'searchlight' });
  K.mesh(new THREE.CircleGeometry(0.036, K.seg(12, 6)), m.lamp, { bone: 'searchlight', pos: [0, 0.01, 0.046], unless: 'dmg3', label: 'searchlight' });
  K.mesh(new THREE.CircleGeometry(0.036, K.seg(12, 6)), m.soot, { bone: 'searchlight', pos: [0, 0.01, 0.046], variant: 'dmg3', label: 'searchlight' });

  // ---- the gatehouse: cream stone, the arch (rusticated voussoirs and blocks), the portcullis, the clock, the parapet
  const gx = (g, mat, pos, o = {}) => K.mesh(g, mat, { bone: gate, pos, label: 'gatehouse', ...o });
  const gz1 = GZ + GD / 2;
  {
    // the front wall with the arch cut through it, sides and back as plain stone
    const sh = new THREE.Shape([[-GW / 2, 0], [GW / 2, 0], [GW / 2, GH], [-GW / 2, GH]].map((p) => new THREE.Vector2(...p)));
    const hole = new THREE.Path(); hole.moveTo(-AW / 2, 0); hole.lineTo(-AW / 2, AH - AW / 2); hole.absarc(0, AH - AW / 2, AW / 2, PI, 0, true); hole.lineTo(AW / 2, 0); hole.lineTo(-AW / 2, 0);
    sh.holes.push(hole);
    if (L2) gx(new THREE.ShapeGeometry(sh, 4), m.stone, [0, 0, gz1]);
    else gx(new THREE.ExtrudeGeometry(sh, { depth: 0.12, bevelEnabled: false, curveSegments: L0 ? 8 : 4 }).translate(0, 0, -0.12), m.stone, [0, 0, gz1]);
    for (const s of [-1, 1]) gx(K.box(0.12, GH, GD - 0.12, 0), m.stone, [s * (GW / 2 - 0.06), GH / 2, GZ - 0.06]);
    // the passage: dark inside the arch, the far end lit faintly
    gx(K.box(AW, AH, GD - 0.12, 0), m.soot, [0, AH / 2 - 0.001, GZ - 0.06], { shadow: false });
    // rustication: banded courses either side of the arch and the voussoirs round it (LOD 0); a plinth
    if (lod < 2) for (let y = 0.12; y < AH + 0.05; y += 0.12) for (const s of [-1, 1]) gx(K.box((GW - AW) / 2 - 0.02, 0.012, 0.012, 0), m.fieldstone, [s * (GW + AW) / 4, y, gz1 + 0.004]);
    if (L0) for (let i = 0; i <= 8; i++) { const a = PI * i / 8; gx(K.box(0.05, 0.09, 0.02, 0), m.fieldstone, [Math.cos(a) * (AW / 2 + 0.04), AH - AW / 2 + Math.sin(a) * (AW / 2 + 0.04), gz1 + 0.008], { rot: [0, 0, a - PI / 2] }); }
    gx(K.box(GW + 0.04, 0.1, GD + 0.02, 0), m.fieldstone, [0, 0.05, GZ]);
    // a cornice and the parapet with merlons (the middle two breached from damage 4)
    gx(K.box(GW + 0.05, 0.05, GD + 0.05, 0), m.stone, [0, GH - 0.03, GZ]);
    gx(K.box(GW, 0.035, 0.05, 0), m.stone, [0, GH + 0.02, gz1 - 0.025]);
    for (let i = 0; i < 5; i++) { const x = -GW / 2 + 0.06 + i * (GW - 0.12) / 4, breach = i === 2 || i === 3; gx(K.box(0.11, 0.13, 0.06, 0), m.stone, [x, GH + 0.1, gz1 - 0.03], { unless: breach ? 'dmg4' : undefined }); }
    for (const s of [-1, 1]) gx(K.box(0.06, 0.13, GD - 0.1, 0), m.stone, [s * (GW / 2 - 0.03), GH + 0.1, GZ - 0.02]);
    gx(K.box(GW - 0.12, 0.01, GD - 0.12, 0), m.lead, [0, GH - 0.005, GZ - 0.02]);
    // the clock: a stone surround, the dial (lit at night), the hands on their bone
    gx(K.cyl(0.13, 0.13, 0.03, K.seg(20, 8)), m.stone, [0, CY, gz1], { rot: [PI / 2, 0, 0] });
    gx(K.cyl(0.105, 0.105, 0.012, K.seg(20, 8)), K.M.lamp(0xf4ead0, 0.6, 2.2, { color: 0xece4cc, rough: 0.5 }), [0, CY, gz1 + 0.016], { rot: [PI / 2, 0, 0] });
    if (lod < 2) gx(K.torus(0.106, 0.008, 4, K.seg(20, 8)), m.brass, [0, CY, gz1 + 0.018]);
    K.mesh(K.box(0.008, 0.085, 0.004, 0).translate(0, 0.035, 0), m.black, { bone: 'hands', pos: [0, 0, 0.01], label: 'clock' });
    K.mesh(K.box(0.01, 0.06, 0.004, 0).translate(0, 0.025, 0), m.black, { bone: 'hour', pos: [0, 0, 0.014], label: 'clock' });
    // lamps either side of the arch (wall brackets), banners above them, the siren on its post
    for (const s of [-1, 1]) C.lampG(K, gate, { mount: 'wall', size: 'small', pos: [s * 0.32, AH, gz1], name: 'gl' + (s < 0 ? 'W' : 'E') });
    for (const s of [-1, 1]) C.banner(K, gate, { w: 0.2, h: 0.5, pos: [s * 0.26, GH - 0.04, gz1], name: 'ban' + (s < 0 ? 'W' : 'E') });
    // the owner's colour where a depot would fly it (the roofs are slate): the gate's banners, the colours on the west
    // tower, the parade flag on its mast at the square's corner, and banners down the block's front between the windows
    for (const x of [-0.7, 0.7]) C.banner(K, walls, { w: 0.14, h: 0.5, pos: [x, EAVES - 0.12, FZ], name: 'banB' + (x < 0 ? 'W' : 'E') });
  }
  // the portcullis: an iron grid in the arch, on its own bone (raised in work)
  const grid = C.door(K, 'portcullis', { type: 'portcullis', w: AW - 0.02, h: AH, name: 'grid' });
  K.mesh(K.cyl(0.012, 0.016, 0.42, K.seg(8, 4)), m.dark, { bone: siren, pos: [0.25, GH + 0.2, GZ - 0.1], label: 'siren' });
  K.mesh(K.lathe([[0, 0], [0.035, 0.01], [0.04, 0.06], [0.018, 0.075], [0, 0.075]], K.seg(10, 6)), m.red, { bone: siren, pos: [0.25, GH + 0.4, GZ - 0.1], label: 'siren' });

  // ---- the drill square: sand inside a stone kerb, the kit
  const sqw = 2.5, sqd = SQ.z1 - SQ.z0;
  K.mesh(K.box(sqw, 0.012, sqd, 0), sand, { bone: kit, pos: [0, 0.006, (SQ.z0 + SQ.z1) / 2], label: 'square' });
  // (the square's edging is laid with the walls: it shows from the start of the work)
  for (const s of [-1, 1]) K.mesh(K.box(0.04, 0.03, sqd + 0.04, 0), m.stone, { bone: walls, pos: [s * sqw / 2, 0.015, (SQ.z0 + SQ.z1) / 2], label: 'square' });
  K.mesh(K.box(sqw + 0.04, 0.03, 0.04, 0), m.stone, { bone: walls, pos: [0, 0.015, SQ.z1], label: 'square' });
  // the square ruled out in the owner's colour all round (the drill lines a parade ground is painted with): from above
  // the largest coloured shape on the depot, which yellow needs, its roofs' bands being foreshortened on the mansard
  for (const z of [SQ.z0 + 0.06, SQ.z1 - 0.06]) K.mesh(new THREE.PlaneGeometry(sqw - 0.1, 0.06), m.paint, { bone: kit, pos: [0, 0.0135, z], rot: [-PI / 2, 0, 0], label: 'square' });
  for (const s of [-1, 1]) K.mesh(new THREE.PlaneGeometry(0.06, sqd - 0.18), m.paint, { bone: kit, pos: [s * (sqw / 2 - 0.08), 0.0135, (SQ.z0 + SQ.z1) / 2], rot: [-PI / 2, 0, 0], label: 'square' });
  // the rifle rack (six rifles), ammunition boxes, a powder keg
  C.banner(K, kit, { kind: 'flag', pole: 1.6, w: 0.62, h: 0.4, segments: 5, pos: [-1.18, 0, SQ.z0 + 0.1], name: 'mast' });
  const RX = 0.95, RZ = SQ.z0 + 0.12;
  K.mesh(K.box(0.4, 0.02, 0.06, 0), m.oak, { bone: kit, pos: [RX, 0.3, RZ], label: 'rack' });
  K.mesh(K.box(0.4, 0.02, 0.06, 0), m.oak, { bone: kit, pos: [RX, 0.06, RZ], label: 'rack' });
  for (const s of [-1, 1]) K.mesh(K.box(0.02, 0.34, 0.06, 0), m.oak, { bone: kit, pos: [RX + s * 0.2, 0.17, RZ], label: 'rack' });
  if (lod < 2) for (let i = 0; i < 6; i++) K.mesh(K.box(0.012, 0.4, 0.016, 0), m.walnut, { bone: kit, pos: [RX - 0.16 + i * 0.064, 0.22, RZ + 0.02], rot: [-0.12, 0, 0], label: 'rack' });
  for (const [x, z, r] of [[0.62, RZ + 0.05, 0.2], [0.55, RZ + 0.2, -0.3]]) C.crate(K, kit, { size: [0.14, 0.08, 0.1], pos: [x, 0, z], rot: [0, r, 0], name: 'ammo' });
  C.barrel(K, kit, { pos: [0.72, 0, RZ + 0.24], h: 0.11, r: 0.045, name: 'keg' });
  // two straw butts on easels at the back of the range (east), painted rings on their faces
  for (const [x, z] of [[0.6, 1.2], [1.0, 1.2]]) {
    for (const s of [-1, 1]) K.mesh(K.box(0.015, 0.36, 0.015, 0), m.oak, { bone: kit, pos: [x + s * 0.08, 0.17, z - 0.05], rot: [0.2, 0, 0], label: 'butts' });
    K.mesh(K.cyl(0.1, 0.1, 0.06, K.seg(14, 6)), straw, { bone: kit, pos: [x, 0.26, z - 0.02], rot: [PI / 2 - 0.2, 0, 0], label: 'butts' });
    if (lod < 2) for (const [r, mt] of [[0.07, m.clothWhite], [0.045, m.black], [0.02, m.red]]) K.mesh(new THREE.CircleGeometry(r, K.seg(14, 8)), mt, { bone: kit, pos: [x, 0.26, z - 0.02 - 0.031 - (0.07 - r) * 0.01], rot: [PI + 0.2, 0, 0], label: 'butts' });
  }
  // practice dummies: a straw sack on a crossbar, on a post; knocked flat from damage 2
  DUM.forEach(([x, z], i) => {
    const b = 'dummy_' + (i + 1);
    K.mesh(K.cyl(0.015, 0.015, 0.3, K.seg(6, 4)), m.oak, { bone: kit, pos: [x, 0.15, z], label: 'dummies' });
    K.mesh(K.cyl(0.055, 0.06, 0.2, K.seg(10, 5), L2), straw, { bone: b, pos: [0, 0.32, 0], unless: 'dmg2', label: 'dummies' });
    K.mesh(K.box(0.24, 0.025, 0.025, 0), m.oak, { bone: b, pos: [0, 0.38, 0], unless: 'dmg2', label: 'dummies' });
    if (lod < 2) K.mesh(K.ball(0.04, 8, 6), m.canvas, { bone: b, pos: [0, 0.47, 0], unless: 'dmg2', label: 'dummies' });
    K.mesh(K.cyl(0.055, 0.06, 0.2, K.seg(10, 5), L2), straw, { bone: kit, pos: [x + 0.12, 0.05, z + 0.05], rot: [0, 0, PI / 2], variant: 'dmg2', label: 'dummies' });
  });
  C.sandbags(K, kit, { pos: [-1.05, 0, 1.15], name: 'bags' });
  // lamps on posts at the square's front corners
  for (const s of [-1, 1]) C.lampG(K, kit, { pos: [s * 1.22, 0, SQ.z1 - 0.06], name: 'sq' + (s < 0 ? 'W' : 'E') });

  // ---- damage: panes, roof hole, rubble at the broken tower and gatehouse
  C.brokenPane(K, walls, [0.58, 0.64, FZ], 0.2, 0.32, 'dmg1', lod);
  C.brokenPane(K, walls, [-0.82, 0.64, FZ], 0.2, 0.32, 'dmg2', lod);
  // (the broken windows' glass goes with the variant, see the front's fills; the hole is in the mansard's upper slope)
  C.roofHole(K, roof, [0.45, 0.39, 0.18], 0.22, 'dmg3', lod, 1.17, 'dmg4');
  C.rubble(K, kit, { pos: [-TX + 0.1, 0, TZ + 0.45], r: 0.25, variant: 'dmg3', name: 'rubbleT' });
  C.rubble(K, kit, { pos: [0.05, 0, SQ.z0 + 0.1], r: 0.22, variant: 'dmg4', seed: 5, name: 'rubbleG' });

  // ---- construction: footings, the brick pallet and mortar tub, scaffold on the block and round the gatehouse
  C.site(K, site, { what: 'trench', w: BW + 0.2, d: BD - 0.25, pos: [0, 0, BZ], name: 'trench' });
  C.site(K, site, { what: 'trench', w: GW, d: GD, pos: [0, 0, GZ], name: 'trenchG' });
  for (const [x, z] of [[0.6, 0.5], [-0.6, 0.6]]) C.site(K, scaf, { what: 'pallet', pos: [x, 0, z], name: 'pallet' });
  C.site(K, scaf, { what: 'tub', pos: [0.9, 0, 0.7], name: 'tub' });
  C.scaffoldScreen(K, scaf, { w: BW, h: EAVES + 0.05, pos: [0, 0, FZ], lift: 0.5, name: 'scafB' });
  C.scaffoldScreen(K, scaf, { w: GW + 0.1, h: GH, pos: [0, 0, gz1], lift: 0.55, name: 'scafG' });

  // ---- lights and emitters
  K.light({ bone: 'searchlight', pos: [0, 0.01, 0.06], color: 0xfff2d0, size: 0.7, day: 0, night: 1.2, unless: 'dmg3' });
  K.emit('hurtsmoke', { bone: roof, pos: [0.45, 0.42, 0.18], rate: 1.5, life: 3, size: [0.1, 0.5], damage: [0.6, 1] });
  K.light({ bone: gate, pos: [0, CY, gz1 + 0.03], color: 0xfff0d0, size: 0.35, day: 0.05, night: 0.8 });
  for (const s of [-1, 1]) K.light({ bone: kit, pos: [s * 1.22, 0.58, SQ.z1 - 0.06], color: K.PAL.lamp, size: 0.45, day: 0.05, night: 1 });
  for (const x of [-0.5, 0.5]) K.emit('smoke', { bone: chim, pos: [x, EAVES + 0.74, BZ - BD / 2 + 0.12], rate: { idle: 0.5, work: 1 }, built: [1, 1], life: 3, size: [0.06, 0.35], speed: 0.12, rise: 0.12 });
  K.emit('dust', { bone: kit, pos: [-0.55, 0.05, 1.0], rate: { work: 4 }, area: [0.6, 0.02, 0.3], life: 1.2, size: [0.05, 0.25] });
  // n-wing: while it trains the gate stands lit and the kit forge throws sparks (the drill-yard dust above, raised), so
  // a working barracks reads from any side by day as well as by night
  K.light({ bone: gate, pos: [0, CY * 0.6, gz1 + 0.12], color: 0xffc070, size: 0.9, day: 0.45, night: 1.2, when: 'work', built: [1, 1], label: 'gate lit' });
  K.emit('sparks', { bone: kit, pos: [1.22, 0.5, SQ.z1 - 0.1], rate: { work: 5, idle: 0 }, built: [1, 1], life: 0.35, size: [0.01, 0.02], color: 0xffc060, label: 'kit forge' });
  K.light({ bone: kit, pos: [1.22, 0.5, SQ.z1 - 0.06], color: K.PAL.fire, size: 0.6, day: 0.35, night: 1, flicker: 0.6, when: 'work', built: [1, 1], label: 'kit forge' });
  // the plot: the building owns its whole footprint, so its ground is paved or trodden out to the edge and bounded
  C.plot(K, 'root', { stager: S, flag: false, size: 3, ground: 'setts', edge: 'wall', gate: 0.9, edgeBone: kit, name: 'plot' });
  // damage loud from the game camera by 35 % health, near ruin by 15 % (parts/concord_town.js ruin)
  C.ruin(K, 'root', { size: 3, fires: [[-0.6, 1.35, -0.77], [0.6, 1.35, -0.77], [0, 1.75, -0.17]], floor: [EAVES - 0.05, EAVES - 0.05, undefined], name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list, grid } };
}

export function pose(P, clip, phase, o) {
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const B = P.B, t = o.t || 0;
  // the colours on the tower and the parade flag: four waves an idle loop (8 s), two a work loop (4 s)
  C.waveFlags(P, ['towerFlag', 'mast'], clip === 'idle' || clip === 'work' ? phase : 0, clip === 'idle' ? 4 : 2);
  // the clock: the minute hand round once an idle loop, the hour hand a twelfth (whole turns, so the loop holds)
  const loopT = clip === 'idle' ? phase : 0;
  if (B.hands) B.hands.rotation.z = -loopT * TAU;
  if (B.hour) B.hour.rotation.z = loopT * TAU * (1 - 1 / 12) + 2;
  // the searchlight sweeps to and fro over the square
  if (B.searchlight) B.searchlight.rotation.y = 0.5 + 0.7 * Math.sin(TAU * (clip === 'idle' ? phase : t / 8));
  if (clip === 'work') {
    // the dummies rock in turn (struck, swinging back on their posts); the portcullis lifts in the round's last second
    for (let i = 0; i < 2; i++) { const u = (phase * 2 - i * 0.5 + 2) % 1, k = u < 0.35 ? Math.sin(u / 0.35 * PI) * Math.exp(-u * 3) : 0; if (B['dummy_' + (i + 1)]) B['dummy_' + (i + 1)].rotation.x = -0.45 * k; }
    const u = phase * WORK, lift = u < WORK - 1.1 ? 0 : u < WORK - 0.8 ? (u - (WORK - 1.1)) / 0.3 : u < WORK - 0.3 ? 1 : 1 - (u - (WORK - 0.3)) / 0.3;
    if (B.portcullis) B.portcullis.position.y += (GH - AH - 0.03) * Math.max(0, lift);
  }
}
