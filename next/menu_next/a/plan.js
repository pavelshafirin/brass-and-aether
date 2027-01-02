// The menu screen's site plan, "the river line" (concept A, the owner's choice of 29 Dec): the river is the front. The
// Brass Concord's town climbs the west slope behind its earthworks on a grid of streets, its High Street running down
// through the square to the old stone bridge, which is broken; across the water the Verdant Court's wood deepens
// behind a thorn palisade, and the old road carries on through the stone ring to the Heart Grove. Units are tiles
// (x east, z south, y up), as in the game.
//
// This module is plain JavaScript with no three.js, so the scene (land.js, city.js, town.js, cams.js ...) and the
// Node check (tools/check.js) read the same plan: the land's height field, the street network with its carriageways
// and pavements, the lots and the rows of houses on them, the set pieces' footprints, the lamps and poles, the routes
// that move, the camera's stops, the Codex's anchors, and check(), which walks every route against every footprint
// and every lamp, pole, tree and stone against every carriageway.

// ---- small helpers
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, x) => { const k = clamp((x - a) / (b - a)); return k * k * (3 - 2 * k); };
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// value noise on an integer lattice, smoothly interpolated (0..1), and its octaves
function hash(i, j, s) { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(s, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
export function noise(x, y, s = 1) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  return lerp(lerp(hash(i, j, s), hash(i + 1, j, s), a), lerp(hash(i, j + 1, s), hash(i + 1, j + 1, s), a), b); }
export function fbm(x, y, s = 1, oct = 4) { let v = 0, a = 0.5, t = 0; for (let o = 0; o < oct; o++) { v += a * noise(x, y, s + o * 17); t += a; x *= 2.03; y *= 2.03; a *= 0.5; } return v / t; }

// ---- the river: a gentle meander from the north hills to the south, its width changing with it
export const WATER_Y = -0.7;
export const riverX = (z) => 2.6 + 3.3 * Math.sin(z * 0.024 + 0.5) + 1.1 * Math.sin(z * 0.061 + 1.7) + 1.6 * Math.sin(z * 0.047);
export const riverW = (z) => 4.6 + 1.4 * Math.sin(z * 0.043 + 2.2) + 0.6 * Math.sin(z * 0.113 + 0.4);   // half the water's width
// the bend: + where the river curves round a centre to the east (the cut bank then on the west, the gravel bar on the
// east), - the other way; 0..1 in size
export const riverBend = (z) => clamp(-(3.3 * 0.024 * 0.024 * Math.sin(z * 0.024 + 0.5) + 1.1 * 0.061 * 0.061 * Math.sin(z * 0.061 + 1.7) + 1.6 * 0.047 * 0.047 * Math.sin(z * 0.047)) / 0.006, -1, 1);

// The west slope rises from the river in natural steps: the floodplain, a low river terrace (the line, the station and
// Foundry Road), the middle terrace (the square and Church Street), the upper terrace (Hill Street), then the ridge
// with rock where it breaks, the airfield on its shoulder, and the hills beyond. Each step's edge wanders and is pushed
// out in spurs; two streams have cut gullies down the slope to the river.
const STEPS = [[-16.5, 1.15, 3.2], [-41, 1.5, 5], [-60, 1.6, 4.2], [-83, 4.2, 6.5]];   // [edge x, rise, width]
// the quarry cut into the north hill above the works (x, z, half-length along its face a, depth into the hill b, yaw,
// floor height); its tramway runs down to the works' yard
export const QUARRY = { x: -82, z: -97, a: 11, b: 6.5, yaw: -0.35, y: 9.0 };
const ridged = (x, y, s) => 1 - Math.abs(2 * noise(x, y, s) - 1);
const gullyN = (x) => -70 + 3 * Math.sin(x * 0.07 + 1), gullyS = (x) => 63 + 2.5 * Math.sin(x * 0.06 + 2);
// shell craters on the Concord's flats and the ground before its earthworks (x, z, r), from the war before the pause;
// none on the roads and tracks (the line track x -14.5, the patrol path, the bridge and pontoon ways)
export const CRATERS = (() => { const r = rng(1916), out = []; for (let i = 0; i < 400 && out.length < 34; i++) { const z = -56 + r() * 104, x = -19 + r() * 16, rad = 0.6 + r() * 1.1;
  if (Math.abs(x + 14.5) < 2.4 || Math.abs(x + 12.6) < 1.8 || Math.abs(x + 16.6) < 1.8 || Math.abs(z) < 5 || Math.abs(z - 28) < 3.5 || x > riverX(z) - riverW(z) - 1.4) continue;
  if (out.some(([a, b, q]) => Math.hypot(a - x, b - z) < q + rad + 0.6)) continue; out.push([x, z, rad]); } return out; })();
export function natural(x, z) {
  const rx = riverX(z), w = riverW(z), e = x - rx;
  let y;
  if (e < 0) {
    // the west bank: the floodplain a little over the water, then the steps
    const u = Math.max(0, -e - w);
    y = 0.35 + Math.min(u, 9) * 0.025 + Math.max(0, -16 - x) * 0.022;
    for (const [ex, rise, wd] of STEPS) {
      const edge = ex + 2.2 * Math.sin(z * 0.045 + ex) + 1.6 * (fbm(z * 0.05, ex, 3, 3) - 0.5) * 2 + 2.4 * Math.max(0, Math.sin(z * 0.11 + ex * 0.3)) ** 3;
      y += rise * smooth(edge + wd * 0.5, edge - wd * 0.5, x);
    }
    y += (fbm(x * 0.05, z * 0.05, 5, 4) - 0.5) * 0.7 * smooth(-12, -30, x);
    // the front: the Concord's earthworks along its bank, a parapet thrown up 2 to 4 tiles back from the water and the
    // trench dug behind it (the spoil is the parapet), broken where the bridge road and the pontoon track come through;
    // and the ground in front of it and on the flats behind churned by old shelling, craters lying full of water
    if (u > 1.5 && u < 7.5 && z > -64 && z < 52 && Math.abs(z - BRIDGE.z) > 4 && Math.abs(z - 28) > 3) {
      const k = smooth(-64, -58, z) * smooth(52, 46, z) * smooth(0, 1.5, Math.abs(z - BRIDGE.z) - 4) * smooth(0, 1.2, Math.abs(z - 28) - 3);
      y += k * (0.65 * smooth(1.6, 2.6, u) * smooth(4.4, 3.6, u) - 0.55 * smooth(4.2, 4.8, u) * smooth(6.6, 5.9, u)); }
    for (const [cx, cz, r] of CRATERS) { const d = Math.hypot(x - cx, z - cz); if (d < r * 1.4) y += d < r ? -0.38 * (1 - (d / r) ** 2) : 0.12 * Math.sin(Math.PI * (d - r) / (0.4 * r)); }
    // the ridge's top and the hills beyond, rising into the far backdrop
    y += smooth(-100, -125, x) * (6 + 14 * fbm(x * 0.025, z * 0.025, 9, 4));
    // (the ridge's face is not one smooth slope: spurs run down it between hollows cut by its runnels, the grain along
    // the fall, so east-west; and the crest is broken by tors, so the skyline is ragged)
    const kR = smooth(-86, -104, x);
    if (kR > 0) { const wz = z + 14 * (fbm(x * 0.02, z * 0.03, 31, 2) - 0.5);
      y += kR * (ridged(wz * 0.08, x * 0.015, 33) - 0.62) * (2.2 + 2.4 * smooth(-96, -126, x));
      y += smooth(-106, -126, x) * 2.6 * Math.pow(ridged(x * 0.045, z * 0.045, 35), 3); }
  } else {
    // the east bank: a meadow strip at the water, rising into the wood in old hummocky ground, hills far off
    const u = Math.max(0, e - w);
    y = 0.4 + Math.min(u, 8) * 0.04 + Math.max(0, u - 8) * 0.06 + (fbm(x * 0.07, z * 0.07, 7, 4) - 0.5) * 1.3 * smooth(10, 24, u) + smooth(55, 95, x) * (5 + 9 * fbm(x * 0.03, z * 0.03, 8, 3));
  }
  // the hills that close the valley to the north, and a rise to the south
  y += smooth(-78, -112, z) * (8 + 6 * fbm(x * 0.04, z * 0.04, 11, 3)) + smooth(78, 120, z) * 3 * fbm(x * 0.05, z * 0.05, 12, 2);
  // (a spur of the north hill stands over the line where it goes into the tunnel: the portal is in a hillside)
  { const kT = smooth(-92, -103, z) * smooth(22, 9, Math.abs(x + 25 + 0.25 * (z + 104))); if (kT > 0) y = Math.max(y, lerp(y, 13, kT)); }
  // (the north hills' face the same way, its spurs running down to the south, and tors on their tops)
  { const kN = smooth(-82, -98, z) * smooth(-6, -14, x - riverX(z));
    if (kN > 0) { const wx = x + 14 * (fbm(x * 0.03, z * 0.02, 41, 2) - 0.5);
      y += kN * (ridged(wx * 0.075, z * 0.015, 43) - 0.62) * (2.2 + 3 * smooth(-96, -130, z));
      y += smooth(-104, -130, z) * 2.2 * Math.pow(ridged(x * 0.045, z * 0.045, 45), 3); } }
  // where the gritstone lies near the surface the hillside steps down in benches, each with a short rock edge and
  // scree under it (the ground's painting turns anything that steep to rock): patchy, so some spurs are smooth turf
  { const kB = Math.max(smooth(-88, -100, x), smooth(-84, -96, z) * smooth(-8, -16, x - riverX(z))) * smooth(0.5, 0.7, fbm(x * 0.035, z * 0.035, 47, 3));
    if (kB > 0 && x < riverX(z) - riverW(z)) { const h = 1.5 + 0.5 * noise(x * 0.02, z * 0.02, 49), f = (y + 0.6 * fbm(x * 0.1, z * 0.1, 51, 2)) / h, i = Math.floor(f);
      y = lerp(y, (i + smooth(0.68, 1, f - i)) * h - 0.6 * fbm(x * 0.1, z * 0.1, 51, 2), kB * 0.75); } }
  // the quarry: the town's building stone, a gritstone face cut back into the north hill above the works, a working
  // bench part way up, the floor level with its mouth where the tramway comes in
  { const c = Math.cos(QUARRY.yaw), s = Math.sin(QUARRY.yaw), dx = x - QUARRY.x, dz = z - QUARRY.z, u = (dx * c - dz * s) / QUARRY.a, v = (dx * s + dz * c) / QUARRY.b;
    const q = Math.hypot(u, v) * (1 + 0.08 * (noise(Math.atan2(v, u) * 3, 0, 53) - 0.5)) + Math.max(0, v) * 0.35;
    if (q < 1.25) { const wall = smooth(0.82, 1.0, q), bench = smooth(0.9, 0.92, q) * 0.45 + smooth(1.0, 1.02, q) * 0.55;
      y = Math.min(y, QUARRY.y + wall * 2 + bench * 9 + Math.max(0, q - 1.02) * 30); } }
  // the gullies: two streams' cuts down the west slope (deeper where the slope is steeper), shallow on the floodplain
  if (x < rx - w) for (const g of [gullyN, gullyS]) { const d = Math.abs(z - g(x)); if (d < 7) y -= (0.5 + 1.6 * smooth(-15, -60, x) + 1.8 * smooth(-84, -120, x)) * smooth(7, 1.2, d) + 0.25 * smooth(0.9, 0.3, d); }
  // the river's bed: a deeper channel toward the outer bank, shallows and a gravel bar on the inner; the outer bank
  // steep (a cut bank), the inner one shelving
  const b = riverBend(z), c = rx - b * w * 0.35, dc = (x - c) / w, side = Math.sign(x - rx) || 1;
  const outer = side === -Math.sign(b || 1);            // the bank on the outside of the bend
  const bankW = outer ? 1.2 + 0.8 * (1 - Math.abs(b)) : 3.6 + 2 * Math.abs(b);
  // (each bank's edge wanders on its own, by most of a tile: a natural margin, not a canal's)
  // (each bank's edge wanders on its own at every scale, by most of a tile; on the inside of a bend a gravel bar pushes
  // out into the stream, widest at the bend's middle)
  let de = Math.abs(e) - w - 0.75 * (fbm(z * 0.16, side * 7.3, 21, 3) - 0.5) * 2 - 0.5 * (fbm(z * 0.7 + x * 0.3, side * 3.1, 23, 2) - 0.5) * 2;
  if (!outer) de += 1.5 * Math.max(0, Math.abs(b) - 0.2) * (0.6 + 0.8 * fbm(z * 0.09, side, 25, 2));
  // a backwater behind the west bank's bar, south of the town, where an old channel was cut off: still water and mud
  { const bx = rx - w - 2.8, bz = 57, q = Math.hypot((x - bx) / 1.7, (z - bz) / 7.5); if (q < 1.6 && de > -0.5) y = Math.min(y, lerp(WATER_Y - 0.45, WATER_Y + 0.2, smooth(0.55, 1.6, q))); }
  if (de < bankW) {
    const bed = WATER_Y - 0.25 - 1.5 * clamp(1 - dc * dc) * (0.7 + 0.3 * Math.abs(b));
    const shore = WATER_Y + 0.1 + Math.max(0, de) * 0.35;
    const k = de < 0 ? 0 : smooth(0, bankW, de);
    y = de < 0 ? Math.min(bed + (de > -1.5 ? (1 + de / 1.5) * 0.45 : 0), y) : Math.min(y, lerp(Math.min(shore, y), y, k));
  }
  return y;
}

// ---- the height field: a grid every half tile, natural ground with the streets, yards and the line graded into it
export const GRID = { X0: -150, X1: 120, Z0: -160, Z1: 135, ST: 0.5 };
const NX = Math.round((GRID.X1 - GRID.X0) / GRID.ST) + 1, NZ = Math.round((GRID.Z1 - GRID.Z0) / GRID.ST) + 1;
export const HG = new Float32Array(NX * NZ); GRID.NX = NX; GRID.NZ = NZ;
export function heightAt(x, z) {
  const fx = clamp((x - GRID.X0) / GRID.ST, 0, NX - 1.001), fz = clamp((z - GRID.Z0) / GRID.ST, 0, NZ - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * NX + i;
  return lerp(lerp(HG[o], HG[o + 1], u), lerp(HG[o + NX], HG[o + NX + 1], u), v);
}
// the town's levels: the slope averaged over a few tiles, so a street that climbs a step climbs it as a ramp and two
// streets meet at the same height at their junction
function townLevel(x, z, r = 6) { let s = 0, n = 0; for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { s += natural(x + i * r / 3, z + j * r / 3); n++; } return s / n; }
// grade a dense line of samples [{x, z, y}] into the grid: fully within w0, fading out by w1; the nearest sample wins
function grade(pts, w0, w1, o = {}) {
  const { X0, Z0, ST } = GRID, D = new Float32Array(NX * NZ).fill(1e9), T = new Float32Array(NX * NZ), R = Math.ceil(w1 / ST) + 1;
  for (const p of pts) { const ci = Math.round((p.x - X0) / ST), cj = Math.round((p.z - Z0) / ST);
    for (let j = Math.max(0, cj - R); j <= Math.min(NZ - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(NX - 1, ci + R); i++) {
      const d = Math.hypot(X0 + i * ST - p.x, Z0 + j * ST - p.z), k = j * NX + i; if (d < D[k]) { D[k] = d; T[k] = p.y; } } }
  for (let k = 0; k < HG.length; k++) if (D[k] < w1) { const t = smooth(w0, w1, D[k]); HG[k] = o.cutOnly ? Math.min(HG[k], lerp(T[k], HG[k], t)) : lerp(T[k], HG[k], t); }
}
// level a rectangle (a yard, the square) to y, fading out over `fade` tiles
function padRect(r, y, fade = 3) {
  const { X0, Z0, ST } = GRID, c = Math.cos(r.yaw || 0), s = Math.sin(r.yaw || 0);
  for (let j = 0; j < NZ; j++) { const z = Z0 + j * ST; if (Math.abs(z - r.z) > r.w + r.d + fade) continue;
    for (let i = 0; i < NX; i++) { const x = X0 + i * ST; if (Math.abs(x - r.x) > r.w + r.d + fade) continue;
      const dx = x - r.x, dz = z - r.z, u = Math.abs(dx * c - dz * s) - r.w / 2, v = Math.abs(dx * s + dz * c) - r.d / 2, d = Math.hypot(Math.max(0, u), Math.max(0, v));
      if (d < fade) { const k = j * NX + i; HG[k] = lerp(y, HG[k], smooth(0, fade, d)); } } }
}

// ---- polylines
export function segDist(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1e-9; const t = clamp(((px - ax) * dx + (pz - az) * dz) / L); return [Math.hypot(px - ax - t * dx, pz - az - t * dz), t]; }
export function densify(pts, step = 1) {
  const p = [];
  for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = pts[i], [bx, bz] = pts[i + 1], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / step)); for (let k = 0; k < n; k++) p.push([lerp(ax, bx, k / n), lerp(az, bz, k / n)]); }
  p.push(pts[pts.length - 1].slice(0, 2));
  let s = 0; const S = [0]; for (let i = 1; i < p.length; i++) { s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); S.push(s); }
  return { p, s: S, len: s };
}
// the point at arc length s, its direction (tx, tz) and the normal to its left (nx, nz)
export function at(d, s) {
  s = clamp(s, 0, d.len); let i = 1; while (i < d.s.length - 1 && d.s[i] < s) i++;
  const a = d.p[i - 1], b = d.p[i], L = d.s[i] - d.s[i - 1] || 1e-9, k = (s - d.s[i - 1]) / L, tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L;
  return { x: lerp(a[0], b[0], k), z: lerp(a[1], b[1], k), tx, tz, nx: tz, nz: -tx };
}
export function offsetLine(pts, off, step = 1) { const d = densify(pts, step), out = []; for (let s = 0; s <= d.len + 1e-6; s += step) { const q = at(d, s); out.push([q.x + q.nx * off, q.z + q.nz * off]); } return out; }
function corners(b, m = 0) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), hw = b.w / 2 + m, hd = b.d / 2 + m; return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => [b.x + u * c + v * s, b.z - u * s + v * c]); }
export function inRect(b, x, z, m = 0) { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), dx = x - b.x, dz = z - b.z, u = dx * c - dz * s, v = dx * s + dz * c; return Math.abs(u) <= b.w / 2 + m && Math.abs(v) <= b.d / 2 + m; }
// points over a footprint: its corners, its edges every half tile and its middle line
function lotSamples(b) { const out = [], c = Math.cos(b.yaw), s = Math.sin(b.yaw), nu = Math.ceil(b.w / 0.5), nv = Math.ceil(b.d / 0.5);
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const u = (i / nu - 0.5) * b.w, v = (j / nv - 0.5) * b.d; out.push([b.x + u * c + v * s, b.z - u * s + v * c]); } return out; }
function rectsOverlap(a, b, m = 0) {
  const A = corners(a, m), B = corners(b, 0);
  for (const R of [a, b]) { const c = Math.cos(R.yaw), s = Math.sin(R.yaw);
    for (const [ax, az] of [[c, -s], [s, c]]) { const pa = A.map(([x, z]) => x * ax + z * az), pb = B.map(([x, z]) => x * ax + z * az); if (Math.max(...pa) < Math.min(...pb) || Math.max(...pb) < Math.min(...pa)) return false; } }
  return true;
}

