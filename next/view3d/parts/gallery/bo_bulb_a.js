// Bloom Bulb block-out A, the great bulb: a giant onion-like bulb half out of the ground, its papery brown tunic split
// and peeling, the pale green flesh beneath; a fat shoot pushing from its neck; thick white roots gripping the soil
// round it, the Bloom (a carpet of small flowers) spreading out. It pulses slowly. The Sprig who sowed it left a hazel
// stake with a strip of the owner's cloth. Size 1, about 0.75 tall.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_bulb_a', 'Bloom Bulb, block-out A (great bulb)', 1, 0.75);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 53), { put, mat, rock, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b', { scale: [0.8, 0.8, 0.8] });
  const flesh = K.M.custom({ name: 'bo.bulbflesh', color: 0xb8c890, rough: 0.6 }), tunic = K.M.custom({ name: 'bo.tunic', color: 0x9a7a52, rough: 1, side: 'double' });
  const pr = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pr.push(new T.Vector2(Math.max(0.015, Math.sin(Math.pow(t, 0.8) * PI) * 0.26 * (1 - 0.6 * t * t)), t * 0.6 - 0.08)); }
  put(new T.LatheGeometry(pr, 10), flesh);
  // the tunic: papery shards over the lower half, peeled out at the top
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, x = Math.cos(a), z = Math.sin(a); put(quad([x * 0.27, 0.02, z * 0.27], [Math.cos(a + 0.8) * 0.27, 0.02, Math.sin(a + 0.8) * 0.27], [Math.cos(a + 0.7) * 0.3, 0.3, Math.sin(a + 0.7) * 0.3], [x * 0.33, 0.34 + hash(i, 1) * 0.08, z * 0.33]), tunic); }
  put(limb([[0, 0.5, 0], [0.02, 0.62, 0.01], [-0.01, 0.75, 0.02]], 0.035, 0.012, 5, 3), K.M.custom({ name: 'bo.shoot', color: 0x7a9a40, rough: 0.8 }));
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; put(limb([[Math.cos(a) * 0.2, 0.03, Math.sin(a) * 0.2], [Math.cos(a) * 0.36, 0.02, Math.sin(a) * 0.36], [Math.cos(a + 0.2) * 0.48, 0, Math.sin(a + 0.2) * 0.48]], 0.025, 0.008, 4, 3), mat('bone')); }
  // the Bloom spreading: tiny flowers in drifts
  for (let i = 0; i < 40; i++) { const a = hash(i, 5) * TAU, r = 0.3 + hash(i, 6) * 0.15; put(new T.SphereGeometry(0.018, 4, 3), K.M.custom({ name: 'bo.flower' + (i % 3), color: [0xe8e0f0, 0xd0a8e0, 0xf0e8a0][i % 3], rough: 0.8 }), { pos: [Math.cos(a) * r, 0.02, Math.sin(a) * r] }); }
  put(pole([0.3, 0, 0.18], [0.32, 0.5, 0.2], 0.012), mat('wood'));
  put(quad([0.32, 0.49, 0.2], [0.36, 0.49, 0.22], [0.42, 0.2, 0.3], [0.38, 0.2, 0.28]), team());
  put(patch(0.45), mat('earth'), { pos: [0, 0.006, 0] });
}
