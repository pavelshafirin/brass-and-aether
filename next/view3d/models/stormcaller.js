// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// The Stormcaller of the Verdant Court (view3d/roster/court.md): the area caster, storms in pulses. Read from the game
// camera: a tall, heavy man in a dark weathered mantle that the wind keeps pulling at, a capelet of the owner's colour
// over his shoulders, a stag's antlers on a hide cap, and the lightning-scarred bough held as the storm's focus (the
// only light he carries, faint, in its fork).
//
// The body: one painted skin (view3d/parts/skin_figure.js on the male base, dressed by skin_court.js), the rig's
// caster preset with the 'storm' set (heavier and broader than the Oracle). Painted on it: the face with pointed ears
// (in the skin), long near-black hair (its mass standing off the skull in the skin), a robe of slate wool from the throat (laced) to the ankles with long sleeves, a
// belt and a sash of dark hide. Added here: the robe's long skirt on the rig's skirt bones (the legs move under it),
// the long storm mantle of near-black wool, frayed and ragged at its hem, the capelet in the owner's worn wool
// (skin_court.js wornDye), the hair falling behind to the shoulders and the hide band binding it that the antlers
// spring from (skin_court.js hairFall, headBand), the antlers with their hawk feathers, the pouches, the scarred staff with a pale stone in its
// fork (court_hunt.js). The cloth is swung harder than the other Court figures': wind at a stand, whipping as he calls.
//   viewer.html?m=stormcaller          opts={"outline":1}: flat black (DESIGN.md L1)
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SC from '../parts/skin_court.js';
import * as SD from '../parts/skin_dress.js';
import * as BODY from '../parts/body.js';
import * as C from '../parts/court.js';

const KIND = 'stormcaller';
const ROBE = [64, 68, 74];
const DR = SC.dress({ id: KIND, skin: [198, 154, 126], eyes: [110, 124, 132], hair: { col: [46, 42, 40], style: 'long' }, brows: [50, 48, 46],
  tunic: { col: ROBE, hem: 0.2, sleeve: 'long', neck: 'laced', lace: [40, 34, 30], trim: [42, 44, 48], flare: 0.123 }, belt: [52, 40, 30], sash: [46, 38, 32],
  legs: { col: ROBE, boots: { col: [50, 40, 32], top: 0.07 } } });
const FG = SC.figure(KIND, DR, { build: 'm', preset: { stance: 1.06 }, girth: { thigh_L: 1.4, thigh_R: 1.4, shin_L: 1.34, shin_R: 1.34, uarm_L: 1.42, uarm_R: 1.42, farm_L: 1.34, farm_R: 1.34, pelvis: 1.26, spine: 1.28, chest: 1.26, neck: 1.12 } });
const P0 = SF.preset(FG), PS = P0.h / 0.7;
const info = (c) => H.clipInfo(c, P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { id: KIND, death: 0, idleFps: 6 });
export const meta = {
  variants: SC.variants(),
  id: 'stormcaller', name: 'Stormcaller', kind: 'unit', faction: 'court', class: 'infantry',
  radius: 0.32, height: 0.85,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
    // (Call Lightning by the ability's name in the simulation's ["cast", id, "lightning"] event; he has no weapon, so
    // no attack or ready: a cast also sets the shot time, and an attack clip replayed the call after every cast)
    cast_lightning: { dur: info('cast_call').dur, hit: info('cast_call').ev, loop: false, fps: 20 },
  },
};
const CLIP = Object.assign(IC.map, { cast_lightning: 'cast_call' });