// ---- the street network. kind: main | street | lane | road | track | path | rail; w the carriageway's width, pave each
// pavement's. Drawn as painted ground (ground.js) with kerbs (furnish.js); the rail's ballast and track are rail.js's.
// (Widths at the scene's scale: a figure is about 0.55 tiles tall, a door 0.75, a terrace house 1.3 wide.)
const MAIN = { kind: 'main', w: 3.0, pave: 1.0 }, STREET = { kind: 'street', w: 2.4, pave: 0.85 }, TERR = { kind: 'street', w: 2.0, pave: 0.6 };
export const ROAD_DEFS = [
  { id: 'high', name: 'High Street', ...MAIN, pts: [[-10.5, 0], [-92, 0]] },
  { id: 'foundry', name: 'Foundry Road', ...STREET, pts: [[-32, 38], [-32, -62]] },
  { id: 'church', name: 'Church Street', ...STREET, pts: [[-50, 38], [-50, 7.5]] },
  { id: 'church2', name: 'Church Street', ...STREET, pts: [[-50, -18.5], [-50, -40.5]] },
  { id: 'hill', name: 'Hill Street', ...STREET, pts: [[-68, 38], [-68, -48]] },
  { id: 'north', name: 'North Street', ...STREET, pts: [[-32, -20], [-68, -20]] },
  { id: 'south', name: 'South Street', ...STREET, pts: [[-32, 18], [-68, 18]] },
  { id: 'mill', name: 'Mill Lane', ...STREET, pts: [[-32, -42], [-68, -42]] },
  // the terrace streets: narrower, between the main streets, so each block is two rows back to back with their yards
  // between (a street of workers' houses every ten tiles, as in any works town), and the upper street along the top
  // terrace under the ridge
  { id: 'union', name: 'Union Street', ...TERR, pts: [[-32, 9], [-50, 9]] },
  { id: 'albert', name: 'Albert Row', ...TERR, pts: [[-50, 9], [-68, 9]] },
  { id: 'coke', name: 'Coke Street', ...TERR, pts: [[-32, -31], [-50, -31]] },
  { id: 'forge', name: 'Forge Row', ...TERR, pts: [[-50, -31], [-68, -31]] },
  { id: 'east10', name: 'Market Lane', ...TERR, pts: [[-32, -10], [-43, -10]] },
  { id: 'upper', name: 'Upper Street', ...STREET, pts: [[-79, 30], [-79, -46]] },
  { id: 'north2', name: 'North Street', ...STREET, pts: [[-68, -20], [-79, -20]] },
  { id: 'south2', name: 'South Street', ...STREET, pts: [[-68, 18], [-79, 18]] },
  { id: 'air', name: 'the airfield road', kind: 'road', w: 2.4, pave: 0, pts: [[-92, 0], [-95, -3]] },
  { id: 'line', name: 'the line road', kind: 'track', w: 2.0, pave: 0, pts: [[-14.5, -24], [-14.5, 46]] },
  { id: 'pont', name: 'the pontoon road', kind: 'track', w: 2.2, pave: 0, pts: [[-14.5, 28], [-5, 28]] },
  { id: 'rail', name: 'the line', kind: 'rail', w: 2.2, pave: 0, pts: [[-24, 135], [-22, 95], [-22, -82], [-25, -112], [-30, -160]] },
  { id: 'siding', name: 'the yard siding', kind: 'rail', w: 2.0, pave: 0, pts: [[-22, -6], [-19.2, -13], [-18.6, -20], [-18.6, -50]] },
  // (a refuge siding on the town side, by the water tower, for a goods train to stand while a passenger one goes by)
  { id: 'spur', name: 'the refuge siding', kind: 'rail', w: 1.8, pave: 0, pts: [[-22, -23], [-23.3, -28], [-24.5, -32], [-24.6, -44]] },
  // the Court's ways: the old road from the bridge through the stone ring to the Heart Grove, paths to the glades
  { id: 'old', name: 'the old road', kind: 'path', w: 2.0, pave: 0, pts: [[17, 0], [24, 0], [30, 0], [44, -2], [53, -4]] },
  { id: 'p1', name: 'a path', kind: 'path', w: 1.3, pave: 0, pts: [[30, 0], [31, -10], [31, -20]] },
  { id: 'p2', name: 'a path', kind: 'path', w: 1.3, pave: 0, pts: [[30, 0], [32, 10], [33, 16.5]] },
  { id: 'p3', name: 'a path', kind: 'path', w: 1.3, pave: 0, pts: [[33, 25], [38, 29], [41, 31]] },
  { id: 'p4', name: 'a path', kind: 'path', w: 1.3, pave: 0, pts: [[44, -2], [47, 6], [48, 10]] },
];
// where the old stone bridge crosses (its deck is not ground: the bridge spans), and where its gap is
// the railway's climb to the tunnel: from z0 (the north end of the yards) to the portal at z1, 1 in n
export const RAIL_CLIMB = { z0: -48, z1: -104, n: 45 };
export const BRIDGE = { z: 0, x0: -8, x1: 16.5, deck: 1.75, w: 3.2, gap: [4.4, 9.4] };

