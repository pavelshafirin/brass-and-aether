// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// The Stormcaller of the Verdant Court (view3d/roster/court.md): the area caster, storms in pulses. Read from the game
// camera: a tall, heavy, broad-shouldered bearded man in a dark weathered mantle that the wind keeps pulling at, a capelet of the owner's colour
// over his shoulders, a stag's antlers on a hide cap, and the lightning-scarred bough held as the storm's focus (the
// only light he carries, a violet glow in its fork).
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
import * as W from '../parts/court_war.js';

const KIND = 'stormcaller';
const ROBE = [64, 68, 74];
const DR = SC.dress({ id: KIND, skin: [198, 154, 126], eyes: [110, 124, 132], hair: { col: [46, 42, 40], style: 'long' }, brows: [50, 48, 46],
  tunic: { col: ROBE, hem: 0.2, sleeve: 'long', neck: 'laced', lace: [40, 34, 30], trim: [42, 44, 48], flare: 0.06 }, belt: [52, 40, 30], sash: [46, 38, 32],
  legs: { col: ROBE, boots: { col: [50, 40, 32], top: 0.07 } } });
// (30 Dec, the owner: "make stormcaller masculine": a man's build, broad in the shoulder and deep in the chest over
// narrower hips, a thick neck, heavier arms; and a beard under the stag's skull)
const FG = SC.figure(KIND, DR, { build: 'm', preset: { stance: 1.1, shoulder: 1.13 }, girth: { thigh_L: 1.42, thigh_R: 1.42, shin_L: 1.36, shin_R: 1.36, uarm_L: 1.56, uarm_R: 1.56, farm_L: 1.44, farm_R: 1.44, pelvis: 1.22, spine: 1.38, chest: 1.46, neck: 1.3 } });
const P0 = SF.preset(FG), PS = P0.h / 0.7;
const info = (c) => H.clipInfo(c, P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { id: KIND, death: 0, deathFps: 20, idleFps: 6 });
export const meta = {
  variants: SC.variants(),
  id: 'stormcaller', name: 'Stormcaller', kind: 'unit', faction: 'court', class: 'infantry-fine',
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
  if (outline) SD.outline(K, options.outline === 2);
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'stormcaller', paint: DR.paint, outline });
  if (!outline) SC.faces(K, FG, lod, DR);
  const F = SF.context(K, FG, KIND); F.huntCloth = [];
  const HM = C.huntMats(K), team = SC.wornDye(K), d = F.d, Hh = F.H, belt = d.hipY + 0.03 * Hh;
  // the robe's skirt from the hips to the ankles, on the skirt bones, its wool the painted robe's
  // (30 Dec: falling nearly straight, a man's long robe; flared, its bell over a narrow waist read as a gown)
  BODY.skirt(F, { mat: HM.wool(0x40444a), len: 0.47, flare: 0.035 });
  // the storm mantle: near-black wool from the shoulders to the calves, frayed at the hem, lined in a dark weathered
  // grey; over it the capelet in the owner's worn wool, round the shoulders and down to the shoulder blades
  const storm = HM.wool(0x26292e);
  if (options.cape !== 'none') C.hunterCape(F, { len: 0.58, span: 70, armOut: -0.04, off: 0.006, hug: 0.012, rag: 0.06, spread: 0.26, drop: 0.06, cols: 8, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: storm }], lining: HM.wool(0x34363a), seed: 17 });
  // (the capelet just outside the mantle over the shoulders and falling in with it against the arms, rounded by its
  //  columns, its hem waved by a few broad folds: on eight columns, standing off the shoulders, it read as a red box
  //  from the side)
  // ([archer8] 30 Dec, the owner: "the cape is still on the sides of their shoulders": closed round the base of the neck at
  // the throat and parting below it, court_hunt.js hunterCape's vee, so it lies over the tops of the shoulders)
  // ([archer10] hug 0.011, was 0.008: a little off the skin, so the raised arms of the casts do not come through it)
  if (options.cape !== 'none') C.hunterCape(F, { len: 0.19, span: 180, vee: 0.5, off: 0.002, hug: 0.011, armOut: -0.01, armFollow: 0.8, rag: 0.03, spread: 0, curve: 0.3, hang: 0.55, cleanFront: true, cols: 12, rows: [[0, 0.15, 0.45, 0.75, 1], [0, 0.5, 1]], folds: 4, foldAmp: 0.006, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], lining: HM.wool(0x3a3430), seed: 19, label: 'capelet' });
  // his long dark hair falling behind to the shoulders, bound with the band the antlers spring from
  SC.hairFall(K, FG, lod, DR);
  SC.headBand(K, FG, lod);
  // (26 Dec) the stag: great antlers, and the upper half of a stag's skull worn as a mask over brow, eyes and nose, its
  // sockets dark; the face below it in shadow
  C.antlers(F, { span: 1.75, feathers: lod === 0 ? 5 : 2, cap: false, lean: true });
  if (!outline) {
    const bn = [0.8, 0.75, 0.64], dk = [0.06, 0.05, 0.05];
    SC.warMask(K, FG, lod, { cols: lod === 0 ? 22 : 4, rows: lod === 0 ? 8 : 2, span: 1.35, lo: [[0, -0.48], [0.3, -0.25], [0.8, -0.08], [1.35, 0.05]], hi: [[0, 0.55], [0.8, 0.5], [1.35, 0.32]],
      off: (th, ph) => 0.003 + 0.0045 * Math.exp(-((th / 0.2) ** 2)) * Math.exp(-(((ph + 0.25) / 0.25) ** 2)),
      col: (th, ph) => { const e = Math.exp(-(((Math.abs(th) - 0.36) / 0.17) ** 2) - ((ph - 0.06) / 0.12) ** 2), n = Math.exp(-((th / 0.06) ** 2)) * (ph < -0.2 ? 1 : 0); return bn.map((v, k) => v + (dk[k] - v) * Math.min(1, e * 1.7 + n * 0.8)); } });
  }
  // (30 Dec) a full beard from under the skull mask's edge over the jaw to a blunt point below the chin, near-black,
  // streaked, thickest at the chin; from the game camera a dark jaw under the pale skull (none at LOD 2: the budget)
  if (!outline && lod < 2) SC.warMask(K, FG, lod, { span: 1.3, cols: lod === 0 ? 18 : 4, rows: lod === 0 ? 6 : 1, label: 'beard',
    lo: [[0, -1.0], [0.4, -0.92], [0.9, -0.55], [1.3, -0.12]], hi: [[0, -0.46], [0.3, -0.42], [0.8, -0.12], [1.3, 0.08]],
    off: (th, ph, t) => 0.0018 + 0.0075 * (1 - t) * Math.exp(-((th / 0.75) ** 2)) + 0.002 * (1 - t),
    col: (th, ph) => { const k = 0.16 + 0.06 * Math.sin(th * 40 + ph * 9); return [k, k * 0.95, k * 0.9]; },
    mat: K.M.custom({ name: 'sc.beard', color: 0xffffff, rough: 0.9, bump: 2, layer: C.lay(K, 'cloth'), rep: [2, 6] }) });
  C.beltKit(F, { y: belt + 0.01 * Hh, pouches: 1 });
  // (LOD 0) bracers of hardened hide on both forearms, and a braided cord binding the robe's collar
  for (const b of ['farm_L', 'farm_R']) W.bracer(K, FG, { bone: b, t0: 0.42, t1: 0.9 });
  { const y = d.shY + 0.012 * Hh, r = F.ring('torso', y), z = r.c[2] + r.rf + 0.02 * Hh;
    W.cord(K, { bone: 'chest', pts: [[-0.06 * Hh, y + 0.004 * Hh, z - 0.02 * Hh], [-0.02 * Hh, y - 0.01 * Hh, z], [0.02 * Hh, y - 0.01 * Hh, z], [0.06 * Hh, y + 0.004 * Hh, z - 0.02 * Hh]], r: 0.004 * Hh / 0.7 }); }
  // (26 Dec, the owner: weapons that read) in the staff's fork a caged storm: a shard of
  // storm-violet crystal held in a cage of black horn, lit faintly by day and strongly at night
  // (later on 26 Dec: the bough half as thick again and the caged shard two thirds larger, lit by day as well, so the
  // staff reads like the Thornspear's glaive and the storm in it shows at night)
  C.casterStaff(K, { kind: 'scarred', scale: PS, ribbon: team, thick: 1.5 });
  if (!outline) {
    const M = C.mats(K), s = PS * 1.65, z = 0.43 * PS + 0.012;
    K.mesh(new K.THREE.OctahedronGeometry(0.02 * s, 0), M.crystal(0xa898ff), { bone: 'prop_R', pos: [0, 0.006 * s, z], scale: [0.7, 0.7, 1.5], label: 'focus' });
    const B = new C.Batch(K), WM = W.warMats(K);
    if (lod < 2) for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + 0.4, r = 0.026 * s; B.add(C.sweep(K, [[0, 0, z - 0.04 * s], [Math.cos(a) * r, Math.sin(a) * r, z - 0.01 * s], [Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, z + 0.03 * s], [0, 0, z + 0.055 * s]], 0.0028 * s, { seg: 3, steps: lod ? 2 : 3, cap: false }), WM.horn(), { color: 0x1e1a18 }); }
    B.flush({ bone: 'prop_R', label: 'court.stormcage' });
    // (26 Dec, the owner: "a bit more glow": a paler, brighter shard, a soft halo round the cage by day, a clear violet
    // light with a faint flicker at night, and a flare round it while he calls the storm)
    K.light({ bone: 'prop_R', pos: [0, 0.006 * s, z], color: 0xa898ff, size: 0.62, day: 0.45, night: 1.55, flicker: 0.4 });
    K.light({ bone: 'prop_R', pos: [0, 0.006 * s, z], color: 0xc8c0ff, size: 0.9, day: 0.5, night: 0.9, flicker: 0.6, when: 'cast' });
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
