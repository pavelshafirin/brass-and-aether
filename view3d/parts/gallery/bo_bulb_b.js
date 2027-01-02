// Bloom Bulb block-out B, the seed head: a giant poppy- or lotus-like seed capsule on a short thick stem, ribbed, its
// crown of stigmatic rays on top; pores round the rim from which the Bloom's seed drifts; runners creep out from its
// foot into the ground and sprout. Stake and cloth in the owner's colour. Size 1, about 0.9 tall.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_bulb_b', 'Bloom Bulb, block-out B (seed head)', 1, 0.9);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 54), { put, mat, rock, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b', { scale: [0.8, 0.8, 0.8] });
  const pod = K.M.custom({ name: 'bo.capsule', color: 0x8aa058, rough: 0.7 }), stem = K.M.custom({ name: 'bo.stem', color: 0x6a8040, rough: 0.8 });
  put(limb([[0, 0, 0], [0.03, 0.25, 0], [0, 0.45, 0.02]], 0.07, 0.05, 6, 3), stem);
  const pr = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pr.push(new T.Vector2(Math.max(0.02, Math.sin(t * PI) * 0.22 + 0.03), 0.42 + t * 0.38)); }
  const g = new T.LatheGeometry(pr, 12); { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(z, x), r = 1 + 0.08 * Math.cos(a * 8); P.setXYZ(i, x * r, P.getY(i), z * r); } }
  put(g, pod);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; put(limb([[0, 0.81, 0], [Math.cos(a) * 0.1, 0.84, Math.sin(a) * 0.1], [Math.cos(a) * 0.17, 0.8, Math.sin(a) * 0.17]], 0.018, 0.01, 4, 2), K.M.custom({ name: 'bo.ray', color: 0x5a6a30, rough: 0.8 })); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.2; put(new T.SphereGeometry(0.02, 4, 3), mat('cave'), { pos: [Math.cos(a) * 0.17, 0.76, Math.sin(a) * 0.17] }); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.5, e = [Math.cos(a) * 0.48, 0, Math.sin(a) * 0.48]; put(limb([[0, 0.05, 0], [Math.cos(a) * 0.25, 0.04, Math.sin(a) * 0.25], e], 0.025, 0.012, 4, 3), stem); put(new T.ConeGeometry(0.04, 0.1, 5), stem, { pos: [e[0], 0.05, e[2]] }); }
  put(pole([-0.3, 0, 0.2], [-0.32, 0.5, 0.22], 0.012), mat('wood'));
  put(quad([-0.32, 0.49, 0.22], [-0.28, 0.49, 0.24], [-0.2, 0.2, 0.3], [-0.24, 0.2, 0.28]), team());
  put(patch(0.45), mat('earth'), { pos: [0, 0.006, 0] });
}