export function build(K, { lod, options = {} }) {
  if (lod < 0) lod = 0;
  const outline = !!options.outline;
  if (outline) SD.outline(K);
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'stormcaller', paint: DR.paint, outline });
  if (!outline) SC.faces(K, FG, lod, DR);
  const F = SF.context(K, FG, KIND); F.huntCloth = [];
  const HM = C.huntMats(K), team = SC.wornDye(K), d = F.d, Hh = F.H, belt = d.hipY + 0.03 * Hh;
  // the robe's skirt from the hips to the ankles, on the skirt bones, its wool the painted robe's
  BODY.skirt(F, { mat: HM.wool(0x40444a), len: 0.47, flare: 0.088 });
  // the storm mantle: near-black wool from the shoulders to the calves, frayed at the hem, lined in a dark weathered
  // grey; over it the capelet in the owner's worn wool, round the shoulders and down to the shoulder blades
  const storm = HM.wool(0x26292e);
  C.hunterCape(F, { len: 0.58, span: 122, rag: 0.06, spread: 0.26, drop: 0.06, cols: 8, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: storm }], lining: HM.wool(0x34363a), seed: 17 });
  // (the capelet just outside the mantle over the shoulders and falling in with it against the arms, rounded by its
  //  columns, its hem waved by a few broad folds: on eight columns, standing off the shoulders, it read as a red box
  //  from the side)
  C.hunterCape(F, { len: 0.19, span: 150, off: 0.036, rag: 0.04, spread: 0.1, curve: 0.3, hang: 0.55, cols: 12, rows: [[0, 0.15, 0.45, 0.75, 1], [0, 0.5, 1]], folds: 4, foldAmp: 0.006, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], lining: HM.wool(0x3a3430), seed: 19, label: 'capelet' });
  // his long dark hair falling behind to the shoulders, bound with the band the antlers spring from
  SC.hairFall(K, FG, lod, DR);
  SC.headBand(K, FG, lod);
  C.antlers(F, { span: 1.3, feathers: 5, cap: false });
  C.beltKit(F, { y: belt + 0.01 * Hh, pouches: 1 });
  C.casterStaff(K, { kind: 'scarred', scale: PS, ribbon: team });
  // the storm's focus: a pale stone held in the bough's fork, its light faint by day
  if (!outline) {
    const M = C.mats(K);
    K.mesh(new K.THREE.IcosahedronGeometry(0.014 * PS, 0), M.bead(0xc8dcff), { bone: 'prop_R', pos: [0, 0.006 * PS, 0.425 * PS], scale: [0.85, 0.85, 1.2], label: 'focus' });
    K.light({ bone: 'prop_R', pos: [0, 0.006 * PS, 0.43 * PS], color: 0xb8ccff, size: 0.3, day: 0.06, night: 0.7, flicker: 0.25 });
  }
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
  const cloth = ((o && o.data) || P.data || {}).cloth;
  SC.swingCloth(P, clip, phase, cloth, out);
  // the wind in his cloth: at a stand the mantle hangs close and stirs in gusts; as he calls the storm (0.3 to 1.5 s of
  // the 3 s cast) it whips out behind him, then drops back as the strikes fall
  const w = phase * 2 * Math.PI, name = (CLIP[clip] || 'idle').split(':')[0];
  for (const n of cloth || []) {
    const B = P.B[n]; if (!B || out[n]) continue;
    const two = /2$/.test(n), sd = /_L/.test(n) ? 1 : -1;
    if (name === 'idle' || name === 'ready') {
      const g = 0.5 + 0.5 * Math.sin(w * 3 + 0.7) * Math.sin(w * 2);
      B.rotation.set(0.02 + 0.08 * g + 0.03 * Math.sin(w * 7 + (two ? 1.1 : 0)), 0, sd * 0.03 * g);
    } else if (name === 'attack' || name === 'cast_call') {
      const t = phase * 3, k = Math.max(0, Math.min(1, (t - 0.3) / 0.3)) * Math.max(0, Math.min(1, (1.7 - t) / 0.3));
      B.rotation.set(0.1 + k * ((two ? 0.4 : 0.6) + 0.14 * Math.sin(t * 19 + (two ? 1.3 : 0))), 0, sd * (0.04 + k * 0.12 * Math.sin(t * 13 + 0.4)));
    }
  }
}
