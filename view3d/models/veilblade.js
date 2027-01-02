// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// (attack and ready, where the kind fights: infantryClips({ strike }), the attack being the rig's 'strike': one blow or shot
// from the ready pose back to it, its `hit` on the shot, and ready held between shots.)
// The Veilblade of the Verdant Court (view3d/roster/court.md): the cloaked assassin. Redesigned 27 Dec after the
// owner's note ("give them one larger curved sword, black cape instead of the robe. I dont like the veil on the
// sides, make a hood instead"): a lean woman in fitted dark leathers under a black cape to mid-calf, split up the
// back so its halves part over her legs in the run, lined in a deep dye of the owner's colour with a band of it down
// the front edges and a clasp of it at the throat; a deep black hood (no flare at the sides), a pale bone half mask
// in its shadow with two points of pale light for eyes; one long curved sabre in her right hand (court_war.js sabre),
// carried low and back, drawn for a diagonal cut with the whole body turning through it (humanoid.js, the 'blades'
// set).
//
// The body: one painted skin (view3d/parts/skin_figure.js on the female base, dressed by skin_court.js), the rig's
// assassin preset with the 'blades' set. Painted on it: the face with pointed ears, its lower half veiled in dark
// cloth up to the nose, cropped dark hair, a fitted dark tunic to mid-thigh with long sleeves, a team sash under the
// belt, hide bracers on both forearms, dark leggings with shin wraps, soft boots. Added here: the cape
// (court_hunt.js hunterCape), the hood (hoodUp), the mask and eyes, the clasp, two pouches, the sabre.
//   viewer.html?m=veilblade          opts={"outline":1}: flat black (DESIGN.md L1)
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SC from '../parts/skin_court.js';
import * as SD from '../parts/skin_dress.js';
import * as C from '../parts/court.js';
import * as W from '../parts/court_war.js';

const KIND = 'veilblade';
const DR = SC.dress({ id: KIND, skin: [194, 148, 118], eyes: [120, 112, 70], hair: { col: [42, 32, 24], style: 'crop' }, brows: [40, 30, 24],
  tunic: { col: [40, 42, 36], hem: 0.27, sleeve: 'long', neck: 'round', trim: [44, 46, 34], flare: 0.08 }, sash: 'team', sashW: 0.03, belt: [58, 44, 32],
  legs: { col: [38, 38, 34], wraps: { col: [56, 54, 44], top: 0.17 }, boots: { col: [34, 28, 22], top: 0.085 } },
  extra(p, n, region, side, out) {
    // hide bracers on both forearms (the blades lie along them)
    if (region === 'arm' && p[1] > 0.3 && p[1] < 0.345) { out.c = [70, 52, 38]; out.team = 0; out.shade = (0.86 + 0.14 * n[1]) * (Math.abs(((p[1] * 200) % 1) - 0.5) < 0.1 && n[2] > 0.3 ? 0.65 : 1); out.h += 0.5; }
  } });
