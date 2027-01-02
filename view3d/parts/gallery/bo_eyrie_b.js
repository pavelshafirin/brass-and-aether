// Skyroot Eyrie block-out B, the dead giant on the stack: a sea-stack-like pillar of rock with a huge lightning-killed
// snag of a tree on it, its bare limbs reaching out level; great stick nests (eagle and owl) built into every fork,
// the rock below streaked white with droppings; withy ladders and the owner's banners hung from the lowest limb. Size
// 3, about 2.7 tall.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_eyrie_b', 'Skyroot Eyrie, block-out B (dead giant on a rock stack)', 3, 2.7);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 62), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const sticks = K.M.custom({ name: 'bo.nest', color: 0x6a5238, rough: 1 }), white = K.M.custom({ name: 'bo.guano', color: 0xd8d4c8, rough: 1 });
  // the stack: three stacked slabs narrowing
  put(slab(1.5, 0.5, 1.2, { y0: 0, seed: 1, rough: 0.12 }), mat('rock'), { pos: [0, 0, -0.15] });
  put(slab(1.1, 0.45, 0.9, { y0: 0.5, seed: 2, rough: 0.12 }), mat('rockL'), { pos: [0.05, 0, -0.2], rot: [0, 0.3, 0] });
  put(slab(0.75, 0.3, 0.65, { y0: 0.95, seed: 3, rough: 0.12 }), mat('rock'), { pos: [0, 0, -0.2], rot: [0, -0.2, 0] });
  for (let i = 0; i < 4; i++) put(quad([-0.5 + i * 0.3, 1.0, 0.45], [-0.42 + i * 0.3, 1.0, 0.46], [-0.4 + i * 0.3, 0.3, 0.46], [-0.48 + i * 0.3, 0.3, 0.45]), white);
  // the dead giant
  put(limb([[0, 1.2, -0.2], [0.05, 1.7, -0.2], [-0.05, 2.3, -0.15], [0.02, 2.7, -0.2]], 0.22, 0.05, 7, 6), mat('dead'));
  const forks = [[1.55, 0.2, 0.75], [1.85, 2.4, 0.65], [2.15, 4.3, 0.55], [2.4, 1.2, 0.45]];
  forks.forEach(([y, a, l]) => { const e = [Math.cos(a) * l, y + 0.1, -0.2 + Math.sin(a) * l * 0.8];
    put(limb([[0, y, -0.2], [e[0] * 0.6, y + 0.05, -0.2 + (e[2] + 0.2) * 0.6], e], 0.07, 0.02, 5, 3), mat('dead'));
    put(new T.CylinderGeometry(0.32, 0.24, 0.22, 9, 1), sticks, { pos: [e[0] * 0.7, y + 0.12, -0.2 + (e[2] + 0.2) * 0.7] }); });
  put(quad([0.4, 1.55, 0.05], [0.6, 1.55, 0.1], [0.58, 0.95, 0.2], [0.4, 0.95, 0.15]), team());
  put(quad([-0.5, 1.85, 0.2], [-0.3, 1.85, 0.25], [-0.32, 1.25, 0.32], [-0.5, 1.25, 0.28]), team());
  put(pole([0.6, 0, 0.5], [0.45, 1.55, 0.1], 0.015), mat('wood')); put(pole([0.75, 0, 0.45], [0.6, 1.55, 0.05], 0.015), mat('wood'));
  put(patch(1.35), mat('earth'), { pos: [0, 0.005, 0] });
}
