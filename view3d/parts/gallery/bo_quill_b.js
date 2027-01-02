// Quillspire block-out B, the thorn spire: a tall, narrow mound of woven thorn, clay and old wood, the way a wasp's
// nest or a termite spire is built, grown up round a dead trunk; long pale quills bristle out of it, most pointing up
// and out (the volley); dark slits in its side where something with many eyes watches (glints). Cloth in the owner's
// colour bound round its waist and on a pole beside it. Size 2, about 2.5 tall.
import { kit, boMeta, COL, PI, TAU } from './bo_kit.js';
export const meta = boMeta('bo_quill_b', 'Quillspire, block-out B (thorn spire)', 2, 2.5);
export { pose } from './bo_kit.js';
export function build(K) {
  const k = kit(K, 52), { put, mat, rock, limb, pole, quad, patch, team, glow, T, hash } = k;
  K.bone('b');
  const daub = K.M.custom({ name: 'bo.spiredaub', color: 0x7a6650, rough: 1 }), quill = K.M.custom({ name: 'bo.quill', color: 0xcfc6ae, rough: 0.7 });
  // the spire: a lathe of a tall lumpy cone
  const pr = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pr.push(new T.Vector2(Math.max(0.02, (0.55 * (1 - t) ** 1.3 + 0.04) * (1 + 0.08 * Math.sin(t * 19))), t * 2.3)); }
  const g = new T.LatheGeometry(pr, 9); { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), n = 1 + (k.n3(x * 4, y * 3, z * 4) - 0.5) * 0.3; P.setXYZ(i, x * n, y, z * n); } }
  put(g, daub);
  // the dead trunk's top sticking out above it
  put(limb([[0, 2.1, 0], [0.04, 2.5, 0.02]], 0.06, 0.03, 5, 2), mat('dead'));
  // woven thorn bands
  for (let w = 0; w < 5; w++) { const y = 0.25 + w * 0.38, r = (0.55 * (1 - y / 2.3) ** 1.3 + 0.05) * 1.04; put(new T.TorusGeometry(r, 0.03, 4, 12), mat('thorn'), { pos: [0, y, 0], rot: [PI / 2 + 0.1 * Math.sin(w), 0, 0.08 * w] }); }
  // quills bristling, pointing up and out
  for (let i = 0; i < 60; i++) { const y = 0.3 + hash(i, 1) * 1.9, a = hash(i, 2) * TAU, r = 0.55 * (1 - y / 2.3) ** 1.3 + 0.04, h = 0.25 + hash(i, 3) * 0.3, tilt = 0.5 + hash(i, 4) * 0.5;
    const q = new T.ConeGeometry(0.012, h, 4).translate(0, h / 2, 0); put(q, quill, { pos: [Math.cos(a) * r, y, Math.sin(a) * r], rot: [Math.sin(a) * tilt, 0, -Math.cos(a) * tilt] }); }
  // the watching slits
  for (const [y, a] of [[0.6, 1.5], [1.1, 1.9], [1.35, 0.9], [0.85, 2.8], [1.7, 1.4]]) { const r = 0.55 * (1 - y / 2.3) ** 1.3 + 0.06, x = Math.cos(a) * r, z = Math.sin(a) * r;
    put(new T.SphereGeometry(0.06, 6, 4).scale(1, 0.35, 0.4), mat('cave'), { pos: [x, y, z], rot: [0, -a + PI / 2, 0] });
    for (const s of [-1, 1]) put(new T.SphereGeometry(0.01, 4, 3), glow(0xc8ff90, 0.8, 2), { pos: [x * 1.06 + s * 0.025 * Math.sin(a), y, z * 1.06 - s * 0.025 * Math.cos(a)] }); }
  // the owner's cloth bound round its waist and on a pole
  put(new T.CylinderGeometry(0.43, 0.47, 0.12, 10, 1, true), team(), { pos: [0, 0.55, 0] });
  put(pole([0.62, 0, 0.35], [0.62, 1.2, 0.35], 0.018), mat('wood'));
  put(quad([0.62, 1.18, 0.35], [0.9, 1.15, 0.38], [0.88, 0.85, 0.4], [0.62, 0.88, 0.35]), team());
  put(patch(0.85), mat('earth'), { pos: [0, 0.006, 0] });
  for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.4; put(rock(0.08, 0.05, 0.07, { sit: true }), mat('rock'), { pos: [Math.cos(a) * 0.65, 0, Math.sin(a) * 0.6] }); }
}
