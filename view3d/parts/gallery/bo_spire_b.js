// Ancient Spire block-out B, the beacon stump: the broken stump of an old round tower of huge fitted blocks (like a
// Bronze Age broch), a stair spiralling round its outside, on its broken top an ancient bronze cradle of hoops (an
// armillary) holding the crystal lens, which burns in the holder's colour when held; ivy and moss on its foot. Size 2,
// lens top about 2.5.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_spire_b', 'Ancient Spire, block-out B (beacon stump)', 2, 2.5);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 70), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const lime = K.M.custom({ name: 'bo.lime', color: 0xb8b0a0, rough: 1 }), bronze = K.M.custom({ name: 'bo.verdigris', color: 0x5a8a74, rough: 0.6, metal: 0.4 });
  const pr = []; for (let i = 0; i <= 6; i++) { const t = i / 6; pr.push(new T.Vector2(0.55 - 0.12 * t, t * 1.75)); }
  put(new T.LatheGeometry(pr, 10), lime);
  for (let i = 0; i < 4; i++) put(new T.TorusGeometry(0.56 - i * 0.03, 0.02, 3, 12), mat('rockD'), { pos: [0, 0.4 + i * 0.4, 0], rot: [PI / 2, 0, 0] });
  // the broken top: a few blocks missing
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; put(slab(0.2, 0.15 + hash(i, 1) * 0.15, 0.14, { y0: 1.75, seed: i }), lime, { pos: [Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38], rot: [0, -a, 0] }); }
  // the stair round its outside
  for (let i = 0; i < 12; i++) { const a = PI / 2 + i * 0.5, y = 0.1 + i * 0.13; put(slab(0.22, 0.06, 0.18, { seed: 30 + i }), lime, { pos: [Math.cos(a) * 0.64, y, Math.sin(a) * 0.64], rot: [0, -a, 0] }); }
  // the armillary and the lens
  for (let i = 0; i < 3; i++) put(new T.TorusGeometry(0.25, 0.015, 3, 16), bronze, { pos: [0, 2.2, 0], rot: [i * PI / 3, i * 0.9, 0] });
  put(limb([[0, 1.75, 0], [0, 2.0, 0]], 0.04, 0.03, 4, 2), bronze);
  put(new T.SphereGeometry(0.14, 10, 8).scale(1, 1, 0.45), team(), { pos: [0, 2.2, 0] });
  for (let i = 0; i < 6; i++) put(limb([[-0.45 + i * 0.12, 0, 0.42], [-0.45 + i * 0.12, 0.7 + hash(i, 3) * 0.3, 0.45]], 0.04, 0.025, 3, 2), mat('leaf'));
  put(patch(0.85), mat('earth'), { pos: [0, 0.004, 0] });
}
