// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// (attack and ready, where the kind fights: infantryClips({ strike }), the attack being the rig's 'strike': one blow or shot
// from the ready pose back to it, its `hit` on the shot, and ready held between shots.)
// The Briar Archer of the Verdant Court (view3d/roster/court.md, U2): core ranged, air and ground. Read from the game
// camera (26 Dec, after the owner's note that the Court's people looked like medieval levies beside the Concord): a
// tall night-hunter, dark-clad, a pale owl mask with two horned tufts, a long crest of plumes in the owner's colour
// swept back like a blade, a swallow-tail cloak in the owner's colour that flares behind her, a wing-case of chitin on
// the bow shoulder, and a great war bow of pale horn nearly her height, held out from her side at rest and drawn to
// the ear in the attack, with long black-fletched arrows. Dark figure, pale mask, pale bow, one bold block of colour.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the female base, dressed by skin_court.js), the rig's
// archer preset, wide-legged. Painted on it: the face with pointed ears, the russet hair drawn back, a tunic of dark
// hide to mid-thigh laced at the throat, the sleeves rolled (a hide bracer on the bow arm), a dark sash, the quiver's
// strap across the chest, dark leggings and boots. Added here: the braid, the owl mask (skin_court.js warMask) and
// its tufts, the crest, the cloak with its hood thrown back (court_hunt.js hunterCape, hem cut as a swallow-tail),
// the chitin wing-case, the belt's pouch, the war bow, the arrow and the long black quiver (court_war.js).
//   viewer.html?m=archer        opts={"outline":1}: flat black (DESIGN.md L1)
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SC from '../parts/skin_court.js';
import * as SD from '../parts/skin_dress.js';
import * as C from '../parts/court.js';
import * as W from '../parts/court_war.js';

const KIND = 'archer';
const L2 = (lod) => (lod === 0 ? 3 : lod === 1 ? 2 : 1), L3 = (lod, a, b, c) => (lod === 0 ? a : lod === 1 ? b : c);
const DR = SC.dress({ id: KIND, skin: [214, 162, 132], eyes: [86, 104, 62], hair: { col: [116, 60, 34], style: 'tied' },
  tunic: { col: [52, 50, 40], hem: 0.24, sleeve: 'rolled', neck: 'laced', lace: [196, 168, 122], trim: [62, 44, 30], flare: 0.3 }, sash: [40, 34, 28], bracer: { side: 1 }, strap: { col: [70, 50, 34], a: [0.05, 0.505], b: [-0.075, 0.345] },
  legs: { col: [46, 46, 38], boots: { col: [40, 32, 26], top: 0.105 } } });
const FG = SC.figure(KIND, DR, { build: 'f', preset: { stance: 1.25 }, girth: { thigh_L: 1.44, thigh_R: 1.44, shin_L: 1.38, shin_R: 1.38, uarm_L: 1.44, uarm_R: 1.44, farm_L: 1.36, farm_R: 1.36, pelvis: 1.28, spine: 1.28, chest: 1.28 } });
const P0 = SF.preset(FG), PS = P0.h / 0.7;

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { id: KIND, death: 0, idleFps: 6, strike: { fps: 30, readyFps: 10 } });
export const meta = {
  variants: SC.variants(),
  id: 'archer', name: 'Briar Archer', kind: 'unit', faction: 'court', class: 'infantry',
  radius: 0.32, height: 0.8,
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
  SF.skin(K, FG, lod, { name: 'archer', paint: DR.paint, outline });
  if (!outline) SC.faces(K, FG, lod, DR);
  SC.tail(K, FG, lod, DR, { braid: true });
  const F = SF.context(K, FG, KIND); F.huntCloth = [];
  const HM = C.huntMats(K), team = SC.wornDye(K), d = F.d, Hh = F.H, belt = d.hipY + 0.03 * Hh;
  // the owl mask: a half mask of pale bone over brow, eyes and nose, the eye wells dark, its brow swept up and back
  // into two horned tufts (from the game camera a pale face with two horns: never the plain face of a levy archer)
  const bone = [0.85, 0.8, 0.7], dark = [0.12, 0.11, 0.1];
  SC.warMask(K, FG, lod, { span: 1.35, cols: L3(lod, 14, 8, 5), rows: L3(lod, 5, 2, 2), lo: [[0, -0.42], [0.35, -0.2], [0.8, -0.08], [1.35, 0.02]], hi: [[0, 0.5], [0.4, 0.62], [0.9, 0.5], [1.35, 0.3]],
    off: (th, ph) => 0.0026 + 0.0022 * Math.exp(-(((ph - 0.32) / 0.12) ** 2)) + 0.0016 * Math.exp(-((th / 0.25) ** 2)) * Math.exp(-(((ph + 0.2) / 0.2) ** 2)),
    col: (th, ph) => { const e = Math.exp(-(((Math.abs(th) - 0.33) / 0.2) ** 2) - ((ph - 0.04) / 0.13) ** 2); return bone.map((v, k) => v + (dark[k] - v) * Math.min(1, e * 1.6)); } });
  for (const sd of [1, -1]) W.horn(K, { from: SC.headAnchor(FG, sd * 0.75, 0.5, 0.002), path: [[sd * 0.01, 0.025, -0.02], [sd * 0.02, 0.055, -0.055], [sd * 0.026, 0.07, -0.1]], r: 0.011, mat: 'bone', color: 0xcfc2a4, seg: [4, 3, 3], steps: [4, 2, 1] });
  // a crest of plumes in the owner's colour from the crown, streaming back over the braid
  // (long and swept back like a blade: from above it breaks the head's outline)
  W.plume(K, { at: SC.headAnchor(FG, 0.3, 1.2, 0.0), dir: [0, 0.32, -1], len: 0.3, w: 0.02, n: L2(lod), spread: 0.08, droop: 0.22, team: true });
  // the long hunting cloak in the owner's worn colour, to the knee, thrown back off the bow arm
  // (cut as a swallow-tail: two long points behind and a deep notch between them, which flare in the run and the draw)
  C.hunterCape(F, { len: 0.42, span: 175, spread: 0.32, rag: 0.03, cols: 9, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], lining: HM.wool(0x24221c), seed: 5, curve: 0.75,
    hem: (u) => 1 - 0.42 * Math.exp(-((u / 0.16) ** 2)) + 0.12 * Math.exp(-(((Math.abs(u) - 0.42) / 0.15) ** 2)) });
  C.hoodDown(F, { mat: team });
  // a wing-case of black-green chitin on the bow shoulder
  W.elytron(F, { side: 1, len: 0.11, w: 0.042, lift: 0.016, ps: PS });
  C.beltKit(F, { y: belt, pouches: 1 });
  // the great bow of horn and living wood, nearly her height, and the long black-fletched arrows
  W.warBow(K, { bone: 'prop_L', string: 'string', length: 0.74 * PS, nock: [0, 0.075 * PS, 0.01 * PS] });
  if (F.has('arrow') && lod < 2) W.warArrow(K, { bone: 'arrow', length: 0.44 * PS });
  // where her arrows leave: the bow's arrow rest at the grip (the bow's frame: the string at +y, so the shot flies to
  // -y), tagged with her weapon for the effects' muzzle picker (no flash: a bow has none)
  K.emit('muzzle', { bone: 'prop_L', pos: [0, -0.012 * PS, 0.004 * PS], dir: [0, -1, 0], when: 'shot', size: [0, 0], weapon: 'thorn' });
  W.warQuiver(K, { bone: 'pack', pos: [0.0, -0.12, -0.05], rot: [0.3, 0, 0.45], length: 0.26 * PS, arrows: 6 });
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
