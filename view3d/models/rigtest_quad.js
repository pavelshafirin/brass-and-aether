// A test of models on a shared motion rig: the quadruped rig (view3d/anim/quadruped.js) with the wolf preset, and a
// plain mannequin of tapered rods on its bones. Every bone, clip, clip length and stride comes from the rig; the model
// only says which preset, the game's speed, and what hangs on the bones. See MODELS.md, "Models on a shared rig".
import * as QUAD from '../anim/quadruped.js';
import { fromRig } from '../kit.js';

// every gait of the preset (walk, trot, gallop) is baked with its stride; plus sitting down and, played backwards,
// standing up again
const R = fromRig(QUAD, 'wolf', { clips: { sit: { from: 'sit', fps: 10 }, sitDown: 'sitDown', stand: { from: 'sitDown', reverse: true } } });

export const meta = {
  id: 'rigtest_quad', name: 'Quadruped rig test (wolf preset)', kind: 'unit', faction: 'court', class: 'medium',
  radius: 0.3, height: 0.5, clips: R.clips, gaits: R.gaits,
};

export function build(K, { lod }) {
  const bones = R.bones(K), fur = K.M.fur ? K.M.fur({ color: 0x6a6258 }) : K.M.paint({ color: 0x6a6258 }), team = K.M.paint();
  const V = K.THREE.Vector3;
  for (const b of R.skeleton.bones) {
    if (b.parent === null) continue;
    const h = new V(...b.head), t = new V(...b.tail), len = h.distanceTo(t);
    if (len < (lod < 2 ? 0.01 : 0.06)) continue;
    // a rod from the bone's head to its tail, thicker for the body, in model space at rest
    const thick = /body|chest|hip|pelvis|spine/.test(b.name) ? 0.11 : /neck|head/.test(b.name) ? 0.06 : 0.025;
    const d = t.clone().sub(h).normalize();
    K.mesh(K.cyl(thick * 0.8, thick, len, K.seg(8)), /tail|head/.test(b.name) ? team : fur,
      { bone: b.name, space: 'model', pos: h.clone().add(t).multiplyScalar(0.5).toArray(), q: K.qUp(d.toArray()) });
    if (lod < 2) K.mesh(K.ball(thick * 1.05, K.seg(8), K.seg(6)), fur, { bone: b.name, space: 'model', pos: b.head });
  }
}
export const pose = R.pose;
