// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// (attack and ready, where the kind fights: infantryClips({ strike }), the attack being the rig's 'strike': one blow or shot
// from the ready pose back to it, its `hit` on the shot, and ready held between shots.)
// The Thornspear of the Verdant Court (view3d/roster/court.md): the line holder, with a bonus against machines and
// beasts. Read from the game camera (26 Dec, after the owner's note that the Court's people looked like medieval
// levies): a tall warrior in a closed helm of black-green chitin with two great mandibles curving forward, a long crest
// of plumes in the owner's colour swept back from it, one great wing-case pauldron on the leading shoulder, a short
// hard mantle of dark hide, a sash in the owner's colour, a narrow wing-case shield along the left forearm, and a
// moon-bladed glaive: a long dark haft, a broad bright crescent with a hook on its back, swung in a wide arc.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the male base, dressed by skin_court.js), the rig's
// glaiveman preset (humanoid.js GLAIVE), wide-legged. Painted on it: the face with pointed ears, the dark hair
// cropped close, a dark tunic under a breastplate of bark plates laced at the sides, the belt and sash, leggings with
// strips wound over the shins, hide boots. Added here: the helm (skin_court.js warMask) and its mandibles, the crest,
// the pauldron, the mantle (court_hunt.js hunterCape), the belt's pouch, the glaive and the shield (court_war.js).
//   viewer.html?m=sentinel      opts={"outline":1}: flat black (DESIGN.md L1)
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SC from '../parts/skin_court.js';
import * as SD from '../parts/skin_dress.js';
import * as C from '../parts/court.js';
import * as W from '../parts/court_war.js';

const KIND = 'sentinel';
const DR = SC.dress({ id: KIND, skin: [194, 146, 114], eyes: [92, 74, 48], hair: { col: [46, 36, 24], style: 'crop' },
  tunic: { col: [40, 46, 36], hem: 0.25, sleeve: 'long', neck: 'round', flare: 0.12 }, breast: { col: [44, 58, 38], top: 0.488, bottom: 0.36 },
  sash: 'team', sashW: 0.03, legs: { col: [42, 40, 34], wraps: { col: [34, 44, 30], top: 0.2 }, boots: { col: [34, 28, 22], top: 0.1 } } });
