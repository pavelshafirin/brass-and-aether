// The site table the scene's parts share: where each place is, in tiles (x east, z south, y up). The layout itself
// (the river, the land, the street network, the rows, lamps, routes, stops and the Codex's anchors) is plan.js's, the
// river line: the Concord's town on the west slope behind its earthworks, the Court's wood across the water. These
// names are the ones the older parts read; they point into that plan.
import { riverX, riverW, WATER_Y, palisadeX, COURT, PIECES, ROAD_DEFS, BRIDGE, heightAt, CODEX_LOTS } from './plan.js';
export { riverX, riverW, WATER_Y };
export const PLATEAU = 2;                       // (the low terrace's level by the station: the old plateau is gone)
// the edge of the low river terrace above the floodplain (the old cliff's line, for what still asks for it)
export const crestX = (z) => -17 + 1.2 * Math.sin(z * 0.045);
export const treeLineX = (z) => palisadeX(z) + 1.5;     // the wood's edge, just behind the thorn palisade
const pc = (id) => PIECES.find((p) => p.id === id);

// Buildings and places. yaw turns a model whose front faces +z (south): Math.PI / 2 faces it east, -Math.PI / 2 west.
export const SITE = {
  foundry: { x: pc('mill2').x, z: pc('mill2').z, yaw: 0 },
  mast: { x: pc('mast').x, z: pc('mast').z },
  signal: { x: pc('telegraph').x, z: pc('telegraph').z, yaw: pc('telegraph').yaw },
  drill: { x: -59, z: 28.5 },
  bench: { x: pc('workshop').x, z: pc('workshop').z, yaw: pc('workshop').yaw },
  op: { x: pc('op').x, z: pc('op').z },
  grove: { x: COURT.grove.x, z: COURT.grove.z, yaw: -Math.PI / 2 },
  moonwell: { x: COURT.moonwell.x, z: COURT.moonwell.z },
  wolves: { x: 24, z: -44 },                             // a rocky knoll at the wood's edge where the pack watches
  // the forward command post below the observation post: map table, telescope, tent (valley.js)
  knoll: { x: -17.2, z: -12 },
  bridge: { z: BRIDGE.z },
  tunnel: { x: -25.5, z: -104 },
  showC: { x: -42, z: 49 },                              // the Codex's place for a Concord kind with no home of its own
  showV: { x: 41, z: -12 },                              // and for a Court one: the dais glade
  courtEye: { x: 52, z: 30 }, courtLook: { x: 20, z: 0 },
  shrine: { x: 50, z: 3, yaw: -2.2 },
  behemoth: { x: COURT.pen.x, z: COURT.pen.z, yaw: -2.6 },
  shrooms: [[45, 5, -1.2], [36, 2, 1.4], [50, -9, -1.7]],
  warglade: { x: COURT.warglade.x, z: COURT.warglade.z, yaw: -2.1 },
  loom: { x: COURT.loom.x, z: COURT.loom.z, yaw: -0.87 },
  ring: { x: COURT.ring.x, z: COURT.ring.z },
  coopEye: { x: 31, z: -16 }, coopLook: { x: -22, z: -69 },   // (the Co-op page's eye and the line it looks along, plan.js STOPS)
  // (gone with the cliff: the incline, its winding house and pithead; kept far off so nothing reads them by accident)
  winding: { x: -400, z: -400, yaw: 0 }, pithead: { x: -400, z: -400 },
};
// The dead land on the Concord's side (deadland.js, ground.js): spoil tips north of the works [x, z, radius, height],
// stagnant pools on the worn floodplain behind the earthworks [x, z, radius], and timber stacked for the pontoon
// bridge and the revetments [x, z, yaw]
export const HEAPS = [[-38, -80, 6.5, 4.5], [-54, -85, 8, 6], [-71, -78, 6, 4], [-88, -60, 5, 3]];
export const PONDS = [[-16, -60, 2.4], [-19, 52, 2.2], [-8, 60, 2.6]];
export const TIMBER = [[-8.6, 33.5, 0.05], [-9.2, -48, 0.1]];
// The Codex's two stages (codexstage.js lays their floors, muster.js shows the kinds there): one place for each
// faction where its every unit and building is met, kept clear by construction (no tree, house, lamp or figure within
// r, nor in the corridor the camera looks along, up to 26 tiles out). az is the way from the subject to the camera,
// which stands that way and looks back. y is the floor's height (codexstage.js). The Concord's: the parade ground
// between the camp and the drill yard; the Court's: the moss dais in its glade. (plan.js CODEX_ZONES lists every place the
// Codex may show a kind in, ANCHORS below where each kind stands.)
export const STAGES = {
  concord: { x: -42, z: 49, az: 2.62, r: 6.5, get y() { return this._y ?? heightAt(this.x, this.z); }, set y(v) { this._y = v; }, where: 'On the parade ground below the camp' },
  court: { x: 41, z: -12, az: -1.4, r: 7, get y() { return this._y ?? heightAt(this.x, this.z); }, set y(v) { this._y = v; }, where: 'On the moss dais in its glade' },
};

