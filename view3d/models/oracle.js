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
import * as W from '../parts/court_war.js';

const KIND = 'oracle';
const ROBE = [166, 168, 132];
const DR = SC.dress({ id: KIND, skin: [212, 166, 138], eyes: [96, 120, 110], hair: { col: [96, 92, 86], style: 'long' }, brows: [118, 110, 98],
  tunic: { col: ROBE, hem: 0.2, sleeve: 'long', neck: 'laced', lace: [120, 104, 84], flare: 0.14 }, sash: 'team',
  legs: { col: ROBE, boots: { col: [74, 58, 44], top: 0.07 } } });
const FG = SC.figure(KIND, DR, { build: 'f', shoes: 'slipper', preset: { stance: 1.05 }, girth: { thigh_L: 1.36, thigh_R: 1.36, shin_L: 1.3, shin_R: 1.3, uarm_L: 1.36, uarm_R: 1.36, farm_L: 1.3, farm_R: 1.3, pelvis: 1.24, spine: 1.22, chest: 1.2 } });
const P0 = SF.preset(FG), PS = P0.h / 0.7;
const info = (c) => H.clipInfo(c, P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { id: KIND, death: 0, deathFps: 20, idleFps: 5 });
export const meta = {
  variants: SC.variants(),
  id: 'oracle', name: 'Lumen Oracle', kind: 'unit', faction: 'court', class: 'infantry-fine',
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
  if (outline) SD.outline(K, options.outline === 2);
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
  // ([archer8] 30 Dec, the owner: "the cape is still on the sides of their shoulders": closed round the base of the neck at
  // the throat and parting below it, court_hunt.js hunterCape's vee, so it lies over the tops of the shoulders)
  // ([archer10] on the weights it was cut for, court_hunt.js 'v8', and a little more off the skin: on the smooth field
  // her mantle went into her arms and shoulders nearly three times as often, by dev/cloth3d.mjs)
  if (options.cape !== 'none') C.hunterCape(F, { weights: 'v8', len: 0.27, span: 180, vee: 0.55, off: 0.002, hug: 0.011, armOut: -0.01, armFollow: 0.8, rag: 0.025, spread: 0.04, hang: 0.75, zones: [{ u0: -1, u1: 1, t0: 0, t1: tb, mat: mantle }, { u0: -1, u1: 1, t0: tb, t1: 1, mat: team }], lining: team, seed: 13 });
  // the hood up (her ash-silver hair read as a bald white head from the game camera), lined in the owner's wool
  // (27 Dec, the owner: "remove the things on the side of the head of the lumen oracle": the hood's room for the
  // pointed ears stood out at her cheeks like two flaps; now it falls close round the face, and the crown above stays)
  C.hoodUp(F, { mat: mantle, lining: team, ears: 0, size: 0.98 });
  C.beltKit(F, { y: belt + 0.01 * Hh, pouches: 1, sash: team });
  // (LOD 0) a braided girdle-cord over the sash, knotted at the front with two hanging ends, and the cord of the
  // mantle's collar
  if (lod === 0) {
    const r = F.ring('torso', belt + 0.012 * Hh), pts = [];
    for (let k = 0; k <= 16; k++) { const a = -2.6 + k / 16 * 5.2; pts.push([Math.sin(a) * (r.rx + 0.016 * Hh), belt + 0.012 * Hh + 0.004 * Hh * Math.cos(a * 2), r.c[2] + Math.cos(a) * (r.rf + 0.016 * Hh)]); }
    W.cord(K, { bone: 'pelvis', pts, r: 0.0042 * Hh / 0.7 });
    for (const sd of [1, -1]) W.cord(K, { bone: 'pelvis', pts: [[sd * 0.006 * Hh, belt + 0.01 * Hh, r.c[2] + r.rf + 0.02 * Hh], [sd * 0.012 * Hh, belt - 0.06 * Hh, r.c[2] + r.rf + 0.03 * Hh], [sd * 0.016 * Hh, belt - 0.12 * Hh, r.c[2] + r.rf + 0.03 * Hh]], r: 0.0036 * Hh / 0.7 });
  }
  // (26 Dec) the moon crown: a crescent of pale gold-white horn tines rising behind the hood like a halo, so that from
  // above she is the crowned one of the three
  // (later on 26 Dec: half as tall again and spread wider, the middle tines curving back over the crown, so that her
  // outline from the game camera is a crowned head as the Stormcaller's is an antlered one)
  for (let i = 0; i < 7; i++) {
    if (lod > 0 ? i % 2 : false) continue;   // (seven tines close, the outer pair the smallest; four further off)
    const u = (i - 3) / 3, th = Math.PI - u * 1.4, len = 0.1 + 0.08 * (1 - Math.abs(u));
    W.horn(K, { from: SC.headAnchor(FG, th, 0.75 - 0.25 * Math.abs(u), 0.012), path: [[u * 0.02, len * 0.5, -0.016], [u * 0.05, len, -0.03 + 0.012 * Math.abs(u)]], r: 0.0105, mat: 'bone', color: 0xece2bc, seg: [3, 3, 3], steps: [3, 2, 1] });
  }
  // the staff half as thick again and its seed-lantern half as large again and lit a little by day too: the lantern
  // she carries before her is her mark, and at the game's size the first ones were a thread and a speck
  C.casterStaff(K, { kind: 'lantern', scale: PS, ribbon: team, thick: 1.5 });
  C.seedLantern(K, F, { size: 1.5, day: 0.45 });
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
