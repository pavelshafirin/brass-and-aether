// Quillspire block-out A, the watch pine: a tall, narrow, ancient monkey-puzzle-like conifer whose stiff branches
// stand in whorls, each clad in overlapping spine-tipped leaves; the top whorls curve up into a crown of long quills
// (the volley it hurls at aircraft). Its hidden eyes are owls: a colony nests in the knot-holes up the trunk, their
// eyes catching the light. The Court's watchers keep a small lookout platform lashed at mid-height, with a cloth in
// the owner's colour. Size 2, about 2.7 tall.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_quill_a', 'Quillspire, block-out A (watch pine)', 2, 2.7);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 51), { put, mat, rock, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const bark = K.M.custom({ name: 'bo.pinebark', color: 0x6a5a48, rough: 1 }), needle = K.M.custom({ name: 'bo.araucaria', color: 0x34502c, rough: 0.9 }), quill = K.M.custom({ name: 'bo.quill', color: 0xcfc6ae, rough: 0.7 });
  put(limb([[0, 0, 0], [0.02, 0.9, 0], [-0.01, 1.8, 0.01], [0, 2.45, 0]], 0.17, 0.06, 8, 6), bark);
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3; put(limb([[Math.cos(a) * 0.1, 0.15, Math.sin(a) * 0.1], [Math.cos(a) * 0.35, 0.03, Math.sin(a) * 0.35], [Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55]], 0.07, 0.02, 5, 3), bark); }
  // whorls of stiff upturned branches, shorter toward the top, each a rope of spiny leaves
  for (let w = 0; w < 6; w++) { const y = 1.05 + w * 0.26, n = 5, L = 0.62 - w * 0.08;
    for (let i = 0; i < n; i++) { const a = i / n * TAU + w * 0.6, x = Math.cos(a), z = Math.sin(a);
      put(limb([[x * 0.06, y, z * 0.06], [x * L * 0.6, y + 0.02, z * L * 0.6], [x * L, y + 0.18 + w * 0.02, z * L]], 0.06, 0.035, 6, 4), needle); } }
  // the crown of quills: long pale spines fanning up from the top
  for (let i = 0; i < 26; i++) { const a = hash(i, 1) * TAU, t = hash(i, 2), r = 0.05 + t * 0.2, h = 0.3 + hash(i, 3) * 0.35;
    const g = new T.ConeGeometry(0.014, h, 4).translate(0, h / 2, 0); put(g, quill, { pos: [Math.cos(a) * r, 2.35 + (1 - t) * 0.1, Math.sin(a) * r], rot: [Math.sin(a) * (0.2 + t * 0.6), 0, -Math.cos(a) * (0.2 + t * 0.6)] }); }
  // owl holes up the trunk, eyes catching the light
  for (const [y, a] of [[0.7, 1.4], [1.25, 2.4], [1.6, 0.9], [0.95, 0.4]]) { const x = Math.cos(a) * 0.15, z = Math.sin(a) * 0.15;
    put(new T.SphereGeometry(0.06, 6, 4).scale(0.6, 1, 0.4), mat('cave'), { pos: [x, y, z], rot: [0, -a + PI / 2, 0] });
    for (const s of [-1, 1]) put(new T.SphereGeometry(0.012, 4, 3), glow(0xffd070, 0.8, 2), { pos: [x * 1.12 + s * 0.02 * Math.sin(a), y + 0.01, z * 1.12 - s * 0.02 * Math.cos(a)] }); }
  // the watchers' lookout: a small lashed platform at 1.0 on the front, a ladder of poles, the owner's cloth
  put(new T.CylinderGeometry(0.34, 0.34, 0.04, 8, 1, false, -0.6, 1.9), mat('wood'), { pos: [0, 0.98, 0] });
  for (let i = 0; i < 5; i++) { const a = -0.6 + i / 4 * 1.9; put(pole([Math.sin(a) * 0.33, 1.0, Math.cos(a) * 0.33], [Math.sin(a) * 0.33, 1.25, Math.cos(a) * 0.33], 0.012), mat('wood')); }
  put(pole([0.12, 0, 0.55], [0.08, 1.0, 0.3], 0.015), mat('wood')); put(pole([-0.12, 0, 0.55], [-0.12, 1.0, 0.3], 0.015), mat('wood'));
  put(quad([-0.25, 1.22, 0.24], [0.25, 1.22, 0.24], [0.27, 0.92, 0.3], [-0.23, 0.92, 0.3]), team());
  put(quad([0.15, 1.9, 0.08], [0.2, 1.9, 0.12], [0.3, 1.45, 0.2], [0.24, 1.45, 0.16]), team());
  put(patch(0.8), mat('earth'), { pos: [0, 0.006, 0] });
  for (let i = 0; i < 4; i++) { const a = i * 1.7; put(rock(0.09, 0.06, 0.08, { sit: true }), mat('rock'), { pos: [Math.cos(a) * 0.6, 0, Math.sin(a) * 0.55] }); }
}
