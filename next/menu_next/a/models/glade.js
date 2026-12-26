// The Court's glades (glades.js), as model modules for view3d/rig.js from the Court parts library (view3d/parts/
// COURT.md), drawn at the scale they are made (a tile a unit): the woodland floor's old roots breaking the surface and
// field stones half sunk in the litter; the war-glade's standard; the Oracle's warp-weighted loom; the training ring's
// standing stones.
import * as C from '../../../view3d/parts/court.js';
const PI = Math.PI, TAU = PI * 2;
const still = (id, name, h, build, size = 2) => ({ meta: { id, name, kind: 'building', faction: 'court', class: 'building-small', size, radius: 0.6, height: h, clips: { idle: { dur: 4, loop: true, frames: 2 } } }, build, pose() {} });

// old roots breaking the surface: running out from under the litter, humped where they rise over each other and sunk
// again, tapering, moss in their crooks
export const roots = still('roots', 'Roots breaking the surface', 0.2, (K) => {
  K.bone('b');
  const R = C.rng(21);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + R() * 0.6, ca = Math.cos(a), sa = Math.sin(a), l = 1.4 + R() * 1.1, w = (R() - 0.5) * 0.7;
    const pts = []; for (let k = 0; k <= 5; k++) { const u = k / 5, s = l * u, bend = Math.sin(u * PI) * w; pts.push([ca * s - sa * bend, (k === 0 ? 0.08 : Math.sin(u * PI * (1.6 + R() * 0.8)) * 0.08) - u * 0.06, sa * s + ca * bend]); }
    C.barkLimb(K, { bone: 'b', path: pts, r: [0.11 - i * 0.006, 0.025], species: 'oak', moss: 0.6, lichen: 0.2, seed: 30 + i }); }
  C.mossCushion(K, { bone: 'b', r: 0.24, pos: [0.3, 0, 0.22], seed: 6 });
  C.mossCushion(K, { bone: 'b', r: 0.16, pos: [-0.25, 0, -0.3], seed: 7 });
});
export const stones = still('stones', 'Field stones in the litter', 0.35, (K) => {
  K.bone('b');
  C.fieldstone(K, { bone: 'b', size: [0.45, 0.26, 0.36], moss: 0.8, lichen: 0.5, seed: 51 });
  C.fieldstone(K, { bone: 'b', size: [0.22, 0.13, 0.18], pos: [0.55, 0, 0.18], moss: 0.5, seed: 52 });
  C.fieldstone(K, { bone: 'b', size: [0.13, 0.08, 0.12], pos: [-0.42, 0, 0.3], moss: 0.3, seed: 53 });
  C.mossCushion(K, { bone: 'b', r: 0.2, pos: [-0.18, 0, -0.4], seed: 9 });
  C.fern(K, { bone: 'b', pos: [0.3, 0, -0.3], length: 0.4, seed: 12 });
});
// the war-glade's standard: a peeled ash pole, a crossbar lashed at its head, the Court's banner hung from it and two
// streamers at the bar's ends
export const warbanner = still('warbanner', 'War banner', 3.3, (K) => {
  K.bone('b');
  C.barkLimb(K, { bone: 'b', path: [[0, -0.08, 0], [0.015, 1.2, 0.008], [-0.015, 2.4, 0], [0, 3.25, 0.015]], r: [0.05, 0.034], species: 'silver', knots: 2, seed: 61 });
  C.barkLimb(K, { bone: 'b', path: [[-0.42, 3.05, 0.03], [0, 3.075, 0.04], [0.42, 3.05, 0.03]], r: [0.022, 0.018], species: 'silver', seed: 62 });
  C.lashing(K, { bone: 'b', pos: [0, 3.065, 0.02], r: 0.04, axis: [0, 1, 0] });
  C.banner(K, { bone: 'b', pos: [0, 3.05, 0.07], w: 0.72, h: 1.6, cords: false, seed: 63 });
  for (const s of [-1, 1]) C.ribbon(K, { bone: 'b', pos: [s * 0.4, 3.05, 0.03], length: 0.55 - (s > 0 ? 0 : 0.1), width: 0.04, seed: 64 + s });
});
// the Oracle's loom: a warp-weighted loom of the old kind, two posts of living ash grown for it and leaning back
// against nothing but their own roots, the cloth beam lashed across their heads, a heddle rod on forked rests, and at
// the foot the warp's bundles weighted with pierced stones (the threads themselves are glades.js's: they glow)
export const loom = still('loom', "The Oracle's loom", 2.7, (K) => {
  K.bone('b');
  const R = C.rng(77);
  for (const s of [-1, 1]) {
    const x = s * 0.92;
    C.barkLimb(K, { bone: 'b', path: [[x, -0.1, -0.06], [x + s * 0.02, 0.9, -0.02], [x - s * 0.03, 1.8, 0.02], [x, 2.62, 0.0]], r: [0.085, 0.06], species: 'oak', knots: 3, moss: 0.5, lichen: 0.3, seed: 70 + s });
    C.rootFoot(K, { bone: 'b', pos: [x, 0, -0.06], r: 0.09, roots: 4, reach: 0.38, height: 0.18, seed: 72 + s });
    // a sprig still in leaf at each post's head: they are alive
    C.leafCards(K, { bone: 'b', species: 'broad', crown: { center: [x + s * 0.06, 2.68, 0], radius: 0.2, count: 14, size: 0.09 }, seed: 74 + s });
    // the forked rests for the heddle rod
    C.barkLimb(K, { bone: 'b', path: [[x, 1.05, 0.02], [x, 1.1, 0.18], [x, 1.18, 0.24]], r: [0.022, 0.014], species: 'oak', seed: 76 + s });
  }
  C.barkLimb(K, { bone: 'b', path: [[-1.08, 2.35, 0.0], [0, 2.37, 0.0], [1.08, 2.35, 0.0]], r: [0.055, 0.05], species: 'oak', knots: 1, seed: 80 });
  C.barkLimb(K, { bone: 'b', path: [[-1.0, 1.16, 0.22], [0, 1.17, 0.22], [1.0, 1.16, 0.22]], r: [0.022, 0.02], species: 'silver', seed: 81 });
  for (const s of [-1, 1]) { C.lashing(K, { bone: 'b', pos: [s * 0.92, 2.35, 0], r: 0.09, axis: [0, 1, 0] }); C.lashing(K, { bone: 'b', pos: [s * 0.92, 1.12, 0.2], r: 0.03, axis: [1, 0, 0] }); }
  // the loom weights: pierced stones, a row of them hanging just off the ground, each pulling its bundle of warp taut
  for (let i = 0; i < 11; i++) { const x = -0.75 + i * 0.15, y = 0.32 + (R() - 0.5) * 0.04;
    C.fieldstone(K, { bone: 'b', size: [0.075, 0.09, 0.04], pos: [x, y - 0.06, 0.0], moss: 0.15, lichen: 0.3, sink: 0, seed: 90 + i }); }
});
// a standing stone of the training ring: a tall split slab of grey gritstone, leaning a little, its foot packed with
// smaller stones and moss, lichen up its weather side
// (the slab is its own: a field stone stretched tall comes out as an egg. This one is a box of gritstone split along
// its bedding: flat broad faces, a few planes knocked off its edges and its head broken on the slant, flat-shaded so
// every split catches the light on its own)
function gritSlab(K, o) {
  const T = K.THREE, P0 = C.begin(K, o, 'slab'), M = C.mats(K), B = new C.Batch(K), R = C.rng(o.seed), n3 = C.noise3(o.seed);
  const [sx, sy, sz] = o.size;
  let g = new T.BoxGeometry(2, 2, 2, 3, 7, 2); g = g.toNonIndexed();
  const cuts = [[0.75, 0.66, 0.0, 0.78], [-0.7, 0.72, 0.2, 0.8], [0.6, -0.1, 0.8, 0.82], [-0.65, 0.1, -0.75, 0.84], [0.1, 0.25, 0.97, 0.9], [0.8, 0.0, -0.6, 0.86]]
    .map(([a, b, c, d]) => { const l = Math.hypot(a, b, c); return [a / l, b / l, c / l, d + (R() - 0.5) * 0.06]; });
  const Pa = g.attributes.position;
  for (let i = 0; i < Pa.count; i++) {
    let x = Pa.getX(i), y = Pa.getY(i), z = Pa.getZ(i);
    const t = (y + 1) / 2, taper = 1 - t * 0.22;
    x *= taper; z *= taper * (1 - t * 0.1);
    for (const [a, b, c, d] of cuts) { const q = x * a + y * b + z * c - d; if (q > 0) { x -= a * q; y -= b * q; z -= c * q; } }
    const w = (C.fbm3(n3, x * 1.7, y * 1.7, z * 1.7, 3) - 0.5) * 0.14, ripple = Math.sin(y * 7 + x * 2) * 0.015;
    Pa.setXYZ(i, (x + w) * sx, (y + 1) * sy + w * sy * 0.3, (z + ripple + w * 0.6) * sz);
  }
  g.computeVertexNormals();
  g.translate(0, -sy * (o.sink || 0), 0);
  const stone = C.col(K, C.CPAL.stone), dark = C.col(K, C.CPAL.stoneDark), moss = C.col(K, C.CPAL.moss), lichen = C.col(K, C.CPAL.lichen);
  C.paintVC(K, g, (x, y, z, nx, ny, nz) => {
    const m = C.fbm3(n3, x * 7, y * 7, z * 7, 3), band = Math.sin(y * 26 + m * 4) * 0.5 + 0.5;
    let c = C.mixc(dark, stone, 0.45 + m * 0.6 + band * 0.12);
    c = C.mixc(c, dark, C.smooth((0.12 - y) / 0.15) * 0.55);
    c = C.mixc(c, moss, C.smooth((ny * 0.8 - nz * 0.4 + (m - 0.5) - 0.2) * 3) * (o.moss || 0.4) + C.smooth((0.25 - y) / 0.2) * 0.35);
    return C.mixc(c, lichen, C.smooth((n3(x * 30, y * 30, z * 30) - 0.7) * 10) * (o.lichen || 0.6) * C.smooth(y * 2));
  });
  B.raw(g, M.rock(2));
  B.flush(P0);
  return C.done(P0, { sockets: { top: [0, sy * 2, 0] }, moving: {} });
}
export const pillar = still('pillar', 'Standing stone', 1.7, (K) => {
  K.bone('b');
  gritSlab(K, { bone: 'b', size: [0.34, 0.88, 0.13], moss: 0.45, lichen: 0.8, sink: 0.04, seed: 101 });
  C.fieldstone(K, { bone: 'b', size: [0.14, 0.09, 0.12], pos: [0.26, 0, 0.12], moss: 0.7, seed: 104 });
  C.fieldstone(K, { bone: 'b', size: [0.1, 0.07, 0.09], pos: [-0.22, 0, -0.1], moss: 0.7, seed: 105 });
  C.mossCushion(K, { bone: 'b', r: 0.16, pos: [-0.1, 0, 0.2], seed: 106 });
  C.fern(K, { bone: 'b', pos: [0.2, 0, -0.18], length: 0.35, seed: 107 });
});
// the war-stone: a dolmen, a broad split capstone laid across two uprights, moss on its north edge (glades.js scratches
// the vale on its top and sets the armies on it as pebbles)
export const warstone = still('warstone', 'War-stone', 0.9, (K) => {
  K.bone('b');
  for (const s of [-1, 1]) C.fieldstone(K, { bone: 'b', size: [0.2, 0.37, 0.27], pos: [s * 0.6, 0, 0], moss: 0.5, lichen: 0.6, sink: 0.02, seed: 110 + s });
  C.fieldstone(K, { bone: 'b', size: [1.0, 0.085, 0.64], pos: [0, 0.69, 0], moss: 0.35, lichen: 0.7, sink: 0, detail: 4, seed: 113 });
  C.fieldstone(K, { bone: 'b', size: [0.12, 0.08, 0.1], pos: [0.85, 0, 0.35], moss: 0.6, seed: 114 });
  C.mossCushion(K, { bone: 'b', r: 0.18, pos: [-0.75, 0, -0.3], seed: 115 });
});