// ---- the reserved places: open ground the rows keep off
export const RESERVES = [
  { id: 'square', name: 'the square', x: -50, z: 0, w: 19, d: 13, yaw: 0 },
  { id: 'drill', name: 'the drill yard', x: -59, z: 28.5, w: 13, d: 11, yaw: 0 },
  { id: 'parade', name: 'the parade ground', x: -42, z: 49, w: 18, d: 11, yaw: 0 },
  { id: 'camp', name: 'the camp', x: -41, z: 28, w: 13, d: 12, yaw: 0 },
  { id: 'works', name: 'the works', x: -50, z: -55, w: 38, d: 18, yaw: 0 },
  { id: 'gunpark', name: 'the gun park', x: -18, z: 15, w: 4.6, d: 16, yaw: 0 },
  { id: 'yard', name: 'the rail yard', x: -18.6, z: -33, w: 6, d: 30, yaw: 0 },
  { id: 'airfield', name: 'the airfield', x: -100, z: -22, w: 22, d: 26, yaw: 0 },
];
// the set pieces: what stands on its own lot (footprints for the check; `kind` a model city.js puts there, or a part
// another module draws; `y`: the floor, set when the plan is made). yaw turns a front that faces +z (south).
export const PIECES = [
  { id: 'hall', name: 'the Town Hall', kind: 'm:hall', x: -50, z: -11.5, w: 7, d: 5, yaw: 0 },
  { id: 'telegraph', name: 'the telegraph office', kind: 'telegraph', x: -38.5, z: 4.4, w: 5, d: 3, yaw: Math.PI },
  { id: 'exchange', name: 'the Exchange', kind: 'exchange', x: -62.5, z: -5.2, w: 4.8, d: 4.5, yaw: Math.PI / 2 },
  { id: 'chapel', name: 'the chapel', kind: 'chapel', x: -45.6, z: 13, w: 3, d: 4.6, yaw: -Math.PI / 2 },
  { id: 'pub', name: 'the Lamb and Flag', kind: 'pub', x: -35.5, z: -3.65, w: 2.8, d: 1.9, yaw: 0 },
  // the picket fires: one behind the Concord's trench at each end of the gun park, and the Court's behind its
  // palisade, facing each other across the water (cookfire: a fire with its light)
  { id: 'fireC1', name: 'a picket fire', kind: 'cookfire', x: -10.2, z: -12, w: 1, d: 1, yaw: 0 },
  { id: 'fireC2', name: 'a picket fire', kind: 'cookfire', x: -10.2, z: 20, w: 1, d: 1, yaw: 0 },
  { id: 'fireV1', name: 'a picket fire', kind: 'cookfire', x: 19.1, z: -18, w: 1, d: 1, yaw: 0 },
  { id: 'fireV2', name: 'a picket fire', kind: 'cookfire', x: 22.9, z: 24, w: 1, d: 1, yaw: 0 },
  { id: 'workshop', name: 'the workshop', kind: 'workshop', x: -36.6, z: -24.6, w: 4, d: 4, yaw: Math.PI / 2 },
  { id: 'station', name: 'the station', kind: 'station', x: -26.4, z: -9, w: 6.2, d: 1.8, yaw: Math.PI / 2 },
  { id: 'platform', name: 'the platform', kind: 'platform', x: -24.25, z: -9, w: 9, d: 1.3, yaw: Math.PI / 2, low: true },
  { id: 'goodsshed', name: 'the goods shed', kind: 'goodsshed', x: -15.8, z: -33, w: 7, d: 2.6, yaw: -Math.PI / 2 },
  { id: 'mill1', name: 'the rolling mill', kind: 'mill', x: -40, z: -51, w: 10.5, d: 4.5, yaw: 0 },
  { id: 'mill2', name: 'the foundry', kind: 'life:foundry', x: -59.5, z: -52, w: 6, d: 6, yaw: 0 },
  { id: 'gas1', name: 'a gasholder', kind: 'gasholder', x: -38, z: -72, w: 7.2, d: 7.2, yaw: 0 },
  { id: 'gas2', name: 'a gasholder', kind: 'gasholder', x: -66, z: -72, w: 7.2, d: 7.2, yaw: 0 },
  { id: 'stack1', name: 'a mill chimney', kind: 'millstack', x: -35.5, z: -60, w: 2, d: 2, yaw: 0 },
  { id: 'stack2', name: 'a mill chimney', kind: 'millstack', x: -47.5, z: -56, w: 2, d: 2, yaw: 0 },
  { id: 'barracks', name: 'the Barracks', kind: 'm:barracks', x: -58, z: 38, w: 6, d: 4, yaw: Math.PI },
  { id: 'mast', name: 'the mooring mast', kind: 'mast', x: -101, z: -27, w: 3, d: 3, yaw: 0 },
  { id: 'hangar', name: 'the airship shed', kind: 'hangar', x: -102, z: -12, w: 9, d: 13, yaw: 0 },
  { id: 'op', name: 'the observation post', kind: 'op', x: -18.8, z: -6, w: 2.4, d: 2.4, yaw: 0 },
  { id: 'coal1', name: 'a coal heap', kind: 'coalheap', x: -15.4, z: -43, w: 2.6, d: 2.6, yaw: 0.4 },
  { id: 'coal2', name: 'a coal heap', kind: 'coalheap', x: -15.4, z: -47.5, w: 2.6, d: 2.6, yaw: 1.9 },
  { id: 'pump1', name: 'an Aether Pump', kind: 'm:pump', x: -89, z: -52, w: 3, d: 3, yaw: 0.4 },
  { id: 'pump2', name: 'an Aether Pump', kind: 'm:pump', x: -90, z: -38, w: 3, d: 3, yaw: 1.2 },
  { id: 'crane1', name: 'a yard crane', kind: 'crane', x: -16.2, z: -39.4, w: 2.2, d: 2.2, yaw: 0 },
  // the gun park behind the earthworks: field guns and machines under tarpaulins, all pointed across the river
  { id: 'gun1', name: 'a field gun', kind: 'fieldgun', x: -18, z: 9, w: 1.6, d: 2.2, yaw: Math.PI / 2 },
  { id: 'gun2', name: 'a field gun', kind: 'fieldgun', x: -18, z: 12.2, w: 1.6, d: 2.2, yaw: Math.PI / 2 },
  { id: 'gun3', name: 'a field gun', kind: 'fieldgun', x: -18, z: 15.4, w: 1.6, d: 2.2, yaw: Math.PI / 2 },
  { id: 'tarp1', name: 'a Walker under tarpaulin', kind: 'tarpwalker', x: -18, z: 18.6, w: 1.8, d: 1.8, yaw: Math.PI / 2 },
  { id: 'tarp2', name: 'an Ironclad under tarpaulin', kind: 'tarpironclad', x: -18, z: 21.6, w: 2.2, d: 2.6, yaw: Math.PI / 2 },
];
// footprints of the models the town's rows are made of (half sizes along and across the row, unscaled; city.js draws
// them at BLD_SCALE)
export const BLD_SCALE = 1.15;
// the furniture of the open places (plan.js P.things, square.js): x, z, footprint w by d, yaw turns a front that faces +z
export const THINGS = [
  { kind: 'memorial', name: 'the memorial', x: -44.8, z: 4.7, w: 1.7, d: 1.7, yaw: 0, h: 3.6 },
  { kind: 'stall', name: 'a market stall', x: -47.7, z: 5.7, w: 1.15, d: 0.8, yaw: Math.PI, c: 0 },
  { kind: 'stall', name: 'a market stall', x: -42.4, z: 5.7, w: 1.15, d: 0.8, yaw: Math.PI, c: 1 },
  { kind: 'stall', name: 'a market stall', x: -41.1, z: 5.7, w: 1.15, d: 0.8, yaw: Math.PI, c: 2 },
  { kind: 'bench', name: 'a bench', x: -46.6, z: 3.6, w: 0.8, d: 0.3, yaw: Math.PI / 2 },
  { kind: 'bench', name: 'a bench', x: -43.0, z: 3.6, w: 0.8, d: 0.3, yaw: -Math.PI / 2 },
  { kind: 'trough', name: 'a horse trough', x: -41.4, z: 3.3, w: 1.0, d: 0.4, yaw: 0 },
  { kind: 'shelter', name: 'the cabmen’s shelter', x: -41.6, z: -4.6, w: 0.8, d: 1.3, yaw: -Math.PI / 2, h: 1.3 },
  { kind: 'flagstaff', name: 'the camp’s flagstaff', x: -41, z: 35, w: 0.6, d: 0.6, yaw: 0, h: 4 },
  { kind: 'marquee', name: 'the cookhouse', x: -46.2, z: 35.6, w: 3.0, d: 1.6, yaw: 0, h: 1.3 },
  { kind: 'wagonlines', name: 'the wagon lines', x: -37, z: 35.6, w: 4.2, d: 1.0, yaw: 0, h: 0.8 },
];
// the rows that have back kitchens: houses in the row and each house's width (houses.js)
const OUTSHUT = { terrace: [6, 1.1], terraceB: [6, 1.1], terrace4: [4, 1.1], terrace3: [5, 1.1], shopsB: [3, 1.2], rendered: [4, 1.2], cottages: [3, 1.05] };
export const ROWS = { terrace: [3.3, 0.625], terraceB: [3.3, 0.625], terrace4: [2.2, 0.625], tenement: [2.4, 0.8], shops: [2.4, 0.7], terrace3: [2.75, 0.7], villas: [2.25, 0.8], shopsB: [1.8, 0.7], rendered: [2.4, 0.7], cottages: [1.575, 0.55], grand: [2.4, 0.85], burnt: [2.2, 0.625] };

