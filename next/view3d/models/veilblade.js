// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// (attack and ready, where the kind fights: infantryClips({ strike }), the attack being the rig's 'strike': one blow or shot
// from the ready pose back to it, its `hit` on the shot, and ready held between shots.)
// The Veilblade of the Verdant Court (view3d/roster/court.md): the cloaked assassin. Read from the game camera: a lean
// woman low in a crouch, a raised hood stitched over with leaves and a short leaf-camouflage cape, so that she is the
// colour of the undergrowth; a scarf of the owner's colour wound round her neck (small and worn, but the one
// thing that tells whose she is) and a curved knife reversed along each forearm.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the female base, dressed by skin_court.js), the rig's
// assassin preset with the 'blades' set. Painted on it: the face with pointed ears (in the skin), its lower half
// veiled in dark cloth up to the nose, cropped dark hair, a fitted tunic of moss-dark wool to mid-thigh with long
// sleeves, a team sash under the belt, hide bracers on both forearms, dark leggings with shin wraps, soft boots.
// Added here: the hood raised over the head (court_hunt.js hoodUp, on skin_figure.js's measured head), the short cape,
// leaves stitched over both, the scarf wound round the neck, two pouches, the knives (court_hunt.js).
//   viewer.html?m=veilblade          opts={"outline":1}: flat black (DESIGN.md L1)
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SC from '../parts/skin_court.js';
import * as SD from '../parts/skin_dress.js';
import * as C from '../parts/court.js';

const KIND = 'veilblade';
const MOSS = [62, 68, 48];
const DR = SC.dress({ id: KIND, skin: [194, 148, 118], eyes: [120, 112, 70], hair: { col: [42, 32, 24], style: 'crop' }, brows: [40, 30, 24],
  tunic: { col: MOSS, hem: 0.27, sleeve: 'long', neck: 'round', trim: [44, 46, 34], flare: 0.08 }, sash: 'team', sashW: 0.03, belt: [58, 44, 32],
  legs: { col: [52, 52, 42], wraps: { col: [88, 80, 62], top: 0.17 }, boots: { col: [50, 40, 30], top: 0.085 } },
  extra(p, n, region, side, out) {
    // hide bracers on both forearms (the blades lie along them)
    if (region === 'arm' && p[1] > 0.3 && p[1] < 0.345) { out.c = [70, 52, 38]; out.team = 0; out.shade = (0.86 + 0.14 * n[1]) * (Math.abs(((p[1] * 200) % 1) - 0.5) < 0.1 && n[2] > 0.3 ? 0.65 : 1); out.h += 0.5; }
  } });
// the veil: dark cloth over the face from the bridge of the nose down, so that under the hood only the eyes show
{
  const NOSE = SF.LM.face.noseTip[0];
  DR.face.paint = (x, y, z, dx, dy) => { const k = SD.sm((NOSE + 0.006 - y) / 0.002); return k > 0 ? [[40, 42, 34], k] : null; };
}
const FG = SC.figure(KIND, DR, { build: 'f', preset: { stance: 1.06 }, girth: { thigh_L: 1.44, thigh_R: 1.44, shin_L: 1.38, shin_R: 1.38, uarm_L: 1.44, uarm_R: 1.44, farm_L: 1.38, farm_R: 1.38, pelvis: 1.26, spine: 1.26, chest: 1.26 } });
const P0 = SF.preset(FG), PS = P0.h / 0.7;
const info = (c) => H.clipInfo(c, P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { id: KIND, death: 0, idleFps: 6, strike: { fps: 60, readyFps: 10 } });   // (the cut's arcs need 60 a second: dev/anim_humanoid.js bake error)
// the cut on the run: the cooldown, the strides in it, where the hit falls, and the strike's own length and hit time
const SI = info('strike'), MV = { cd: 1.5, strides: { attack_move_slow: 2, attack_move: 3, attack_move_fast: 4 }, hit: 0.75, sdur: SI.dur, shit: SI.ev * SI.dur };
export const meta = {
  variants: SC.variants(),
  id: 'veilblade', name: 'Veilblade', kind: 'unit', faction: 'court', class: 'infantry',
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
  if (outline) SD.outline(K);
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'veilblade', paint: DR.paint, outline });
  if (!outline) SC.faces(K, FG, lod, DR);
  const F = SF.context(K, FG, KIND); F.huntCloth = [];
  const HM = C.huntMats(K), team = SC.wornDye(K), d = F.d, Hh = F.H, belt = d.hipY + 0.03 * Hh;
  // the short cape and the raised hood of leaf-green wool, lined dark, leaves stitched over both; cut to the small of
  // the back so the figure and the knives show
  const leafWool = HM.wool(0x4a5034), lining = HM.wool(0x34362a);
  const cape = C.hunterCape(F, { len: 0.3, span: 150, rag: 0.05, spread: 0.48, cols: 9, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: leafWool }], lining, seed: 29 });
  const hood = C.hoodUp(F, { mat: leafWool, lining, size: 1.04 });
  C.leafCamo(F, { cape, hood, n: 66 });
  // her eyes in the hood's shadow: two faint glints (lit a little of themselves, so the cowl's opening reads as a face in
  // shade and not a hole), at LOD 0 and 1
  if (!outline && lod < 2) {
    const e = SD.eyeAt(FG), gl = K.M.custom({ name: 'veilblade.glint', color: 0xcfc69a, emissive: 0xcfc69a, glow: 0.35, night: 0.3, grime: 0, ao: 0 });
    for (const sx of [1, -1]) K.mesh(new K.THREE.SphereGeometry(0.0042, 5, 4), gl, { bone: 'head', space: 'model', pos: [sx * e[0], e[1] + 0.001, e[2] + 0.004], label: 'veilblade.eyes', shadow: false });
  }
  // the scarf in the owner's colour: wound round the neck over the cape (from above, a ring of the colour round the
  // hood; its ends, on the rig's scarf bones, would hang below the short cape and read as a tail, so they are left off)
  C.hunterCape(F, { len: 0.075, span: 180, off: 0.036, rag: 0.014, spread: 0.07, cols: 8, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], lining: team, seed: 31, label: 'scarf' });
  C.beltKit(F, { y: belt, pouches: 2 });
  C.curvedKnife(K, { bone: 'prop_L', scale: PS * 1.15 }); C.curvedKnife(K, { bone: 'prop_R', scale: PS * 1.15 });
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