// the veil: dark cloth over the face from the bridge of the nose down, so that under the hood only the eyes show
{
  const NOSE = SF.LM.face.noseTip[0];
  DR.face.paint = (x, y, z, dx, dy) => { const k = SD.sm((NOSE + 0.006 - y) / 0.002); return k > 0 ? [[40, 42, 34], k] : null; };
}
const FG = SC.figure(KIND, DR, { build: 'f', shoes: 'soft', preset: { stance: 1.06 }, girth: { thigh_L: 1.44, thigh_R: 1.44, shin_L: 1.38, shin_R: 1.38, uarm_L: 1.44, uarm_R: 1.44, farm_L: 1.38, farm_R: 1.38, pelvis: 1.26, spine: 1.26, chest: 1.26 } });
const P0 = SF.preset(FG), PS = P0.h / 0.7;
const info = (c) => H.clipInfo(c, P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
// (deathFps 20: the Court's deaths are the falling ones since 30 Dec; at 12 a second the first fifth of a second, the
// hands leaving the weapon, lost a sixth of the height between baked frames)
const IC = H.infantryClips(P0, { via: 'strike@0.2', id: KIND, death: 0, deathFps: 20, idleFps: 10, strike: { fps: 60, readyFps: 10 } });   // (the cut's arcs need 60 a second: dev/anim_humanoid.js bake error)
// the cut on the run: the cooldown, the strides in it, where the hit falls, and the strike's own length and hit time
const SI = info('strike'), MV = { cd: 1.5, strides: { attack_move_slow: 2, attack_move: 3, attack_move_fast: 4 }, hit: 0.75, sdur: SI.dur, shit: SI.ev * SI.dur };
export const meta = {
  variants: SC.variants(),
  id: 'veilblade', name: 'Veilblade', kind: 'unit', faction: 'court', class: 'infantry-fine',
  radius: 0.3, height: 0.75,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
    // (the Mirror Image cast, ["cast", id, "mirror"]: she gathers low and springs)
    cast_mirror: { dur: info('blink').dur, loop: false, fps: 30 },
    // blows on the move (MODELS.md attack_move, ready_move): she runs down a fleeing mark and cuts in her stride. Both
    // keep the jog's legs and hips; ready_move is the jog by the ground covered with the blades held up and out,
    // attack_move one cooldown (1.5 s, data.json) of three jogging strides with the cut laid over the arms and the
    // body, its hit late (0.75) so that a chase of cut after cut plays it on without a fade. The strides are the
    // jog's at a quicker cadence, 4.3 tiles a second, her chases' median in a real game; it is played by time, so it is
    // baked at three speeds (two, three and four strides a cooldown), listed in meta.moveStrikes for the engine to
    // blend by her speed
    attack_move: { dur: MV.cd, loop: true, fps: 40, hit: MV.hit },
    attack_move_slow: { dur: MV.cd, loop: true, fps: 40, hit: MV.hit }, attack_move_fast: { dur: MV.cd, loop: true, fps: 40, hit: MV.hit },
    ready_move: { dur: IC.clips.jog.dur, loop: true, fps: 30, dist: IC.clips.jog.dist },
  },
  moveStrikes: ['attack_move_slow', 'attack_move', 'attack_move_fast'].map((c) => ({ clip: c, speed: MV.strides[c] * IC.clips.jog.dist * IC.ds / MV.cd })),
};
const CLIP = Object.assign(IC.map, { cast_mirror: 'blink' });

