// Heartwood Shrine block-out A, the split oak: an immensely old, squat, hollowing oak, stag-headed (bare silver dead
// limbs standing through a low broad crown), its bole split open in a tall pointed vesica with thick woundwood lips;
// inside, the heartwood glows amber, its rings alive with light. Ribbons and strips of the owner's cloth hang thick from
// the low boughs (a clootie tree: real offerings tied to a sacred tree). Size 3, crown top about 1.95, dead limbs 2.4.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_shrine_a', 'Heartwood Shrine, block-out A (split stag-headed oak)', 3, 2.4);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 63), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const bark = K.M.custom({ name: 'bo.oakbark', color: 0x5a4c3e, rough: 1 }), silver = K.M.custom({ name: 'bo.silver', color: 0xa8a49a, rough: 0.9 }), leaf = K.M.custom({ name: 'bo.oakleaf', color: 0x7a7a30, rough: 0.9 });
  for (const s of [-1, 1]) { put(limb([[s * 0.32, 0, -0.1], [s * 0.4, 0.5, -0.12], [s * 0.32, 1.0, -0.12], [s * 0.2, 1.3, -0.1]], 0.42, 0.3, 8, 6), bark);
    put(limb([[s * 0.12, 0.1, 0.3], [s * 0.15, 0.6, 0.32], [s * 0.1, 1.15, 0.24]], 0.08, 0.05, 6, 4), mat('barkL')); }
  // the amber heartwood in the split
  put(new T.SphereGeometry(0.2, 8, 6).scale(0.7, 2.6, 0.4), K.M.custom({ name: 'bo.amber', color: 0xd8902a, emissive: 0xffa040, glow: 0.6, night: 1.8, rough: 0.5 }), { pos: [0, 0.62, 0.18] });
  // the low broad crown in masses, the dead silver limbs through it
  for (const [x, y, z, r] of [[-0.75, 1.45, 0.1, 0.5], [0.75, 1.5, 0.0, 0.5], [0, 1.7, -0.3, 0.55], [-0.3, 1.55, 0.45, 0.4], [0.4, 1.45, 0.5, 0.38]]) put(new T.IcosahedronGeometry(r, 1).scale(1, 0.55, 1), leaf, { pos: [x, y, z] });
  for (const [x, z, h] of [[-0.15, -0.1, 2.4], [0.25, 0.0, 2.25], [0.05, -0.35, 2.3]]) put(limb([[x * 0.5, 1.25, z * 0.5 - 0.1], [x, 1.8, z - 0.1], [x * 1.3, h, z - 0.1]], 0.07, 0.02, 5, 4), silver);
  // low boughs spreading to the edges, hung with cloths
  for (const [a, l] of [[0.3, 1.25], [2.8, 1.2], [1.4, 1.1]]) { const e = [Math.cos(a) * l, 1.05, Math.sin(a) * l * 0.9]; put(limb([[0, 1.0, -0.1], [e[0] * 0.6, 1.1, e[2] * 0.6], e], 0.1, 0.04, 5, 4), bark);
    for (let i = 0; i < 5; i++) { const t = 0.4 + i * 0.12, x = e[0] * t, z = e[2] * t, y = 1.08, l2 = 0.25 + hash(i, a * 10 | 0) * 0.3; put(quad([x - 0.025, y, z], [x + 0.025, y, z], [x + 0.03, y - l2, z + 0.01], [x - 0.02, y - l2, z + 0.01]), i % 2 ? team() : mat('hide')); } }
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.2; put(limb([[Math.cos(a) * 0.4, 0.25, Math.sin(a) * 0.35], [Math.cos(a) * 0.8, 0.05, Math.sin(a) * 0.7], [Math.cos(a) * 1.1, 0, Math.sin(a) * 0.95]], 0.12, 0.03, 5, 4), bark); }
  put(patch(1.3), mat('moss'), { pos: [0, 0.005, 0] });
}
