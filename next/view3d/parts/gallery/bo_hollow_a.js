// Brood Hollow block-out A: the outcrop cave. A weathered limestone outcrop with a dark cave mouth facing the camera
// (set into a near-vertical face, the rock above stepped back so the mouth and the earth floor inside show from the
// game camera), an old oak leaning over it from behind with roots gripping the stone, moss and ferns down a wet seam to
// a small pool, a beaten path out of the mouth, bedding and gnawed bones just inside, six whelping scrapes in the lee
// of a low ledge on the right (the six charges), hides on a drying frame, a keeper's lean-to of poles and hide on the
// left. A person is 0.7 tiles: the mouth is 0.75 high, the outcrop 1.4.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_hollow_a', 'Brood Hollow, block-out A (outcrop cave)', 3, 1.9);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 11), { put, mat, rock, slab, limb, pole, quad, patch, strip, team, T } = k;
  K.bone('b');
  // ---- the outcrop: limestone in ledges, stepped back as it rises so the mouth and the floor inside show from above;
  // the mouth a gap 0.62 wide between the two front blocks, bridged by a lintel ledge flush with the face
  const L = [
    // [x, bottom, z, w, h, d, colour, yaw]
    [-0.78, 0, -0.3, 0.86, 0.48, 1.25, 'rock', 0.05], [0.76, 0, -0.32, 0.8, 0.44, 1.2, 'rock', -0.06], [0, 0, -0.78, 0.9, 0.46, 0.6, 'rockD', 0],
    [-0.66, 0.44, -0.42, 0.74, 0.36, 1.0, 'rockL', 0.08], [0.64, 0.42, -0.44, 0.7, 0.34, 0.92, 'rockL', -0.04], [0.02, 0.72, -0.02, 1.02, 0.2, 0.42, 'rock', 0.02],
    [-0.12, 0.82, -0.62, 1.3, 0.34, 0.86, 'rock', 0.1], [-0.38, 1.14, -0.7, 0.66, 0.24, 0.5, 'rockL', -0.12],
    [-1.12, 0, 0.42, 0.34, 0.22, 0.3, 'rockD', 0.5], [1.08, 0, 0.36, 0.3, 0.18, 0.26, 'rockD', -0.4],
  ];
  L.forEach(([x, y, z, w, h, d, m, yaw], i) => put(slab(w, h, d, { y0: y, seed: i * 9 }), mat(m), { pos: [x, 0, z], rot: [0, yaw, 0] }));
  // the cave: a dark chamber inside (back wall, floor) seen through the mouth
  put(new T.BoxGeometry(0.66, 0.74, 0.8), mat('cave'), { pos: [0, 0.37, -0.32] });
  put(patch(0.36, { sx: 1, sz: 1.4 }), mat('mud'), { pos: [0, 0.012, 0.08] });
  // bedding and gnawed bones just inside
  put(patch(0.2, { sx: 1.2, sz: 0.8 }), mat('straw'), { pos: [-0.1, 0.02, 0.02] });
  for (let i = 0; i < 6; i++) { const a = i * 1.7; put(pole([0, 0, 0], [Math.cos(a) * 0.12, 0.01, Math.sin(a) * 0.12], 0.012, 4), mat('bone'), { pos: [0.12 + Math.sin(i) * 0.06, 0.02, 0.1 + i * 0.03] }); }
  // ---- the path out of the mouth to the camera's edge
  put(strip([[0, 0.15], [0.08, 0.55], [0.2, 0.95], [0.3, 1.3]], 0.42), mat('path'), { pos: [0, 0.008, 0] });
  // ---- the old oak behind, leaning out over the outcrop's back, its roots gripping the ledges
  const base = [-0.55, 0, -1.12];
  put(limb([base, [-0.5, 0.6, -1.05], [-0.3, 1.25, -0.9], [0.0, 1.75, -0.85]], 0.17, 0.08, 6, 5), mat('bark'));
  put(limb([[-0.3, 1.25, -0.9], [-0.7, 1.6, -1.0], [-0.95, 1.75, -0.95]], 0.07, 0.035, 5, 3), mat('bark'));
  for (const [x, y, z, sx, sy, sz] of [[0.05, 1.9, -0.95, 0.55, 0.3, 0.42], [-0.8, 1.8, -1.05, 0.38, 0.24, 0.32], [0.5, 1.72, -1.05, 0.36, 0.22, 0.3]]) put(rock(sx, sy, sz, { detail: 0, rough: 0.5 }), mat('leaf'), { pos: [x, y, z] });
  for (const p of [[[-0.48, 0.15, -1.02], [-0.25, 0.9, -0.85], [0.1, 1.05, -0.55], [0.3, 0.95, -0.25]], [[-0.62, 0.1, -1.05], [-0.95, 0.5, -0.75], [-1.1, 0.48, -0.35], [-1.18, 0.05, -0.1]], [[-0.45, 0.05, -1.05], [0.1, 0.48, -1.05], [0.55, 0.5, -0.85], [0.95, 0.05, -0.75]]]) put(limb(p, 0.055, 0.022, 4, 5), mat('barkL'));
  // ---- the wet seam: moss down the right of the mouth to a small pool, ferns along it
  put(limb([[0.4, 0.8, 0.12], [0.44, 0.45, 0.28], [0.5, 0.1, 0.4]], 0.07, 0.06, 4, 3), mat('moss'));
  put(patch(0.22, { sx: 1.2, sz: 0.8 }), K.M.custom({ name: 'bo.water', color: 0x3a4a48, rough: 0.15 }), { pos: [0.58, 0.015, 0.55] });
  for (const [x, z, s] of [[0.32, 0.5, 1], [0.78, 0.42, 0.8], [0.62, 0.75, 0.9], [-0.42, 0.42, 0.8], [-0.68, -0.5, 1]]) for (let f = 0; f < 4; f++) { const a = f / 4 * TAU + x; put(quad([0, 0, 0], [Math.cos(a) * 0.04, 0, Math.sin(a) * 0.04], [Math.cos(a) * 0.2 * s, 0.14 * s, Math.sin(a) * 0.2 * s], [Math.cos(a + 0.4) * 0.12 * s, 0.1 * s, Math.sin(a + 0.4) * 0.12 * s]), mat('fern', { side: 'double' }), { pos: [x, 0, z] }); }
  for (const [x, y, z, s] of [[-0.62, 0.81, -0.1, 0.28], [0.5, 0.77, -0.15, 0.24], [0.1, 1.17, -0.35, 0.32], [-0.9, 0.49, 0.1, 0.2]]) put(rock(s, 0.04, s * 0.8, { detail: 0, rough: 0.3 }), mat('moss'), { pos: [x, y, z] });
  // ---- six whelping scrapes in the lee of a low ledge on the right (the charges: a pup curled in each, for now)
  put(slab(0.5, 0.2, 0.3, { y0: 0, seed: 60 }), mat('rockD'), { pos: [0.98, 0, 0.32] });
  for (let i = 0; i < 6; i++) { const x = 0.72 + (i % 3) * 0.2, z = 0.68 + Math.floor(i / 3) * 0.22 - (i % 3) * 0.06;
    put(new T.TorusGeometry(0.075, 0.025, 3, 7).rotateX(PI / 2), mat('straw'), { pos: [x, 0.02, z] });
    put(new T.SphereGeometry(0.055, 6, 3), mat('hideD'), { pos: [x, 0.035, z], scale: [1, 0.6, 1.2] }); }
  // ---- hides on a drying frame (team paint on them)
  for (const x of [-1.15, -0.65]) put(pole([x, 0, 0.95], [x, 0.62, 0.95], 0.022), mat('wood'));
  put(pole([-1.2, 0.6, 0.95], [-0.6, 0.6, 0.95], 0.018), mat('wood'));
  put(quad([-1.1, 0.58, 0.97], [-0.9, 0.58, 0.97], [-0.92, 0.18, 0.99], [-1.08, 0.2, 0.99]), mat('hide', { side: 'double' }));
  put(quad([-0.88, 0.58, 0.97], [-0.68, 0.58, 0.97], [-0.7, 0.22, 0.99], [-0.86, 0.2, 0.99]), team());
  // ---- the keeper's lean-to on the left: two poles, a ridge, a sloping hide roof down to the ground
  for (const z of [0.02, 0.55]) put(pole([-1.22, 0, z], [-1.22, 0.72, z], 0.025), mat('wood'));
  put(pole([-1.22, 0.72, -0.02], [-1.22, 0.72, 0.6], 0.02), mat('wood'));
  put(quad([-1.22, 0.74, -0.05], [-1.22, 0.74, 0.62], [-0.82, 0.02, 0.62], [-0.82, 0.02, -0.05]), mat('hideD', { side: 'double' }));
  put(patch(0.14), mat('ash'), { pos: [-1.0, 0.012, 0.75] });
}
