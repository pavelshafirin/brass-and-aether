// Skyroot Eyrie block-out A, the tiered pine on the knoll: an old wind-bent Scots pine (or cedar) on a knoll of rock,
// its roots splitting the rock, its crown in three broad flat shelves, each carrying a great stick nest like an
// eagle's, lined with moss and down, bound on with withies; the owner's banners hang under the nests; an owl-hole in
// the bole. Size 3, crown top about 2.6.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_eyrie_a', 'Skyroot Eyrie, block-out A (tiered pine on a knoll)', 3, 2.6);
export { pose } from './bo_kit.js';
export const MOON = false;
export function build(K) { tieredPine(K, false); }
export function tieredPine(K, moon) {
  const k = kit(K, 61), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const bark = K.M.custom({ name: moon ? 'bo.silverbark' : 'bo.pinebark2', color: moon ? 0xb8b8b4 : 0x7a5a44, rough: 1 });
  const ndl = K.M.custom({ name: moon ? 'bo.moonneedle' : 'bo.pineneedle', color: moon ? 0x9ab0c0 : 0x3a5230, rough: 0.9 });
  const sticks = K.M.custom({ name: 'bo.nest', color: 0x6a5238, rough: 1 });
  // the knoll
  put(rock(1.0, 0.6, 0.85, { sit: true, rough: 0.5, detail: 2 }), mat('rock'), { pos: [0.1, 0, -0.2] });
  put(rock(0.5, 0.35, 0.45, { sit: true }), mat('rockD'), { pos: [-0.7, 0, 0.3] });
  // the trunk, leaning and winding up from the knoll
  const tr = [[0.05, 0.4, -0.2], [0.2, 1.0, -0.15], [0.05, 1.6, -0.05], [0.25, 2.2, -0.1], [0.15, 2.55, -0.05]];
  put(limb(tr, 0.24, 0.07, 7, 8), bark);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.4; put(limb([[0.05 + Math.cos(a) * 0.15, 0.45, -0.2 + Math.sin(a) * 0.15], [0.05 + Math.cos(a) * 0.55, 0.35, -0.2 + Math.sin(a) * 0.5], [0.05 + Math.cos(a) * 0.95, 0, -0.2 + Math.sin(a) * 0.8]], 0.08, 0.025, 5, 4), bark); }
  // three flat shelves of needles, each with a nest
  const tiers = [[1.3, 1.25, 0.1, -0.1, 0.7], [1.9, 1.0, 2.2, 0.1, 0.55], [2.45, 0.7, 4.3, 0.0, 0.42]];
  tiers.forEach(([y, r, rot, ox, nr], t) => {
    const g = new T.CylinderGeometry(r, r * 0.9, 0.16, 9, 1); { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), f = 1 + 0.25 * Math.sin(a * 3 + t) ; P.setXYZ(i, x * f, P.getY(i) + (P.getY(i) > 0 ? 0.04 * Math.sin(a * 5) : 0), z * f * 0.85); } }
    put(g, ndl, { pos: [ox + 0.15, y, -0.1] });
    const a = rot, nx = 0.15 + Math.cos(a) * r * 0.45, nz = -0.1 + Math.sin(a) * r * 0.4;
    put(new T.CylinderGeometry(nr * 0.5, nr * 0.4, 0.22, 10, 1), sticks, { pos: [nx, y + 0.18, nz] });
    put(new T.CylinderGeometry(nr * 0.38, nr * 0.38, 0.02, 10), K.M.custom({ name: 'bo.down', color: moon ? 0xd8e0f0 : 0xc8bca0, rough: 1 }), { pos: [nx, y + 0.29, nz] });
    for (let e = 0; e < 2; e++) put(new T.SphereGeometry(0.06, 6, 4).scale(1, 1.3, 1), K.M.custom({ name: 'bo.egg' + (moon ? 'm' : ''), color: moon ? 0xe8eef8 : 0xb8a888, rough: 0.6 }), { pos: [nx + (e - 0.5) * 0.12, y + 0.33, nz] });
    put(quad([nx - 0.12, y - 0.05, nz + 0.1], [nx + 0.12, y - 0.05, nz + 0.12], [nx + 0.1, y - 0.55, nz + 0.2], [nx - 0.1, y - 0.55, nz + 0.18]), team());
    if (moon && t < 2) for (let c = 0; c < 3; c++) { const cx = ox + 0.15 + Math.cos(c * 2.1 + t) * r * 0.7, cz = -0.1 + Math.sin(c * 2.1 + t) * r * 0.6; put(pole([cx, y - 0.05, cz], [cx, y - 0.35, cz], 0.003), glow(0xe0f0ff, 0.5, 1.5)); put(new T.SphereGeometry(0.07, 6, 4).scale(0.8, 1.8, 0.8), glow(0xd8e8ff, 0.3, 1.2), { pos: [cx, y - 0.48, cz] }); }
  });
  // the owl-hole
  put(new T.SphereGeometry(0.07, 6, 4).scale(0.6, 1, 0.4), mat('cave'), { pos: [0.18, 1.05, 0.08] });
  if (moon) for (let i = 0; i < 6; i++) { const a = hash(i, 4) * 2 - 1, h = 0.4 + hash(i, 5) * 0.5; put(new T.OctahedronGeometry(0.08, 0).scale(1, h / 0.16, 1), K.M.custom({ name: 'bo.moonstone', color: 0xc8d8f0, emissive: 0xa8c8ff, glow: 0.3, night: 1.4, rough: 0.3 }), { pos: [-0.5 + a * 0.4, 0.25 + h * 0.3, 0.45 + hash(i, 6) * 0.3], rot: [a * 0.4, 0, a * 0.5] }); }
  put(patch(1.35), mat('earth'), { pos: [0, 0.005, 0] });
}
