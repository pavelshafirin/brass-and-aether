// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// (attack and ready, where the kind fights: infantryClips({ strike }), the attack being the rig's 'strike': one blow or shot
// from the ready pose back to it, its `hit` on the shot, and ready held between shots.)
// The Rocketeer of the Brass Concord (view3d/roster/concord.md, "Rocketeer", G.5 [FIG-T], G.6.10, G.7's period rule):
// anti-armour and anti-building infantry with a shoulder tube for Hale rockets. Read from the game camera: a long
// brass tube on his right shoulder sticking out both ends, a rack of red-nosed rockets on his back, a leather yoke over
// a team-colour tunic, a leather helmet with goggles on the brow.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the human_body base, dressed by skin_dress.js),
// the soldier preset. Painted on it: a trim-moustached face, the team-colour tunic with a deeper collar and navy cuffs,
// cinched at the belt, dark trousers into gaiters, black boots. Added here: the leather helmet with its goggles on the
// brow (skin_dress.js helmet), the leather yoke where the tube rubs and the rack's two team-colour straps. The gear
// (concord_arms.js): the rocket tube (rocketTube, in brass, its blast cone on its own hinge, a red-nosed Hale round in
// it) on the rig's `gun` bone; three Hale rockets nose-up in a rack on `pack`, their red noses over the left shoulder
// where the left hand reaches for them; a fourth on a bone of this model's own in the left hand while loading. At LOD 1
// and 2 the gear is this file's own lighter build of the same shapes.
//
// Clips (what the roster plays): idle (the rig's 16 s loop, variant 0: the tube sloped back on the shoulder), walk
// (the rig's run at the pace rule, the tube sloped), attack (one 2.4 s cooldown: the launch at phase 0 with the
// backblast out of the venturi, the tube lowered to the hip, a rocket from the rack, the venturi swung open, the round
// slid in, closed, shouldered and aimed: the first 0.8 of the cooldown, the rig's 'strike'), ready (the aim, held for
// the rest of it), death (spun round and down, the rig's variant 1).
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SD from '../parts/skin_dress.js';
import * as BODY from '../parts/body.js';
import { rocketTube, mats } from '../parts/concord.js';

const PI = Math.PI;
const KIND = 'rocketeer';
// the one skin in the Rocketeer's dress (view3d/parts/skin_dress.js): the tunic in the owner's colour with a dark
// collar and cuffs, dark trousers into canvas gaiters, the belt with its pouches, a trimmed moustache; the leather
// yoke, the harness straps and the helmet are add-ons below
const DR = SD.dress({
  face: 'trim', coat: { col: 'team', collar: [48, 51, 60], cuffs: [29, 36, 56], hem: 0.27, buttons: 5, straps: false },
  trousers: [38, 41, 49], legs: { kind: 'gaiters', col: [122, 112, 82] }, pouches: [0.045, -0.045], pack: [0.07, 0.38, 0.5], cap: SD.Y.cap - 0.004,
});
const FG = SD.figure(KIND, DR, { preset: { shoulder: 1.13 }, girth: { spine: 1.3, chest: 1.28, pelvis: 1.26, thigh_L: 1.5, thigh_R: 1.5, shin_L: 1.4, shin_R: 1.4 } });
const P0 = SF.preset(FG);
const PS = P0.h / 0.7;
const TUBE_R = 0.03;                   // the tube's radius in the library's frame (the sheet's 0.08 bore, a little less)
const RUN_DUR = H.clipInfo('run', P0).dur, RUN_DIST = H.stride('run', P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { death: 1, idleFps: 6, strike: { fps: 30, readyFps: 6 } });
export const meta = {
  variants: SD.variants(KIND),
  id: 'rocketeer', name: 'Rocketeer', kind: 'unit', faction: 'concord', class: 'infantry',
  radius: 0.36, height: 0.70,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
  },
};
const CLIP = IC.map;

const D = P0.dim, Hh = D.H, HS = Hh / 0.61;
let ROCKET = null, VENT = null, T3 = null;        // the tube's round and its venturi hinge (bones; set in build, read in pose)

// a shell over the torso between two heights (the body's own sections pushed out by off): the leather yoke
function yoke(F, K, mat, y0, y1, off, rows, seg) {
  const A = Array.from({ length: seg }, (_, k) => k / seg * PI * 2), rings = [];
  for (let i = 0; i < rows; i++) {
    const y = y0 + (y1 - y0) * i / (rows - 1), r = F.ring('torso', y), e = 2 / 2.4, o = off * (i === rows - 1 ? 0.5 : 1);
    rings.push(A.map((a) => {
      const s = Math.sin(a), c = Math.cos(a), sx = Math.sign(s) * Math.abs(s) ** e, sz = Math.sign(c) * Math.abs(c) ** e;
      return [sx * (r.rx + o), y, r.c[2] + sz * ((c >= 0 ? r.rf : r.rb) + o)];
    }));
  }
  K.skin(BODY.sheet(K.THREE, rings), mat, F.weights.torso, { label: 'yoke' });
}

