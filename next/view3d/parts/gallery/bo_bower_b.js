// Nightshade Bower block-out B, the dark arbour: a hollow in a thicket of blackthorn and yew trained over into a long
// low covered walk (a real pleached tunnel arbour) that curls round into a closed shadowed heart, so no light reaches
// the middle; the way in is a low dark arch hung with a veil in the owner's colour; nightshade and belladonna on the
// outside; mist. Size 3, about 1.6 tall, long and low.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_bower_b', 'Nightshade Bower, block-out B (dark arbour)', 3, 1.7);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 66), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const thicket = K.M.custom({ name: 'bo.thicket', color: 0x24281e, rough: 0.9 }), arch = K.M.custom({ name: 'bo.blackthorn', color: 0x2a2220, rough: 1 });
  // the thicket mass: a ring, higher at the back
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, r = 0.85, h = 0.8 + 0.6 * (1 - Math.max(0, Math.sin(a))) ; put(new T.IcosahedronGeometry(0.5, 1).scale(1, h / 0.8, 1), thicket, { pos: [Math.cos(a) * r, h * 0.45, Math.sin(a) * r * 0.9] }); }
  put(new T.IcosahedronGeometry(0.7, 1).scale(1, 0.9, 1), thicket, { pos: [0, 0.75, -0.1] });
  // the tunnel arch at the front: hoops
  for (let i = 0; i < 4; i++) { const z = 0.75 + i * 0.13; put(new T.TorusGeometry(0.32, 0.025, 3, 10, PI), arch, { pos: [0.1 * i, 0, z] }); }
  put(quad([-0.3, 0.32, 1.25], [0.6, 0.32, 1.25], [0.6, 0, 1.25], [-0.3, 0, 1.25]).translate(0, 0, 0), mat('cave'));
  put(quad([-0.25, 0.3, 1.27], [0.25, 0.3, 1.27], [0.25, 0.02, 1.29], [-0.25, 0.02, 1.29]), team());
  put(quad([-0.4, 0.95, 1.05], [0.5, 0.95, 1.05], [0.45, 0.6, 1.15], [-0.35, 0.6, 1.15]), team());
  for (let i = 0; i < 14; i++) { const a = hash(i, 3) * TAU; put(new T.SphereGeometry(0.03, 4, 3), K.M.custom({ name: 'bo.berry', color: 0x201828, rough: 0.4 }), { pos: [Math.cos(a) * 1.1, 0.4 + hash(i, 4) * 0.8, Math.sin(a) * 1.0] }); }
  put(patch(1.15), K.M.custom({ name: 'bo.mist', color: 0x6a5a80, rough: 1 }), { pos: [0, 0.006, 0] });
}