// ---- the camera's stops: what each page looks at, and from where (az: the way from the subject to the camera in
// degrees, 0 south, 90 east; d the distance, h the eye's height over the ground there). cams.js turns them into
// cameras; travel between them follows TRAVEL.
export const TRAVEL = { base: 0.5, per: 90, min: 0.6, max: 1.6, cut: 150, dissolve: 0.5 };
export const travelTime = (d) => clamp(TRAVEL.base + d / TRAVEL.per, TRAVEL.min, TRAVEL.max);
export const STOPS = {
  concord: {
    // (the home view is split along the front: from low over the water south of the broken bridge, looking up the river,
    // the Concord's bank and town on the left, the Court's wall and wood on the right, the two facing each other; the
    // target is on the water, so the river sits in the middle of the room the interface leaves (ui.focusX) and neither
    // side is cut by the rail. Low, 17 tiles up: from 30 up the valley read as a model on a table. Owner, 30 Dec: "maybe
    // zoom it out a bit to make more of the area visible": 16 tiles further back and 6 degrees wider than it was)
    home: { p: [3, 17, 64], t: [0, 3, -40], fov: 60, title: 'the river line' },
    // (over the gun park's row of guns, pointed across the water, to the trench, the broken bridge and the wood)
    skirmish: { at: [-14, 1.2, 8], az: -60, d: 17, h: 7, fov: 44, title: 'the gun park and the bridge' },
    // (Multiplayer and Settings stay on the home view, the framing drifting a little so the page's change is felt:
    // Multiplayer a few tiles toward the player's own bank and turned a few degrees to it, Settings a little way up the
    // river. Owner, 30 Dec: "lets not zoom into random buildings for things like multiplayer/settings"; they flew to
    // the telegraph office and into the workshop, the moonwell and the loom. light: the air leans a little to the side.
    // fxHome: framed for the home view's open room, not the page's: Multiplayer's panel only covers sky and far hills,
    // and centred between it and the rail the view slid a sixth of the screen and the town went behind the rail.
    // Settings' panel is tall: there the view looks a little more to the town, so the town, the river and the bridge
    // all stand between the rail and the panel)
    online: { p: [-1, 16.5, 58], t: [-4, 3, -40], fov: 57, light: -0.25, fxHome: true, title: 'the river line, toward the town' },
    coop: { at: [-19.5, 1.2, -30], az: 35, d: 19, h: 10, fov: 42, title: 'the rail yard' },
    tutorial: { at: [-59, 0.8, 28.5], az: 60, d: 17, h: 10, fov: 42, title: 'the drill yard' },
    codex: { at: [-42, 1.2, 49], az: 150, d: 12, h: 5.5, fov: 40, title: 'the parade ground' },
    settings: { p: [3, 15.5, 54], t: [-12, 3, -46], fov: 56, light: 0, title: 'the river line, a little way up' },
  },
  court: {
    skirmish: { at: [31, 1.2, -26], az: -120, d: 15, h: 7, fov: 44, title: 'the war-glade' },
    online: { p: [7, 16.5, 58], t: [4, 3, -40], fov: 57, light: 0.25, fxHome: true, title: 'the river line, toward the wood' },
    // (the stone ring stood behind the wide co-op panel, and the strip left beside it showed a mushroom house; then the
    // page looked from the ring's edge across the water at the line, far off and small, a strip of river and hill (owner,
    // 31 Dec: weak). Now the strip holds one tall thing, the Quillspire that watches the line, whole from its roots to
    // its quills, with the war-glade's people at its foot and, across the water behind it, the line the Syndicate's
    // trains run up to the tunnel)
    coop: { at: [20, 4.6, -27], az: 45, d: 15.5, h: 5.5, fov: 46, title: 'the line, from the Quillspire' },
    tutorial: { at: [43, 0.8, 35], az: -40, d: 15, h: 7, fov: 42, title: 'the training ring' },
    codex: { at: [41, 1.6, -12], az: -80, d: 12, h: 5, fov: 40, title: 'the dais glade' },
    settings: { p: [3, 15.5, 54], t: [-12, 3, -46], fov: 56, light: 0, title: 'the river line, a little way up' },
  },
};
// the Court's places in the wood (glades.js, watchers.js, court.js draw them)
export const COURT = {
  stoneRing: { x: 30, z: 0, r: 5.5 }, warglade: { x: 31, z: -26, r: 6.5 }, moonwell: { x: 33, z: 21, r: 4.5 }, ring: { x: 43, z: 35, r: 6 },
  dais: { x: 41, z: -12, r: 6 }, loom: { x: 48, z: 13, r: 4 }, grove: { x: 55, z: -12, r: 6 }, pen: { x: 50, z: -32, r: 9.5 }, roosts: { x: 62, z: 16, r: 6 },
};
// The Court's tall things, its answer to the town's chimneys and station: from the home view the east bank was a mass
// of crowns (owner, 30 Dec: "make the court side have some more visible buildings, particularly the tall ones they do
// have like their main building"). The Heart Grove stands where the home view, the war-glade and the dais glade all
// see it, drawn three times the game's size, a great tree among the trees; the Skyroot Eyrie and two Quillspires (the
// Court's watch trees) at two and a half times or more. Each is the game's own model. r: the ground each stands on (the plan keeps routes,
// and the Codex its circles, off it); the wood clears round them and keeps its crowns under the home view's line of
// sight to them (forest.js). (The Heart Grove's is COURT.grove, GROVE_SIZE.)
export const GROVE_SIZE = 3;
export const COURT_LANDMARKS = [
  { id: 'eyrie', kind: 'eyrie', x: 27, z: -52, yaw: -1.9, size: 2.6, r: 3.4 },
  { id: 'quill1', kind: 'watcher', x: 20, z: -27, yaw: -1.6, size: 2.8, r: 2.2 },
  { id: 'quill2', kind: 'watcher', x: 24, z: 15, yaw: -1.5, size: 2.8, r: 2.2 },
];
export const palisadeX = (z) => riverX(z) + riverW(z) + 6;

// The Codex's places: where each kind is shown standing in this world. One table, read by muster.js / codexstage.js
// (the Codex's own branch fills in which kind stands where): x, z the spot, yaw the way the kind faces (0 south), r the
// clear radius round it, and the camera's way to it (az, degrees from the subject, as STOPS).
// The Codex's lots: where each of its 62 kinds is shown, in its own fitting place in the world (the Town Hall on the
// square, the Barracks by the drill yard, foundries at the works, aircraft at the airfield, towers on the front, beasts
// at the pen, flyers at the roosts...), with the clear circle it needs designed round it: no row, lamp, post or
// standing thing inside `clear` (makePlan keeps rows, lamps and poles out), level ground under it and no ground above
// the camera's eye. piece: the set piece that stands there in the world (the Codex shows the kind in its place).
// clear: infantry 3.5, mid-sized units 5, big ones 7, a building 2 + twice its size (6 at least), the Dragon 19.
// [kind, x, z, yaw, clear, where, extra]
const BLD = new Set(['hall', 'tenement', 'pump', 'barracks', 'academy', 'foundry', 'heavyfoundry', 'works', 'tower', 'lodge', 'aerodrome', 'watchtower', 'mine', 'cannontower', 'dock', 'slipway',
  'heartgrove', 'lanternshroom', 'glade', 'moonwell', 'sanctum', 'hollow', 'den', 'eyrie', 'mooneyrie', 'thornspitter', 'watcher', 'shrine', 'nightbower', 'roost']);
const L = (k, x, z, yaw, clear, where, o = {}) => ({ kind: k, x, z, yaw, clear, where, bld: BLD.has(k), ...o });
export const CODEX_LOTS = [
  // ---- the Concord: buildings
  L('hall', -50, -11.5, 0, 10, 'On the square', { piece: 'hall' }),
  // (the Tenement on the Exchange's lot at the square's corner, the Exchange put away while it is shown: at -55, 1 it
  // stood in the High Street's carriageway (owner's note 191); the town has no empty plot nearer) (half a tile north of the
  // lot's middle: there its stone steps, reaching out past its south-west corner, met the paving south of the lot)
  L('tenement', -62.5, -5.7, Math.PI / 2, 6, 'On the corner of the square', { piece: 'exchange' }),
  L('academy', -33, 47, -Math.PI / 2, 8, 'At the head of the parade ground'),
  L('barracks', -58, 38, Math.PI, 8, 'By the drill yard', { piece: 'barracks' }),
  L('lodge', -58.5, 26, 0, 8, 'At the end of the drill yard'),   // (at -68.5, 23 it stood in Hill Street)
  L('foundry', -59.5, -52, 0, 10, 'In the works', { piece: 'mill2' }),
  L('heavyfoundry', -52, -70, 0, 10, 'Behind the works, under the north hill'),
  L('works', -40, -51, 0, 8, 'In the works', { piece: 'mill1' }),
  L('mine', -28, -65, 0, 6, 'At the edge of the works'),
  L('pump', -89, -52, 0.4, 8, 'On the ridge above the town', { piece: 'pump1' }),
  L('aerodrome', -102, -12, 0, 10, 'On the airfield', { piece: 'hangar' }),
  L('dock', -101, -27, 0, 8, 'At the airfield’s mast', { piece: 'mast' }),
  L('slipway', -12, -64, Math.PI / 2, 10, 'On the river flats north of the town'),
  L('watchtower', -18.8, -6, 0, 6, 'At the bridgehead', { piece: 'op' }),
  // (between the line road and the yard siding where they part, the observation post put away while it is shown: at -16,
  // -23 it stood half on the line road, the siding a step behind it)
  L('tower', -17.2, -9.5, Math.PI / 2, 6, 'At the bridgehead', { piece: 'op' }),
  L('cannontower', -11.5, 40, Math.PI / 2, 6, 'On the earthworks by the river'),
  // ---- the Concord: units
  L('rifleman', -47, 46.5, 2.07, 3.5, 'On the parade ground'),
  L('flamer', -42, 46.5, 2.07, 3.5, 'On the parade ground'),
  L('rocketeer', -47, 51.5, 2.07, 3.5, 'On the parade ground'),
  L('sniper', -42, 51.5, 2.07, 3.5, 'On the parade ground'),
  L('surgeon', -37, 51.5, 2.07, 3.5, 'On the parade ground'),
  L('engineer', -28, -58, 2.07, 3.5, 'At the works’ gate'),
  L('mite', -30, -66, 2.07, 3.5, 'At the edge of the works'),
  L('spider', -53.5, 26.5, 2.07, 3.5, 'In the drill yard'),
  L('walker', -59, 30, 2.07, 5, 'In the drill yard'),
  L('mortar', -15, 27, Math.PI / 2, 5, 'At the end of the gun park'),
  L('ironclad', -14.5, 40, Math.PI / 2, 7, 'On the river flats behind the earthworks'),
  L('landship', -12, 58, Math.PI / 2, 7, 'On the river flats south of the town'),
  L('gyro', -92, -12, 1.5, 3.5, 'Over the airfield', { fly: 5 }),
  // (the Aerostat high over the airfield, seen from further back and above with a wider lens, the town, the river and the
  // wood spread out under it (owner's note 188): lens and fill replace the Codex's own for a kind, muster.js)
  L('balloon', -109, -32, 1.5, 5, 'High over the airfield', { fly: 16, lens: { fov: 50, el: 0.3 }, fill: 0.3 }),
  L('dropship', -90, -28, 1.5, 7, 'Over the airfield', { fly: 6 }),
  L('dreadnought', -118, -22, 1.5, 7, 'Over the ridge by the airfield', { fly: 8 }),
  // ---- the Court: buildings
  L('heartgrove', 55, -12, -2, 10, 'The Heart Grove, deep in the wood', { piece: 'grove' }),
  L('moonwell', 33, 21, -2, 8, 'At the moonwell', { piece: 'moonwell' }),
  L('glade', 41, -12, -2, 8, 'On the moss dais in its glade'),
  L('sanctum', 50, 26, -2, 8, 'In a clearing behind the loom'),
  L('shrine', 50, 3, -2, 8, 'Between the loom and the Heart Grove'),   // (where the scene's own Shrine stands, layout.js SITE, which the Codex shows: at 45, 3 the lot lay on the path)
  L('nightbower', 36, -43, -2, 8, 'In the dark of the wood'),
  L('hollow', 45, -49, -2, 8, 'Beside the beasts’ pen'),
  L('den', 56, -52, -2, 8, 'Beside the beasts’ pen'),
  L('eyrie', 56, 30, -2, 8, 'By the roost trees'),
  L('mooneyrie', 57, 6, -2, 8, 'By the roost trees'),
  L('roost', 84, 16, -2, 8, 'The Dragon’s roost'),
  L('lanternshroom', 34, -12, -2, 6, 'At the wood’s edge'),
  L('thornspitter', 35.5, 11.5, -2, 6, 'Behind the thorn palisade'),
  L('watcher', 22, -40, -2, 6, 'Behind the thorn palisade'),
  // ---- the Court: units
  L('oracle', 30, 0, -1.95, 3.5, 'In the stone ring'),
  // (the Stormcaller too, in his near-black mantle: in the war-glade at 31, -27 he stood 0.10 apart from the leaf litter
  // and the trunks; on the bank, the river and the far shore's sky behind him, 0.2)
  L('stormcaller', 8.5, -24, -1.95, 3.5, 'On the river bank, the storm called over the water'),
  L('thornweaver', 44, 17, -1.95, 3.5, 'By the loom'),
  // (the Veilblade, nearly black, on the river bank below the thorn palisade, the pale water and the bank's grass behind her
  // from head to foot: in the war-glade at 26, -21 she read above the waist against the mist and her legs melted into the
  // dark leaf litter, 0.06-0.09 apart from it at every bearing tried)
  L('veilblade', 9.5, -18, -1.95, 3.5, 'On the river bank, watching the far shore'),
  L('archer', 21, -3, -1.95, 3.5, 'At the wood’s edge'),
  L('sentinel', 22, 6, -1.95, 3.5, 'At the wood’s edge'),
  L('sprig', 24, 30, -1.95, 3.5, 'At the wood’s edge'),
  L('wolf', 35, -32, -1.95, 3.5, 'In the war-glade'),
  L('boar', 27, -32, -1.95, 3.5, 'In the war-glade'),
  L('spitter', 36, -22, -1.95, 3.5, 'In the war-glade'),
  L('behemoth', 50, -32, -1.95, 7, 'In the beasts’ pen'),
  L('glimmerwing', 63, 8, -1.95, 5, 'Over the roost trees', { fly: 4.5 }),
  L('swarm', 64, 23, -1.95, 3.5, 'Over the roost trees', { fly: 3.5 }),
  L('roc', 54, 17, -1.95, 5, 'Over the roost trees', { fly: 5.5 }),
  L('duskowl', 43, 35, -1.95, 5, 'Over the training ring', { fly: 5 }),
  L('dragon', 84, 16, -1.95, 19, 'Over its roost', { fly: 7 }),
];
// (the circles the plan keeps clear: a row, lamp or pole may not stand within a lot's clear radius)
// (as they were when the town was laid out: a kind moved since keeps its old circle here. The rows are laid one after
// another from one random sequence, so moving a single circle laid every house of the town afresh, the home views and
// every other kind's surroundings with them; the old circles are open ground the town has always had)
const MOVED = { veilblade: [26, -21], stormcaller: [31, -27], tenement: [-55, 1], lodge: [-68.5, 23], tower: [-16, -23], cannontower: [-13, 40], walker: [-61, 30], spider: [-55, 26], shrine: [45, 3], lanternshroom: [33, -12], thornspitter: [32, 12] };
const KEEP_LOTS = CODEX_LOTS.map((q) => MOVED[q.kind] ? { ...q, x: MOVED[q.kind][0], z: MOVED[q.kind][1], piece: null } : q);
export const codexHit = (x, z, m = 0) => KEEP_LOTS.find((q) => Math.hypot(x - q.x, z - q.z) < q.clear + m);