// A Hale rocket of this model's own (the library's haleRocket, with its vanes, is 130 triangles: four of them are more
// than this figure can spend): the sheet-iron case and the red warhead, along +y from the tail at the origin, at pos
// and rot on bone; LOD 2 keeps only the warhead (what shows over the shoulder). case: false leaves the case off.
function hale(K, m, lod, bone, pos, rot, withCase = true) {
  const L = 0.14 * PS, r = 0.018 * PS, sg = [8, 5, 4][lod];
  const T = new K.THREE.Matrix4().compose(new K.THREE.Vector3(...pos), new K.THREE.Quaternion().setFromEuler(new K.THREE.Euler(...rot)), new K.THREE.Vector3(1, 1, 1));
  if (withCase && lod < 2) K.mesh(K.cyl(r, r, L * 0.72, sg, true), m.grey, { bone, m: T, pos: [0, L * 0.36, 0], label: 'rockets' });
  const nose = lod === 0 ? K.lathe([[r * 1.04, 0], [r * 0.85, L * 0.15], [r * 0.3, L * 0.27], [0, L * 0.28]], sg) : K.cone(r * 1.04, L * 0.28, sg).translate(0, L * 0.14, 0);
  K.mesh(nose, m.red, { bone, m: T, pos: [0, L * 0.72, 0], label: 'rockets' });
}

