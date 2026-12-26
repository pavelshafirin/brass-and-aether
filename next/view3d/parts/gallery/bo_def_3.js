// Ground defence block-out 3: the briar thicket. A dense mound of giant blackthorn canes, as thick as a wrist and
// taller than a man, arching over and through each other round an old standing stone; three long canes reared
// back over the top, loaded like whips, their tips clustered with thorns as long as a hand. All plant, no face.
// The thicket's top (the reared canes) turns to aim.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = Object.assign(boMeta('bo_def_3', 'Ground defence, block-out 3 (briar thicket)', 2, 1.6), { aim: [{ bone: 'whips', share: 1 }] });
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 33), { put, mat, rock, slab, limb, pole, quad, patch, T, hash } = k;
  K.bone('b'); K.bone('whips', { pos: [0, 0.2, 0] });
  // ---- the old standing stone in the middle, leaning a little
  put(slab(0.32, 1.15, 0.24, { y0: 0, seed: 7, rough: 0.05 }), mat('stone'), { rot: [0.06, 0.4, -0.05] });
  // ---- arching canes: from the ground at one side, over, down at the other; thorns along them
  for (let i = 0; i < 14; i++) {
    const a = hash(i, 1) * TAU, r0 = 0.15 + hash(i, 2) * 0.55, a1 = a + 1.2 + hash(i, 3) * 1.6, r1 = 0.3 + hash(i, 4) * 0.45, h = 0.5 + hash(i, 5) * 0.55;
    const p0 = [Math.cos(a) * r0, 0, Math.sin(a) * r0], p2 = [Math.cos(a1) * r1, 0, Math.sin(a1) * r1], p1 = [(p0[0] + p2[0]) * 0.6, h, (p0[2] + p2[2]) * 0.6];
    put(limb([p0, [p0[0] * 0.9 + p1[0] * 0.1, h * 0.6, p0[2] * 0.9 + p1[2] * 0.1], p1, [p2[0] * 0.9 + p1[0] * 0.1, h * 0.5, p2[2] * 0.9 + p1[2] * 0.1], p2], 0.035, 0.018, 4, 6), mat('cane'));
    for (let t = 0; t < 2; t++) { const q = t ? p1 : [(p0[0] + p1[0]) / 2, h * 0.75, (p0[2] + p1[2]) / 2]; put(new T.ConeGeometry(0.014, 0.1, 3), mat('thorn'), { pos: q, rot: [hash(i, t + 7) * 2 - 1, 0, hash(i, t + 9) * 2 - 1] }); }
  }
  // sparse dark leaves in clumps
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, r = 0.35 + hash(i, 11) * 0.3; put(rock(0.14, 0.08, 0.12, { detail: 0 }), mat('mossD'), { pos: [Math.cos(a) * r, 0.45 + hash(i, 12) * 0.4, Math.sin(a) * r] }); }
  // ---- the three loaded whips: reared back over the top, tips forward, clustered with thorns
  for (const s of [-1, 0, 1]) {
    const pts = [[s * 0.2, 0, -0.25], [s * 0.25, 0.7, -0.45], [s * 0.2, 1.25, -0.25], [s * 0.15, 1.45, 0.15], [s * 0.1, 1.35, 0.45]];
    put(limb(pts, 0.05, 0.02, 5, 8), mat('cane'), { bone: 'whips', pos: [0, -0.2, 0] });
    for (let t = 0; t < 4; t++) put(new T.ConeGeometry(0.02, 0.16, 3).rotateX(PI / 2 + (t - 1.5) * 0.4), mat('thorn'), { bone: 'whips', pos: [s * 0.1 + (t - 1.5) * 0.03, 1.15, 0.48] });
  }
  // dead leaves and a few thorns on the ground round it
  put(patch(0.8), mat('mud'), { pos: [0, 0.006, 0] });
}
