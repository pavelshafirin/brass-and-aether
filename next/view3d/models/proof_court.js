// PROOF (n-anat): the Court's people on the sculpted bases, for the helper who builds the Court's infantry. Not a game
// model. A Briar Archer's figure (the 'archer' preset: tall, lean) dressed only in a plain tunic, the head and body
// from view3d/parts/base_head.js: the CC0 male or female head with the fey reshape (finer features, pointed ears) and,
// with ?opts={"body":1}, the CC0 body fitted to the preset's skeleton through body.js's `supplied` hook.
//   viewer.html?m=proof_court                    the man          opts={"fem":1}   the woman
//   opts={"body":1}                              the supplied lean body under the tunic (fitted, its own weights off)
// What a Court model does, in short:
//   await BH.loadCourt();                                          (top level: the bodies)
//   FIG = { kind, fey: 1, build: 'f' | undefined, hair: 'long' | 'tied' | ..., ... };
//   FIG.supplied = { body: BH.courtBody(kind, fem) };              (optional, LOD 0 and 1)
//   const F = BH.figure(K, lod, options, FIG);                     (the head, its eyes and ear tips)
import * as H from '../anim/humanoid.js';
import * as BH from '../parts/base_head.js';
await BH.loadCourt();

const KIND = 'archer';
const P0 = H.preset(KIND);

export const meta = {
  id: 'proof_court', name: 'Court base (proof)', kind: 'unit', faction: 'court', class: 'infantry',
  radius: 0.3, height: 0.72,
  clips: {
    idle: { dur: H.clipInfo('idle', KIND).dur, loop: true, fps: 10 },
    walk: { dur: H.clipInfo('run', KIND).dur, loop: true, frames: 24, dist: H.stride('run', KIND) },
    death: { dur: H.clipInfo('death', KIND).dur, loop: false, fps: 24 },
  },
};
const CLIP = { idle: 'idle:0', walk: 'run', attack: 'idle:0', death: 'death:2' };

export function build(K, { lod, options = {} }) {
  if (lod < 0) lod = 0;
  const M = K.M, fem = !!options.fem, D = P0.dim;
  const FIG = {
    kind: KIND, fey: 1, build: fem ? 'f' : undefined, skin: fem ? 0xd9b096 : 0xc9a083, hair: fem ? 'long' : 'tied', hairColor: fem ? 0x6a4428 : 0x3a2a1c,
    tunic: { offset: 0.008, sleeveFit: 0.4, belt: D.hipY + 0.04 * D.H, skirt: 0.12, flare: 0.05, mat: M.cloth(0x3e5a32, { rough: 0.95 }) },
    trousers: { to: 'calf', mat: M.cloth(0x4a3a2a, { rough: 0.95 }) },
    boots: { shaft: 0.07 },
  };
  if (options.body && lod < 2) FIG.supplied = { body: BH.courtBody(KIND, fem) };
  BH.figure(K, lod, options, FIG);
}
export function pose(P, clip, phase) {
  const out = H.pose(CLIP[clip] || 'idle:0', phase, KIND, { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n];
    B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
}