// The Codex's anchors, one row per kind (ids as in data.json), from the plan's lots (plan.js CODEX_LOTS: each kind in
// its own fitting place, its clear circle kept by the plan) and the Codex's views of them (CODEX_VIEWS below):
// x, z where it stands (tiles); yaw which way a building faces (0 south; a unit turns three-quarters to the camera's
// first bearing instead); clear the radius kept clear of houses, walls, lamps, posts and ground above the eye at every
// bearing (a Court building's trees are not grown within it); fly a flyer's height over the ground there; piece the
// set piece standing there in the world (muster.js hides it while the kind is shown); where the caption the Codex
// shows. `node menu_next/a/tools/check.mjs --codex` measures every spot.
// CODEX_VIEWS, one row per kind: az, el the camera's first bearing (the way from the kind to the eye, radians) and
// the eye's height (radians over the level), chosen with dev/codexstage.js for the clearest line and a backdrop that
// sets the kind off; arc (optional) [from, to], radians either side of az, how far the player may turn the view round
// it before static scenery (walls, hills, rock) hides it; no arc, the whole circle. dev/codexstage.js --arcs measures
// the arcs (seen at least 0.9 of it and centred, at the lowest and the highest eye): run it again after moving a place.
// (measured at 2560 x 1440 by day, 24 bearings, once the far hills' flat rings were sunk under the ground (land.js) and
// a tree the lens stands in faded (forest.js): every unit and every Court building but two turns the whole circle; the
// Concord's buildings stand among the town's houses, walls and yards, which never fade, and the Thornspear, the Briar
// Archer and the Quillspire have something that never fades close by on one side)
export const CODEX_VIEWS = {
  engineer: { az: -1.43, el: 0.4 },
  rifleman: { az: -1.43, el: 0.2 },
  flamer: { az: -1.43, el: 0.2 },
  rocketeer: { az: -1.43, el: 0.2 },
  surgeon: { az: -1.43, el: 0.2 },
  sniper: { az: -1.43, el: 0.2 },
  spider: { az: -2.33, el: 0.2 },
  walker: { az: -1.43, el: 0.2 },
  ironclad: { az: -1.43, el: 0.4 },
  mortar: { az: -1.43, el: 0.4 },
  gyro: { az: -1.88, el: 0.16 },
  dropship: { az: -1.43, el: 0.36 },
  dreadnought: { az: -1.88, el: 0.16 },
  balloon: { az: -1.57, el: 0.3 },
  mite: { az: -1.43, el: 0.4 },
  landship: { az: -1.88, el: 0.26 },
  hall: { az: 0.5, el: 0.3 },
  tenement: { az: 1.621, el: 0.3, arc: [-1.309, 3.665] },
  pump: { az: 1.35, el: 0.3, arc: [-3.927, 1.047] },
  barracks: { az: 6.792, el: 0.3, arc: [-1.047, 3.142] },
  academy: { az: -1.521, el: 0.3 },
  foundry: { az: 1.4, el: 0.3, arc: [-1.833, 3.142] },
  heavyfoundry: { az: 0.05, el: 0.3, arc: [-1.309, 2.356] },
  works: { az: 0.5, el: 0.3 },
  tower: { az: 1.171, el: 0.3, arc: [-2.88, 2.094] },
  lodge: { az: 0.95, el: 0.3, arc: [-1.571, 2.88] },
  aerodrome: { az: 0.5, el: 0.3, arc: [-0.785, 4.712] },
  watchtower: { az: 1.4, el: 0.3, arc: [-4.189, 1.571] },
  mine: { az: 0.5, el: 0.3 },
  cannontower: { az: 1.171, el: 0.3, arc: [-4.451, 1.047] },
  dock: { az: 0.05, el: 0.3 },
  slipway: { az: 1.621, el: 0.3, arc: [-2.618, 2.094] },
  sprig: { az: 2.02, el: 0.2 },
  archer: { az: 2.47, el: 0.2, arc: [-3.927, 1.833] },
  sentinel: { az: 1.57, el: 0.46, arc: [-0.785, 4.189] },
  oracle: { az: 1.57, el: 0.2 },
  veilblade: { az: 2.47, el: 0.2 },
  stormcaller: { az: 2.47, el: 0.2 },
  glimmerwing: { az: 4.72, el: 0.16 },
  wolf: { az: 2.02, el: 0.2 },
  boar: { az: 1.57, el: 0.4 },
  spitter: { az: 1.57, el: 0.2 },
  swarm: { az: 1.57, el: 0.16 },
  roc: { az: 1.57, el: 0.16 },
  behemoth: { az: -3.2, el: 0.26 },
  thornweaver: { az: 1.57, el: 0.2 },
  duskowl: { az: 1.57, el: 0.16 },
  dragon: { az: 1.12, el: 0.16 },
  heartgrove: { az: -1.521, el: 0.3 },
  lanternshroom: { az: -1.5, el: 0.3 },
  glade: { az: -1.5, el: 0.3 },
  moonwell: { az: -0.35, el: 0.3 },
  sanctum: { az: -1.95, el: 0.3 },
  hollow: { az: -1.5, el: 0.3 },
  den: { az: -1.95, el: 0.3 },
  eyrie: { az: -1.05, el: 0.3 },
  mooneyrie: { az: -1.5, el: 0.3 },
  thornspitter: { az: -1.05, el: 0.3 },
  watcher: { az: 1.65, el: 0.3, arc: [-2.094, 3.665] },
  shrine: { az: -1.95, el: 0.3 },
  nightbower: { az: -3.75, el: 0.3 },
  roost: { az: -1.95, el: 0.3 },
};
export const ANCHORS = Object.fromEntries(CODEX_LOTS.map((q) => { const v = CODEX_VIEWS[q.kind] || {};
  return [q.kind, { x: q.x, z: q.z, yaw: q.yaw, az: v.az ?? null, el: v.el ?? null, arc: v.arc, clear: q.clear, fly: q.fly, piece: q.piece, where: q.where, lens: q.lens, fill: q.fill }]; }));
