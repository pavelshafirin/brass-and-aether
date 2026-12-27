// The site plan of the border valley: where everything is, in tiles (x east, z south, y up), shared by the ground,
// the props, the life in the scene and the camera stops. One place to move a building or a road.
//
// The valley runs north-south. The Brass Concord holds the western ridge: a plateau six tiles up, its works town on
// top, its face a cliff of sandstone with a coal seam showing at the foot. The Verdant Court's old forest rises gently
// on the east bank. The river between them is the border; the Nightrail Syndicate's line runs up the west bank under
// the cliff and into a tunnel through the hill that closes the valley to the north. The sun sets behind the ridge, so
// the Concord stands against the afterglow and the forest faces the moonrise.
export const WATER_Y = -0.7;
export const PLATEAU = 6;

export const riverX = (z) => 4.5 + 4 * Math.sin(z * 0.032 + 0.4) + 1.3 * Math.sin(z * 0.087 + 2.1);
export const riverW = (z) => 3.2 + 0.6 * Math.sin(z * 0.05 + 1);          // half width of the water
export const crestX = (z) => -25 + 3.2 * Math.sin(z * 0.045 + 0.3) + 1.5 * Math.sin(z * 0.13 + 1.2) + 0.7 * Math.sin(z * 0.37 + 0.5);   // the ridge's edge
export const treeLineX = (z) => 19 + 2.5 * Math.sin(z * 0.07 + 1.3) + 1.5 * Math.sin(z * 0.19);           // the forest's edge

