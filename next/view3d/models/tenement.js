// The Tenement (Brass Concord, view3d/roster/concord.md "Tenement"): housing, a slice of a city street. A narrow tall
// block of sooty brick at the back of its plot (ground storey 0.50, upper 0.45, eaves 0.95) under a mansard of grey
// slate (the owner's colour only on its fascia and the dormers' faces) with two dormers front and back and a shallow
// slated top to 1.36; chimney stacks along the back to 1.55; louvred shutters in the owner's colour, window boxes, stone
// steps, a downpipe, soot down the brick; by the house's seed a third stack, or a pigeon loft and a pennant, on the roof;
// a timber water tank on an iron trestle at the back corner (the fire wardens' supply, top 1.60); an iron fire
// escape of two landings and a stair bolted to the front; in the yard a hose reel on its standpipe, the fire bell on
// its post, washing on a line from the fire escape to a pole, a gas lamp, a handcart and the cat on the wall.
// (A base has four to eight of these, so they set its look from the game camera: hence slate, not broad bands of colour.)
// Built from the parts library (view3d/parts/concord.js). Clips: idle (washing flapping, smoke from the pots) and
// build (by construction progress, the sheet's order: footings, walls, chimneys, roof, fire escape, tank). Damage by
// variants (parts/concord_town.js DMG): panes broken from level 1, washing down at 2, the tank holed and the roof
// broken at 3, the fire escape hanging off one bolt at 4; near ruin (4) the roof burnt off to its trusses, the front
// wall fallen out so the floors show, a stack broken off.
import * as C from '../parts/concord.js';

const STAGES = { list: [] };
export const meta = {
  id: 'tenement', name: 'Tenement', kind: 'building', faction: 'concord', class: 'building-small', size: 2, radius: 1, height: 1.6,
  clips: {
    idle: { dur: 4, loop: true, fps: 12 },
    build: { dur: 1, loop: false, frames: 41 },
  },
  // (the damage levels, and the roof's dressing, one per house by its id so that a street of them is not one house
  // repeated: a chimney breast up the west wall, or a pigeon loft and the owner's pennant on top, each five times in
  // twelve; the plain roof one time in six)
  variants: [...C.DMG, { name: 'roofB', group: 'roof', weight: 1, none: 0.4 }, { name: 'roofC', group: 'roof', weight: 1, none: 0.4 }],
};

const PI = Math.PI;
// the plan: the block 1.30 wide x 1.0 deep at the back of the plot, the yard in front
const BW = 1.3, BD = 1.0, BZ = -0.25, EAVES = 0.95, FZ = BZ + BD / 2;
const FE = { x0: -0.02, x1: 0.6, y1: 0.5, y2: 0.95, d: 0.17 };       // the fire escape's landings (x span, heights, depth)
const LINE = { a: [0.6, 0.62, FZ + FE.d], b: [0.6, 0.6, 0.72] };     // the washing line, landing to pole