export const CODEX_ZONES = {
  // the Concord's
  square: { x: -50, z: 1, yaw: Math.PI / 2, r: 6, az: 120, side: 'concord', zone: 'streets and yards', kinds: 'Town Hall, Tenement, Barracks, Academy, Lodge, Watchtower' },
  works: { x: -44, z: -61, yaw: 0, r: 5, az: 160, side: 'concord', zone: 'the works', kinds: 'Foundry, Heavy Foundry, Works, Aether Pump, Mine' },
  parade: { x: -42, z: 49, yaw: Math.PI / 2, r: 6, az: 150, side: 'concord', zone: 'parade ground', kinds: 'Engineer, Rifleman, Flamer, Rocketeer, Surgeon, Marksman' },
  gunpark: { x: -18, z: 15, yaw: Math.PI / 2, r: 4, az: 210, side: 'concord', zone: 'gun park, earthworks', kinds: 'Spider, Walker, Ironclad, Mortar, Mite, Cannon Tower' },
  railyard: { x: -18.6, z: -40, yaw: Math.PI, r: 4, az: 40, side: 'concord', zone: 'rail yard', kinds: 'Landship' },
  airfield: { x: -97, z: -30, yaw: Math.PI / 2, r: 7, az: 120, side: 'concord', zone: 'airfield', kinds: 'Aerodrome, Gyrocopter, Dropship, Dreadnought, Aerostat, Dock, Slipway' },
  // the Court's
  woodedge: { x: 21, z: -10, yaw: -Math.PI / 2, r: 4, az: -100, side: 'court', zone: 'the wood\'s edge', kinds: 'Sprig, Archer, Thornspear, Veilblade, Watcher, Thornspitter, Hollow' },
  stonering: { x: 30, z: 0, yaw: -Math.PI / 2, r: 4.5, az: -110, side: 'court', zone: 'stone ring', kinds: 'the casters' },
  glade: { x: 41, z: -12, yaw: -Math.PI / 2, r: 5.5, az: -80, side: 'court', zone: 'glades', kinds: 'Heart Grove, Glade, Sanctum, Shrine, Nightbower, Moonwell, Lanternshroom' },
  pen: { x: 50, z: -32, yaw: -Math.PI / 2, r: 6, az: -120, side: 'court', zone: 'beast pen', kinds: 'Den, Dire Wolf, Boar, Bog Spitter, Behemoth' },
  roosts: { x: 62, z: 16, yaw: -Math.PI / 2, r: 6, az: -60, side: 'court', zone: 'roosts', kinds: 'Eyrie, Moon Eyrie, Roost, Roc, Glimmerwing, Swarm, Dusk Owl, Dragon' },
};

