// Ground defence block-out 4: the warding stone. A tall carved standing stone (1.7, more than two people) on a low
// plinth of flat stones, ringed by low briar; runes cut down its face light as it gathers power, and a shard of
// witchlight forms over its head and is cast as a hard bolt. The quiet, magical option. The shard turns to aim; the
// stone does not move.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = Object.assign(boMeta('bo_def_4', 'Ground defence, block-out 4 (warding stone)', 2, 2.1), { aim: [{ bone: 'shard', share: 1 }] });
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 34), { put, mat, rock, slab, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b'); K.bone('shard', { pos: [0, 1.95, 0] });
  // ---- plinth of flat stones, the standing stone tapering up, its top roughly pointed
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; put(slab(0.36, 0.1, 0.26, { y0: 0 }), mat('stone'), { pos: [Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36], rot: [0, -a, 0] }); }
  const st = slab(0.42, 1.7, 0.3, { y0: 0.05, seed: 9, rough: 0.04, sx: 1, sz: 1 }); { const P = st.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), t = y / 1.75; P.setX(i, P.getX(i) * (1 - t * 0.35)); P.setZ(i, P.getZ(i) * (1 - t * 0.25)); if (t > 0.95) P.setX(i, P.getX(i) * 0.4); } }
  put(st, mat('rockL'));
  // the runes: cut down the front face, lit (the glow in rough colour here; it would pulse as it gathers)
  for (let i = 0; i < 6; i++) { const y = 0.35 + i * 0.22, w = 0.06 + hash(i, 2) * 0.05, z = 0.16 - y * 0.02; put(quad([-w, y + 0.12, z], [w, y + 0.12, z], [w * 0.6, y, z], [-w * 0.6, y, z]), glow(0x8ff0d0, 0.9, 2.5)); }
  // a band of the owner's colour: a painted ring round the stone's waist and cloth tied on
  put(new T.CylinderGeometry(0.2, 0.21, 0.08, 7), team(), { pos: [0, 0.9, 0], scale: [1.05, 1, 0.78] });
  put(quad([0.18, 0.92, 0.1], [0.26, 0.92, 0.12], [0.3, 0.6, 0.2], [0.22, 0.6, 0.18]), team());
  // ---- the shard over its head
  put(new T.OctahedronGeometry(0.1, 0), glow(0xbffff0, 1.2, 3), { bone: 'shard', scale: [0.6, 1.6, 0.6] });
  // ---- ring of low briar round the plinth
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, a1 = a + 0.6, r = 0.62 + hash(i, 4) * 0.1;
    put(limb([[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a + 0.3) * (r + 0.05), 0.25 + hash(i, 5) * 0.12, Math.sin(a + 0.3) * (r + 0.05)], [Math.cos(a1) * r, 0, Math.sin(a1) * r]], 0.022, 0.012, 3, 4), mat('cane')); }
  put(patch(0.75), mat('mud'), { pos: [0, 0.006, 0] });
}
