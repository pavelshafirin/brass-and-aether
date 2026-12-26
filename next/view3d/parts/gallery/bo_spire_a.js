// Ancient Spire block-out A, the obelisk: a stepped plinth of three courses, a slender four-sided obelisk of pale
// limestone worn soft at the arrises, clamped with green bronze bands, glyphs spiralling up it, a crack patched with
// bronze; at its top a bronze claw of four talons holding a crystal lens, grey when unheld and burning in the holder's
// colour when held (shown held here). Older than both factions. Size 2, lens top about 2.6.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_spire_a', 'Ancient Spire, block-out A (obelisk and claw)', 2, 2.6);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 69), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const lime = K.M.custom({ name: 'bo.lime', color: 0xb8b0a0, rough: 1 }), bronze = K.M.custom({ name: 'bo.verdigris', color: 0x5a8a74, rough: 0.6, metal: 0.4 });
  for (let i = 0; i < 3; i++) put(slab(1.5 - i * 0.3, 0.1, 1.5 - i * 0.3, { y0: i * 0.1, seed: i, rough: 0.03 }), lime);
  const g = new T.CylinderGeometry(0.125 * Math.SQRT2, 0.2 * Math.SQRT2, 1.9, 4, 3); g.rotateY(PI / 4); put(g, lime, { pos: [0, 0.3 + 0.95, 0] });
  put(new T.ConeGeometry(0.125 * Math.SQRT2, 0.18, 4).rotateY(PI / 4), lime, { pos: [0, 2.29, 0] });
  for (const y of [0.55, 1.2, 1.8]) { const w = 0.4 - (y - 0.3) / 1.9 * 0.15; put(new T.BoxGeometry(w + 0.03, 0.05, w + 0.03), bronze, { pos: [0, y, 0] }); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; put(limb([[0, 2.3, 0], [Math.cos(a) * 0.14, 2.42, Math.sin(a) * 0.14], [Math.cos(a) * 0.16, 2.58, Math.sin(a) * 0.16], [Math.cos(a) * 0.08, 2.68, Math.sin(a) * 0.08]], 0.025, 0.01, 4, 4), bronze); }
  put(new T.SphereGeometry(0.15, 10, 8).scale(1, 1, 0.45), team(), { pos: [0, 2.52, 0] });
  for (let i = 0; i < 4; i++) put(limb([[0.3 + i * 0.1, 0.3, 0.5], [0.25 + i * 0.1, 0.6, 0.21]], 0.03, 0.02, 3, 2), mat('leaf'));
  put(patch(0.85), mat('earth'), { pos: [0, 0.004, 0] });
}
