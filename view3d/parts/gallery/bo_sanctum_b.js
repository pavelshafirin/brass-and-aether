// Starlit Sanctum block-out B, the open observatory: the roofless ruin of a round drystone tower, its wall broken
// down to waist height on the front and standing two storeys at the back with a sighting slot; in the middle a great
// geode split open like a cracked egg, the size of a cart, lined with pale crystal; a carved star-chart slab tilted at
// its foot; ivy on the wall. The Court's things: cloths in the owner's colour hung in the window slots and on the
// broken wall. Size 3, about 2.2 tall.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_sanctum_b', 'Starlit Sanctum, block-out B (open observatory)', 3, 2.2);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 56), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const wall = K.M.custom({ name: 'bo.drystone', color: 0x8a8478, rough: 1 }), cry = K.M.custom({ name: 'bo.cry', color: 0xb8d8e8, emissive: 0xa8e0ff, glow: 0.2, night: 1.2, rough: 0.25 });
  // the wall in sections, height falling from the back (2.2) to the front (0.4), a gap at the front
  const N = 14; for (let i = 0; i < N; i++) { const a = i / N * TAU, a1 = (i + 1) / N * TAU, front = Math.max(0, Math.sin(a + PI / N)), h = 0.35 + (1 - front) ** 1.5 * 1.8 * (0.93 + hash(i, 1) * 0.07);
    if (front > 0.92) continue;
    const r = 1.04, w = r * (a1 - a) * 1.12; put(slab(w, h, 0.26, { y0: 0, seed: i, rough: 0.05 }), wall, { pos: [Math.cos((a + a1) / 2) * r, 0, Math.sin((a + a1) / 2) * r], rot: [0, -(a + a1) / 2 + PI / 2, 0] });
    if (h > 1.6 && i % 2 === 0) put(quad([0, h - 0.25, 0], [0.12, h - 0.25, 0], [0.12, h - 0.75, 0], [0, h - 0.75, 0]).translate(-0.06, 0, 0).rotateY(-(a + a1) / 2 + PI / 2).translate(Math.cos((a + a1) / 2) * (r - 0.14), 0, Math.sin((a + a1) / 2) * (r - 0.14)), team()); }
  // rubble from the fallen front
  for (let i = 0; i < 10; i++) { const a = PI / 2 + (hash(i, 3) - 0.5) * 1.4, r = 1.0 + hash(i, 4) * 0.35; put(rock(0.09, 0.06, 0.08, { sit: true }), wall, { pos: [Math.cos(a) * r, 0, Math.sin(a) * r] }); }
  // the split geode: two half shells, open toward the front, crystal inside
  for (const s of [-1, 1]) { const g = new T.SphereGeometry(0.45, 9, 6, 0, PI); put(g, mat('rockD'), { pos: [s * 0.06, 0.32, -0.15], rot: [0, s > 0 ? PI / 2 + 0.3 : -PI / 2 - 0.3, 0] }); }
  for (let i = 0; i < 12; i++) { const a = hash(i, 7) * TAU, h = 0.12 + hash(i, 8) * 0.18; put(new T.OctahedronGeometry(0.05, 0).scale(1, h / 0.1, 1), cry, { pos: [Math.cos(a) * 0.25, 0.3 + Math.sin(a) * 0.2, -0.15 + hash(i, 9) * 0.1], rot: [Math.sin(a), 0, Math.cos(a)] }); }
  // the star-chart slab
  put(slab(0.55, 0.06, 0.4, { seed: 50 }), mat('stone'), { pos: [0, 0.15, 0.45], rot: [-0.5, 0, 0] });
  // ivy up the back wall
  for (let i = 0; i < 6; i++) put(limb([[-0.6 + i * 0.25, 0, -1.0], [-0.55 + i * 0.25, 0.8, -1.02], [-0.6 + i * 0.25, 1.6, -1.0]], 0.05, 0.03, 4, 3), mat('leaf'));
  put(patch(1.3), mat('earth'), { pos: [0, 0.005, 0] });
}