export function build(K, { lod, options = {} }) {
  if (lod < 0) lod = 0;
  const outline = !!options.outline;
  if (outline) SD.outline(K, options.outline === 2);
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'veilblade', paint: DR.paint, outline });
  if (!outline) SC.faces(K, FG, lod, DR);
  const F = SF.context(K, FG, KIND); F.huntCloth = [];
  const HM = C.huntMats(K), WM = W.warMats(K), team = SC.wornDye(K), d = F.d, Hh = F.H, belt = d.hipY + 0.03 * Hh;
  // (27 Dec, the owner: "black cape instead of the robe ... I dont like the veil on the sides, make a hood instead")
  // The cape: black wool from the shoulders to mid-calf, split up the back from the hips so its two halves part over
  // the legs in the run (each half hangs on its own cloak chain), lined in the owner's colour, with a narrow band of
  // it down the front edges: from above, a black shape with a line of colour at its edges and a flash of it when the
  // halves open. The clasp at the throat is a disc of the owner's colour on a bone ring
  // (matte: the wool's sheen caught the blue of the sky and from the game camera the black read as navy; and (30 Dec)
  // noRim: the engine's rim of the owner's colour on grazing surfaces (rig.js) turned it navy from above too)
  const black = K.M.custom({ name: 'vb.blackwool', color: 0x141416, layer: C.lay(K, 'cloth'), bump: 1.4, rough: 1, rep: [6, 6], sheen: 0, noRim: true }), deep = SC.wornDye(K, { shade: 0.28 }), slit = 0.05;
  // ([archer10] on the weights it was cut for, court_hunt.js 'v8': on the smooth field it lay inside her more often,
  // by dev/cloth3d.mjs)
  C.hunterCape(F, { weights: 'v8', len: 0.62, span: 142, off: 0.03, drop: 0.05, rag: 0.03, spread: 0.32, curve: 0.18, hang: 0.6, cols: 10, folds: 5, foldAmp: 0.013,
    zones: [{ u0: -1, u1: -0.94, t0: 0, t1: 1, mat: team }, { u0: -0.94, u1: -slit, t0: 0, t1: 1, mat: black }, { u0: -slit, u1: slit, t0: 0, t1: 0.42, mat: black },
      { u0: slit, u1: 0.94, t0: 0, t1: 1, mat: black }, { u0: 0.94, u1: 1, t0: 0, t1: 1, mat: team }],
    lining: deep, cut: true, seed: 29 });
  // the hood: deep, close to the skull (no flare over the ears), its brow drawn forward so the face lies in its
  // shadow; the roll round the opening is the owner's colour
  // (30 Dec: the face in shadow from the front: the brow drawn further forward and the inside of the hood a near
  // black, only the roll at the opening in the owner's colour)
  C.hoodUp(F, { mat: black, lining: team, inner: K.M.custom({ name: 'vb.hoodinside', color: 0x070708, layer: C.lay(K, 'cloth'), rough: 1, rep: [4, 4], noRim: true }), size: 1.08, ears: 0, open: 118, brow: 0.7 });
  if (!outline) {
    // a half mask of pale bone over the brow and cheeks under the hood (the lower face veiled dark in the paint), dark
    // eye slits, and in them two points of pale green light that show at night
    const bone = [0.74, 0.71, 0.63], shade = [0.5, 0.47, 0.41];
    SC.warMask(K, FG, lod, { cols: lod === 0 ? 24 : lod === 1 ? 8 : 4, rows: lod === 0 ? 8 : 2, span: 1.15, lo: [[0, -0.16], [0.5, -0.08], [1.15, 0.0]], hi: [[0, 0.42], [0.5, 0.4], [1.15, 0.3]],
      off: (th, ph) => 0.0032 + 0.0018 * Math.exp(-((th / 0.2) ** 2)),
      col: (th, ph) => {
        const e = Math.exp(-(((Math.abs(th) - 0.34) / 0.15) ** 2) - ((ph - 0.08) / 0.05) ** 2), cheek = Math.exp(-(((Math.abs(th) - 0.55) / 0.08) ** 2) - ((ph + 0.02) / 0.03) ** 2);
        // (LOD 0's finer grid carries the carving: a groove down the brow's middle and thin dark lines under the eyes)
        const groove = Math.exp(-((th / 0.03) ** 2)) * (ph > 0.15 ? 1 : 0), tear = Math.exp(-(((Math.abs(th) - 0.3) / 0.025) ** 2)) * (ph < 0.02 && ph > -0.12 ? 1 : 0);
        const k = Math.min(1, e * 1.6), c = bone.map((v, i) => v + (shade[i] - v) * (Math.abs(th) > 0.9 ? 0.6 : 0) - 0.18 * cheek - 0.25 * groove - 0.3 * tear);
        // (30 Dec: in the hood's shadow: the brow of the mask nearly dark under the cowl's edge, the cheeks dim, so that
        // from the front the face is a shape in the dark, not a lit mask)
        const hs = 0.3 + 0.32 * Math.min(1, Math.max(0, (0.36 - ph) / 0.5));
        return c.map((v) => v * (1 - 0.94 * k) * hs);
      } });
    if (lod < 2) {
      const eyes = new C.Batch(K), glow = K.M.glow(0xc8ffd8, 0.15, { night: 2.4, color: 0x9ab8a0 });
      for (const sd of [1, -1]) eyes.add(new K.THREE.SphereGeometry(0.0042 * Hh / 0.7, lod === 0 ? 6 : 4, lod === 0 ? 4 : 3), glow, { pos: SC.headAnchor(FG, sd * 0.34, 0.08, 0.004), scale: [1.3, 0.45, 0.5] });
      eyes.flush({ bone: 'head', label: 'eyes', m: new K.THREE.Matrix4().copy(K.restWorld('head')).invert() });
    }
  }
  // the clasp at the throat
  if (lod < 2) {
    const cl = new C.Batch(K), y = d.shY + 0.02 * Hh, r = F.ring('torso', y), z = r.c[2] + r.rf + 0.035 * Hh;
    cl.add(new K.THREE.CylinderGeometry(0.016 * Hh, 0.016 * Hh, 0.006 * Hh, lod === 0 ? 10 : 6), team, { pos: [0, y, z], rot: [Math.PI / 2, 0, 0] });
    if (lod === 0) cl.add(new K.THREE.TorusGeometry(0.017 * Hh, 0.0035 * Hh, 4, 12), WM.bone(), { pos: [0, y, z + 0.002 * Hh], color: W.WAR.bone });
    cl.flush({ bone: 'chest', label: 'clasp', m: new K.THREE.Matrix4().copy(K.restWorld('chest')).invert() });
  }
  C.beltKit(F, { y: belt, pouches: 2 });
  // (LOD 0) a hardened bracer on the sword arm (the other's is painted), a braided cord from the clasp to each edge of the cape, and a vine of
  // moonsilver engraved along the sabre's fuller
  W.bracer(K, FG, { bone: 'farm_R', t0: 0.4, t1: 0.88 });
  { const y = d.shY + 0.02 * Hh, r = F.ring('torso', y), z = r.c[2] + r.rf + 0.03 * Hh;
    for (const sd of [1, -1]) W.cord(K, { bone: 'chest', pts: [[0, y, z], [sd * 0.035 * Hh, y - 0.012 * Hh, z - 0.004 * Hh], [sd * 0.07 * Hh, y - 0.006 * Hh, z - 0.02 * Hh]], r: 0.0042 * Hh / 0.7 }); }
  W.inlay(K, { bone: 'prop_R', z0: 0.09, z1: 0.36, y: (z) => { const u = (z - W.SABRE.blade) / (W.SABRE.point - W.SABRE.blade); return 0.075 * u * u + 0.007; }, ps: PS * 1.05, thick: 0.0069 });
  // the sabre in her right hand; its scabbard is not worn (it is drawn when she is seen)
  W.sabre(K, { bone: 'prop_R', ps: PS * 1.05, team });
  return { data: { cloth: F.huntCloth } };
}