// is (x, z) on a stage or in the corridor its camera looks along (r: a margin)
export function inStage(x, z, r = 0) {
  for (const s of Object.values(STAGES)) if (Math.hypot(x - s.x, z - s.z) < s.r + r) return true;
  return false;
}
// the clearings those places stand in: [x, z, radius]
export const COURT_GLADES = [[31, -26, 7.5], [48, 13, 4.6], [43, 35, 8.2], [41, -12, 6.5], [30, 0, 6.5]];   // (the ring's reaches back to where its camera stands)
// The open way through the wood that the Court's old home view looked along (SITE.courtEye, courtLook) is closed: that
// view is gone, and from the home view and the Court's places the gap read as a bald patch in the wood, so the trees
// grow in it now. (?corridor=1 opens it again, to compare.)
export const COURT_VIEW_OPEN = typeof location !== 'undefined' && new URLSearchParams(location.search).get('corridor') === '1';
// where the Court's page cameras stand and what they look at (cams.js places them; [x, z, tx, tz]): nothing tall grows
// at a lens or in the near part of its view
export const COURT_EYES = (() => { const at = (c, d, side) => [c.x + Math.sin(c.yaw) * d + Math.cos(c.yaw) * side, c.z + Math.cos(c.yaw) * d - Math.sin(c.yaw) * side, c.x, c.z];
  return [at(SITE.warglade, 7.6, 0.9), at(SITE.loom, 4.6, 0.9), [SITE.ring.x + 1.2, SITE.ring.z + 7.5, SITE.ring.x, SITE.ring.z], [SITE.moonwell.x - 3.9, SITE.moonwell.z + 3.5, SITE.moonwell.x, SITE.moonwell.z],
    // (the home view stands higher and sees the ground from further off: its near ten yards kept low)
    [SITE.courtEye.x, SITE.courtEye.z, SITE.courtLook.x, SITE.courtLook.z, 10]].slice(0, COURT_VIEW_OPEN ? 99 : -1); })();