// Buildings and places. yaw turns a model whose front faces +z (south): Math.PI / 2 faces it east, -Math.PI / 2 west.
export const SITE = {
  foundry: { x: -35, z: -10, yaw: Math.PI / 2 },
  winding: { x: -29.5, z: -27, yaw: Math.PI / 2 },       // the incline's winding house at the top of the cliff
  pithead: { x: -15.2, z: -27 },                         // the foot of the incline, at the coal seam
  mast: { x: -44, z: -44 },                              // the airship mooring mast
  signal: { x: -26.9, z: 9.4, yaw: 0.55 },               // the telegraph office at the head of the cliff road, facing it
  drill: { x: -43, z: 9 },                               // the drill yard
  bench: { x: -39.5, z: -3.2, yaw: Math.PI / 2 },        // the engineers' workshop lean-to, against the foundry's north wall
  grove: { x: 27, z: -14, yaw: -Math.PI / 2 },           // the Heart Grove, facing the valley (west)
  moonwell: { x: 25.5, z: 16 },
  wolves: { x: 19.5, z: 2.5 },                           // a rocky knoll at the tree line where the pack watches
  knoll: { x: -2.5, z: 42 },                             // the commander's vantage, mid-valley south of the bridge
  bridge: { z: 24 },
  tunnel: { x: -8.5, z: -101 },
  showC: { x: -27.5, z: -6 },                            // the Codex's place for a Concord unit with no home of its own here
  showV: { x: 20, z: -8.5 },                             // and for a Court one: the Bloom in front of the Grove
  // the Court's home: from in the wood south-east of the Moonwell, looking north-west over its glade and the Grove's
  // clearing to the river and the town on the far ridge
  courtEye: { x: 46, z: 22 }, courtLook: { x: 4, z: -6 },
  shrine: { x: 33.5, z: 3.5, yaw: -2.2 },                // the Heartwood Shrine, facing the way to the Grove
  behemoth: { x: 30.5, z: -3.5, yaw: -2.6 },             // a Mossback Behemoth lying up in the Grove's clearing
  // Lanternshrooms where the way of stepping stones bends: [x, z, yaw]
  shrooms: [[28.6, 10.2, -1.2], [23.6, 1.5, 1.4], [28.4, -7.5, -1.7]],
  // the Court's own places for its pages (glades.js): yaw turns each to face the camera that visits it
  warglade: { x: 38, z: -26, yaw: -0.7 },                // Skirmish: the war-glade
  loom: { x: 38, z: 31, yaw: -1.28 },                    // Settings: the Oracle's loom
  ring: { x: 32, z: 40 },                                // Tutorial: the training ring
  coopEye: { x: 10, z: -88 },                            // Co-op: the rail cutting seen from the trees across the river
};
// The dead land on the Concord's side (deadland.js, ground.js): slag and spoil tips at the cliff's foot and on the
// ridge beyond the works [x, z, radius, height], stagnant tailings ponds on the valley floor [x, z, radius], and felled
// timber stacked by the line to go [x, z, yaw]
export const HEAPS = [[-17.6, -38, 4.6, 3.4], [-19.5, -52, 5.4, 4.4], [-16.8, -63, 3.6, 2.4], [-19.2, -76, 5.8, 4.8], [-18.6, -8, 3.2, 2.0], [-64, -76, 8.5, 6.5], [-55, -86, 6, 4.2]];
export const PONDS = [[-14.2, -46.5, 2.8], [-15.6, 6, 2.3], [-13.8, 53, 3.2], [-14.6, -86, 3.0]];
export const TIMBER = [[-13.6, -16, 0.1], [-13.4, 37.5, -0.05], [-13.2, -70, 0.05]];
// The Codex's two stages (codexstage.js lays their floors, muster.js shows the kinds there): one place for each
// faction where its every unit and building is met, kept clear by construction (no tree, house, lamp or figure within
// r, nor in the corridor the camera looks along, up to 26 tiles out). az is the way from the subject to the camera,
// which stands that way and looks back: from the west-south-west, so the light of every hour (the low sun in the
// south-west by day, the afterglow in the west at dusk, the stage's own lamps at night) is on the side it sees, and
// behind the subject lies only the fall of the ground and the far wood. y is the floor's height (codexstage.js).
// The Concord's: a turntable on the open plateau north of the airfield; the Court's: a moss dais in a glade of its own
// a little into the wood north of the Grove, open to the river.
export const STAGES = {
  concord: { x: -40, z: -63, az: -1.22, r: 6.5, y: 6, where: 'On the proving ground north of the airfield' },
  court: { x: 15, z: -45, az: -1.22, r: 7, y: 0, where: 'On the moon dais in its glade' },
};
// is (x, z) on a stage or in the corridor its camera looks along (r: a margin)
export function inStage(x, z, r = 0) {
  for (const s of Object.values(STAGES)) {
    const dx = x - s.x, dz = z - s.z; if (Math.hypot(dx, dz) < s.r + r) return true;
    const ux = Math.sin(s.az), uz = Math.cos(s.az), u = dx * ux + dz * uz, v = Math.abs(dx * uz - dz * ux);
    if (u > 0 && u < 26 && v < 3.2 + u * 0.32 + r) return true;
  }
  return false;
}
// the clearings those places stand in: [x, z, radius]
export const COURT_GLADES = [[38, -26, 7.5], [38, 31, 4.6], [32.5, 42.5, 8.2]];   // (the ring's reaches back to where its camera stands)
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
export const COURT_WAY = [[26.5, 13], [27, 7], [25.8, 1.5], [26.2, -4], [24.8, -9], [23.4, -12.5]];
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
export const RAIL = [[-4, 120], [-6, 90], [-8.5, 66], [-10.5, 44], [-11.2, 24], [-11.0, 6], [-10.6, -12], [-10.6, -28], [-10.2, -46], [-9.4, -66], [-8.8, -84], [-8.5, -101], [-8.4, -130]];
// The town's road: from the plateau down a cut in the cliff face to the valley, along to the bridge and across, then a
// path into the forest past the moonwell. [x, z, y] with y given where the road is graded by hand (NaN: follow the ground).
export const ROAD = [[-46, -18, 6], [-40, -16, 6], [-31, 3, 6], [-28, 16.5, 6], [-23.5, 18.6, 4.2], [-18.5, 20.2, 1.6], [-14.5, 22.3, 0.65], [-8, 24, 0.55],
  [-3, 24, 1.45], [3, 24, 1.5], [10, 24, 1.45], [14, 23.5, NaN], [19, 21, NaN], [23, 18, NaN]];
export const STREET = [[-31, 3], [-38, 2.5], [-50, 1.5]];          // the town's high street, west from the road
export const INCLINE = { top: [-29, -27, PLATEAU], foot: [-15.2, -27, 0.55] };
// a footpath from the forest edge to the Grove's door, worn by Sprigs
export const PATH_V = [[14, 16], [18, 6], [19.5, -5], [22, -12]];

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

// the Co-op page's line of sight from the Court's trees across the river to the tunnel's mouth: clear round the eye
// (a crown about the lens is all leaves) and along the way, the trees either side of it left to frame it
export function inCoopView(x, z, r = 0) {
  const e = SITE.coopEye, t = SITE.tunnel, dx = t.x - e.x, dz = t.z - e.z, L = Math.hypot(dx, dz), u = ((x - e.x) * dx + (z - e.z) * dz) / L;
  if (Math.hypot(x - e.x, z - e.z) < 2.6 + r) return true;
  return u > 0 && u < L && Math.abs(-(x - e.x) * dz + (z - e.z) * dx) / L < 1.4 + u * 0.2 + r;
}
// every place a Court page's camera looks into, for what stands in the wood (forest.js, watchers.js' giants)
export function inCourtPlace(x, z, r = 0) { return inStage(x, z, r) || inCourtView(x, z, r) || inCoopView(x, z, r) || COURT_GLADES.some(([gx, gz, gr]) => Math.hypot(x - gx, z - gz) < gr + 2 + r); }
