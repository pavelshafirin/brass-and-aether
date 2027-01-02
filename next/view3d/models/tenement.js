// The Tenement (Brass Concord, view3d/roster/concord.md "Tenement"): housing for the workforce, a four-storey brick
// tenement block of the 1880s at the back of its plot, the yard in front. Everything follows from that one building:
// * the ground floor of sooty rusticated stone (0.36 high) with one street door under a fanlight in a stone arch, up
//   two steps, a lamp on a bracket beside it; three brick floors above (0.24 each) to an eaves cornice at 1.10;
// * four vertical bays of sash windows on the front and the back, one bay on each end wall, every window's sill and
//   stone lintel at the same height on every face; the windows grow shorter floor by floor, as a real block's did
//   (first floor 0.17, second 0.16, top 0.14), so the facade reads as storeys, not as a grid;
// * a slate roof pitched 25 degrees between two brick gable walls that rise above the slates with stone copings, a
//   chimney stack on each gable (the party walls, where the flues run) with its pots, eaves gutters with cast-iron
//   downpipes from the gutter outlets to the ground at the front corners and at the back;
// * on the front over the two east bays an iron fire escape painted in the owner's colour: a balcony landing at each
//   upper floor, in front of two windows (the way out), flights of stairs between the landings rising west to east
//   through openings in the deck above, and a drop ladder hooked up through the lowest landing, its foot above a
//   man's head. It stops at the top floor: there is no roof door for it to serve;
// * the owner's colour where a street would show it: the street door, the window sashes, the fire escape (and the
//   plot's flag); the roof stays slate;
// * the fire wardens' kit the aura means: a timber water tank on an iron trestle on the back slope (the wardens'
//   supply, top 1.58), the hose reel on its hydrant standpipe in the yard, the fire bell on its post;
// * the yard: setts, the coal-hole cover by the front wall, washing on a line from the lowest landing to a pole, a
//   handcart.
// Scale: a storey of 0.24 is about three metres at the building's own scale (the street door 0.14 x 0.27 with its
// fanlight). Figures are drawn 1.5 times their authored size (drawscale.js) and stand taller than this door, as they
// do beside every building of the game; the building keeps true proportions within itself.
// By the house's seed (variant group 'roof'): a third stack on the ridge over the middle party wall ('roofB'), or two
// cast-iron roof lights in the front slope and the owner's pennant on the east stack ('roofC'), or neither.
// Clips: idle (washing flapping, smoke from the pots) and build (by construction progress: footings, walls in a
// scaffold whose lifts are the floors, chimney stacks, roof, fire escape, tank, yard). Damage by variants
// (parts/concord_town.js DMG): panes broken from level 1, washing down and another window at 2, the roof holed and the
// tank split at 3; near ruin (4) the roof burnt off to its trusses, the front wall fallen out in the west bay so the
// floors show, the east stack broken off, the fire escape hanging off its top bolts.
import * as C from '../parts/concord.js';

const STAGES = { list: [] };
export const meta = {
  id: 'tenement', name: 'Tenement', kind: 'building', faction: 'concord', class: 'building-small', size: 2, radius: 1, height: 1.6,
  clips: {
    idle: { dur: 4, loop: true, fps: 12 },
    build: { dur: 1, loop: false, frames: 41 },
  },
  // (the damage levels, and the roof's dressing, one per house by its id so that a street of them is not one house
  // repeated: a third stack on the ridge, or roof lights and the owner's pennant, each five times in twelve; the plain
  // roof one time in six)
  variants: [...C.DMG, { name: 'roofB', group: 'roof', weight: 1, none: 0.4 }, { name: 'roofC', group: 'roof', weight: 1, none: 0.4 }],
};

const PI = Math.PI;
// the plan: the block 1.30 wide x 1.0 deep at the back of the plot (walls 0.1 thick), the yard in front
const BW = 1.3, BD = 1.0, BZ = -0.25, FZ = BZ + BD / 2, BKZ = BZ - BD / 2, T = 0.1;
// the storeys: the ground floor to 0.36, three floors of 0.24 to the eaves, the cornice's top at 1.10
const G1 = 0.36, FL = [0.36, 0.6, 0.84], EAVES = 1.1;
// the roof: 25 degrees from the eaves (0.04 proud of the walls) to the ridge over the block's middle
const PITCH = 25 * PI / 180, TP = Math.tan(PITCH), OV = 0.04, RISE = (BD / 2 + OV) * TP, RIDGE = EAVES + RISE;
// the windows: x of the four bays; ground floor [sill, height], each upper floor's; widths
const BAYS = [-0.45, -0.15, 0.15, 0.45], DOORX = -0.15;
const WG = [0.12, 0.19], WU = [[0.4, 0.17], [0.64, 0.16], [0.88, 0.14]], WW = 0.12, WGW = 0.13;
// the street door: its opening 0.14 wide, the leaf from the threshold (0.05, two steps up) to 0.25, a half-round
// fanlight over it to 0.33
const DOOR = { w: 0.14, y0: 0.05, y1: 0.25 };
// the fire escape: landings from x0 to x1 at each upper floor, d deep; the flights from fx0 on one landing to fx1 on
// the next, fw wide, in the landing's outer half (their middle fz from the wall); the railing's height
const FE = { x0: 0.03, x1: 0.57, d: 0.13, fx0: 0.14, fx1: 0.52, fz: 0.095, fw: 0.055, rail: 0.085 };
const LINE = { a: [FE.x1 - 0.01, FL[0] + FE.rail, FZ + FE.d], b: [FE.x1 - 0.01, 0.44, 0.82] };
// the water tank on the back slope (its platform at TY)
const TX = 0.36, TZ = BKZ + 0.2, TY = 1.36;
const roofY = (z) => EAVES + (BD / 2 + OV - Math.abs(z - BZ)) * TP;   // the slates' height over z (model)