// is (x, z) at a Court page's lens or in the near part of its view (within d of the eye and 50 degrees of its line)
export function nearCourtLens(x, z, d = 5.5) {
  return COURT_EYES.some(([ex, ez, tx, tz, reach]) => { const dx = x - ex, dz = z - ez, r = Math.hypot(dx, dz); if (r < 1.8) return true; if (r > (reach || d)) return false;
    const lx = tx - ex, lz = tz - ez, c = (dx * lx + dz * lz) / (r * Math.hypot(lx, lz)); return c > 0.64; });
}
// where the lanternshrooms stand round each glade's rim (and the Moonwell's), four to a glade: glades.js grows them,
// main.js lays their light on the floor ([x, z] each); none at a page's lens
export const GLADE_SHROOMS = (() => { const out = []; let a = 0.7;
  for (const [gx, gz, gr] of COURT_GLADES.concat([[SITE.moonwell.x, SITE.moonwell.z, 5.2]])) for (let i = 0; i < 4; i++) {
    a += 1.57 + Math.sin(i * 7.3 + gx) * 0.5; const r = gr * (0.74 + 0.12 * Math.sin(i * 3.1 + gz)); const x = gx + Math.cos(a) * r, z = gz + Math.sin(a) * r; if (!nearCourtLens(x, z, 6.5)) out.push([x, z]); }
  return out; })();
// the way of stepping stones and roots from the Moonwell's glade to the Grove's door
export const COURT_WAY = [[33, 16.5], [32, 10], [30, 3], [37, -1], [44, -2], [50, -3.4]];
// the way the Court's home view looks out of the wood: a cone from its eye toward what it looks at, kept clear of
// trees (narrow at the eye, so the nearest trunks frame the view, opening out over the glades)
export function courtViewAt(x, z) {
  if (!COURT_VIEW_OPEN) return { u: -99, v: 99, half: 0 };
  const e = SITE.courtEye, t = SITE.courtLook, dx = t.x - e.x, dz = t.z - e.z, L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L;
  const u = (x - e.x) * ux + (z - e.z) * uz, v = Math.abs(-(x - e.x) * uz + (z - e.z) * ux);
  return { u, v, half: 1.6 + Math.max(0, u) * 0.5 };
}
export function inCourtView(x, z, r = 0) { const c = courtViewAt(x, z); return c.u > -1 && c.u < 36 && c.v < c.half + r; }

