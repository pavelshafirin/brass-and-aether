// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// The Lumen Oracle of the Verdant Court (view3d/roster/court.md): the support caster (Thornwall, heal, mark). Read
// from the game camera: a tall, serene woman in a long robe of pale moss-dyed wool under a darker mantle of bark-brown
// wool bordered in the owner's colour (so that she is never taken for the Concord's white-coated Surgeon),
// a living staff in her right hand with a seed-lantern hanging from its crook, the only light she carries.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the female base, dressed by skin_court.js), the rig's
// caster preset. Painted on it: the face with pointed ears (in the skin), long ash-grey hair (darker than silver: silver read as a white wedge in the hood from above), the robe of pale moss-green wool
// from the throat (laced) to the ankles with long sleeves, a sash in the owner's colour under the belt. Added here:
// the robe's long skirt on the rig's skirt bones (body.js skirt: the legs move under it), the dark mantle with its
// border and lining in the owner's worn wool (skin_court.js wornDye), the hood up, a pouch and the sash's
// tails, the staff and the seed-lantern (court_hunt.js, as the Court's kit gallery had them).
//   viewer.html?m=oracle        opts={"outline":1}: flat black (DESIGN.md L1)
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SC from '../parts/skin_court.js';
import * as SD from '../parts/skin_dress.js';
import * as BODY from '../parts/body.js';
import * as C from '../parts/court.js';

const KIND = 'oracle';
const ROBE = [166, 168, 132];
const DR = SC.dress({ id: KIND, skin: [212, 166, 138], eyes: [96, 120, 110], hair: { col: [96, 92, 86], style: 'long' }, brows: [118, 110, 98],
  tunic: { col: ROBE, hem: 0.2, sleeve: 'long', neck: 'laced', lace: [120, 104, 84], flare: 0.14 }, sash: 'team',
  legs: { col: ROBE, boots: { col: [74, 58, 44], top: 0.07 } } });
const FG = SC.figure(KIND, DR, { build: 'f', preset: { stance: 1.05 }, girth: { thigh_L: 1.36, thigh_R: 1.36, shin_L: 1.3, shin_R: 1.3, uarm_L: 1.36, uarm_R: 1.36, farm_L: 1.3, farm_R: 1.3, pelvis: 1.24, spine: 1.22, chest: 1.2 } });
const P0 = SF.preset(FG), PS = P0.h / 0.7;
const info = (c) => H.clipInfo(c, P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { id: KIND, death: 0, idleFps: 5 });
export const meta = {
  variants: SC.variants(),
  id: 'oracle', name: 'Lumen Oracle', kind: 'unit', faction: 'court', class: 'infantry',
  radius: 0.3, height: 0.8,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
    // (the casts by the abilities' names in the simulation's ["cast", id, ability] event, which the engine plays as
    // cast_<ability>; she has no weapon, so no attack or ready: a cast also sets the shot time, and an attack clip
    // played the tail of the wisp after every cast)
    cast_thornwall: { dur: info('cast_wall').dur, hit: info('cast_wall').ev, loop: false, fps: 24 },
    cast_bloomheal: { dur: info('cast_bloom').dur, hit: info('cast_bloom').ev, loop: false, fps: 24 },
    cast_wispmark: { dur: info('cast_wisp').dur, hit: info('cast_wisp').ev, loop: false, fps: 24 },
  },
};
const CLIP = Object.assign(IC.map, { cast_thornwall: 'cast_wall', cast_bloomheal: 'cast_bloom', cast_wispmark: 'cast_wisp' });

export function build(K, { lod, options = {} }) {
  if (lod < 0) lod = 0;
  const outline = !!options.outline;
  if (outline) SD.outline(K);
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'oracle', paint: DR.paint, outline });
  if (!outline) SC.faces(K, FG, lod, DR);
  const F = SF.context(K, FG, KIND); F.huntCloth = [];
  const HM = C.huntMats(K), team = SC.wornDye(K), mantle = HM.wool(0x5c5640), d = F.d, Hh = F.H, belt = d.hipY + 0.03 * Hh;
  // the robe's skirt from the hips to the ankles, on the skirt bones (a robe cannot be the skin: it hangs between the
  // legs), its wool the painted robe's
  BODY.skirt(F, { mat: HM.wool(0xa6a882), len: 0.47, flare: 0.055 });
  // the dark mantle to the elbows, its lower third and lining in the owner's worn wool; the hood thrown back
  const tb = 0.66;
  C.hunterCape(F, { len: 0.27, span: 160, off: 0.034, rag: 0.025, spread: 0.3, zones: [{ u0: -1, u1: 1, t0: 0, t1: tb, mat: mantle }, { u0: -1, u1: 1, t0: tb, t1: 1, mat: team }], lining: team, seed: 13 });
  // the hood up (her ash-silver hair read as a bald white head from the game camera), lined in the owner's wool
  C.hoodUp(F, { mat: mantle, lining: team });
  C.beltKit(F, { y: belt + 0.01 * Hh, pouches: 1, sash: team });
  C.casterStaff(K, { kind: 'lantern', scale: PS, ribbon: team });
  C.seedLantern(K, F);
  return { data: { cloth: F.huntCloth } };
}

export function pose(P, clip, phase, o) {
  const out = H.pose(CLIP[clip] || 'idle:0', phase, P0, { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n]; B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  SD.skirtSwing(P, H, CLIP[clip] || 'idle:0', phase, P0);
  SC.swingCloth(P, clip, phase, ((o && o.data) || P.data || {}).cloth, out);
}
