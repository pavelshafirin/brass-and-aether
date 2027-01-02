// Heartwood Shrine block-out B, the hollow yew: an ancient yew of the kind that outlives churches, its trunk long
// since hollowed into a ring of separate fluted stems round an open heart, the dark evergreen crown low and dense;
// inside the ring, an old altar stone where the heartwood of a fallen stem glows amber; cloths in the owner's colour
// tied round the stems and hung in the gap that is the way in. Size 3, about 2.0 tall.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_shrine_b', 'Heartwood Shrine, block-out B (hollow yew)', 3, 2.1);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 64), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const yew = K.M.custom({ name: 'bo.yewbark', color: 0x7a4a34, rough: 0.9 }), dark = K.M.custom({ name: 'bo.yewleaf', color: 0x24361e, rough: 0.9 });
  for (let i = 0; i < 7; i++) { const a = PI / 2 + 0.5 + i / 7 * (TAU - 1.0), r = 0.6, x = Math.cos(a) * r, z = Math.sin(a) * r;
    put(limb([[x * 1.15, 0, z * 1.15], [x, 0.6, z], [x * 0.85, 1.2, z * 0.85], [x * 1.2, 1.55, z * 1.2]], 0.17, 0.1, 6, 5), yew);
    if (i % 2 === 0) put(new T.CylinderGeometry(0.2, 0.2, 0.08, 8, 1, true), team(), { pos: [x, 0.7, z] }); }
  for (const [x, y, z, r] of [[0, 1.75, -0.1, 0.95], [-0.7, 1.5, 0.3, 0.6], [0.7, 1.5, 0.3, 0.6], [0, 1.45, -0.8, 0.6]]) put(new T.IcosahedronGeometry(r, 1).scale(1, 0.5, 1), dark, { pos: [x, y, z] });
  put(slab(0.5, 0.35, 0.3, { y0: 0, seed: 7 }), mat('stone'), { pos: [0, 0, -0.1] });
  put(limb([[-0.15, 0.38, -0.1], [0.15, 0.4, -0.05]], 0.07, 0.06, 6, 2), K.M.custom({ name: 'bo.amber', color: 0xd8902a, emissive: 0xffa040, glow: 0.6, night: 1.8, rough: 0.5 }));
  for (const s of [-1, 1]) put(quad([s * 0.2, 1.2, 0.62], [s * 0.32, 1.2, 0.6], [s * 0.3, 0.5, 0.66], [s * 0.2, 0.5, 0.66]), team());
  put(patch(1.3), mat('earth'), { pos: [0, 0.005, 0] });
}