const FG = SC.figure(KIND, DR, { build: 'm', preset: { stance: 1.22 } });
const P0 = SF.preset(FG), PS = P0.h / 0.7;

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { via: 'strike@0.13', id: KIND, death: 0, deathFps: 20, idleFps: 6, strike: { fps: 30, readyFps: 10 } });
export const meta = {
  variants: SC.variants(),
  id: 'sentinel', name: 'Thornspear', kind: 'unit', faction: 'court', class: 'infantry-fine',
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
  if (outline) SD.outline(K, options.outline === 2);
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'sentinel', paint: DR.paint, outline });
  if (!outline) SC.faces(K, FG, lod, DR);
  const F = SF.context(K, FG, KIND); F.huntCloth = [];
  const HM = C.huntMats(K), M = C.mats(K), team = SC.wornDye(K), d = F.d, Hh = F.H, belt = d.hipY + 0.03 * Hh;
  // the stag-beetle helm: a helm of black-green lacquered chitin, its brow ridge (paler) over the eyes, cheek and nape
  // guards, a pale ridge over the crown, and two great mandibles curving forward and up from the brow, well
  // clear of the head's outline from above
  const lac = [0.11, 0.15, 0.1], hi = [0.24, 0.32, 0.2];
  // (30 Dec, the owner: "thornspear's helmet looks like it's covering their eyes": the helm came down to the lip with
  // only a painted slit. Now its brow stops above the eyes, cheek guards come down beside them, and the eyes and brows
  // show under the lacquered brow ridge)
  SC.warMask(K, FG, lod, { span: Math.PI, cols: lod === 0 ? 26 : lod === 1 ? 10 : 5, rows: lod === 0 ? 9 : lod === 1 ? 3 : 2, lo: [[0, 0.2], [0.42, 0.17], [0.66, 0.06], [0.86, -0.3], [1.2, 0.36], [1.9, 0.3], [2.4, -0.35], [Math.PI, -0.45]],
    off: (th, ph) => 0.0034 + 0.0026 * Math.exp(-(((ph - 0.22) / 0.1) ** 2)) * Math.exp(-((th / 0.8) ** 2)) + 0.0012 * Math.exp(-((Math.sin(th) / 0.1) ** 2)) * (ph > 0.3 ? 1 : 0),
    col: (th, ph) => { const r = Math.exp(-((Math.sin(th) / 0.08) ** 2)) * (ph > 0.3 ? 1 : 0), e = Math.abs(th) < 0.75 ? Math.exp(-(((ph - 0.21) / 0.03) ** 2)) : 0; return lac.map((v, k) => (v + (hi[k] - v) * Math.max(r, e * 0.7))); } });
  for (const sd of [1, -1]) W.horn(K, { from: SC.headAnchor(FG, sd * 0.42, 0.32, 0.003), path: [[sd * 0.02, 0.03, 0.04], [sd * 0.026, 0.08, 0.08], [sd * 0.01, 0.13, 0.09], [sd * -0.012, 0.16, 0.06]], r: 0.016, color: 0x26301e });
  // a crest of plumes in the owner's colour from the helm's crown to the nape
  // (long and swept back like a blade)
  W.plume(K, { at: SC.headAnchor(FG, 0.2, 1.25, 0.004), dir: [0, 0.42, -1], len: 0.42, w: 0.026, n: lod === 2 ? 1 : lod ? 2 : 6, spread: 0.1, droop: 0.2, team: true });
  // one great wing-case pauldron of chitin on the leading (left) shoulder; the glaive's shoulder bare to swing
  W.elytron(F, { side: 1, len: 0.17, w: 0.06, lift: 0.024, ps: PS, rim: true });
  // a short hard mantle of dark hide over the shoulders and back (not a cloak: the Archer's is the long one); [court7]
  // brought round over the fronts of both shoulders (the owner wants capes over the shoulders), the hem rising steeply
  // to the front edges so it opens at the chest where his armour shows
  // ([archer8] 30 Dec, the owner: "the cape is still on the sides of their shoulders": closed round the base of the neck at
  // the throat and parting below it, court_hunt.js hunterCape's vee, so it lies over the tops of the shoulders)
  // ([archer10] on the weights it was cut for, court_hunt.js 'v8': on the smooth field it lay inside him more often,
  // by dev/cloth3d.mjs)
  if (options.cape !== 'none') C.hunterCape(F, { weights: 'v8', len: 0.17, span: 180, vee: 0.5, off: 0.002, hug: 0.008, armOut: -0.01, armFollow: 0.8, spread: 0.03, hang: 0.3, rag: 0.02, cols: 9, folds: 3, foldAmp: 0.004, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: HM.hide(0x2c2a22) }], lining: HM.wool(0x24221c), seed: 9, curve: 0.5, cleanFront: true, frontChest: 0.04, rows: [[0, 0.06, 0.15, 0.27, 0.4, 0.54, 0.68, 0.83, 1], [0, 0.5, 1]] });
  // ([fig18] LOD 1 cut to two rows down the mantle, was three: 24 triangles for the front's lappets within the 1000)
  // ([fig18] 31 Dec, the owner: from the front he looked as if he wore no mantle. Its front now comes over the
  // shoulders as two lappets of the same hide, meeting under the throat at a toggle of bone, rigid on the chest and
  // collarbones; a welt of pale sinew along their lower edges, the glaive's grip binding, so the dark hide reads)
  if (options.cape !== 'none' && options.yoke !== 'none') { const WM = W.warMats(K); C.hunterYoke(F, { mat: HM.hide(0x2c2a22), edge: WM.sinew(), edgeColor: W.WAR.sinew, clasp: WM.bone(), claspColor: W.WAR.bone }); }
  C.beltKit(F, { y: belt, pouches: 1 });
  // (LOD 0) a hardened bracer on the glaive arm, and a vine of moonsilver engraved down the crescent's dark core
  W.bracer(K, FG, { bone: 'farm_R', t0: 0.38, t1: 0.9 });
  W.inlay(K, { bone: 'gun', z0: 0.69, z1: 0.93, y: (z) => 0.012 + 0.045 * Math.sin((z - 0.66) / 0.3 * Math.PI), ps: PS, thick: 0.0061 });
  // the moon-bladed glaive and the wing-case shield strapped along the left forearm, its lacquered face the owner's
  W.glaive(K, { bone: 'gun', ps: PS, team: M.dye('cord') });
  W.leafShield(K, { bone: 'farm_L', pos: [0.045 * Hh, d.elbowY - 0.08 * Hh - F.J.farm_L[1], 0.0], rot: [0, Math.PI - 0.85, 0], len: 0.27, w: 0.052, ps: PS });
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
