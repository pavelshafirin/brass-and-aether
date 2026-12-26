// Dragon Roost block-out B, the burnt ring: a ring of old standing stones round a hollow where the ground has been
// burned to slag and glass; the stones nearest the middle slumped and blackened by heat, deep claw marks raked down
// two of them, one stone smooth and polished where a huge flank has rubbed it for years; the egg in a pit of embers
// in the middle, its shell dark and scaled, veined in the owner's colour; a shed scale or two and a great curled
// sloughed horn sheath; the bones of large prey round the rim. Cloth in the owner's colour on the two gate stones.
// Size 3, egg top 1.6.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_roost_b', 'Dragon Roost, block-out B (burnt ring)', 3, 1.7);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 68), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const soot = K.M.custom({ name: 'bo.soot', color: 0x2a2624, rough: 1 }), slag = K.M.custom({ name: 'bo.slag', color: 0x1c1a1a, rough: 0.3, metal: 0.2 }), egg = K.M.custom({ name: 'bo.egg', color: 0x2a2a28, rough: 0.45, metal: 0.2 }), scale = K.M.custom({ name: 'bo.scale', color: 0x3a3a34, rough: 0.5, metal: 0.3 });
  put(patch(1.0), slag, { pos: [0, 0.01, -0.05] });
  put(rock(0.75, 0.18, 0.7, { sit: true }), mat('mud'), { pos: [0, 0, -0.05] });
  for (let i = 0; i < 8; i++) { const a = PI / 2 + 0.4 + i / 8 * (TAU - 0.8), r = 1.12, x = Math.cos(a) * r, z = Math.sin(a) * r * 0.95, h = 0.8 + hash(i, 1) * 0.6, tilt = 0.15 + hash(i, 2) * 0.2;
    put(slab(0.3, h, 0.2, { y0: 0, seed: i, rough: 0.12 }), i % 3 === 1 ? soot : mat('stone'), { pos: [x, 0, z], rot: [Math.sin(a) * tilt, -a + PI / 2, -Math.cos(a) * tilt] });
    if (i === 2 || i === 5) for (let c = 0; c < 3; c++) put(quad([x - 0.08 + c * 0.06, h * 0.9, z], [x - 0.06 + c * 0.06, h * 0.9, z], [x - 0.02 + c * 0.06, h * 0.3, z], [x - 0.04 + c * 0.06, h * 0.3, z]).translate(-Math.cos(a) * 0.11, 0, -Math.sin(a) * 0.11), mat('cave')); }
  // gate stones with cloth
  for (const s of [-1, 1]) { put(slab(0.26, 0.9, 0.2, { y0: 0, seed: 20 + s }), mat('stone'), { pos: [s * 0.5, 0, 1.05] }); put(quad([s * 0.5 - 0.12, 0.85, 1.16], [s * 0.5 + 0.12, 0.85, 1.16], [s * 0.5 + 0.12, 0.3, 1.18], [s * 0.5 - 0.12, 0.3, 1.18]), team()); }
  // the egg in embers
  put(new T.SphereGeometry(0.37, 10, 8).scale(1, 1.45, 1), egg, { pos: [0, 0.62, -0.05] });
  for (let i = 0; i < 4; i++) put(limb([[Math.cos(i * 1.6) * 0.3, 0.35, -0.05 + Math.sin(i * 1.6) * 0.3], [Math.cos(i * 1.6 + 0.3) * 0.36, 0.7, -0.05 + Math.sin(i * 1.6 + 0.3) * 0.36], [Math.cos(i * 1.6 + 0.6) * 0.2, 1.05, -0.05 + Math.sin(i * 1.6 + 0.6) * 0.2]], 0.015, 0.01, 3, 3), team());
  for (let i = 0; i < 12; i++) { const a = hash(i, 5) * TAU, r = 0.35 + hash(i, 6) * 0.15; put(new T.SphereGeometry(0.04, 4, 3), glow(0xff6a20, 0.6, 1.6), { pos: [Math.cos(a) * r, 0.17, -0.05 + Math.sin(a) * r] }); }
  // the sloughed horn sheath and shed scales, prey bones
  put(limb([[0.7, 0.05, 0.4], [0.85, 0.15, 0.55], [0.8, 0.35, 0.7], [0.65, 0.4, 0.75]], 0.09, 0.02, 6, 6), mat('boneD'));
  for (let i = 0; i < 4; i++) put(new T.CircleGeometry(0.13, 6).rotateX(-PI / 2 + 0.3), scale, { pos: [-0.6 + i * 0.2, 0.04, 0.55 + hash(i, 7) * 0.2], rot: [0, i, 0] });
  for (let i = 0; i < 5; i++) put(limb([[-0.9 + i * 0.07, 0.02, -0.3], [-0.85 + i * 0.07, 0.2, -0.2], [-0.8 + i * 0.07, 0.04, -0.08]], 0.02, 0.015, 3, 3), mat('bone'));
  put(patch(1.35), mat('ash'), { pos: [0, 0.004, 0] });
}