// The Nightrail line: up the west bank from the south, under the cliff, into the tunnel. Its height is graded from the
// ground (see land.js).
export const RAIL = ROAD_DEFS.find((r) => r.id === 'rail').pts.slice();   // (south to north, as before)
// The town's road: from the plateau down a cut in the cliff face to the valley, along to the bridge and across, then a
// path into the forest past the moonwell. [x, z, y] with y given where the road is graded by hand (NaN: follow the ground).
export const ROAD = [[-40, 0, NaN], [-10.5, 0, NaN], [BRIDGE.x0, 0, NaN], [BRIDGE.x1, 0, NaN], [24, 0, NaN], [30, 0, NaN]];
export const STREET = [[-10.5, 0], [-92, 0]];          // the High Street
export const INCLINE = { top: [-400, -400, 0], foot: [-401, -400, 0] };   // (gone with the cliff)
// a footpath from the forest edge to the Grove's door, worn by Sprigs
export const PATH_V = [[30, 0], [31, -10], [31, -20]];

// small helpers for polylines of [x, z]
export function polyDist(pts, x, z) {
  let best = 1e9, bt = 0, bi = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; bt = t; bi = i; }
  }
  return { d: best, i: bi, t: bt };
}
export function polyLen(pts) { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; }
// a smooth curve through the points (Catmull-Rom), resampled every `step` tiles: [{ x, z, dx, dz, s }]
export function smoothPath(pts, step = 0.5) {
  const P = (i) => pts[Math.max(0, Math.min(pts.length - 1, i))], out = [];
  const raw = [];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 16; k++) {
    const t = k / 16, p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2), t2 = t * t, t3 = t2 * t;
    const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
    raw.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
  }
  raw.push(pts[pts.length - 1]);
  let s = 0, next = 0;
  for (let i = 0; i < raw.length; i++) {
    if (i) s += Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]);
    if (s >= next || i === raw.length - 1) { out.push({ x: raw[i][0], z: raw[i][1], s }); next = s + step; }
  }
  for (let i = 0; i < out.length; i++) { const a = out[Math.max(0, i - 1)], b = out[Math.min(out.length - 1, i + 1)], L = Math.hypot(b.x - a.x, b.z - a.z) || 1; out[i].dx = (b.x - a.x) / L; out[i].dz = (b.z - a.z) / L; }
  return out;
}
// a point at distance s along a smoothPath, with its heading
export function along(path, s) {
  s = Math.max(0, Math.min(path[path.length - 1].s, s));
  let lo = 0, hi = path.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (path[m].s <= s) lo = m; else hi = m; }
  const a = path[lo], b = path[hi], k = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0;
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, dx: a.dx + (b.dx - a.dx) * k, dz: a.dz + (b.dz - a.dz) * k, y: a.y !== undefined ? a.y + (b.y - a.y) * k : undefined };
}

// a painted canvas at half its size below the High tier (a map table or a blueprint: 3.3 MB of graphics memory at
// full size, seen close only on one page)
export function halfBelowHigh(c) {
  const q = typeof location !== 'undefined' && new URLSearchParams(location.search).get('q');
  if (q !== 'low' && q !== 'medium') return c;
  const h = document.createElement('canvas'); h.width = c.width >> 1; h.height = c.height >> 1; h.getContext('2d').drawImage(c, 0, 0, h.width, h.height); return h;
}

// the Co-op page's line of sight from the Court's trees past the Quillspire and across the river to the line: clear round the eye
// (a crown about the lens is all leaves) and along the way, the trees either side of it left to frame it
export function inCoopView(x, z, r = 0) {
  const e = SITE.coopEye, t = SITE.coopLook, dx = t.x - e.x, dz = t.z - e.z, L = Math.hypot(dx, dz), u = ((x - e.x) * dx + (z - e.z) * dz) / L;
  if (Math.hypot(x - e.x, z - e.z) < 2.6 + r) return true;
  return u > 0 && u < L && Math.abs(-(x - e.x) * dz + (z - e.z) * dx) / L < 1.4 + u * 0.2 + r;
}
// every place a Court page's camera looks into, for what stands in the wood (forest.js, watchers.js' giants)
export function inCourtPlace(x, z, r = 0) { return inStage(x, z, r) || inCourtView(x, z, r) || inCoopView(x, z, r) || COURT_GLADES.some(([gx, gz, gr]) => Math.hypot(x - gx, z - gz) < gr + 2 + r); }