export function build(K, { lod, options = {} }) {
  if (options.outline) SD.outline(K);                                     // (L1: every material flat black)
  const M = K.M, m = mats(K), L0 = lod === 0, THREE = K.THREE;
  T3 = THREE;
  const team = M.cloth({ team: 1 }), leather = M.hide({ color: 0x5c3d26, rough: 0.6 });
  const brass2 = M.custom({ ...m.brass, side: 'double' });     // the tube's bore shows at its open ends
  // ---- the body and its dress
  // the one skin (bones, painted dress, the face variants), and the context the yoke is laid on
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'rocketeer', paint: DR.paint, outline: !!options.outline });
  if (!options.outline) SD.faces(K, FG, lod, KIND, DR.spec.cap);
  const F = SF.context(K, FG, KIND);
  // the leather helmet, the goggles pushed up on the brow
  SD.helmet(K, FG, lod, { goggles: 'brow', flap: false, col: 0x4a3524 });
  yoke(F, K, leather, D.chestY - (L0 ? 0.02 : 0.01) * Hh, D.neckY + 0.004 * Hh, 0.028 * Hh, L0 ? 4 : lod === 1 ? 3 : 2, L0 ? 12 : lod === 1 ? 8 : 6);
  // ---- helmet with goggles, belt, pouches
  // the rack's straps over both shoulders and down to the belt (team colour, so the colour shows past the rack from above)
  if (lod < 2) for (const s of [-1, 1]) {
    const c = F.J.chest, p = (x, y, z) => [s * x * Hh, y, z * Hh];
    K.mesh(K.tube([p(0.06, D.chestY + 0.02 * Hh, -0.125), p(0.07, D.shY + 0.035 * Hh, -0.03), p(0.065, D.shY + 0.01 * Hh, 0.075), p(0.06, D.chestY, 0.125), p(0.055, D.hipY + 0.05 * Hh, 0.115)], 0.009 * Hh, { seg: L0 ? 8 : 5, radial: 3 }).translate(-c[0], -c[1], -c[2]), team, { bone: 'chest', scale: [1, 1, 1], label: 'straps' });
  }
  // ---- the rocket in the left hand while loading (a bone of the model's own; hidden outside its window)
  K.bone('rocket_hand', { parent: 'prop_L', pos: [0, 0, -0.06 * PS] });
  const sc = new THREE.Matrix4().makeScale(PS, PS, PS);
  // ---- the tube and the rack
  let muzzle, breech;
  if (L0) {
    const T = rocketTube(K, 'gun', { m: sc, radius: TUBE_R, body: brass2, nose: 'red', venturi: true, round: 'nose' });
    ROCKET = T.bones.rocket; VENT = T.bones.venturi; muzzle = T.sockets.muzzle; breech = T.sockets.breech;
  } else {
    // the tube, lighter (the library's bones by the library's names and rests, which carry its prop scale: these
    // parts are authored at its unscaled sizes)
    const sg = lod === 1 ? 7 : 5, r = TUBE_R, z0 = -0.27, Lt = 0.55, S3 = [PS, PS, PS];
    VENT = K.bone('rocketTube.venturi', { parent: 'gun', pos: [r * 1.75 * PS, 0, z0 * PS], scale: S3 });
    ROCKET = K.bone('rocketTube.rocket', { parent: 'gun', pos: [0, 0, (z0 + Lt - 0.13) * PS], scale: S3 });
    K.mesh(K.cyl(r * PS, r * PS, Lt * PS, sg, true), brass2, { bone: 'gun', pos: [0, 0, (z0 + Lt / 2) * PS], rot: [PI / 2, 0, 0], label: 'tube' });
    K.mesh(K.cyl(r, r * 1.75, 0.055, sg, true), m.dark, { bone: VENT, pos: [-r * 1.75, 0, -0.0275], rot: [PI / 2, 0, 0], label: 'tube' });
    if (lod === 1) {
      K.mesh(K.box(0.014 * PS, 0.06 * PS, 0.022 * PS, 0), m.walnut, { bone: 'gun', pos: [0, -0.05 * PS, 0], rot: [0.25, 0, 0], label: 'tube' });
      K.mesh(K.box(0.032 * PS, 0.025 * PS, 0.09 * PS, 0), leather, { bone: 'gun', pos: [0, (-r - 0.008) * PS, (z0 + 0.12) * PS], label: 'tube' });
      K.mesh(K.cone(0.02, 0.04, 5), m.red, { bone: ROCKET, pos: [0, 0, 0.12], rot: [PI / 2, 0, 0], label: 'tube' });
    }
    muzzle = { bone: 'gun', pos: [0, 0, (z0 + Lt) * PS] }; breech = { bone: 'gun', pos: [0, 0, z0 * PS] };
  }
  // the round in the left hand (along the thumb, its middle in the palm)
  if (lod < 2) hale(K, m, lod, 'rocket_hand', [0, 0, 0], [PI / 2, 0, 0], true);
  // the rack: a board on the back, two iron bands across it, three rockets nose-up in it leaning to the left shoulder
  K.mesh(K.box(0.13, 0.1, lod === 2 ? 0.045 : 0.012, 0), lod === 2 ? m.leather : m.oak, { bone: 'pack', pos: [0.015, -0.005, lod === 2 ? -0.035 : -0.02], label: 'rack' });
  if (lod < 2) for (const y of (L0 ? [-0.02, 0.03] : [0.01])) K.mesh(K.box(0.14, 0.01, 0.042, 0), leather, { bone: 'pack', pos: [0.015, y, -0.042], label: 'rack' });
  for (const [x, tilt] of RACK) hale(K, m, lod, 'pack', [x, -0.03, -0.045], [0, 0, tilt], lod < 2);
  // the launch: a flash at the muzzle, the backblast and its smoke out of the venturi (fx draws the rocket's flight)
  K.emit('muzzle', { bone: muzzle.bone, pos: muzzle.pos, dir: [0, 0, 1], when: 'shot', size: [0.06, 0.14], life: 0.08 });
  K.emit('muzzle', { bone: breech.bone, pos: breech.pos, dir: [0, 0, -1], when: 'shot', size: [0.1, 0.24], life: 0.12 });
  K.emit('smoke', { bone: breech.bone, pos: breech.pos, dir: [0, 0.2, -1], when: 'shot', size: [0.1, 0.45], life: 1.6, speed: 0.6, rise: 0.08, color: 0xd8d2c6 });
  K.light({ bone: breech.bone, pos: breech.pos, color: K.PAL.fire, size: 0.7, day: 0.6, night: 1.6, when: 'shot' });
  K.socket('muzzle', { bone: muzzle.bone, pos: muzzle.pos });
  return { data: { rocket: ROCKET, vent: VENT } };
}
// the rack's three rockets: x on the back (the figure's left is +x) and their lean toward the left shoulder
const RACK = [[-0.02, -0.1], [0.015, -0.18], [0.05, -0.26]];

export function pose(P, clip, phase, o) {
  const Dt = (o && o.data) || {}, rc = CLIP[clip] || 'idle:0', out = H.pose(rc, phase, P0, { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n];
    B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  // the venturi swings on its own hinge by the rig's action turn; the round in the tube and the one in the hand show
  // when the rig's events say so
  const vb = P.B[Dt.vent || VENT];
  if (vb && out.action) vb.quaternion.set(out.action.q[0], out.action.q[1], out.action.q[2], out.action.q[3]);
  const ev = clip === 'attack' ? H.events(rc, phase, P0) : {};
  const rb = P.B[Dt.rocket || ROCKET];
  if (rb && clip === 'attack' && !ev.rocketLoaded) rb.scale.multiplyScalar(0.0001);
  if (!ev.rocketInHand) P.B.rocket_hand.scale.setScalar(0.0001);
  // (26 Dec, the owner: weapons a bit bigger and thicker so they read) the weapon drawn thicker by a fifth: its bone
  // scaled about the right hand's grip, its length kept (so the other hand's grip on it does not move)
  if (P.B.gun) P.B.gun.scale.set(1.2, 1.2, 1);
}

