// Ground defence block-out (the owner's pick, C4 made a tree): an old stunted storm-struck oak, stag-headed, its
// trunk split by an old lightning scar and closed again round a great raw crystal that shows through the wood, the
// bark healed in thick lips round it; roots clutching three rune stones; the upper boughs bare, silver and
// antler-like, curving in round a point over the crown where the charge gathers (the muzzle). Veins of light along
// the scar. The boughs lean a little toward the target (aim). Size 2, about 1.9 tall.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = Object.assign(boMeta('bo_stormtree', 'Ground defence, block-out (storm-struck tree)', 2, 1.95), { aim: [{ bone: 'boughs', share: 1 }] });
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 41), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b'); K.bone('boughs', { pos: [0, 1.05, -0.02] });
  const bark = K.M.custom({ name: 'bo.oakbark', color: 0x5a4c3e, rough: 1 }), silver = K.M.custom({ name: 'bo.silver', color: 0xa8a49a, rough: 0.9 });
  // ---- the trunk: two halves either side of the scar, squat and buttressed, the healed lips rolled round the crystal
  for (const s of [-1, 1]) {
    put(limb([[s * 0.2, 0, 0], [s * 0.24, 0.45, -0.02], [s * 0.2, 0.85, -0.04], [s * 0.12, 1.1, -0.02]], 0.26, 0.15, 7, 5), bark);
    put(limb([[s * 0.07, 0.15, 0.2], [s * 0.08, 0.55, 0.22], [s * 0.06, 0.95, 0.16]], 0.06, 0.04, 5, 4), mat('barkL'));   // the healed lip
  }
  // the crystal in the split, showing between the lips; the veins of light up the scar
  put(new T.OctahedronGeometry(0.22, 0).scale(0.8, 2.6, 0.7), K.M.custom({ name: 'bo.crystal', color: 0x9fd8e8, emissive: 0x7fd8ff, glow: 0.25, rough: 0.3 }), { pos: [0, 0.55, 0.08], rot: [0.08, 0.3, 0.05] });
  for (const s of [-1, 1]) put(limb([[s * 0.05, 0.25, 0.25], [s * 0.04, 0.6, 0.25], [s * 0.02, 1.0, 0.18]], 0.012, 0.008, 3, 3), glow(0x9fe8ff, 0.8, 2.5));
  // ---- roots clutching three rune stones (team paint on them)
  for (let i = 0; i < 3; i++) { const a = -PI / 2 + (i - 1) * 2.1, x = Math.cos(a) * 0.62, z = -Math.sin(a) * 0.62;
    put(slab(0.24, 0.32, 0.18, { y0: 0, seed: 3 + i }), mat('stone'), { pos: [x, 0, z], rot: [0, -a, 0] });
    put(quad([x - 0.05, 0.25, z + 0.1], [x + 0.05, 0.25, z + 0.1], [x + 0.05, 0.12, z + 0.1], [x - 0.05, 0.12, z + 0.1]), team(), { rot: [0, 0, 0] });
    put(limb([[Math.cos(a) * 0.2, 0.2, -Math.sin(a) * 0.2], [x * 0.75, 0.3, z * 0.75], [x, 0.36, z], [x * 1.12, 0.05, z * 1.12]], 0.07, 0.025, 5, 5), bark); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.5; put(limb([[Math.cos(a) * 0.2, 0.2, Math.sin(a) * 0.2], [Math.cos(a) * 0.5, 0.06, Math.sin(a) * 0.5], [Math.cos(a) * 0.72, 0, Math.sin(a) * 0.72]], 0.08, 0.02, 5, 4), bark); }
  // ---- the bare silver boughs: antler-like, curving in round the gathering point at 1.9
  const G = [0, 0.85, 0.05];
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3, x = Math.cos(a), z = Math.sin(a);
    const pts = [[x * 0.12, 0, z * 0.1], [x * 0.45, 0.35, z * 0.38], [x * 0.55, 0.7, z * 0.45], [x * 0.3, 0.92, z * 0.25]];
    put(limb(pts, 0.06, 0.015, 5, 6), silver, { bone: 'boughs' });
    put(limb([pts[2], [x * 0.75, 0.85, z * 0.6], [x * 0.7, 1.0, z * 0.5]], 0.022, 0.008, 4, 3), silver, { bone: 'boughs' });
  }
  // the gathering point (a faint spark here; the charge and the bolt are effects)
  put(new T.SphereGeometry(0.05, 6, 4), glow(0xd8f4ff, 0.6, 2), { bone: 'boughs', pos: G });
  // ---- cords and a cloth tied on the trunk and a lower bough (team)
  put(new T.CylinderGeometry(0.3, 0.3, 0.05, 9, 1, true), team(), { pos: [0, 0.78, -0.03], scale: [1.1, 1, 0.95] });
  put(quad([0.3, 0.8, 0.0], [0.36, 0.8, 0.05], [0.42, 0.45, 0.12], [0.34, 0.45, 0.08]), team());
  put(patch(0.85), mat('mud'), { pos: [0, 0.006, 0] });
}