// ---- making the plan: the height field, then the network on it, the lots and rows, lamps, poles, routes
let PLAN = null;
export async function makePlan(pause = async () => {}) {
  if (PLAN) return PLAN;
  const { X0, Z0, ST } = GRID; let t = Date.now();
  for (let j = 0; j < NZ; j++) { for (let i = 0; i < NX; i++) HG[j * NX + i] = natural(X0 + i * ST, Z0 + j * ST); if (Date.now() - t > 40) { await pause(); t = Date.now(); } }
  const P = { roads: [], segs: [], blocks: [], points: [], rows: [], lamps: [], poles: [], routes: [], reserves: RESERVES, pieces: PIECES, zones: CODEX_ZONES, court: COURT };
  // the roads, each with its level along it (townLevel, the rail smoothed far more: an easy grade)
  for (const def of ROAD_DEFS) {
    if (Date.now() - t > 40) { await pause(); t = Date.now(); }
    const r = { ...def, hw: def.w / 2 }; r.pw = r.hw + (r.pave || 0); r.d = densify(r.pts, 0.5);
    const raw = r.d.p.map(([x, z]) => r.kind === 'path' || r.kind === 'track' ? natural(x, z) : townLevel(x, z, r.kind === 'rail' ? 10 : 6));
    const win = r.kind === 'rail' ? 50 : r.kind === 'path' ? 3 : 10;
    r.ys = raw.map((_, i) => { let s = 0, n = 0; for (let k = -win; k <= win; k++) { s += raw[clamp(i + k, 0, raw.length - 1)]; n++; } return s / n; });
    if (r.kind === 'rail') r.ys = r.ys.map((y) => Math.max(y, 1.2));
    // (the line runs out of the town on an embankment over the low ground to the south; north of the yards it climbs
    // at 1 in 45, a grade an engine can take with a train, to the tunnel's mouth low in the hill, and the hill closes
    // over it in a deep cutting (graded below). Owner, 30 Dec: the line used to follow the hill up to a portal ten tiles
    // higher, about 1 in 3. The embankment's rise is spread out the same way: 1 in 40 at its steepest.)
    if (r.id === 'rail') { const iY = r.d.p.findIndex((p) => p[1] < RAIL_CLIMB.z0), y0 = r.ys[iY];
      const ys = r.ys.map((y, i) => { const z = r.d.p[i][1]; return z < RAIL_CLIMB.z0 ? y0 + Math.min(RAIL_CLIMB.z0 - z, RAIL_CLIMB.z0 - RAIL_CLIMB.z1) / RAIL_CLIMB.n : y + 0.7 * smooth(20, 68, z) * smooth(128, 112, z); });
      // (the knees of the grade rounded over four tiles: a vertical curve, not a kink)
      r.ys = ys.map((_, i) => { let s = 0, n = 0; for (let k = -8; k <= 8; k++) { s += ys[clamp(i + k, 0, ys.length - 1)]; n++; } return s / n; }); }
    r.y = (s) => { const f = clamp(s / r.d.len) * (r.ys.length - 1), i = Math.floor(f); return lerp(r.ys[i], r.ys[Math.min(i + 1, r.ys.length - 1)], f - i); };
    P.roads.push(r);
    for (let i = 0; i < r.d.p.length - 1; i++) P.segs.push({ ax: r.d.p[i][0], az: r.d.p[i][1], bx: r.d.p[i + 1][0], bz: r.d.p[i + 1][1], road: r });
  }
  P.road = Object.fromEntries(P.roads.map((r) => [r.id, r]));
  await pause();
  // grade: the yards and the square first, then the line, then the streets over them (the nearest sample wins)
  for (const q of RESERVES) if (q.id !== 'airfield') padRect(q, townLevel(q.x, q.z, 5), 3);
  padRect(RESERVES.find((q) => q.id === 'airfield'), natural(-100, -22), 5);
  // (a level stand for each building the Codex shows on its own lot: a yard or a glade, faded into the slope round it)
  // (the stands as they were laid, KEEP_LOTS, and then one under each building moved since, on its new lot)
  for (const q of KEEP_LOTS) if (q.bld && !q.piece) padRect({ x: q.x, z: q.z, w: q.clear - 3, d: q.clear - 3, yaw: 0 }, heightAt(q.x, q.z), 4);
  for (const q of CODEX_LOTS) if (q.bld && !q.piece && MOVED[q.kind]) padRect({ x: q.x, z: q.z, w: q.clear - 3, d: q.clear - 3, yaw: 0 }, heightAt(q.x, q.z), 4);
  const samples = (r) => r.d.p.map(([x, z], i) => ({ x, z, y: r.ys[i] }));
  // (not inside the hill: the line runs on under it in the tunnel)
  grade(samples(P.road.rail).filter((p) => p.z > RAIL_CLIMB.z1 - 0.5), 1.8, 4.5); grade(samples(P.road.siding), 1.6, 3.5);
  // the cutting into the hill before the tunnel's mouth: rock sides at about 1 in 0.6, so it is narrow at the bottom and
  // opens as it deepens; the hill behind the portal's face left whole
  { const { X0, Z0, ST } = GRID, pts = samples(P.road.rail).filter((p) => p.z > RAIL_CLIMB.z1 - 0.3 && p.z < -60);
    for (let j = 0; j < NZ; j++) { const z = Z0 + j * ST; if (z < RAIL_CLIMB.z1 || z > -60) continue;
      for (let i = 0; i < NX; i++) { const x = X0 + i * ST; if (x < -60 || x > 10) continue;
        let best = 1e9, ty = 0; for (const p of pts) { const d = Math.hypot(x - p.x, z - p.z); if (d < best) { best = d; ty = p.y; } }
        const k = j * NX + i, depth = HG[k] - ty; if (depth <= 0) continue;
        const w0 = 2.0, w1 = w0 + 0.3 + 0.6 * depth; if (best < w1) HG[k] = Math.min(HG[k], lerp(ty, HG[k], smooth(w0, w1, best))); } } }
  await pause();
  for (const r of P.roads) { if (r.kind === 'rail') continue;
    const onBridge = (p) => p.z > -3 && p.z < 3 && p.x > BRIDGE.x0 + 1 && p.x < BRIDGE.x1 - 1;
    const pts = samples(r).filter((p) => !onBridge(p));
    // (a street levels its carriageway, pavements and the row in front of the yards: cut and fill out to there)
    const w0 = r.kind === 'main' || r.kind === 'street' ? r.pw + 2.2 : r.hw + 0.4, w1 = w0 + (r.kind === 'path' ? 1.5 : 3);
    grade(pts, w0, w1); await pause(); }
  // the bridge's approaches: the High Street ramps up to the deck at the west abutment, the old road at the east
  grade(densify([[-16, 0], [BRIDGE.x0, 0]], 0.5).p.map(([x, z]) => ({ x, z, y: lerp(townLevel(-16, 0), BRIDGE.deck, smooth(-16, BRIDGE.x0, x)) })), 2.6, 5);
  grade(densify([[BRIDGE.x1, 0], [BRIDGE.x1 + 7, 0]], 0.5).p.map(([x, z]) => ({ x, z, y: lerp(BRIDGE.deck, natural(BRIDGE.x1 + 7, 0), smooth(BRIDGE.x1, BRIDGE.x1 + 7, x)) })), 2.4, 4.5);
  // (and a small level patch under each unit the Codex shows on the ground, a trodden spot faded into the ground round
  // it within its clear circle: on the wood's hummocks and the drill yard's slope a foot of a four- or six-legged kind
  // was sunk a tenth of a tile or hung over a dip (owner's note 187, the Steam Walker); after the roads and the bridge's
  // ramps, which grade over what is near them)
  for (const q of CODEX_LOTS) if (!q.bld && q.fly == null && q.kind !== 'dragon') padRect({ x: q.x, z: q.z, w: q.clear * 0.5 - 0.2, d: q.clear * 0.5 - 0.2, yaw: 0 }, heightAt(q.x, q.z), 1.5);
  for (const pc of PIECES) pc.y = heightAt(pc.x, pc.z);

  // ---- the check's registries
  // (only the segments with an end within 12 tiles across of x count. They are found through a grid of 12-tile
  // cells, each listing the segments with an end in its column and any part in its row, searched row by row outward
  // from z until no farther row can hold a nearer road, rather than by walking every segment: this was the plan's
  // costliest call, half its time, which the menu's first picture waits for. Built again if a segment is added)
  const SEGC = 12, segGrid = new Map(); let segN = -1, stamp = 0, wMax = 0, rowLo = 0, rowHi = 0;
  const segIndex = () => { segGrid.clear(); segN = P.segs.length; wMax = 0; rowLo = 1e9; rowHi = -1e9;
    for (const g of P.segs) { wMax = Math.max(wMax, g.road.pw || 0, g.road.hw || 0);
      const r0 = Math.floor(Math.min(g.az, g.bz) / SEGC), r1 = Math.floor(Math.max(g.az, g.bz) / SEGC); rowLo = Math.min(rowLo, r0); rowHi = Math.max(rowHi, r1);
      for (const c of new Set([Math.floor(g.ax / SEGC), Math.floor(g.bx / SEGC)])) for (let r = r0; r <= r1; r++) { const k = c * 4096 + r; if (!segGrid.has(k)) segGrid.set(k, []); segGrid.get(k).push(g); } } };
  const roadGap = (x, z, o = {}) => { if (segN !== P.segs.length) segIndex();
    let best = 1e9; const c0 = Math.floor(x / SEGC), z0 = Math.floor(z / SEGC), q = ++stamp;
    const row = (r) => { for (let c = c0 - 1; c <= c0 + 1; c++) for (const g of segGrid.get(c * 4096 + r) || []) {
      if (g.q === q) continue; g.q = q;   // (a segment in two cells met once)
      if (o.skip === g.road) continue; if (o.kinds && !o.kinds.includes(g.road.kind)) continue; if (Math.abs(g.ax - x) > 12 && Math.abs(g.bx - x) > 12) continue;
      // (segDist's distance, worked out here without the pair it returns: no garbage a call)
      const dx = g.bx - g.ax, dz = g.bz - g.az, L = dx * dx + dz * dz || 1e-9, t = clamp(((x - g.ax) * dx + (z - g.az) * dz) / L);
      const v = Math.hypot(x - g.ax - t * dx, z - g.az - t * dz) - (o.pave ? g.road.pw : g.road.hw); if (v < best) best = v; } };
    row(z0);
    // (row z0 + k is at least (k - 1) * SEGC + the part of z0's row on that side away: no nearer once that, less the
    // widest road, passes the best so far)
    for (let k = 1; z0 - k >= rowLo || z0 + k <= rowHi; k++) {
      const gap = Math.min(z - z0 * SEGC, (z0 + 1) * SEGC - z) + (k - 1) * SEGC;
      if (gap - wMax > best) break;
      if (z0 - k >= rowLo) row(z0 - k); if (z0 + k <= rowHi) row(z0 + k);
    }
    return best; };
  const reserved = (x, z, m = 0) => RESERVES.find((q) => inRect(q, x, z, m));
  const freeOfBlocks = (x, z, m = 0) => !P.blocks.some((b) => Math.abs(b.x - x) < b.w + b.d + 2 && Math.abs(b.z - z) < b.w + b.d + 2 && inRect(b, x, z, m));
  P.roadGap = roadGap; P.reserved = reserved; P.freeOfBlocks = freeOfBlocks;
  for (const pc of PIECES) if (!pc.low) P.blocks.push({ ...pc, top: pc.y + 4 });

  // ---- the rows of houses: laid on lots along each street, fronts to the pavement, ends turned at the corners (the
  // first street to claim a corner keeps it; the cross street's rows start behind it, so its end gable faces the
  // side street); a ginnel through every two or three rows; never on a reserve, a road or another building
  const R = rng(1871), S = BLD_SCALE;
  // (what stands along each street: shops and tenements on the High Street, shops on the corners, the better villas on
  // the upper streets under the ridge, and on the rest a mix of terraces, older and newer, two and three storeys)
  const UPPER = new Set(['upper', 'north2', 'south2', 'hill']);
  // (the square's own sides in stone; rendered stucco terraces among the villas under the ridge and here and there
  // elsewhere; the older, soot-roofed terraces nearest the works)
  const pick = (r, corner, s, side) => { const q = R(), a = at(r.d, Math.min(r.d.len, s + 1.5)), px = a.x + a.nx * side * 2, pz = a.z + a.nz * side * 2;
    if (Math.abs(px + 50) < 12 && Math.abs(pz) < 13 && q < 0.75) return 'grand';
    // (the old town by the bridge, older than the works: stone cottages at the High Street's foot)
    if (px > -37 && Math.abs(pz) < 12 && q < 0.6) return 'cottages';
    if (r.kind === 'main') return q < 0.35 ? 'shops' : q < 0.6 ? 'shopsB' : q < 0.8 ? 'tenement' : 'rendered';
    if (corner && q < 0.45) return q < 0.25 ? 'shops' : 'shopsB';
    if (UPPER.has(r.id)) { const u = R(); if (u < 0.4) return 'villas'; if (u < 0.7) return 'rendered'; }
    const k = R(); if (pz < -26 && k < 0.5) return k < 0.3 ? 'terraceB' : 'terrace4';
    return k < 0.07 ? 'tenement' : k < 0.27 ? 'terrace4' : k < 0.42 ? 'terraceB' : k < 0.6 ? 'terrace3' : k < 0.7 ? 'rendered' : 'terrace'; };
  // a lot of `kind` at s along road r on its `side`: the row if it fits there, else null
  const lot = (r, side, s, kind) => {
    const L = ROWS[kind][0] * S * 2, D = ROWS[kind][1] * S * 2; if (s + L > r.d.len) return null;
    const q = at(r.d, s + L / 2), off = r.pw + 0.04 + D / 2, x = q.x + q.nx * off * side, z = q.z + q.nz * off * side, yaw = Math.atan2(-q.nx * side, -q.nz * side), b = { x, z, w: L, d: D, yaw };
    for (const [cx, cz] of lotSamples(b)) if (roadGap(cx, cz, { pave: true }) < 0.02 || reserved(cx, cz) || codexHit(cx, cz, 0.1)) return null;
    // (a yard's depth behind each row kept off the next road too)
    if (roadGap(x + q.nx * side * (D / 2 + 1.6), z + q.nz * side * (D / 2 + 1.6), { pave: true }) < 0) return null;
    for (const bb of P.blocks) if (Math.hypot(bb.x - x, bb.z - z) < (bb.w + bb.d + L + D) && rectsOverlap(b, bb, 0.05)) return null;
    const hs = corners(b).map(([cx, cz]) => heightAt(cx, cz)), lo = Math.min(...hs), hi = Math.max(...hs); if (hi - lo > 1.7) return null;
    // (the floor at the higher end of its front, so no door is buried; the plinth (furnish.js) takes the row down to the
    // ground where the street falls away: a row on a climbing street stands on a stepped base)
    const front = corners(b).slice(2).map(([cx, cz]) => heightAt(cx, cz));
    return { kind, x, z, yaw, w: L, d: D, y: Math.max(...front), lo, street: r.id, name: 'a row on ' + r.name };
  };
  for (const id of ['high', 'foundry', 'church', 'church2', 'hill', 'north', 'south', 'union', 'albert', 'coke', 'forge', 'east10', 'upper', 'north2', 'south2']) { await pause(); const r = P.road[id];
    for (const side of [1, -1]) { let s = 0.3, run = 0, corner = true;
      while (s < r.d.len - 1) {
        if (Date.now() - t > 40) { await pause(); t = Date.now(); }   // (the lots are the plan's longest work: a frame every 40 ms)
        // the kind picked for the street, or if it does not fit there a shorter one (a gap between a lane's mouth and a
        // corner is often only a terrace of four long)
        const first = pick(r, corner, s, side), row = lot(r, side, s, first) || (first !== 'terrace4' && lot(r, side, s, 'terrace4')) || (r.kind !== 'main' && lot(r, side, s, 'shops'));
        if (row) { row.seed = R(); row.door = Math.floor(R() * 6); P.rows.push(row); P.blocks.push({ ...row, top: row.y + 3 });
          s += row.w + 0.02; run++; corner = false;
          if (run >= 2 + Math.floor(R() * 2)) { s += 0.9; run = 0; }       // a ginnel
        } else { s += 0.5; corner = true; run = 0; }
      } } }

  await pause();
  // ---- one row burnt out and never rebuilt (houses.js burnt): the terrace of four nearest the middle of Hill Street
  { let best = null, bd = 1e9; for (const r of P.rows) if (r.kind === 'terrace4') { const d = Math.hypot(r.x + 66, r.z + 8); if (d < bd) { bd = d; best = r; } }
    if (best) { best.kind = 'burnt'; best.name = 'a burnt-out row on ' + P.road[best.street].name; } }
  await pause();
  // ---- the back kitchens (houses.js outshut): one behind each terrace house where its yard has room, paired with the
  // neighbour's across the party wall, so the backs of the rows are not one flat wall
  P.outshuts = [];
  for (const r of P.rows) { const hn = OUTSHUT[r.kind]; if (!hn) continue; const [n, W] = hn, c = Math.cos(r.yaw), sn = Math.sin(r.yaw), bx = -sn, bz = -c;
    for (let i = 0; i < n; i++) { const u = (-n * W / 2 + W * (i + 0.5) + (i % 2 ? -0.27 : 0.27) * W) * S, v = r.d / 2 + 0.25 * S;
      const x = r.x + u * c + bx * v, z = r.z - u * sn + bz * v, b = { x, z, w: 0.55 * S, d: 0.5 * S, yaw: r.yaw };
      // (room for it and a step beyond: nothing within a tile behind it, no road, no reserve, no other kitchen)
      const ok = [0, 0.5, 1.1].every((e) => { const px = x + bx * (0.3 + e), pz = z + bz * (0.3 + e); return P.roadGap(px, pz, { pave: true }) > 0.05 && !reserved(px, pz) && freeOfBlocks(px, pz, 0.05) && !codexHit(px, pz, 0.1); });
      if (!ok || Math.abs(heightAt(x, z) - r.y) > 0.5) continue;
      const o = { x, z, y: r.y, yaw: r.yaw + Math.PI, w: b.w, d: b.d, name: 'a back kitchen', kind: 'outshut' }; P.outshuts.push(o); P.blocks.push({ ...b, top: r.y + 1.2, name: 'a back kitchen' }); } }

  await pause();
  // ---- the furniture of the open places (square.js draws it): on the square, outside the Codex's circles, a granite
  // memorial on its steps within railings, market stalls along its south side, benches, a horse trough, the cabmen's
  // shelter; at the camp's head the flagstaff, the cookhouse marquee and the wagon lines
  P.things = THINGS.map((t) => ({ ...t, y: heightAt(t.x, t.z) }));
  for (const t of P.things) P.blocks.push({ x: t.x, z: t.z, w: t.w, d: t.d, yaw: t.yaw, top: t.y + (t.h || 1), name: t.name });

  await pause();
  // ---- lamps: in rows along the streets' pavements (staggered on the two sides) and at the corners of their junctions;
  // never in a carriageway, a rail, a building, a reserve's middle, nor beside another lamp
  const lamp = (x, z, space = 3) => {
    if (codexHit(x, z, 0.3)) return false;   // (out of the Codex's clear circles)
    if (roadGap(x, z) < 0.1 || !freeOfBlocks(x, z, 0.25)) return false;
    for (const p of P.lamps) if (Math.hypot(p.x - x, p.z - z) < space) return false;
    const L = { x, z, y: heightAt(x, z), kind: 'lamp', r: 0.07 }; P.lamps.push(L); P.points.push(L); return true; };
  for (const id of ['high', 'foundry', 'church', 'church2', 'hill', 'north', 'south', 'mill', 'union', 'albert', 'coke', 'forge', 'east10', 'upper', 'north2', 'south2']) { const r = P.road[id], off = r.hw + 0.2, space = r.kind === 'main' ? 7 : 9;
    for (const side of [1, -1]) for (let s = 2 + (side < 0 ? space / 2 : 0); s < r.d.len - 1; s += space) { const q = at(r.d, s); lamp(q.x + q.nx * off * side, q.z + q.nz * off * side); } }
  await pause();
  { const rs = P.roads.filter((r) => r.kind === 'main' || r.kind === 'street');
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const A = rs[i], B = rs[j];
      for (let a = 0; a < A.pts.length - 1; a++) for (let b = 0; b < B.pts.length - 1; b++) {
        const p = A.pts[a], p2 = A.pts[a + 1], q = B.pts[b], q2 = B.pts[b + 1], d1x = p2[0] - p[0], d1z = p2[1] - p[1], d2x = q2[0] - q[0], d2z = q2[1] - q[1], den = d1x * d2z - d1z * d2x;
        if (Math.abs(den) < 1e-6) continue;
        const t = ((q[0] - p[0]) * d2z - (q[1] - p[1]) * d2x) / den, u = ((q[0] - p[0]) * d1z - (q[1] - p[1]) * d1x) / den, l1 = Math.hypot(d1x, d1z), l2 = Math.hypot(d2x, d2z);
        if (t < -B.pw / l1 - 0.01 || t > 1 + B.pw / l1 + 0.01 || u < -A.pw / l2 - 0.01 || u > 1 + A.pw / l2 + 0.01) continue;
        const x = p[0] + t * d1x, z = p[1] + t * d1z;
        for (const sa of [1, -1]) for (const sb of [1, -1]) lamp(x + (d1z / l1) * sa * (A.hw + 0.2) + (d2z / l2) * sb * (B.hw + 0.2), z - (d1x / l1) * sa * (A.hw + 0.2) - (d2x / l2) * sb * (B.hw + 0.2), 2);
      } } }

  await pause();
  // ---- the camp: four lines of bell tents, each pair facing across a lane with the section's cook fires, dressed by
  // the line as an army pitches them (a gap where one is struck)
  { const C = P.camp = { x: -41, z: 32.5 }, r = rng(77); P.tents = []; P.fires = [];
    for (const [dx, face] of [[-5.5, 1], [-2, -1], [2, 1], [5.5, -1]]) for (let i = 0; i < 5; i++) { if (r() < 0.15) continue;
      const x = C.x + dx, z = C.z - 9.4 + i * 2.25, q = r(), t = { x, z, yaw: face * Math.PI / 2, kind: q < 0.28 ? 'belltentlit' : q < 0.6 ? 'belltentold' : 'belltent' };
      P.tents.push(t); P.blocks.push({ x, z, w: 1.8, d: 1.8, yaw: 0, name: 'a tent', top: heightAt(x, z) + 1.2 }); }
    for (const fx of [-3.75, 3.75]) for (const fz of [-8.2, -3.7]) { const f = { x: C.x + fx, z: C.z + fz, kind: 'fire', r: 0.5 }; P.fires.push(f); P.points.push(f); } }

  // the Court's tall things stand on their own ground: no route through them (P.points, as a lamp or a post)
  for (const q of COURT_LANDMARKS) P.points.push({ x: q.x, z: q.z, y: heightAt(q.x, q.z), kind: 'Court ' + q.kind, r: q.r });
  P.points.push({ x: COURT.grove.x, z: COURT.grove.z, y: heightAt(COURT.grove.x, COURT.grove.z), kind: 'Heart Grove', r: 1.6 * GROVE_SIZE });
  await pause();
  // ---- telegraph poles: along the line on its town side, and from the line up the High Street's south side to the
  // telegraph office (on the pavement's back edge, never in a carriageway)
  { const pole = (x, z, a, grp) => { if (roadGap(x, z) < 0.3 || !freeOfBlocks(x, z, 0.2) || codexHit(x, z, 0.3)) return false; const p = { x, z, y: heightAt(x, z), kind: 'pole', r: 0.1, a, grp }; P.poles.push(p); P.points.push(p); return true; };
    const line = offsetLine(P.road.rail.pts, 2.1, 10); for (const [x, z] of line) if (z > -95 && z < 95) pole(x, z, 0, 0);
    const h = P.road.high; for (let s = 9; s < 30; s += 9) { const q = at(h.d, s); pole(q.x + q.nx * (h.pw - 0.08), q.z + q.nz * (h.pw - 0.08), Math.PI / 2, 1); } }

  await pause();
  // ---- what moves: vehicles in a lane of a carriageway, people on pavements and paths, patrols along their own bank,
  // the train on the line; every route a polyline of [x, z] on the network
  const lane = (r, off, s0 = 0, s1 = r.d.len) => { const out = []; for (let s = s0; s <= s1 + 1e-6; s += 1) { const q = at(r.d, Math.min(s, s1)); out.push([q.x + q.nx * off, q.z + q.nz * off]); } return out; };
  const route = (o) => { const r = { kind: 'walker', mode: 'pingpong', n: 1, speed: o.kind === 'vehicle' ? 2.4 : 0.9, wait: 0, ...o }; r.d = densify(r.pts, 0.5); P.routes.push(r); return r; };
  P.lane = lane; P.route = route;
  // a cart round the block of Foundry Road, South Street, Hill Street and North Street, keeping left
  { const loop = [[-32, -20], [-32, 18], [-68, 18], [-68, -20], [-32, -20]], off = 0.6, out = [];
    // (each leg inset to its left lane, the corners cut a little so the cart turns inside the junction)
    for (let i = 0; i < loop.length - 1; i++) { const [ax, az] = loop[i], [bx, bz] = loop[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, nx = tz, nz = -tx;
      out.push([ax + tx * 2.2 + nx * off, az + tz * 2.2 + nz * off], [bx - tx * 2.2 + nx * off, bz - tz * 2.2 + nz * off]); }
    out.push(out[0]); route({ id: 'cart', name: 'a carrier\'s cart round the blocks', kind: 'vehicle', mode: 'loop', n: 2, pts: out }); }
  route({ id: 'lorry', name: 'a steam lorry on the High Street', kind: 'vehicle', wait: 3, pts: lane(P.road.high, 0.75, 7, 76) });
  // (the supply cart runs between the yard and the bridgehead and turns there: on south down the line road it passed
  // through the gun park, in front of the guns, in the Play view)
  route({ id: 'supply', name: 'the supply cart on the line road', kind: 'vehicle', wait: 4, pts: lane(P.road.line, 0, 4, 24) });
  route({ id: 'train', name: 'the train', kind: 'train', wait: 8, speed: 4, pts: densify(P.road.rail.pts, 4).p.filter(([, z]) => z > -100 && z < 110) });
  // people on the pavements, the High Street busiest. A pavement's walk ends at the kerb where it would cross a cart's or
  // a lorry's carriageway (people turn back at the corner, they do not step under the wheels): each stretch between
  // such crossings is a walk of its own
  const carts = P.routes.filter((q) => q.kind === 'vehicle'), inCarriage = (x, z) => carts.some((q) => { for (let i = 1; i < q.d.p.length; i++) { const [a, b] = [q.d.p[i - 1], q.d.p[i]]; if (segDist(x, z, a[0], a[1], b[0], b[1])[0] < 1.25) return true; } return false; });
  for (const [id, side, n] of [['high', 1, 6], ['high', -1, 6], ['foundry', 1, 2], ['foundry', -1, 2], ['church', -1, 1], ['church2', 1, 1], ['north', 1, 2], ['south', -1, 2], ['hill', 1, 1], ['hill', -1, 1]]) {
    const r = P.road[id], line = densify(lane(r, side * (r.hw + 0.5 + (r.pave - 0.85) * 0.5), 1.5, r.d.len - 1.5), 0.25).p, runs = [];
    let cur = []; for (const q of line) { if (inCarriage(q[0], q[1])) { if (cur.length) runs.push(cur); cur = []; } else cur.push(q); } if (cur.length) runs.push(cur);
    const keep = runs.filter((q) => q.length * 0.25 > 5), tot = keep.reduce((a, q) => a + q.length, 0);
    // (hs: which side of its own line the houses are, so the way back is walked nearer the fronts)
    keep.forEach((q, j) => { const w = route({ id: 'walk-' + id + side + (j ? '-' + j : ''), name: 'people on ' + r.name, kind: 'walker', wait: 1.2, n: Math.max(1, Math.round(n * q.length / tot)), pts: q }), c = at(r.d, 1.5);
      const [a, b] = [q[0], q[Math.min(4, q.length - 1)]], dx = b[0] - a[0], dz = b[1] - a[1]; w.hs = Math.sign((a[0] - c.x) * -dz + (a[1] - c.z) * dx) || 1; }); }
  route({ id: 'camp', name: 'soldiers round the camp', kind: 'walker', n: 3, lane: 0.11, pts: [[-47.7, 22.2], [-47.7, 34.2], [-34.3, 34.2], [-34.3, 22.2]] });
  route({ id: 'patrolN', name: 'the Concord patrol, north', kind: 'patrol', n: 3, wait: 4, pts: [[-12.6, -52], [-12.6, -3.6]] });
  route({ id: 'patrolS', name: 'the Concord patrol, south', kind: 'patrol', n: 2, wait: 4, pts: [[-12.6, 3.6], [-12.6, 26], [-16.6, 26], [-16.6, 44]] });
  { const pal = []; for (let z = -56; z <= -4; z += 2) pal.push([palisadeX(z) + 2.2, z]); route({ id: 'courtN', name: 'the Court patrol, north', kind: 'patrol', n: 3, wait: 4, pts: pal }); }
  { const pal = []; for (let z = 4; z <= 46; z += 2) pal.push([palisadeX(z) + 2.2, z]); route({ id: 'courtS', name: 'the Court patrol, south', kind: 'patrol', n: 2, wait: 4, pts: pal }); }
  for (const id of ['old', 'p1', 'p2', 'p3', 'p4']) route({ id: 'sprig-' + id, name: 'sprigs on ' + P.road[id].name, kind: 'walker', n: 1, speed: 0.7, pts: P.road[id].pts });

  await pause();
  // ---- who walks each route and where they are at time t (life.js draws them, P.moving checks them). Each mover keeps
  // to its own side of its line, crossing over during the pause at each end: on a pavement the way out is walked by the
  // kerb and the way back nearer the house fronts (0.22 in), a patrol keeps left of its way (0.12); a route's movers share one pace and are spaced evenly round its cycle,
  // so none catches another up. The carts' cycles are all made one length (their waits stretched), so how they meet at
  // the crossings repeats exactly and their phases are chosen once so they never do.
  const LANE = { walker: 0.22, patrol: 0.12, vehicle: 0, train: 0 }, RAD = { walker: 0.1, patrol: 0.1, vehicle: 0.55, train: 1.0 };
  const cycOf = (r) => (r.mode === 'loop' ? r.d.len / r.speed : 2 * (r.d.len / r.speed + (r.wait || 0)));
  { const vs = P.routes.filter((r) => r.kind === 'vehicle'), T = Math.max(...vs.map(cycOf)); for (const r of vs) if (r.mode !== 'loop') r.wait = Math.max(r.wait || 0, T / 2 - r.d.len / r.speed); else r.speed = r.d.len / T; }
  const ptOn = (d, s) => { let i = 1; while (i < d.s.length - 1 && d.s[i] < s) i++; const A = d.p[i - 1], B = d.p[i], l = d.s[i] - d.s[i - 1] || 1e-6, k = Math.min(1, Math.max(0, (s - d.s[i - 1]) / l)); return { x: A[0] + (B[0] - A[0]) * k, z: A[1] + (B[1] - A[1]) * k, dx: (B[0] - A[0]) / l, dz: (B[1] - A[1]) / l }; };
  P.movers = []; { const RM = rng(808); for (const r of P.routes) { if (r.kind === 'train') continue; const cyc = cycOf(r); for (let k = 0; k < r.n; k++) P.movers.push({ r, k, cyc, ph: (k / r.n) * cyc + RM() * 0.5, lane: r.lane ?? LANE[r.kind] ?? 0, rad: RAD[r.kind] || 0.2 }); } }
  // (a pavement's two ways, sample by sample: the way back as far in as 0.22 where nothing stands there, else less, and
  // where the two would come closer than a person's width the way out steps toward the kerb; eased along the line)
  const clearAt = (x, z, rr) => !P.blocks.some((b) => Math.abs(b.x - x) < b.w + b.d + 2 && Math.abs(b.z - z) < b.w + b.d + 2 && inRect(b, x, z, rr)) && !P.points.some((q) => Math.abs(q.x - x) < 2 && Math.abs(q.z - z) < 2 && Math.hypot(q.x - x, q.z - z) < q.r + rr);
  await pause();
  for (const r of P.routes) if (r.hs) { const d = r.d, n = d.p.length, IN = [], OUT = [];
    for (let i = 0; i < n; i++) { const A = d.p[Math.max(0, i - 1)], B = d.p[Math.min(n - 1, i + 1)], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, lx = -(B[1] - A[1]) / l * r.hs, lz = (B[0] - A[0]) / l * r.hs, [x, z] = d.p[i];
      let a = 0.22; while (a > 0 && !clearAt(x + lx * a, z + lz * a, 0.12)) a -= 0.02; let b = Math.min(0, a - 0.21); while (b > -0.3 && !clearAt(x + lx * b, z + lz * b, 0.12)) b -= 0.02; IN.push(a); OUT.push(b); }
    const ease = (v) => v.map((_, i) => { let m = 0, w = 0; for (let k = -4; k <= 4; k++) { const j = Math.min(n - 1, Math.max(0, i + k)), c = 5 - Math.abs(k); m += v[j] * c; w += c; } return m / w; });
    r.offIn = ease(IN.map((a, i) => Math.min(a, ...IN.slice(Math.max(0, i - 3), i + 4)))); r.offOut = ease(OUT.map((b, i) => Math.max(b, ...OUT.slice(Math.max(0, i - 3), i + 4)))); }
  P.moverAt = (m, t) => { const r = m.r, d = r.d, L = d.len, sp = r.speed, W = r.wait || 0, c = (((t + m.ph) % m.cyc) + m.cyc) % m.cyc;
    if (r.mode === 'loop') { const q = ptOn(d, c * sp); return { x: q.x, z: q.z, hx: q.dx, hz: q.dz, walking: true }; }
    const go = L / sp; let s, dir, side, walking = true;
    if (c < go) { s = c * sp; dir = 1; side = 1; } else if (c < go + W) { s = L; dir = 1; walking = false; side = 1 - 2 * smooth(go, go + W, c); }
    else if (c < 2 * go + W) { s = L - (c - go - W) * sp; dir = -1; side = -1; } else { s = 0; dir = -1; walking = false; side = -1 + 2 * smooth(2 * go + W, 2 * go + 2 * W, c); }
    const q = ptOn(d, s), o = r.hs ? (() => { const f = Math.min(d.p.length - 1, Math.max(0, Math.round(s / L * (d.p.length - 1)))); return r.hs * (r.offOut[f] + (r.offIn[f] - r.offOut[f]) * (1 - side) / 2); })() : m.lane * side; return { x: q.x - q.dz * o, z: q.z + q.dx * o, hx: q.dx * dir, hz: q.dz * dir, walking }; };
  // (the carts' phases: tried in steps until no two carts come within reach of each other in a whole cycle)
  await pause();
  { const cm = P.movers.filter((m) => m.r.kind === 'vehicle'), T = cm.length ? cm[0].cyc : 0, clash = () => { for (let t = 0; t < T; t += 0.25) { const ps = cm.map((m) => P.moverAt(m, t)); for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) if (cm[i].r !== cm[j].r && Math.hypot(ps[i].x - ps[j].x, ps[i].z - ps[j].z) < 2.4) return true; } return false; };
    for (let tries = 0; tries < 40 && clash(); tries++) cm.forEach((m, i) => { if (i) m.ph += T * 0.137 * i; }); }
  // the moving check: every mover sampled every half second through `secs` against every footprint, lamp, pole and fire
  // and against every other mover (people 0.1 round, carts 0.55, each on its own side of its line)
  P.moving = (secs = 240) => { const bad = []; let samples = 0;
    for (let t = 0; t < secs; t += 0.5) { const ps = P.movers.map((m) => P.moverAt(m, t));
      for (let i = 0; i < ps.length; i++) { const m = P.movers[i], p = ps[i]; samples++;
        for (const b of P.blocks) if (Math.abs(b.x - p.x) < b.w + b.d + 2 && Math.abs(b.z - p.z) < b.w + b.d + 2 && inRect(b, p.x, p.z, m.rad)) { bad.push({ what: m.r.name + ' through ' + b.name, t, x: +p.x.toFixed(1), z: +p.z.toFixed(1) }); break; }
        for (const q of P.points) if (Math.abs(q.x - p.x) < 3 && Math.abs(q.z - p.z) < 3 && Math.hypot(q.x - p.x, q.z - p.z) < q.r + m.rad) { bad.push({ what: m.r.name + ' through a ' + q.kind, t, x: +p.x.toFixed(1), z: +p.z.toFixed(1) }); break; }
        for (let j = i + 1; j < ps.length; j++) { const n = P.movers[j], q = ps[j]; if (Math.abs(q.x - p.x) > 3 || Math.abs(q.z - p.z) > 3) continue; if (Math.hypot(q.x - p.x, q.z - p.z) < m.rad + n.rad) bad.push({ what: m.r.name + ' and ' + n.r.name + ' walk into each other', t, x: +p.x.toFixed(1), z: +p.z.toFixed(1) }); } } }
    return { intersections: bad.length, bad, samples, movers: P.movers.length, secs }; };

  // how far (x, z) is from the nearest route on the ground (the scatterers keep their trees, stumps and stones off them)
  await pause();
  { const pts = []; for (const r of P.routes) for (const [x, z] of r.d.p) pts.push(x, z); const cell = new Map(), key = (i, j) => i * 4096 + j;
    for (let k = 0; k < pts.length; k += 2) { const kk = key(Math.floor(pts[k] / 4), Math.floor(pts[k + 1] / 4)); if (!cell.has(kk)) cell.set(kk, []); cell.get(kk).push(pts[k], pts[k + 1]); }
    P.routeGap = (x, z) => { let best = 8; const i0 = Math.floor(x / 4), j0 = Math.floor(z / 4);
      for (let i = i0 - 2; i <= i0 + 2; i++) for (let j = j0 - 2; j <= j0 + 2; j++) { const c = cell.get(key(i, j)); if (c) for (let k = 0; k < c.length; k += 2) best = Math.min(best, Math.hypot(c[k] - x, c[k + 1] - z)); }
      return best; };
    // is (x, z) clear by r of every road with its pavements, footprint, open place and route
    // how far the ground round (x, z) is clear at every bearing, for the Codex: out to the first footprint, lamp, pole or
    // fire, or the first ground higher than a camera standing that far off would stand (eye 0.6 + a quarter of the
    // distance above the spot's ground); also the steepest step under a footprint of half-size `foot` there
    P.clearRadius = (x, z, max = 24, foot = 0, lot = null) => { const h0 = heightAt(x, z) + (lot && lot.fly || 0); let R = max, by = null;
      const own = lot && lot.piece && P.blocks.find((b) => b.id === lot.piece), free = (X, Z) => P.blocks.every((b) => b === own || Math.abs(b.x - X) > b.w + b.d + 2 || Math.abs(b.z - Z) > b.w + b.d + 2 || !inRect(b, X, Z, 0.05));
      const posts = [...P.lamps, ...P.poles, ...(P.fires || [])];
      // (the Court's standing things: the stone ring's stones, the Heart Grove's tree, the loom, the roost trees, the
      // pen's fence, the well's kerb, and the palisade along its bank; its wood's trees and ferns the Codex fades)
      const C = COURT, solid = (X, Z) => { const d = (q) => Math.hypot(X - q.x, Z - q.z);
        return Math.abs(d(C.stoneRing) - 5.5) < 0.7 || (d(C.grove) < 1.6 * GROVE_SIZE && !(lot && lot.piece === 'grove')) || COURT_LANDMARKS.some((q) => d(q) < q.r) || d(C.loom) < 1.6 || d(C.roosts) < 3 || Math.abs(d(C.pen) - 9.5) < 0.4 || (d(C.moonwell) < 1.3 && !(lot && lot.piece === 'moonwell')) || Math.abs(X - palisadeX(Z)) < 0.6; };
      for (let a = 0; a < 36; a++) { const c = Math.cos(a * Math.PI / 18), sn = Math.sin(a * Math.PI / 18);
        for (let d = 0.25; d < R; d += 0.25) { const X = x + c * d, Z = z + sn * d;
          const why = heightAt(X, Z) > h0 + 0.6 + d * 0.25 ? 'ground' : !free(X, Z) ? (P.blocks.find((b) => b !== own && inRect(b, X, Z, 0.05)) || {}).name : solid(X, Z) ? 'a Court structure' : (posts.find((q) => Math.abs(q.x - X) < 0.3 && Math.abs(q.z - Z) < 0.3) || {}).kind;
          if (why) { R = d; by = why + ' ' + X.toFixed(0) + ',' + Z.toFixed(0); break; } } }
      let lo = h0, hi = h0; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const hh = heightAt(x + i * foot / 2, z + j * foot / 2); lo = Math.min(lo, hh); hi = Math.max(hi, hh); }
      return { r: R, step: hi - lo, by }; };
    P.clear = (x, z, r = 1) => roadGap(x, z, { pave: true }) > r && freeOfBlocks(x, z, r) && !reserved(x, z, r * 0.5) && P.routeGap(x, z) > r; }

  await pause();
  // ---- the check: nothing in a carriageway, no route through anything
  P.check = () => {
    // (clearances at the scene's scale: a cart is about a tile across, a person a third of a tile)
    const bad = [], R0 = { vehicle: 0.5, train: 1.0, walker: 0.17, patrol: 0.17 };
    for (const p of P.points) if (roadGap(p.x, p.z) < 0.05) bad.push({ what: p.kind + ' in a roadway', x: p.x, z: p.z });
    for (const b of P.blocks) for (const [cx, cz] of corners(b, -0.05).concat([[b.x, b.z]])) if (roadGap(cx, cz) < -0.05) { bad.push({ what: b.name + ' on a roadway', x: b.x, z: b.z }); break; }
    let samples = 0, length = 0;
    for (const r of P.routes) { const rad = R0[r.kind] ?? 0.3; length += r.d.len;
      for (let i = 0; i < r.d.p.length; i++) { const [x, z] = r.d.p[i]; samples++;
        let hit = null;
        for (const b of P.blocks) if (Math.abs(b.x - x) < b.w + b.d + 2 && Math.abs(b.z - z) < b.w + b.d + 2 && inRect(b, x, z, rad)) { hit = b.name; break; }
        if (!hit) for (const p of P.points) if (Math.abs(p.x - x) < 3 && Math.abs(p.z - z) < 3 && Math.hypot(p.x - x, p.z - z) < p.r + rad) { hit = 'a ' + p.kind; break; }
        if (!hit && r.kind !== 'train' && r.kind !== 'walker' && roadGap(x, z, { kinds: ['rail'] }) < -0.2 && !(Math.abs(z) < 3.5)) hit = 'the rails';
        if (hit) { bad.push({ what: r.name + ' through ' + hit, x: +x.toFixed(1), z: +z.toFixed(1) }); i += 6; } } }
    return { conflicts: bad.length, bad, samples, routes: P.routes.length, length: Math.round(length), rows: P.rows.length, lamps: P.lamps.length, poles: P.poles.length, blocks: P.blocks.length };
  };
  PLAN = P; return P;
}
// a stop's camera from its spec (the eye from `az`, `d`, `h` round its subject, over the ground there)
export function stopCam(st) {
  if (st.p) return { p: st.p, t: st.t, fov: st.fov };
  const a = st.az * Math.PI / 180, x = st.at[0] + Math.sin(a) * st.d, z = st.at[2] + Math.cos(a) * st.d;
  const ty = heightAt(st.at[0], st.at[2]) + st.at[1];
  return { p: [x, Math.max(heightAt(x, z), WATER_Y) + st.h, z], t: [st.at[0], ty, st.at[2]], fov: st.fov };
}
