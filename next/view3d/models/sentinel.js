// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// (attack and ready, where the kind fights: infantryClips({ strike }), the attack being the rig's 'strike': one blow or shot
// from the ready pose back to it, its `hit` on the shot, and ready held between shots.)
// The Thornspear of the Verdant Court (view3d/roster/court.md): the line holder, with a bonus against machines and
// beasts. Read from the game camera: a tall man behind a great round shield whose dyed face is the owner's colour, a
// long thorn-headed spear over it, a shoulder cape in the owner's colour, bark plates on his chest.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the male base, dressed by skin_court.js), the rig's
// spearman preset. Painted on it: the face with pointed ears (in the skin), the dark hair cropped close, a wool tunic to
// mid-thigh under a breastplate of bark plates laced at the sides, the belt, leggings with strips of wool wound over
// the shins, hide boots. Added here: a half helm of lacquered hide shaped like a leaf over the skull (skin_court.js leafHelm), the shoulder cape in the owner's colour with a brown hood
// thrown back, a pouch on the belt, the spear with its dyed ribbon and the bark shield on the left forearm, its dyed
// hide face outward (court_hunt.js, as the Court's kit galleries had them).
//   viewer.html?m=sentinel      opts={"outline":1}: flat black (DESIGN.md L1)
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SC from '../parts/skin_court.js';
import * as SD from '../parts/skin_dress.js';
import * as C from '../parts/court.js';

const KIND = 'sentinel';
const DR = SC.dress({ id: KIND, skin: [194, 146, 114], eyes: [92, 74, 48], hair: { col: [46, 36, 24], style: 'crop' },
  tunic: { col: [70, 80, 58], hem: 0.25, sleeve: 'long', neck: 'round', flare: 0.12 }, breast: { col: SC.COL.bark, top: 0.488, bottom: 0.36 },
  tabard: { col: 'team', w: 0.05, bottom: 0.3 }, legs: { col: [62, 58, 48], wraps: { col: [118, 106, 84], top: 0.2 }, boots: { col: [58, 44, 34], top: 0.1 } } });
const FG = SC.figure(KIND, DR, { build: 'm' });
const P0 = SF.preset(FG), PS = P0.h / 0.7;

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { id: KIND, death: 0, idleFps: 6, strike: { fps: 30, readyFps: 10 } });
export const meta = {
  variants: SC.variants(),
  id: 'sentinel', name: 'Thornspear', kind: 'unit', faction: 'court', class: 'infantry',
  radius: 0.34, height: 0.82,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
  },
};
const CLIP = IC.map;

export function build(K, { lod, options = {} }) {
  if (lod < 0) lod = 0;
  const outline = !!options.outline;
  if (outline) SD.outline(K);
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'sentinel', paint: DR.paint, outline });
  if (!outline) SC.faces(K, FG, lod, DR);
  // cropped hair under a half helm of lacquered hide shaped like a leaf
  if (!outline) SC.leafHelm(K, FG, lod);
  const F = SF.context(K, FG, KIND); F.huntCloth = [];
  const HM = C.huntMats(K), M = C.mats(K), team = SC.wornDye(K), d = F.d, Hh = F.H, belt = d.hipY + 0.03 * Hh;
  // a short shoulder cape in the owner's colour, worn and faded (the shield's dyed face is his big mass of it), a brown
  // hood thrown back over it; the spear with its ribbon and the round shield, its dyed face outward
  C.hunterCape(F, { len: 0.16, span: 150, spread: 0.1, rag: 0.045, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], seed: 9 });
  C.hoodDown(F, { mat: HM.wool(0x5a4c3a) });
  C.beltKit(F, { y: belt, pouches: 1 });
  C.thornSpear(K, { bone: 'gun', scale: PS, ribbon: team });
  C.barkShield(K, { bone: 'farm_L', pos: [0.07 * Hh, d.elbowY - 0.11 * Hh - F.J.farm_L[1], 0.0], rot: [0, Math.PI - 0.85, 0], r: 0.13 * PS, face: M.dye('hide') });
  return { data: { cloth: F.huntCloth } };
}

export function pose(P, clip, phase, o) {
  const out = H.pose(CLIP[clip] || 'idle:0', phase, P0, { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n]; B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  SC.swingCloth(P, clip, phase, ((o && o.data) || P.data || {}).cloth, out);
}