export function build(K, { lod }) {
  const M = K.M, THREE = K.THREE, m = C.mats(K), L0 = lod === 0;
  const S = C.stager(K);
  // ---- stage bones (the order the build clip shows them)
  const site = S.strike('site', 0, 0.2);                       // trenches, strings and the brick pallet
  const scaf = S.strike('scaffold', 0.08, 0.86);
  const walls = S.sink('walls', 0.08, 0.55, { dy: EAVES + 0.02 });
  const chim = S.sink('chimneys', 0.45, 0.65, { dy: 0.62 });
  const breast = S.sink('breast', 0.08, 0.65, { dy: 1.62 });  // (roofB's chimney breast up the west wall)
  const roof = S.grow('roof', 0.55, 0.8, { pos: [0, EAVES, BZ] });
  const fesc = S.hoist('escape', 0.8, 0.9, { h: 0.35 });
  const tank = S.hoist('tank', 0.9, 1.0, { h: 0.5 });
  const yard = S.pop('yard', 0.93, 1);
  K.bone('washing', { parent: yard, pos: LINE.a });
  K.bone('bell', { parent: yard, pos: [-0.62, 0.42, 0.6] });

  // ---- the block: brick, a string course at the first floor, stone sills; the door under a hood
  const win = (x, y, o = {}) => ({ kind: 'window', x, y, w: 0.19, h: 0.3, ...o });
  C.block(K, walls, {
    w: BW, d: BD, h: EAVES, pos: [0, 0, BZ], strings: [0.5], cornice: 'eaves', name: 'blk',
    // (the door tall enough for a Rifleman as the game draws him, about 0.95, to come out without stooping double: it
    // takes the place of the window over it)
    front: [{ kind: 'door', x: -0.42, y: 0, w: 0.34, h: 0.72, fill: { type: 'panelled' } }, win(0.08, 0.14), win(0.42, 0.14, { fill: { dark: true } }), win(0.08, 0.6, { fill: { unless: 'dmg1' } }), win(0.42, 0.6)],
    back: [win(-0.3, 0.14), win(0.3, 0.6, { fill: { dark: true } })],
    left: [win(0, 0.6)], right: [win(0.1, 0.14, { fill: { dark: true } })],
  });
  // the door's stone hood on two brackets
  if (lod < 2) {
    K.mesh(C.cbox(K, 0.46, 0.035, 0.12, L0 ? 0.006 : 0), m.stone, { bone: walls, pos: [-0.42, 0.77, FZ + 0.05], label: 'hood' });
    if (L0) for (const s of [-1, 1]) K.mesh(K.box(0.03, 0.07, 0.08, 0), m.stone, { bone: walls, pos: [-0.42 + s * 0.2, 0.72, FZ + 0.035], label: 'hood' });
  }
  // the mansard in plain grey slate (its courses, the lead curb and ridge; the owner's colour only on the fascia and the
  // dormers' faces), two dormers a side; chimney stacks on the back wall
  C.roof(K, roof, { type: 'mansard', tc: false, w: BW, d: BD, h1: 0.3, pitch: 30, dormers: 2, gutters: lod < 2, unless: 'dmg4', name: 'mansard' });
  for (const x of [-0.34, 0.1]) C.stack(K, chim, { type: 'S', height: 0.62, radius: 0.085, pos: [x, EAVES - 0.02, BZ - BD / 2 + 0.1], unless: x > 0 ? 'dmg4' : undefined, name: 'chim' + (x < 0 ? 'A' : 'B') });
  // chimney pots (terracotta) on each stack
  for (const x of [-0.34, 0.1]) for (const dx of (lod < 2 ? [-0.035, 0.035] : [0])) K.mesh(K.cyl(0.018, 0.024, 0.06, K.seg(8, 5)), m.terracotta, { unless: x > 0 ? 'dmg4' : undefined, bone: chim, pos: [x + dx, EAVES + 0.62 - 0.02 + 0.03, BZ - BD / 2 + 0.1], label: 'pots' });

  // ---- the water tank on its iron trestle at the back-right corner (top 1.60); the standpipe down the side wall
  const TX = BW / 2 - 0.16, TZ = BZ - BD / 2 + 0.16, TY = 1.36;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) K.mesh(K.box(0.025, TY - EAVES + 0.04, 0.025, 0), m.dark, { bone: tank, pos: [TX + sx * 0.12, (TY + EAVES) / 2 - 0.02, TZ + sz * 0.12], label: 'trestle' });
  if (lod < 2) for (const sx of [-1, 1]) { const a = [TX + sx * 0.12, EAVES + 0.02, TZ - 0.12], b = [TX + sx * 0.12, TY - 0.02, TZ + 0.12]; K.mesh(K.box(0.012, C.V.len(C.V.sub(b, a)), 0.012, 0), m.dark, { bone: tank, pos: C.V.lerp(a, b, 0.5), rot: [Math.atan2(b[2] - a[2], b[1] - a[1]), 0, 0], label: 'trestle' }); }
  K.mesh(K.box(0.3, 0.02, 0.3, 0), m.dark, { bone: tank, pos: [TX, TY, TZ], label: 'trestle' });
  K.mesh(K.cyl(0.13, 0.135, 0.22, K.seg(16, 8)), m.oak, { bone: tank, pos: [TX, TY + 0.12, TZ], label: 'tank' });
  if (lod < 2) for (const y of [0.04, 0.12, 0.2]) K.mesh(K.torus(0.136, 0.004, 3, K.seg(16, 8)), m.dark, { bone: tank, pos: [TX, TY + y, TZ], rot: [PI / 2, 0, 0], label: 'tank' });
  K.mesh(K.cyl(0.14, 0.14, 0.012, K.seg(16, 8)), m.lead, { bone: tank, pos: [TX, TY + 0.235, TZ], label: 'tank' });
  // holed at damage 3: a dark split in the staves, the water running out (an fx stream, declared below)
  K.mesh(new THREE.PlaneGeometry(0.03, 0.12), m.soot, { bone: tank, pos: [TX, TY + 0.09, TZ + 0.136], variant: 'dmg3', label: 'tank' });
  C.pipe(K, walls, { points: [[BW / 2 + 0.02, TY - 0.02, TZ + 0.05], [BW / 2 + 0.02, 0.62, TZ + 0.05], [BW / 2 + 0.02, 0.62, FZ - 0.05], [BW / 2 + 0.02, 0.1, FZ - 0.05]], r: 0.012, mat: 'dark', wall: [-1, 0, 0], name: 'standpipe' });

  // ---- what says people live here, and the owner's colour in its place: louvred shutters in his colour beside the
  // front's upper windows and the ground floor's right one, window boxes of geraniums under the upper ones, stone
  // steps up to the door, a downpipe from the gutter, soot streaked down the brick under the eaves and the stacks
  const mFlower = M.paint(0xb8322a, { metal: 0, rough: 0.8 }), mLeaf = M.paint(0x3c5a2a, { metal: 0, rough: 0.9 });
  for (const [x, y] of [[0.08, 0.6], [0.42, 0.6], [0.42, 0.14]]) for (const sx of [-1, 1]) {
    if (lod === 2) continue;
    // n-wing: each leaf in a cream-painted frame (stiles and rails) round its coloured louvres, and a dark shadow line
    // under each louvre course: a red owner's shutters on red brick were lost from the game camera
    const sp = [x + sx * 0.14, y + 0.15, FZ + 0.012], sr = [0, sx * 0.25, 0];
    K.mesh(K.box(0.1, 0.32, 0.01, 0), m.cream, { bone: walls, pos: [sp[0], sp[1], sp[2] - 0.003], rot: sr, label: 'shutters' });
    K.mesh(K.box(0.07, 0.28, 0.012, 0), m.paint, { bone: walls, pos: [sp[0], sp[1], sp[2] + 0.002], rot: sr, label: 'shutters' });
    if (L0) for (const yy of [-0.07, 0.0, 0.07]) K.mesh(K.box(0.072, 0.012, 0.006, 0), m.dark, { bone: walls, pos: [sp[0] + Math.sin(sr[1]) * 0.01, sp[1] + yy, sp[2] + 0.009], rot: sr, label: 'shutters' });
    if (L0) for (let k = 0; k < 6; k++) K.mesh(K.box(0.06, 0.006, 0.01, 0), m.paint, { bone: walls, pos: [x + sx * 0.14, y + 0.03 + k * 0.045, FZ + 0.022], rot: [0.5, sx * 0.25, 0], label: 'shutters' });
  }
  if (lod < 2) for (const x of [0.08, 0.42]) {
    K.mesh(K.box(0.2, 0.045, 0.06, 0), m.woodDark, { bone: walls, pos: [x, 0.57, FZ + 0.04], label: 'window box' });
    K.mesh(K.box(0.19, 0.03, 0.05, 0), mLeaf, { bone: walls, pos: [x, 0.605, FZ + 0.04], label: 'window box' });
    if (L0) for (let k = 0; k < 5; k++) K.mesh(K.ball(0.014, 5, 3), mFlower, { bone: walls, pos: [x - 0.08 + k * 0.04, 0.625 + (k % 2) * 0.006, FZ + 0.045 + (k % 2 ? -0.01 : 0.01)], label: 'window box' });
  }
  for (let i = 0; i < (lod === 2 ? 1 : 2); i++) K.mesh(C.cbox(K, 0.42 - i * 0.06, 0.03, 0.14 - i * 0.05, L0 ? 0.004 : 0), m.stone, { bone: walls, pos: [-0.42, 0.015 + i * 0.03, FZ + 0.07 - i * 0.025], label: 'steps' });
  if (lod < 2) C.pipe(K, walls, { points: [[-BW / 2 + 0.035, EAVES - 0.02, FZ + 0.03], [-BW / 2 + 0.035, 0.06, FZ + 0.03], [-BW / 2 + 0.035, 0.03, FZ + 0.08]], r: 0.013, mat: 'dark', wall: [0, 0, 1], name: 'downpipe' });
  if (lod < 2) {
    // (soot: a see-through stain over the brick, drawn by the faction's stain layer)
    for (const [x, w, h] of [[-0.2, 0.5, 0.22], [0.35, 0.4, 0.16]]) K.mesh(new THREE.PlaneGeometry(w, h), m.sootStain, { bone: walls, pos: [x, EAVES - h / 2 - 0.03, FZ + 0.004], label: 'soot' });
    for (const x of [-0.34, 0.1]) K.mesh(new THREE.PlaneGeometry(0.26, 0.3), m.sootStain, { bone: walls, pos: [x, EAVES - 0.17, BZ - BD / 2 - 0.004], rot: [0, PI, 0], label: 'soot' });
  }
  // ---- the roof's dressing, one per house (variant group 'roof'), bold enough to tell a street of them apart from
  // the game camera: the two back stacks alone; (roofB) a broad chimney breast of brick up the west wall, its stack
  // standing over the eaves with four pots; (roofC) a white-painted pigeon loft on the slates and the owner's pennant
  {
    const bx = -BW / 2 - 0.07, bz = BZ - 0.05, top = EAVES + 0.55, o = { bone: breast, variant: 'roofB', label: 'breast' };
    K.mesh(C.cbox(K, 0.14, top, 0.34, 0), m.brick, { ...o, pos: [bx, top / 2, bz] });
    K.mesh(C.cbox(K, 0.17, 0.05, 0.37, 0), m.stone, { ...o, pos: [bx, top + 0.02, bz] });
    if (lod < 2) for (const y of [0.5, EAVES - 0.04]) K.mesh(C.cbox(K, 0.16, 0.03, 0.36, 0), m.stone, { ...o, pos: [bx, y, bz] });
    for (const dz of (lod < 2 ? [-0.12, -0.04, 0.04, 0.12] : [-0.08, 0.08])) K.mesh(K.cyl(0.02, 0.026, 0.08, K.seg(8, 5)), m.terracotta, { ...o, pos: [bx, top + 0.085, bz + dz] });
    if (lod < 2) K.mesh(new THREE.PlaneGeometry(0.3, 0.25), m.sootStain, { ...o, pos: [bx, top - 0.14, bz + 0.172] });
    K.emit('smoke', { bone: breast, pos: [bx, top + 0.15, bz], variant: 'roofB', rate: { idle: 0.6 }, built: [1, 1], life: 3, size: [0.06, 0.3], speed: 0.12, rise: 0.12 });
  }
  {
    const LY = 0.38, o = { bone: roof, variant: 'roofC', unless: 'dmg4', label: 'loft' };
    K.mesh(K.box(0.34, 0.16, 0.22, 0), m.cream, { ...o, pos: [0.1, LY + 0.06, 0] });
    K.mesh(K.box(0.4, 0.014, 0.28, 0), m.slate, { ...o, pos: [0.1, LY + 0.15, 0], rot: [0.2, 0, 0] });
    if (lod < 2) for (let k = 0; k < 4; k++) K.mesh(new THREE.PlaneGeometry(0.045, 0.045), m.soot, { ...o, pos: [-0.02 + k * 0.08, LY + 0.06, 0.111] });
    if (lod < 2) K.mesh(K.box(0.36, 0.012, 0.05, 0), m.woodDark, { ...o, pos: [0.1, LY + 0.02, 0.135] });
    K.mesh(K.cyl(0.007, 0.007, 0.5, 5), m.dark, { ...o, label: 'pennant', pos: [0.36, LY + 0.22, 0.12] });
    K.mesh(new THREE.PlaneGeometry(0.2, 0.09), m.cloth, { ...o, label: 'pennant', pos: [0.26, LY + 0.42, 0.12], side: 'double' });
  }
  // ---- the fire escape: two grated landings on brackets, railings, a stair between them, the drop ladder
  // (LOD 2, as the sheet says: the landings and the stair as dark slabs; the hanging one at LOD 1 without its rails)
  const escape = (dy, rot, variant, unless, plain) => {
    const o = { bone: fesc, label: 'escape', variant, unless }, M4 = new THREE.Matrix4().makeTranslation(FE.x0, FE.y2 + dy, 0).multiply(new THREE.Matrix4().makeRotationZ(rot)).multiply(new THREE.Matrix4().makeTranslation(-FE.x0, -FE.y2, 0));
    const put = (g, mat, pos, r = [0, 0, 0]) => { g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)).setPosition(...pos)); g.applyMatrix4(M4); K.mesh(g, mat, o); };
    for (const y of [FE.y1, FE.y2]) {
      put(K.box(FE.x1 - FE.x0, 0.015, FE.d, 0), m.dark, [(FE.x0 + FE.x1) / 2, y, FZ + FE.d / 2]);
      if (lod === 2) continue;
      if (!plain) for (const x of [FE.x0 + 0.04, FE.x1 - 0.04]) put(K.box(0.015, 0.08, 0.015, 0), m.dark, [x, y - 0.045, FZ + FE.d * 0.6], [-0.6, 0, 0]);
      // the railing: posts, top and mid rails (LOD 2: the top rail only)
      put(K.box(FE.x1 - FE.x0, 0.01, 0.01, 0), m.dark, [(FE.x0 + FE.x1) / 2, y + 0.2, FZ + FE.d]);
      for (const x of [FE.x0, FE.x1]) put(K.box(0.01, 0.2, 0.01, 0), m.dark, [x, y + 0.1, FZ + FE.d]);
      if (!plain) { put(K.box(FE.x1 - FE.x0, 0.008, 0.008, 0), m.dark, [(FE.x0 + FE.x1) / 2, y + 0.1, FZ + FE.d]); for (const x of [FE.x0, FE.x1]) put(K.box(0.008, 0.2, FE.d, 0), m.dark, [x, y + 0.1, FZ + FE.d / 2]); }
      if (L0) for (let x = FE.x0 + 0.08; x < FE.x1 - 0.04; x += 0.08) put(K.box(0.006, 0.2, 0.006, 0), m.dark, [x, y + 0.1, FZ + FE.d]);
    }
    // the stair: a stringer pair and treads, rising from the first landing's left to the second's right
    const sa = [FE.x0 + 0.08, FE.y1, FZ + FE.d * 0.5], sb = [FE.x1 - 0.1, FE.y2, FZ + FE.d * 0.5], L = C.V.len(C.V.sub(sb, sa)), ang = Math.atan2(sb[1] - sa[1], sb[0] - sa[0]);
    put(K.box(L, 0.025, FE.d * 0.75, 0), m.dark, C.V.lerp(sa, sb, 0.5), [0, 0, ang]);
    if (L0) for (let i = 1; i < 6; i++) put(K.box(0.05, 0.006, FE.d * 0.7, 0), m.dark, C.V.add(C.V.lerp(sa, sb, i / 6), [0, 0.016, 0]));
    if (lod === 2 || plain) return;
    // the drop ladder hooked up under the first landing
    put(K.box(0.012, 0.3, 0.012, 0), m.dark, [FE.x1 - 0.08, FE.y1 - 0.16, FZ + FE.d - 0.01]);
    put(K.box(0.012, 0.3, 0.012, 0), m.dark, [FE.x1 - 0.18, FE.y1 - 0.16, FZ + FE.d - 0.01]);
    if (lod < 2) for (let y = FE.y1 - 0.28; y < FE.y1; y += 0.06) put(K.box(0.1, 0.008, 0.008, 0), m.dark, [FE.x1 - 0.13, y, FZ + FE.d - 0.01]);
  };
  escape(0, 0, undefined, 'dmg4');
  // at level 4 it hangs off its top bolt: turned down about the left end of the upper landing
  escape(-0.06, -0.32, 'dmg4', undefined, lod > 0);

  // ---- the yard: setts, kerb, the hose reel, the bell post, the washing line and its pole, the lamp, a handcart
  C.yard(K, yard, { w: 1.5, d: 0.48, pos: [0, 0, FZ + 0.26], ruts: false, drains: [[0.5, 0.18]], line: false, ghost: lod === 2, name: 'setts' });
  // the hose reel on its standpipe by the door
  K.mesh(K.cyl(0.012, 0.012, 0.3, K.seg(8, 4)), m.red, { bone: yard, pos: [-0.12, 0.15, FZ + 0.06], label: 'reel' });
  K.mesh(K.torus(0.06, 0.02, K.seg(6, 3), K.seg(14, 6)), m.canvas, { bone: yard, pos: [-0.12, 0.22, FZ + 0.09], label: 'reel' });
  if (lod < 2) K.mesh(K.cyl(0.01, 0.01, 0.07, 6), m.brass, { bone: yard, pos: [-0.12, 0.22, FZ + 0.09], rot: [PI / 2, 0, 0], label: 'reel' });
  // the fire bell on its post
  K.mesh(K.cyl(0.015, 0.02, 0.45, K.seg(8, 4)), m.dark, { bone: yard, pos: [-0.62, 0.225, 0.6], label: 'bell' });
  K.mesh(K.box(0.12, 0.015, 0.015, 0), m.dark, { bone: yard, pos: [-0.62, 0.44, 0.6], label: 'bell' });
  if (lod < 2) K.mesh(K.lathe([[0, 0], [0.03, -0.005], [0.035, -0.05], [0.042, -0.065], [0, -0.065]], K.seg(10, 6)), m.brass, { bone: 'bell', pos: [0.04, 0.02, 0], label: 'bell' });
  // the washing line from the landing to a pole, five garments pegged on it (one a team-colour shirt); torn down at 2
  K.mesh(K.cyl(0.012, 0.015, 0.66, K.seg(8, 4)), m.oak, { bone: yard, pos: [LINE.b[0], 0.33, LINE.b[2]], label: 'washing' });
  const lz = LINE.b[2] - LINE.a[2];
  K.mesh(K.box(0.004, 0.004, lz, 0), m.rope, { bone: 'washing', pos: [0, 0, lz / 2], unless: 'dmg2', label: 'washing' });
  const cloths = [[0.12, 0.09, 0.1, m.clothWhite], [0.24, 0.07, 0.13, m.cloth], [0.36, 0.08, 0.08, m.clothGrey], [0.47, 0.1, 0.11, m.clothWhite], [0.56, 0.06, 0.06, m.clothDrab]];
  for (const [z, w, h, mt] of (lod === 2 ? cloths.filter((c, i) => i % 2 === 1) : cloths)) K.mesh(new THREE.PlaneGeometry(w, h), mt, { bone: 'washing', pos: [0, -h / 2, z * lz / 0.6], rot: [0, PI / 2, 0], unless: 'dmg2', label: 'washing' });
  if (lod < 2) K.mesh(new THREE.PlaneGeometry(0.12, 0.1), m.clothWhite, { bone: yard, pos: [0.52, 0.004, 0.62], rot: [-PI / 2, 0, 0.4], variant: 'dmg2', label: 'washing' });
  C.lampG(K, yard, { size: 'small', pos: [-0.66, 0, FZ + 0.1], name: 'lamp' });
  if (lod < 2) {
    // the handcart: a box on two wheels, its handles down
    K.mesh(K.box(0.22, 0.06, 0.14, 0), m.wood, { bone: yard, pos: [0.25, 0.1, 0.55], rot: [0, 0.3, 0.12], label: 'cart' });
    for (const s of [-1, 1]) K.mesh(K.cyl(0.065, 0.065, 0.012, K.seg(12, 6)), m.woodDark, { bone: yard, pos: [0.25 + s * 0.02, 0.065, 0.55 + s * 0.075], rot: [PI / 2, 0, 0.3], label: 'cart' });
  }
  if (L0) {
    // the cat on the side wall's coping
    K.mesh(K.ball(0.02, 6, 4), m.black, { bone: walls, pos: [-BW / 2 - 0.02, 0.13, FZ - 0.2], scale: [0.8, 0.8, 1.6], label: 'cat' });
    K.mesh(K.ball(0.012, 6, 4), m.black, { bone: walls, pos: [-BW / 2 - 0.02, 0.16, FZ - 0.17], label: 'cat' });
  }

  // ---- damage: broken panes (level 1) on two windows, soot above; holes in the mansard (3); rubble (3)
  C.brokenPane(K, walls, [0.08, 0.6, FZ], 0.19, 0.3, 'dmg1', lod);
  C.brokenPane(K, walls, [-0.42, 0.6, FZ], 0.19, 0.3, 'dmg2', lod);
  // (the broken windows' glass goes with the variant, see the front's fills; the hole is in the near-flat top)
  C.roofHole(K, roof, [-0.25, 0.357, 0.2], 0.2, 'dmg3', lod, 1.29, 'dmg4');
  C.rubble(K, yard, { pos: [-0.3, 0, FZ + 0.25], r: 0.3, variant: 'dmg3', name: 'rubble' });

  // ---- construction: footings and the brick pallet, the scaffold on the front and the right side
  C.site(K, site, { what: 'trench', w: BW - 0.2, d: BD - 0.2, pos: [0, 0, BZ], name: 'trench' });
  C.site(K, site, { what: 'pallet', pos: [0.45, 0, 0.55], name: 'pallet' });
  C.scaffoldScreen(K, scaf, { w: BW + 0.1, h: EAVES + 0.05, pos: [0, 0, FZ], lift: 0.48, name: 'scafF' });
  C.scaffoldScreen(K, scaf, { w: BD + 0.1, h: EAVES + 0.05, pos: [BW / 2, 0, BZ], rot: [0, PI / 2, 0], lift: 0.48, off: 0.08, name: 'scafE' });

  // ---- lights and emitters (data for fx.js)
  for (const x of [-0.34, 0.1]) K.emit('smoke', { bone: chim, pos: [x, EAVES + 0.66, BZ - BD / 2 + 0.1], rate: { idle: 0.6 }, built: [1, 1], damage: x > 0 ? [0, 0.8] : undefined, life: 3, size: [0.06, 0.3], speed: 0.12, rise: 0.12 });
  K.emit('steam', { bone: tank, pos: [TX, TY + 0.06, TZ + 0.14], dir: [0, -1, 0.3], rate: 4, life: 0.8, size: [0.02, 0.06], color: 0xa8c8e0, damage: [0.6, 1], label: 'tank leak (a water stream)' });
  K.emit('hurtsmoke', { bone: roof, pos: [-0.25, 0.34, 0.2], rate: 1.5, life: 3, size: [0.08, 0.4], damage: [0.6, 1] });
  K.light({ bone: yard, pos: [-0.66, 0.38, FZ + 0.1], color: K.PAL.lamp, size: 0.45, day: 0.05, night: 1 });
  // the plot: the building owns its whole footprint, so its ground is paved or trodden out to the edge and bounded
  C.plot(K, 'root', { stager: S, size: 2, ground: 'setts', edge: 'rail', gate: 0.4, edgeBone: yard, name: 'plot' });
  // near ruin (15 % health): the roof burnt off to its black trusses, the front wall fallen out right of the door so
  // the floors show, one stack broken off on the roof's wreck
  C.charred(K, roof, { w: BW, d: BD, pitch: 30, n: 4, seed: 4, name: 'roofWreck' });
  C.breach(K, walls, { w: 0.62, h: EAVES, y0: 0.12, floors: [0.5], pos: [0.2, 0, FZ], seed: 3, name: 'breach' });
  C.stump(K, chim, { pos: [0.1, EAVES - 0.02, BZ - BD / 2 + 0.1], r: 0.085, h: 0.2, fall: [0.15, 0.35], fallLen: 0.35, name: 'chimStump' });
  // damage loud from the game camera by 35 % health, near ruin by 15 % (parts/concord_town.js ruin)
  C.ruin(K, 'root', { size: 2, fires: [[-0.3, 1.25, -0.25], [0.3, 1.25, -0.25]], floor: EAVES - 0.05, name: 'ruin' });
  STAGES.list = S.list;
  return { data: { stages: S.list } };
}

export function pose(P, clip, phase, o) {
  C.waveFlags(P, ['plotFlag'], clip === 'build' ? 0 : phase, 2);
  C.stagePose(P, clip, phase, (o.data && o.data.stages) || STAGES.list);
  const t = o.t || 0, w = 2 * PI * t / 4;
  // the washing flaps on its line: the line sways about its length, two whole periods a loop
  if (P.B.washing) P.B.washing.rotation.z = 0.18 * Math.sin(w * 2) + 0.07 * Math.sin(w * 3 + 1);
  if (P.B.bell) P.B.bell.rotation.x = 0.04 * Math.sin(w);
}