// the bones the jog keeps on the move (the legs and the hips); the rest is the cut's or the ready's
const LEGS = /^(root|pelvis|thigh|shin|foot|toe)/;
function movePose(clip, phase) {
  let lp = phase, out;
  if (clip === 'ready_move') out = H.pose('ready', 0, P0, { seed: 0 });
  else {
    // the strike's phase: it starts so its blow lands at MV.hit of the clip, and outside its own length she holds the
    // ready (the strike begins and ends on it, so the seam is clean)
    lp = (phase * MV.strides[clip]) % 1;
    const t = ((phase - MV.hit) * MV.cd + MV.shit) / MV.sdur, sp = ((t % (MV.cd / MV.sdur)) + MV.cd / MV.sdur) % (MV.cd / MV.sdur);
    out = sp < 1 ? H.pose('strike', sp, P0, { seed: 0 }) : H.pose('ready', 0, P0, { seed: 0 });
  }
  const J = H.pose('jog', lp, P0, { seed: 0 });
  for (const n in J) if (LEGS.test(n)) out[n] = J[n];
  return [out, lp];
}
export function pose(P, clip, phase, o) {
  let out, cp = clip, cph = phase;
  if (MV.strides[clip] || clip === 'ready_move') { const [m, lp] = movePose(clip, phase); out = m; cp = 'jog'; cph = lp; }
  else out = H.pose(CLIP[clip] || 'idle:0', phase, P0, { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n]; B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  SC.swingCloth(P, cp, cph, ((o && o.data) || P.data || {}).cloth, out);
  // In the cut her chest twists hard (up to 90 degrees over her hips), and the cape, hung from it, swung round with it
  // like a board: on the run, where it streams back, it flew out to the side. Cloth hangs: through a blow each cape
  // panel keeps most of her facing (the model's own frame) instead of the chest's (its top, weighted to the chest,
  // still turns with her shoulders), so it swirls a little and trails behind her
  if (clip === 'attack' || MV.strides[clip]) {
    const T3 = P.K.THREE, qc = new T3.Quaternion().setFromRotationMatrix(P.world('chest'));
    const fix = qc.clone().invert().multiply(qc.clone().slerp(new T3.Quaternion(), 0.8));
    for (const n of ['cloak_L1', 'cloak_R1']) if (P.B[n]) P.B[n].quaternion.premultiply(fix);
  }
}
