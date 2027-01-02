// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// The Stormcaller of the Verdant Court (view3d/roster/court.md): the area caster, storms in pulses. Read from the game
// camera: a tall, heavy, broad-shouldered bearded man wrapped in one great dark mantle that the wind keeps pulling at, its yoke
// and borders in the owner's colour, a stag's antlers on a hide cap, and the lightning-scarred bough held as the storm's focus (the
// only light he carries, a violet glow in its fork).
//
// The body: one painted skin (view3d/parts/skin_figure.js on the male base, dressed by skin_court.js), the rig's
// caster preset with the 'storm' set (heavier and broader than the Oracle). Painted on it: the face with pointed ears
// (in the skin), long near-black hair (its mass standing off the skull in the skin), a robe of slate wool from the throat (laced) to the ankles with long sleeves, a
// belt and a sash of dark hide. Added here: the great mantle of near-black wool from the shoulders to the middle of the
// shins all round him, its yoke, front edges and hem in the owner's worn wool (skin_court.js wornDye), the hair falling behind to the shoulders and the hide band binding it that the antlers
// spring from (skin_court.js hairFall, headBand), the antlers with their hawk feathers, the pouches, the scarred staff with a pale stone in its
// fork (court_hunt.js). The mantle hangs on the rig's cloak chains, back and fronts (humanoid.js cloth, frontCloak),
// and whips behind him as he calls.
//   viewer.html?m=stormcaller          opts={"outline":1}: flat black (DESIGN.md L1)
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SC from '../parts/skin_court.js';
import * as SD from '../parts/skin_dress.js';
import * as C from '../parts/court.js';
import * as W from '../parts/court_war.js';

const KIND = 'stormcaller';
const ROBE = [64, 68, 74];
const DR = SC.dress({ id: KIND, skin: [198, 154, 126], eyes: [110, 124, 132], hair: { col: [46, 42, 40], style: 'long' }, brows: [50, 48, 46],
  tunic: { col: ROBE, hem: 0.2, sleeve: 'long', neck: 'laced', lace: [40, 34, 30], trim: [42, 44, 48], flare: 0.06 }, belt: [52, 40, 30], sash: [46, 38, 32],
  legs: { col: ROBE, boots: { col: [50, 40, 32], top: 0.07 } } });
