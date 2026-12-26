// Starlit Sanctum block-out A, the star-fall henge: a ring of old weathered standing stones (two of them a trilithon,
// its lintel aligned on a star) round a shallow crater where a star fell long ago: a dark pitted lump of star-iron,
// half sunk, cracked open, pale crystal grown out of the crack; moss and grass have taken the ring. The Court keeps it:
// two poles with long cloths in the owner's colour, spirals painted on the stones. At night the crystal glows faintly.
// Size 3, about 1.7 tall.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_sanctum_a', 'Starlit Sanctum, block-out A (star-fall henge)', 3, 1.7);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 55), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const stoneM = K.M.custom({ name: 'bo.sarsen', color: 0x8e897c, rough: 1 }), iron = K.M.custom({ name: 'bo.stariron', color: 0x2e2c2a, rough: 0.6, metal: 0.5 });
  const cry = K.M.custom({ name: 'bo.cry', color: 0xb8d8e8, emissive: 0xa8e0ff, glow: 0.2, night: 1.2, rough: 0.25 });
  // the ring of stones; a gap at the front (the way in); a trilithon at the back
  for (let i = 0; i < 9; i++) { const a = PI / 2 + 0.45 + i / 9 * (TAU - 0.9), r = 1.06, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.9 + hash(i, 1) * 0.5;
    if (i === 4 || i === 5) continue;
    put(slab(0.28, h, 0.18, { y0: 0, seed: i, rough: 0.1 }), stoneM, { pos: [x, 0, z], rot: [hash(i, 2) * 0.12 - 0.06, -a + PI / 2, hash(i, 3) * 0.1 - 0.05] });
    if (i % 3 === 0) put(quad([x - 0.06, h * 0.7, z], [x + 0.06, h * 0.7, z], [x + 0.06, h * 0.55, z], [x - 0.06, h * 0.55, z]).translate(-Math.cos(a) * 0.1, 0, -Math.sin(a) * 0.1), team()); }
  // the trilithon (back)
  for (const s of [-1, 1]) put(slab(0.3, 1.5, 0.22, { y0: 0, seed: 20 + s }), stoneM, { pos: [s * 0.32, 0, -1.15] });
  put(slab(0.95, 0.22, 0.24, { y0: 1.5, seed: 30 }), stoneM, { pos: [0, 0, -1.15] });
  // a fallen stone
  put(slab(0.26, 1.0, 0.18, { seed: 40 }), stoneM, { pos: [1.0, 0.1, 0.45], rot: [0, 0.4, PI / 2 - 0.1] });
  // the crater and the star-iron with its crystal
  put(patch(0.65), mat('mud'), { pos: [0, 0.008, -0.1] });
  put(rock(0.42, 0.32, 0.36, { sit: true, rough: 0.8 }), iron, { pos: [0, 0, -0.1] });
  for (let i = 0; i < 7; i++) { const a = hash(i, 9) * 1.6 - 0.8, h = 0.25 + hash(i, 10) * 0.35; put(new T.OctahedronGeometry(0.06, 0).scale(1, h / 0.12, 1), cry, { pos: [Math.sin(a) * 0.12, 0.28 + h * 0.3, -0.1 + Math.cos(a) * 0.05], rot: [hash(i, 11) * 0.6 - 0.3, 0, a * 0.5] }); }
  // the owner's cloths on two poles at the way in
  for (const s of [-1, 1]) { put(pole([s * 0.5, 0, 1.0], [s * 0.5, 1.4, 1.0], 0.02), mat('wood')); put(quad([s * 0.5, 1.38, 1.0], [s * 0.5 + s * 0.14, 1.38, 1.02], [s * 0.5 + s * 0.16, 0.6, 1.05], [s * 0.5, 0.62, 1.0]), team()); }
  put(patch(1.35), mat('moss'), { pos: [0, 0.004, 0] });
}