export function build(K, { lod }) {
  const M = K.M, THREE = K.THREE, m = C.mats(K), L0 = lod === 0;
  const S = C.stager(K);
  // the soot-darkened brick of a city block over its darker stone ground floor (the same bond, finer than the works':
  // this building's storeys are lower, so its courses are laid to its scale, about eleven to a storey)
  const mBrick = M.custom({ name: 'brickSoot', color: 0xa8968c, rough: 0.92, layer: 'concord.bond', bump: 3 });
  // (the gables' copings weathered darker than the dressed stone of the front: they take the rain and the soot)
  const mCope = M.stone({ color: 0x8e887c });
  const UV_BRICK = 6.5, UV_STONE = 5, UV_SLATE = 4.5;
  // ---- stage bones (the order the build clip shows them)
  const site = S.strike('site', 0, 0.2);                       // trenches, strings and the brick pallet
  const scaf = S.strike('scaffold', 0.08, 0.86);
  const walls = S.sink('walls', 0.08, 0.55, { dy: RIDGE + 0.05 });
  const chim = S.sink('chimneys', 0.5, 0.65, { dy: 0.75 });
  const breast = S.sink('breast', 0.5, 0.65, { dy: 0.5 });     // (roofB's ridge stack)
  const roof = S.grow('roof', 0.55, 0.8, { pos: [0, EAVES, BZ] });
  const fesc = S.hoist('escape', 0.8, 0.9, { h: 0.3 });
  const tank = S.hoist('tank', 0.9, 1.0, { h: 0.4 });
  const yard = S.pop('yard', 0.93, 1);
  K.bone('washing', { parent: yard, pos: LINE.a });
  K.bone('bell', { parent: yard, pos: [-0.6, 0.33, 0.62] });

  // ---- the walls: each face a slab with its openings cut through, the ground floor in stone, the brick above; on the
  // end walls the brick rises into the gable. A face's frame: x along it, y up, +z out of it, the outer face at z = 0.
  // Front and back span between the end walls, which run the block's whole depth.
  const FACES = {
    front: { pos: [0, 0, FZ], ry: 0, w: BW - 2 * T },
    back: { pos: [0, 0, BKZ], ry: PI, w: BW - 2 * T },
    east: { pos: [BW / 2, 0, BZ], ry: PI / 2, w: BD, gable: true },
    west: { pos: [-BW / 2, 0, BZ], ry: -PI / 2, w: BD, gable: true },
  };
  // a point of a face's frame in the model's
  const at = (f, x, y, z = 0) => [f.pos[0] + Math.cos(f.ry) * x + Math.sin(f.ry) * z, y, f.pos[2] - Math.sin(f.ry) * x + Math.cos(f.ry) * z];
  // the openings of each face: { x, y, w, h, kind: 'win' | 'door', arch, dark, unless }
  const ops = { front: [], back: [], east: [], west: [] };
  // front: the ground floor's three windows and the street door; four bays on each upper floor. Some rooms stay dark at
  // night so the front does not light up like a board; the two windows that break first lose their glass with their
  // variant, the west bay's upper windows go with the wall near ruin
  BAYS.forEach((x, i) => {
    if (x === DOORX) ops.front.push({ x, y: DOOR.y0, w: DOOR.w, h: DOOR.y1 - DOOR.y0, kind: 'door', arch: true });
    else ops.front.push({ x, y: WG[0], w: WGW, h: WG[1], dark: i === 3 });
    WU.forEach(([y, h], f) => ops.front.push({ x, y, w: WW, h, dark: (i + f * 3) % 4 === 1,
      unless: x === -0.45 ? 'dmg4' : x === 0.15 && f === 0 ? 'dmg1' : x === -0.15 && f === 1 ? 'dmg2' : undefined }));
  });
  // back: the same bays (the back door to the drying green in the third)
  BAYS.forEach((x, i) => {
    if (i === 2) ops.back.push({ x, y: 0.04, w: 0.13, h: 0.25, kind: 'door' }); else ops.back.push({ x, y: WG[0], w: WGW, h: WG[1], dark: i !== 1 });
    WU.forEach(([y, h], f) => ops.back.push({ x, y, w: WW, h, dark: (i + f) % 3 === 0 }));
  });
  // end walls: one bay toward the front (the common stair's window at each floor), clear of the flues in the middle
  for (const nm of ['east', 'west']) {
    const x = nm === 'east' ? -0.28 : 0.28;   // (toward the front: each end's frame runs the other way)
    if (nm === 'west') ops[nm].push({ x, y: WG[0], w: WGW, h: WG[1], dark: true });
    WU.forEach(([y, h], f) => ops[nm].push({ x, y, w: WW, h, dark: f === 1 }));
  }
  // which faces get real openings at this LOD (the rest: a plain slab, the windows flat on it): the front but at LOD 2;
  // the others at LOD 0
  const cut = (nm) => (nm === 'front' ? lod < 2 : lod === 0);
  // a gable's top: parallel to the slates, 0.02 over them
  const gEnd = EAVES + OV * TP + 0.02, gTop = (w) => EAVES + (w / 2 + OV) * TP + 0.02;
  for (const [nm, f] of Object.entries(FACES)) {
    const P = C.part(K, walls, { name: 'wall_' + nm, pos: f.pos, rot: [0, f.ry, 0] }), holes = cut(nm);
    const outline = (y0, y1, gable) => {
      const sh = new THREE.Shape(); sh.moveTo(-f.w / 2, y0); sh.lineTo(f.w / 2, y0);
      if (gable) { sh.lineTo(f.w / 2, gEnd); sh.lineTo(0, gTop(f.w)); sh.lineTo(-f.w / 2, gEnd); } else { sh.lineTo(f.w / 2, y1); sh.lineTo(-f.w / 2, y1); }
      sh.lineTo(-f.w / 2, y0); return sh;
    };
    const slab = (y0, y1, mat, uv, gable) => {
      if (!holes && !gable) { P.add(new THREE.BoxGeometry(f.w, y1 - y0, T), mat, { pos: [0, (y0 + y1) / 2, -T / 2], uv }); return; }
      const sh = outline(y0, y1, gable);
      if (holes) for (const q of ops[nm]) {
        if (q.y >= y1 || q.y + q.h <= y0) continue;
        const hp = new THREE.Path(), r = q.w / 2;
        hp.moveTo(q.x - r, q.y); hp.lineTo(q.x + r, q.y);
        if (q.arch) { hp.lineTo(q.x + r, q.y + q.h + 0.01); hp.absarc(q.x, q.y + q.h + 0.01, r, 0, PI, false); } else { hp.lineTo(q.x + r, q.y + q.h); hp.lineTo(q.x - r, q.y + q.h); }
        hp.lineTo(q.x - r, q.y);
        sh.holes.push(hp);
      }
      P.add(new THREE.ExtrudeGeometry(sh, { depth: T, bevelEnabled: false, curveSegments: L0 ? 8 : 4 }).translate(0, 0, -T), mat, { uv });
    };
    slab(0, G1, m.stoneDark, UV_STONE, false);
    slab(G1, EAVES - 0.02, mBrick, UV_BRICK, !!f.gable);
    // the plinth and the band course over the ground floor, broken only by the street door; on the front and back they
    // run out over the end walls' corners (LOD 2: the band alone)
    const band = (y, h, out, mat) => {
      const e = f.gable ? f.w / 2 : f.w / 2 + T + out;
      let runs = [[-e, e]];
      for (const q of ops[nm]) if (q.kind === 'door' && q.arch && q.y < y + h) runs = runs.flatMap(([a, b]) => { const l = q.x - q.w / 2 - 0.035, r = q.x + q.w / 2 + 0.035; return r <= a || l >= b ? [[a, b]] : [[a, l], [r, b]].filter(([u, v]) => v - u > 0.01); });
      for (const [a, b] of runs) P.add(new THREE.BoxGeometry(b - a, h, out + 0.02), mat, { pos: [(a + b) / 2, y + h / 2, out / 2 - 0.01] });
    };
    if (lod < 2) band(0, 0.04, 0.012, m.stone);
    band(G1, 0.025, 0.014, m.stone);
    // the openings: stone lintels and sills, the windows and doors in them
    for (const q of ops[nm]) {
      const fl = holes ? 0 : 0.016;   // (on a plain slab the fill lies on the face)
      if (q.kind === 'door' && q.arch) {
        // the street door: a stone arch round the fanlight with its keystone, stone jambs, the panelled leaf in the
        // owner's colour and the fanlight's iron glazing
        const r = q.w / 2, yc = q.y + q.h + 0.01;
        if (lod < 2) {
          const ring = new THREE.Shape(); ring.absarc(0, 0, r + 0.03, 0, PI, false); ring.absarc(0, 0, r, PI, 0, true);
          P.add(L0 ? new THREE.ExtrudeGeometry(ring, { depth: 0.012, bevelEnabled: false, curveSegments: 8 }) : new THREE.ShapeGeometry(ring, 5), m.stone, { pos: [q.x, yc, L0 ? 0 : 0.002] });
          for (const s of [-1, 1]) P.add(new THREE.BoxGeometry(0.03, yc - q.y, 0.012), m.stone, { pos: [q.x + s * (r + 0.015), q.y + (yc - q.y) / 2, 0.006] });
          if (L0) P.add(C.cbox(K, 0.026, 0.045, 0.02, 0), m.stone, { pos: [q.x, yc + r + 0.012, 0.008] });
        }
        C.door(K, walls, { type: 'panelled', w: q.w, h: q.h, pos: at(f, q.x, q.y, fl), rot: [0, f.ry, 0], name: 'streetDoor' });
        C.window(K, walls, { type: 'arched', size: [q.w, r + 0.01], frame: m.dark, pos: at(f, q.x, q.y + q.h, fl), rot: [0, f.ry, 0], name: 'fanlight' });
        continue;
      }
      if (lod < 2 && (holes || nm === 'front')) {
        const un = q.unless === 'dmg4' ? 'dmg4' : undefined;
        P.add(C.cbox(K, q.w + 0.026, 0.02, 0.018, 0), m.stone, { pos: [q.x, q.y + q.h + 0.01, 0.004], unless: un });
        if (q.kind !== 'door') P.add(C.cbox(K, q.w + 0.03, 0.014, 0.03, 0), m.stone, { pos: [q.x, q.y - 0.007, 0.01], unless: un });
      }
      if (q.kind === 'door') { C.door(K, walls, { type: 'ledged', ghost: lod === 2, w: q.w, h: q.h, pos: at(f, q.x, q.y, fl), rot: [0, f.ry, 0], name: 'backDoor' }); continue; }
      // the sashes painted in the owner's colour (a flat window on a plain slab's face); the rooms lit at night but
      // for the dark ones
      C.window(K, walls, { size: [q.w, q.h], frame: m.paint, dark: q.dark, flat: !holes || nm === 'back', pos: at(f, q.x, q.y, fl), rot: [0, f.ry, 0], unless: q.unless, name: 'win_' + nm });
    }
    // the eaves cornice on the front and back (bed mould, corona, the brackets under it at LOD 0, a dark frieze); the
    // end walls' gables carry stone copings over the slates, kneelers at their feet, an apex stone
    if (!f.gable) {
      const cw = BW + 0.06;
      P.add(new THREE.BoxGeometry(cw - 0.03, 0.024, 0.024), m.stone, { pos: [0, EAVES - 0.046, 0.002] });
      P.add(C.cbox(K, cw + 0.02, 0.028, 0.05, L0 ? 0.004 : 0), m.stone, { pos: [0, EAVES - 0.018, 0.015] });
      if (L0) for (let x = -BW / 2 + 0.06; x < BW / 2 - 0.03; x += 0.1) P.add(new THREE.BoxGeometry(0.016, 0.03, 0.03), m.stone, { pos: [x, EAVES - 0.063, 0.015] });
      if (lod < 2) P.add(new THREE.BoxGeometry(BW - 0.2, 0.03, 0.004), m.stoneDark, { pos: [0, EAVES - 0.075, 0.002] });
    } else if (lod < 2) {
      const hw = f.w / 2, c = Math.cos(PITCH);
      for (const s of [-1, 1]) {
        P.add(new THREE.BoxGeometry(hw / c + 0.03, 0.022, T + 0.02), mCope, { pos: [s * hw / 2, (gEnd + gTop(f.w)) / 2 + 0.0125 / c, -T / 2], rot: [0, 0, -s * PITCH] });
        if (L0) P.add(C.cbox(K, 0.07, 0.05, T + 0.035, 0), mCope, { pos: [s * (hw - 0.03), gEnd + 0.005, -T / 2] });
      }
      if (L0) P.add(new THREE.BoxGeometry(0.05, 0.035, T + 0.035), mCope, { pos: [0, gTop(f.w) + 0.02, -T / 2] });
    }
  }
  // the cornice's returns round the corners onto the end walls
  if (lod < 2) for (const sx of [-1, 1]) for (const z of [FZ, BKZ]) K.mesh(K.box(0.05, 0.028, 0.16, 0), m.stone, { bone: walls, pos: [sx * (BW / 2 + 0.015), EAVES - 0.018, z - Math.sign(z - BZ) * 0.05], label: 'cornice' });
  // eaves gutters (cast-iron half-rounds on the cornice) and the downpipes from their outlets: both front corners and
  // the back's east corner, each with a hopper head under the outlet, socket joints, the shoe over a gully at its foot
  if (lod < 2) for (const z of [FZ, BKZ]) { const sz = Math.sign(z - BZ); K.mesh(new THREE.CylinderGeometry(0.016, 0.016, BW + 0.02, K.seg(8, 4), 1, true, PI / 2, PI).rotateZ(PI / 2), m.dark, { bone: walls, pos: [0, EAVES + 0.016, z + sz * 0.045], label: 'gutter' }); }
  if (lod < 2) for (const [x, z, sz] of [[-BW / 2 + 0.05, FZ, 1], [BW / 2 - 0.035, FZ, 1], ...(L0 ? [[BW / 2 - 0.08, BKZ, -1]] : [])]) {
    const pz = z + sz * 0.02, o = { bone: walls, label: 'downpipe' };
    K.mesh(K.cyl(0.009, 0.009, EAVES - 0.12, K.seg(8, 4)), m.dark, { ...o, pos: [x, (EAVES - 0.1) / 2 + 0.02, pz] });
    K.mesh(K.box(0.04, 0.035, 0.03, 0), m.dark, { ...o, pos: [x, EAVES - 0.075, pz + sz * 0.004] });
    K.mesh(K.cyl(0.008, 0.008, 0.045, K.seg(6, 4)), m.dark, { ...o, pos: [x, EAVES - 0.03, z + sz * 0.035], rot: [sz * 0.7, 0, 0] });
    K.mesh(K.box(0.02, 0.012, 0.03, 0), m.dark, { ...o, pos: [x, 0.025, pz + sz * 0.012] });
    if (L0) for (let y = 0.2; y < EAVES - 0.12; y += 0.18) K.mesh(K.cyl(0.0115, 0.0115, 0.012, 8), m.dark, { ...o, pos: [x, y, pz] });
  }
  // the roof: two slopes of slate between the gables (their ends buried in the gable walls), the fascia under the
  // eaves, the lead ridge roll
  {
    const P = C.part(K, roof, { name: 'slates' }), xr = BW / 2 - T / 2, D = BD / 2 + OV;
    for (const s of [-1, 1]) {
      const g = new THREE.BufferGeometry(), pts = [[-xr, 0, s * D], [xr, 0, s * D], [xr, RISE, 0], [-xr, RISE, 0]];
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); g.setIndex(s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]); g.computeVertexNormals();
      P.add(g, m.slate, { uv: UV_SLATE, unless: 'dmg4' });
      if (lod < 2) P.add(new THREE.BoxGeometry(2 * xr, 0.03, 0.01), m.woodDark, { pos: [0, -0.012, s * (D - 0.004)], unless: 'dmg4' });
    }
    P.add(K.cyl(0.014, 0.014, 2 * xr, K.seg(8, 4)), m.lead, { pos: [0, RISE + 0.004, 0], rot: [0, 0, PI / 2], unless: 'dmg4' });
  }
  // ---- the chimney stacks on the gables: brick, an oversailing stone course and coping, four pots (the flues of the
  // rooms each side of the party wall), soot down from the top; the east one falls near ruin (its stump below)
  const stack = (bone, x, z, w, d, y0, top, nPots, along, o = {}) => {
    const oo = { bone, label: 'stack', ...o };
    K.mesh(C.cbox(K, w, top - y0, d, 0), mBrick, { ...oo, pos: [x, (y0 + top) / 2, z] });
    if (lod < 2) K.mesh(K.box(w + 0.025, 0.02, d + 0.025, 0), m.stone, { ...oo, pos: [x, top - 0.035, z] });
    K.mesh(K.box(w + 0.015, 0.018, d + 0.015, 0), m.stone, { ...oo, pos: [x, top + 0.009, z] });
    const n = lod === 2 ? Math.min(2, nPots) : nPots;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n - 0.5, p = along === 'z' ? [x, top + 0.018, z + k * (d - 0.06)] : [x + k * (w - 0.06), top + 0.018, z];
      K.mesh(K.cyl(0.015, 0.02, 0.055, K.seg(8, 5)), m.terracotta, { ...oo, pos: [p[0], p[1] + 0.0275, p[2]] });
      if (L0) K.mesh(K.cyl(0.018, 0.018, 0.008, 8), m.terracotta, { ...oo, pos: [p[0], p[1] + 0.055, p[2]] });
    }
  };
  const STK = { x: BW / 2 - T / 2 + 0.01, w: 0.14, d: 0.3, top: RIDGE + 0.16 };
  for (const sx of [-1, 1]) stack(chim, sx * STK.x, BZ, STK.w, STK.d, RIDGE - 0.12, STK.top, 4, 'z', { unless: sx > 0 ? 'dmg4' : undefined });
  // roofB: a third stack on the ridge, over the middle party wall
  stack(breast, 0, BZ, 0.26, 0.13, RIDGE - 0.08, STK.top - 0.02, 3, 'x', { variant: 'roofB', unless: 'dmg4' });
  // roofC: two cast-iron roof lights in the front slope, and the owner's pennant on the east stack
  {
    const o = { bone: roof, variant: 'roofC', unless: 'dmg4', label: 'rooflight' };
    for (const x of [-0.3, 0.05]) {
      const z = 0.3, y = (BD / 2 + OV - z) * TP;
      K.mesh(K.box(0.12, 0.016, 0.14, 0), m.dark, { ...o, pos: [x, y + 0.004, z], rot: [PITCH, 0, 0] });
      K.mesh(new THREE.PlaneGeometry(0.1, 0.12), lod === 2 ? m.glassMatt : m.glass, { ...o, pos: [x, y + 0.013 * Math.cos(PITCH), z + 0.013 * Math.sin(PITCH)], rot: [-PI / 2 + PITCH, 0, 0] });
    }
    const pz = BZ - STK.d / 2 + 0.02;
    K.mesh(K.cyl(0.005, 0.005, 0.26, 5), m.dark, { bone: chim, variant: 'roofC', unless: 'dmg4', label: 'pennant', pos: [STK.x, STK.top + 0.13, pz] });
    K.mesh(new THREE.PlaneGeometry(0.16, 0.07), m.cloth, { bone: chim, variant: 'roofC', unless: 'dmg4', label: 'pennant', pos: [STK.x - 0.075, STK.top + 0.22, pz], side: 'double' });
  }

  // ---- the water tank on its iron trestle on the back slope: four legs down to the slates, braces, a platform, the
  // timber tank hooped in iron under a lead lid; split at damage 3 (the stream is an fx emitter, below)
  {
    const o = { bone: tank, label: 'tank' }, lx = 0.1, lz = 0.1;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const y0 = roofY(TZ + sz * lz) - 0.01, h = TY - y0;
      K.mesh(K.box(0.018, h, 0.018, 0), m.dark, { ...o, pos: [TX + sx * lx, y0 + h / 2, TZ + sz * lz] });
    }
    if (lod < 2) for (const sx of [-1, 1]) { const a = [TX + sx * lx, roofY(TZ - lz) + 0.01, TZ - lz], b = [TX + sx * lx, TY - 0.01, TZ + lz]; K.mesh(K.box(0.008, C.V.len(C.V.sub(b, a)), 0.008, 0), m.dark, { ...o, pos: C.V.lerp(a, b, 0.5), rot: [Math.atan2(b[2] - a[2], b[1] - a[1]), 0, 0] }); }
    K.mesh(K.box(0.25, 0.016, 0.25, 0), m.dark, { ...o, pos: [TX, TY, TZ] });
    K.mesh(K.cyl(0.11, 0.115, 0.2, K.seg(16, 8)), m.oak, { ...o, pos: [TX, TY + 0.108, TZ] });
    if (L0) for (const y of [0.04, 0.11, 0.18]) K.mesh(K.torus(0.116, 0.0035, 3, K.seg(16, 8)), m.dark, { ...o, pos: [TX, TY + y, TZ], rot: [PI / 2, 0, 0] });
    K.mesh(K.cyl(0.12, 0.12, 0.012, K.seg(16, 8)), m.lead, { ...o, pos: [TX, TY + 0.214, TZ] });
    K.mesh(new THREE.PlaneGeometry(0.025, 0.1), m.soot, { ...o, pos: [TX, TY + 0.08, TZ + 0.117], variant: 'dmg3' });
  }

  // ---- the street door's steps, the lamp on its bracket beside it, soot under the cornices
  for (let i = 0; i < (lod === 2 ? 1 : 2); i++) K.mesh(C.cbox(K, 0.26 - i * 0.04, 0.025, 0.1 - i * 0.035, L0 ? 0.003 : 0), m.stone, { bone: walls, pos: [DOORX, 0.0125 + i * 0.025, FZ + 0.05 - i * 0.0175], label: 'steps' });
  C.lampG(K, walls, { mount: 'wall', size: 'small', pos: [DOORX + 0.13, 0.33, FZ], name: 'doorLamp' });
  if (lod < 2) {
    K.mesh(new THREE.PlaneGeometry(BW - 0.15, 0.16), m.sootStain, { bone: walls, pos: [0, EAVES - 0.16, FZ + 0.003], label: 'soot' });
    K.mesh(new THREE.PlaneGeometry(BW - 0.15, 0.2), m.sootStain, { bone: walls, pos: [0, EAVES - 0.18, BKZ - 0.003], rot: [0, PI, 0], label: 'soot' });
  }

  // ---- the fire escape, painted iron in the owner's colour, bolted to the front over the two east bays
  // (LOD 2: the landings and the flights as slabs)
  const mEsc = m.paint;
  const escape = (dy, rot, variant, unless, plain) => {
    const o = { bone: fesc, label: 'escape', variant, unless };
    const M4 = new THREE.Matrix4().makeTranslation(FE.x0, FL[2] + dy, 0).multiply(new THREE.Matrix4().makeRotationZ(rot)).multiply(new THREE.Matrix4().makeTranslation(-FE.x0, -FL[2], 0));
    const put = (g, mat, pos, r = [0, 0, 0]) => { g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...r)).setPosition(...pos)); g.applyMatrix4(M4); K.mesh(g, mat, o); };
    const bar = (a, b, t) => { const L = C.V.len(C.V.sub(b, a)); if (L < 1e-4) return; const g = new THREE.BoxGeometry(t, L, t); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(...C.V.norm(C.V.sub(b, a))))); g.translate(...C.V.lerp(a, b, 0.5)); g.applyMatrix4(M4); K.mesh(g, mEsc, o); };
    const zin = FZ + 0.004, zo = FZ + FE.d;
    // (the flight arriving at a landing from below comes up through the outer half of its deck, from where the flight
    // passes a head's height under it to the flight's top)
    const gap0 = FE.fx0 + (FE.fx1 - FE.fx0) * (1 - 0.09 / 0.24);
    FL.forEach((y, f) => {
      // the deck: the inner half whole; the outer half where the ladder (lowest) or the flight from below (upper) do
      // not come through it
      if (lod === 2) { put(K.box(FE.x1 - FE.x0, 0.01, FE.d, 0), mEsc, [(FE.x0 + FE.x1) / 2, y - 0.005, FZ + FE.d / 2]); return; }
      put(K.box(FE.x1 - FE.x0, 0.008, FE.d / 2, 0), mEsc, [(FE.x0 + FE.x1) / 2, y - 0.004, FZ + FE.d / 4]);
      const outer = f === 0 ? [[FE.x0 + 0.085, FE.x1]] : [[FE.x0, gap0], [FE.fx1, FE.x1]];
      for (const [a, b] of outer) put(K.box(b - a, 0.008, FE.d / 2, 0), mEsc, [(a + b) / 2, y - 0.004, FZ + FE.d * 0.75]);
      // the deck's edge angle and the brackets under it, struts from the wall to the outer edge at the ends and the
      // middle
      put(K.box(FE.x1 - FE.x0, 0.016, 0.006, 0), mEsc, [(FE.x0 + FE.x1) / 2, y - 0.012, zo]);
      if (!plain) for (const x of (L0 ? [FE.x0 + 0.01, (FE.x0 + FE.x1) / 2, FE.x1 - 0.01] : [FE.x0 + 0.01, FE.x1 - 0.01])) bar([x, y - 0.1, zin], [x, y - 0.012, zo - 0.004], 0.008);
      // the railing: top and middle rails round the open sides, posts at the corners and the middle, balusters (LOD 0)
      const ry = y + FE.rail;
      bar([FE.x0, ry, zo], [FE.x1, ry, zo], 0.007); for (const x of [FE.x0, FE.x1]) bar([x, ry, zin], [x, ry, zo], 0.007);
      for (const [x, z] of (L0 ? [[FE.x0, zo], [FE.x1, zo], [(FE.x0 + FE.x1) / 2, zo], [FE.x0, zin + 0.004], [FE.x1, zin + 0.004]] : [[FE.x0, zo], [FE.x1, zo], [(FE.x0 + FE.x1) / 2, zo]])) bar([x, y, z], [x, ry, z], 0.007);
      if (L0 && !plain) { bar([FE.x0, y + 0.04, zo], [FE.x1, y + 0.04, zo], 0.004); for (const x of [FE.x0, FE.x1]) bar([x, y + 0.04, zin], [x, y + 0.04, zo], 0.004); }
      if (L0) for (let x = FE.x0 + 0.045; x < FE.x1 - 0.02; x += 0.045) bar([x, y, zo], [x, ry, zo], 0.003);
      // the flight up to the next landing: two stringers, the treads (LOD 0; LOD 1 one plate), a handrail on the open
      // side; none above the top landing
      if (f < 2) {
        const za = FZ + FE.fz, a = [FE.fx0, y, za], b = [FE.fx1, y + 0.24, za], L = C.V.len(C.V.sub(b, a)), ang = Math.atan2(0.24, FE.fx1 - FE.fx0);
        for (const s of [-1, 1]) put(K.box(L, 0.016, 0.005, 0), mEsc, C.V.add(C.V.lerp(a, b, 0.5), [0, 0, s * FE.fw / 2]), [0, 0, ang]);
        if (L0) for (let i = 1; i < 9; i++) put(K.box(0.03, 0.004, FE.fw, 0), mEsc, C.V.add(C.V.lerp(a, b, i / 9), [0.004, 0.004, 0]));
        else put(K.box(L, 0.004, FE.fw, 0), mEsc, C.V.lerp(a, b, 0.5), [0, 0, ang]);
        if (L0 && !plain) { bar(C.V.add(a, [0.03, 0.08, FE.fw / 2]), C.V.add(b, [0, 0.08, FE.fw / 2]), 0.005); bar(C.V.add(a, [0.03, 0.016, FE.fw / 2]), C.V.add(a, [0.03, 0.08, FE.fw / 2]), 0.005); }
      }
    });
    if (lod === 2) for (let f = 0; f < 2; f++) { const a = [FE.fx0, FL[f], FZ + FE.fz], b = [FE.fx1, FL[f] + 0.24, FZ + FE.fz]; put(K.box(C.V.len(C.V.sub(b, a)), 0.012, FE.fw, 0), mEsc, C.V.lerp(a, b, 0.5), [0, 0, Math.atan2(0.24, FE.fx1 - FE.fx0)]); }
    if (lod === 2 || plain) return;
    // the drop ladder, hooked up through its hole in the lowest deck: its foot 0.17 above the yard, over a man's head;
    // its rails run up in the guides on the railing
    const lx0 = FE.x0 + 0.02, lx1 = FE.x0 + 0.07, lz = FZ + FE.d - 0.025, ly0 = 0.17, ly1 = FL[0] + FE.rail + 0.02;
    for (const x of [lx0, lx1]) bar([x, ly0, lz], [x, ly1, lz], 0.006);
    if (L0) for (let y = ly0 + 0.01; y < ly1; y += 0.03) bar([lx0, y, lz], [lx1, y, lz], 0.004);
    if (L0) for (const x of [lx0, lx1]) put(K.box(0.012, 0.02, 0.012, 0), mEsc, [x, FL[0] + FE.rail - 0.01, lz]);
  };
  escape(0, 0, undefined, 'dmg4');
  // at level 4 it hangs off its top bolts: turned down about the west end of the top landing
  escape(-0.04, -0.28, 'dmg4', undefined, lod > 0);

  // ---- the yard: setts, kerb and drain, the hose reel on its hydrant, the bell post, the washing line and its pole,
  // the coal-hole cover, a handcart
  C.yard(K, yard, { w: 1.5, d: 0.5, pos: [0, 0, FZ + 0.27], ruts: false, drains: [[0.55, 0.2]], line: false, ghost: lod === 2, name: 'setts' });
  {
    const rx = 0.36, rz = FZ + 0.24;
    K.mesh(K.cyl(0.012, 0.014, 0.22, K.seg(8, 4)), m.red, { bone: yard, pos: [rx, 0.11, rz], label: 'reel' });
    K.mesh(K.torus(0.045, 0.016, K.seg(6, 3), K.seg(14, 6)), m.clothDrab, { bone: yard, pos: [rx, 0.17, rz + 0.03], label: 'reel' });
    if (lod < 2) K.mesh(K.cyl(0.008, 0.008, 0.06, 6), m.brass, { bone: yard, pos: [rx, 0.17, rz + 0.03], rot: [PI / 2, 0, 0], label: 'reel' });
  }
  K.mesh(K.cyl(0.012, 0.016, 0.34, K.seg(8, 4)), m.dark, { bone: yard, pos: [-0.6, 0.17, 0.62], label: 'bell' });
  K.mesh(K.box(0.09, 0.012, 0.012, 0), m.dark, { bone: yard, pos: [-0.57, 0.335, 0.62], label: 'bell' });
  if (lod < 2) K.mesh(K.lathe([[0, 0], [0.022, -0.004], [0.026, -0.038], [0.032, -0.05], [0, -0.05]], K.seg(10, 6)), m.brass, { bone: 'bell', pos: [0.03, 0.0, 0], label: 'bell' });
  if (lod < 2) K.mesh(K.cyl(0.03, 0.03, 0.004, K.seg(12, 6)), m.dark, { bone: yard, pos: [-0.45, 0.004, FZ + 0.07], label: 'coal hole' });
  // the washing line from the lowest landing to a pole, five things pegged on it (one a shirt in the owner's colour);
  // torn down at 2
  K.mesh(K.cyl(0.009, 0.012, 0.45, K.seg(8, 4)), m.oak, { bone: yard, pos: [LINE.b[0], 0.225, LINE.b[2]], label: 'washing' });
  const lz = LINE.b[2] - LINE.a[2];
  K.mesh(K.box(0.003, 0.003, lz, 0), m.rope, { bone: 'washing', pos: [0, 0, lz / 2], unless: 'dmg2', label: 'washing' });
  const cloths = [[0.12, 0.07, 0.075, m.clothWhite], [0.26, 0.06, 0.09, m.cloth], [0.4, 0.065, 0.06, m.clothGrey], [0.52, 0.08, 0.085, m.clothWhite], [0.64, 0.05, 0.05, m.clothDrab]];
  for (const [z, w, h, mt] of (lod === 2 ? cloths.filter((c, i) => i % 2 === 1) : cloths)) K.mesh(new THREE.PlaneGeometry(w, h), mt, { bone: 'washing', pos: [0, -h / 2, z * lz / 0.72], rot: [0, PI / 2, 0], unless: 'dmg2', label: 'washing' });
  if (lod < 2) K.mesh(new THREE.PlaneGeometry(0.1, 0.08), m.clothWhite, { bone: yard, pos: [0.5, 0.004, 0.66], rot: [-PI / 2, 0, 0.4], variant: 'dmg2', label: 'washing' });
  if (lod < 2) {
    // the handcart: a box on two wheels, its handles down on the setts
    K.mesh(K.box(0.16, 0.045, 0.1, 0), m.wood, { bone: yard, pos: [-0.36, 0.075, 0.68], rot: [0, 0.35, 0.12], label: 'cart' });
    for (const s of [-1, 1]) K.mesh(K.cyl(0.05, 0.05, 0.01, K.seg(12, 6)), m.woodDark, { bone: yard, pos: [-0.35 + s * 0.02, 0.05, 0.68 + s * 0.058], rot: [PI / 2, 0, 0.35], label: 'cart' });
  }

  // ---- damage: broken panes (level 1, 2), a hole in the front slope and rubble (3)
  C.brokenPane(K, walls, [0.15, WU[0][0], FZ], WW, WU[0][1], 'dmg1', lod);
  C.brokenPane(K, walls, [-0.15, WU[1][0], FZ], WW, WU[1][1], 'dmg2', lod);
  C.roofHole(K, roof, [-0.3, (BD / 2 + OV - 0.28) * TP + 0.006, 0.28], 0.14, 'dmg3', lod, PI / 2 - PITCH, 'dmg4');
  C.rubble(K, yard, { pos: [0.1, 0, FZ + 0.25], r: 0.25, variant: 'dmg3', name: 'rubble' });

  // ---- construction: footings and the brick pallet, the scaffold on the front and the east end, a lift to a floor
  C.site(K, site, { what: 'trench', w: BW - 0.2, d: BD - 0.2, pos: [0, 0, BZ], name: 'trench' });
  C.site(K, site, { what: 'pallet', pos: [0.45, 0, 0.62], name: 'pallet' });
  C.scaffoldScreen(K, scaf, { w: BW + 0.1, h: EAVES + 0.06, pos: [0, 0, FZ], lift: 0.24, name: 'scafF' });
  C.scaffoldScreen(K, scaf, { w: BD + 0.1, h: EAVES + 0.06, pos: [BW / 2, 0, BZ], rot: [0, PI / 2, 0], lift: 0.24, off: 0.08, name: 'scafE' });

  // ---- lights and emitters (data for fx.js): smoke from the gable stacks' pots (and roofB's), the tank's leak, the
  // hurt roof's smoke. The lamp by the door lights itself (lampG).
  for (const sx of [-1, 1]) K.emit('smoke', { bone: chim, pos: [sx * STK.x, STK.top + 0.1, BZ], rate: { idle: 0.6 }, built: [1, 1], damage: sx > 0 ? [0, 0.8] : undefined, life: 3, size: [0.05, 0.26], speed: 0.12, rise: 0.12 });
  K.emit('smoke', { bone: breast, pos: [0, STK.top + 0.08, BZ], variant: 'roofB', rate: { idle: 0.5 }, built: [1, 1], damage: [0, 0.8], life: 3, size: [0.05, 0.26], speed: 0.12, rise: 0.12 });
  K.emit('steam', { bone: tank, pos: [TX, TY + 0.05, TZ + 0.12], dir: [0, -1, 0.3], rate: 4, life: 0.8, size: [0.02, 0.06], color: 0xa8c8e0, damage: [0.6, 1], label: 'tank leak (a water stream)' });
  K.emit('hurtsmoke', { bone: roof, pos: [-0.3, 0.16, 0.28], rate: 1.5, life: 3, size: [0.08, 0.4], damage: [0.6, 1] });
  // the plot: the building owns its whole footprint, so its ground is paved out to the edge and railed, the gate in
  // front of the street door
  C.plot(K, 'root', { stager: S, size: 2, ground: 'setts', edge: 'rail', gate: 0.3, gateX: DOORX, edgeBone: yard, name: 'plot' });
  // near ruin (15 % health): the roof burnt off to its black trusses, the front wall fallen out in the west bay above
  // the ground floor so the floors show, the east stack broken off
  C.charred(K, roof, { w: BW - 2 * T, d: BD, pitch: 25, n: 4, seed: 4, inset: 0, name: 'roofWreck' });
  C.breach(K, walls, { w: 0.34, h: EAVES - 0.02, y0: G1 + 0.03, floors: [FL[1], FL[2]], pos: [-0.45, 0, FZ], seed: 3, name: 'breach' });
  C.stump(K, chim, { pos: [STK.x, RIDGE - 0.12, BZ], r: 0.075, h: 0.1, fall: [-0.15, 0.3], fallLen: 0.2, name: 'chimStump' });
  // damage loud from the game camera by 35 % health, near ruin by 15 % (parts/concord_town.js ruin)
  C.ruin(K, 'root', { size: 2, fires: [[-0.3, RIDGE - 0.05, BZ], [0.3, RIDGE - 0.05, BZ]], floor: EAVES - 0.05, name: 'ruin' });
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