// (30 Dec, the owner: "make stormcaller masculine": a man's build, broad in the shoulder and deep in the chest over
// narrower hips, a thick neck, heavier arms; and a beard under the stag's skull)
const FG = SC.figure(KIND, DR, { build: 'm', shoes: 'slipper', preset: { stance: 1.1, shoulder: 1.13 }, girth: { thigh_L: 1.42, thigh_R: 1.42, shin_L: 1.36, shin_R: 1.36, uarm_L: 1.56, uarm_R: 1.56, farm_L: 1.44, farm_R: 1.44, pelvis: 1.22, spine: 1.38, chest: 1.46, neck: 1.3 } });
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
  // ([storm1] 31 Dec, the owner: "stormcaller cape and skirt does not look good. lets make it more a large mantle all
  // around him": the robe's skirt, the back-only storm mantle and the capelet over it, three pieces that read as
  // unrelated, are gone.) One great mantle of heavy wool instead: laid on the shoulders and closed at the throat, it
  // wraps him front, sides and back to the middle of the shins, fuller at the hem, in deep soft folds; open down the
  // front (court_hunt.js hunterCape's open: a cope's fronts), its edges lying over the forearms and lifted with them, so
  // the staff comes out between them. The owner's colour in big shapes from above: the yoke over the shoulders, and a
  // band down both front edges and round the hem; the lining a dark shade of it, showing where the fronts part.
  // Cloth: the back on the rig's cloak chains (humanoid.js cloth(): it hangs, streams and gives way to his legs and the
  // ground), the sides and fronts below the hips on the skirt bones over his thighs, the cloth over the arms with them.
  const storm = HM.wool(0x26292e), lining = SC.wornDye(K, { shade: 0.5 });
  const body = storm, ty = 0.17, te = 0.955, th = 0.94;
  // ([storm3] from behind and above, the game's view, the yoke was a straight band across the shoulders with square
  // corners. Its lower edge now follows the shoulders: level under the shoulder caps, it turns without a corner behind
  // them and curves down to a soft point between the shoulder blades, where the hood lies (below); in front it keeps to
  // the top of the chest and meets the bands down the front edges. u is 0 down the middle of the back, 1 at the fronts.
  // (Its line under the caps is kept where it was: drawn higher there, the rows over the shoulders moved and the cloth
  // went into the body more at rest, dev/cloth3d.mjs)
  // (and the mantle's hood, lying down flat on his back from the collar to a soft point below the yoke's, in a deeper
  // dye than the lining so it reads on the yoke from above: the one thing on the back, and what the yoke's curve follows;
  // the back's deep folds begin under the two, court_hunt.js foldFrom)
  const ySh = 0.17, yTip = 0.3, yk = (u) => { const x = Math.abs(u);
    if (x >= 0.45) return ySh + (ty - ySh) * ((k) => k * k * (3 - 2 * k))(Math.min(1, (x - 0.45) / 0.3));
    const q = Math.hypot(x / 0.45, 0.12) - 0.12; return ySh + (yTip - ySh) * Math.max(0, 1 - q) ** 1.6; };
  const zones = lod === 2 ? [{ u0: -1, u1: 1, t0: 0, t1: ty, t1f: yk, mat: team }, { u0: -1, u1: 1, t0: ty, t0f: yk, t1: 1, mat: body }]
    : [{ u0: -1, u1: 1, t0: 0, t1: ty, t1f: yk, mat: team }, { u0: -1, u1: -te, t0: ty, t1: 1, mat: team }, { u0: te, u1: 1, t0: ty, t1: 1, mat: team },
      ...(lod === 0 ? [{ u0: -te, u1: te, t0: ty, t0f: yk, t1: th, mat: body }, { u0: -te, u1: te, t0: th, t1: 1, mat: team }] : [{ u0: -te, u1: te, t0: ty, t0f: yk, t1: 1, mat: body }])];
  // ([storm2] yoke: the cloth over each shoulder and on the upper arm rides the rig's shoulder bone for the mantle,
  // humanoid.js shoulderCloak, lifted by the arm that pushes into it, so his arms raised for the storm take the yoke up
  // with them instead of coming through it)
  if (options.cape !== 'none') C.hunterCape(F, { len: 0.66, span: 180, vee: 0, open: (t) => 0.03 + 0.25 * Math.min(1, Math.max(0, (t - 0.07) / 0.35)) ** 1.2,
    off: 0.006, hug: 0.012, armOut: 0.065, hang: 0.1, spread: 0.28, frontOut: 0.09, drop: 0.1, rag: 0.012, cleanFront: true, curve: 0.16, folds: 9, foldAmp: 0.024,
    colsL: [33, 12, 8], rows: [[0, 0.05, 0.12, 0.2, 0.3, 0.42, 0.55, 0.69, 0.84, 1], [0, ty, 0.5, 1]], hemRoll: false,
    fronts: [0.9, 2.5], frontTop: 0.1, armFollow: 0.6, armFall: 0.12, armBack: 0.35, trunk: 1, yoke: { r0: 0.022, r1: 0.113, down: 0.126, dz: 1.24 },
    zones, lining, seed: 17, foldFrom: (u) => Math.max(yk(u) * 0.8, 0.36 * (1 - Math.abs(u) / 0.25)), hood: { t1: 0.38, w: 0.145, cols: [11, 3], rows: [10, 2], mat: SC.wornDye(K, { shade: 0.3 }) } });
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
    // ([storm3] three bars at LOD 1, four close up: the hood on his back took the game camera's level to its budget)
    if (lod < 2) for (let i = 0, nb = lod ? 3 : 4; i < nb; i++) { const a = i / nb * Math.PI * 2 + 0.4, r = 0.026 * s; B.add(C.sweep(K, [[0, 0, z - 0.04 * s], [Math.cos(a) * r, Math.sin(a) * r, z - 0.01 * s], [Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9, z + 0.03 * s], [0, 0, z + 0.055 * s]], 0.0028 * s, { seg: 3, steps: lod ? 2 : 3, cap: false }), WM.horn(), { color: 0x1e1a18 }); }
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
  const cloth = ((o && o.data) || P.data || {}).cloth;
  SC.swingCloth(P, clip, phase, cloth, out);
}
