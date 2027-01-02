// Dragon Roost block-out A, the scorched crag: a broad crag whose summit is a ledge worn smooth by something vast
// lying on it; its faces streaked black where fire has run down them, deep claw gouges in its lip; in a bowl scraped
// in the top, a nest of shattered rock and charred whole tree trunks holding the egg, dark and scaled, veined in the
// owner's colour; shed scales the size of shields lie round its foot with the bones of large prey (an ox's ribs and
// skull, a stag's antlers). Briars and the Court's cloths bind two old standing stones at the foot. Size 3, egg top 1.6.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_roost_a', 'Dragon Roost, block-out A (scorched crag)', 3, 1.7);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 67), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const soot = K.M.custom({ name: 'bo.soot', color: 0x2a2624, rough: 1 }), scale = K.M.custom({ name: 'bo.scale', color: 0x3a3a34, rough: 0.5, metal: 0.3 }), egg = K.M.custom({ name: 'bo.egg', color: 0x2a2a28, rough: 0.45, metal: 0.2 });
  // the crag: a broad flat-topped mass, scorched streaks down its front
  put(rock(1.0, 0.85, 0.85, { sit: true, rough: 0.35, detail: 2 }), mat('rock'), { pos: [0, 0, -0.2] }); put(rock(0.45, 0.45, 0.4, { sit: true }), mat('rockD'), { pos: [-0.75, 0, 0.35] }); put(rock(0.4, 0.35, 0.4, { sit: true }), mat('rock'), { pos: [0.8, 0, 0.3] });
  put(rock(0.78, 0.1, 0.68, { rough: 0.25, detail: 2 }), mat('rockL'), { pos: [0.05, 0.8, -0.25] });   // the ledge, worn smooth
  for (let i = 0; i < 6; i++) put(quad([-0.9 + i * 0.35, 0.8, 0.76], [-0.78 + i * 0.35, 0.8, 0.77], [-0.74 + i * 0.35, 0.1 + hash(i, 1) * 0.3, 0.78], [-0.88 + i * 0.35, 0.15, 0.77]), soot);
  for (let i = 0; i < 4; i++) put(limb([[-0.5 + i * 0.1, 0.85, 0.6], [-0.45 + i * 0.1, 0.6, 0.78]], 0.02, 0.012, 3, 2), mat('cave'));
  // the nest: charred trunks and rock shards in a ring, the egg
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, x = Math.cos(a) * 0.55, z = -0.25 + Math.sin(a) * 0.5; put(limb([[x - Math.sin(a) * 0.35, 0.9, z + Math.cos(a) * 0.3], [x + Math.sin(a) * 0.35, 1.0, z - Math.cos(a) * 0.3]], 0.08, 0.06, 5, 2), soot); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.3; put(new T.TetrahedronGeometry(0.14, 0), mat('rockD'), { pos: [Math.cos(a) * 0.42, 0.95, -0.25 + Math.sin(a) * 0.38], rot: [i, i * 2, 0] }); }
  put(new T.SphereGeometry(0.37, 10, 8).scale(1, 1.45, 1), egg, { pos: [0, 1.05, -0.25] });
  for (let i = 0; i < 4; i++) put(limb([[Math.cos(i * 1.6) * 0.3, 0.95, -0.25 + Math.sin(i * 1.6) * 0.3], [Math.cos(i * 1.6 + 0.3) * 0.36, 1.2, -0.25 + Math.sin(i * 1.6 + 0.3) * 0.36], [Math.cos(i * 1.6 + 0.6) * 0.2, 1.5, -0.25 + Math.sin(i * 1.6 + 0.6) * 0.2]], 0.015, 0.01, 3, 3), team());
  // shed scales and prey bones at the foot
  for (let i = 0; i < 7; i++) { const a = PI / 2 + (hash(i, 3) - 0.5) * 2.4, r = 1.05 + hash(i, 4) * 0.25; put(new T.CircleGeometry(0.13, 6).rotateX(-PI / 2 + 0.3), scale, { pos: [Math.cos(a) * r, 0.04, Math.sin(a) * r * 0.9], rot: [0, a, 0] }); }
  for (let i = 0; i < 5; i++) put(limb([[0.6 + i * 0.07, 0.02, 0.85], [0.68 + i * 0.07, 0.22, 0.95], [0.72 + i * 0.07, 0.04, 1.08]], 0.02, 0.015, 3, 3), mat('bone'));
  put(new T.SphereGeometry(0.12, 6, 4).scale(1.6, 0.8, 1), mat('bone'), { pos: [-0.7, 0.07, 1.0] });
  for (const s of [-1, 1]) put(limb([[-0.7 + s * 0.08, 0.1, 0.95], [-0.7 + s * 0.25, 0.3, 0.9], [-0.7 + s * 0.3, 0.45, 0.95]], 0.02, 0.01, 3, 3), mat('bone'));
  // two old standing stones at the foot bound with briars and the owner's cloth
  for (const s of [-1, 1]) { put(slab(0.24, 1.0, 0.18, { y0: 0, seed: 10 + s }), mat('stone'), { pos: [s * 1.1, 0, 0.75], rot: [0, s * 0.4, s * 0.06] }); put(new T.CylinderGeometry(0.16, 0.16, 0.12, 8, 1, true), team(), { pos: [s * 1.1, 0.6, 0.75] }); }
  put(patch(1.15), mat("ash"), { pos: [0, 0.005, 0] });
}
