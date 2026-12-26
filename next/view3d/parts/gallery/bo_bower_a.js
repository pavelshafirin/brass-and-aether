// Nightshade Bower block-out A, the bender dome: a tall pointed dome built as a real bender: blackthorn poles bent
// over and lashed at the crown, hoops lashed round them, thatched in courses of near-black leaves (nightshade, dark
// ivy); nightshade climbing the ribs; a low dark doorway behind a veil of gauze in the owner's colour; two dark yews
// behind; a ground mist round its foot. Size 3, top about 1.95.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_bower_a', 'Nightshade Bower, block-out A (bender dome)', 3, 2.4);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 65), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const thatch = K.M.custom({ name: 'bo.nightleaf', color: 0x2a2430, rough: 0.9 }), rib = K.M.custom({ name: 'bo.blackthorn', color: 0x2a2220, rough: 1 }), yew = K.M.custom({ name: 'bo.yewleaf', color: 0x1e2a1c, rough: 0.9 });
  const pr = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pr.push(new T.Vector2(Math.max(0.01, 1.05 * Math.pow(Math.sin((1 - t) * PI / 2 + 0.0001), 0.9) * (1 - 0.15 * t)), t * 1.9)); }
  put(new T.LatheGeometry(pr, 12), thatch);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; const pts = pr.filter((_, j) => j % 3 === 0).map((v) => [Math.cos(a) * (v.x + 0.03), v.y, Math.sin(a) * (v.x + 0.03)]); put(limb(pts, 0.03, 0.015, 4, 6), rib); }
  for (const y of [0.5, 1.1, 1.5]) { const r = pr[Math.round(y / 1.9 * 12)].x + 0.03; put(new T.TorusGeometry(r, 0.02, 3, 14), rib, { pos: [0, y, 0], rot: [PI / 2, 0, 0] }); }
  // the doorway (dark) and its veil
  put(new T.CylinderGeometry(0.3, 0.3, 0.95, 8, 1, false, -0.6, 1.2), mat('cave'), { pos: [0, 0.475, 0.8] });
  put(quad([-0.32, 1.0, 1.05], [0.32, 1.0, 1.05], [0.3, 0.05, 1.1], [-0.3, 0.05, 1.1]), team());
  put(new T.SphereGeometry(0.06, 5, 4), mat('ash'), { pos: [0, 2.0, 0] });
  for (const s of [-1, 1]) { put(limb([[s * 0.95, 0, -0.85], [s * 0.95, 1.2, -0.85]], 0.06, 0.04, 5, 2), mat('bark')); put(new T.ConeGeometry(0.4, 1.6, 7), yew, { pos: [s * 0.95, 1.5, -0.85] });
    put(pole([s * 0.75, 0, 1.0], [s * 0.75, 0.9, 1.0], 0.02), rib); put(new T.SphereGeometry(0.06, 5, 4), glow(0xc0a8ff, 0.3, 1.5), { pos: [s * 0.75, 0.95, 1.0] }); }
  put(patch(1.15), K.M.custom({ name: 'bo.mist', color: 0x6a5a80, rough: 1 }), { pos: [0, 0.006, 0] });
}
