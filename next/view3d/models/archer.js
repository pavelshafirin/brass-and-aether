// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// (attack and ready, where the kind fights: infantryClips({ strike }), the attack being the rig's 'strike': one blow or shot
// from the ready pose back to it, its `hit` on the shot, and ready held between shots.)
// The Briar Archer of the Verdant Court (view3d/roster/court.md, U2): core ranged, air and ground. Read from the game
// camera (26 Dec, after the owner's note that the Court's people looked like medieval levies beside the Concord; 30 Dec
// after his notes on her face, cape and build): a tall night-hunter, dark-clad, an open face with a band of hunter's
// paint across the eyes, two horned tufts of bone swept back from the brow, long loose black hair in locks, a capelet
// over both shoulders and a swallow-tail cloak in the owner's colour that flares behind her, and a great war bow of
// pale horn nearly her height, carried level at the trail at rest and drawn to the ear in the attack, with long
// black-fletched arrows. Dark figure, pale horns, pale bow, one bold block of colour.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the female base, dressed by skin_court.js), the rig's
// archer preset, wide-legged. Painted on it: the face with pointed ears, black hair, a tunic of dark
// hide to mid-thigh laced at the throat, the sleeves rolled (a hide bracer on the bow arm), a dark sash, the quiver's
// strap across the chest, dark leggings and boots. Added here: the hair's locks (skin_court.js hairLocks; 27 Dec: black,
// no ponytail), the horned tufts, the capelet and the cloak with its hood thrown back (court_hunt.js hunterCape, hem cut as a swallow-tail),
// the belt's pouch, the war bow, the arrow and the long black quiver (court_war.js).
//   viewer.html?m=archer        opts={"outline":1}: flat black (DESIGN.md L1)
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SC from '../parts/skin_court.js';
import * as SD from '../parts/skin_dress.js';
import * as C from '../parts/court.js';
import * as W from '../parts/court_war.js';

const KIND = 'archer';
const L2 = (lod) => (lod === 0 ? 3 : lod === 1 ? 2 : 1), L3 = (lod, a, b, c) => (lod === 0 ? a : lod === 1 ? b : c);
const DR = SC.dress({ id: KIND, skin: [214, 162, 132], eyes: [86, 104, 62], hair: { col: [20, 18, 22], style: 'long' },
  tunic: { col: [52, 50, 40], hem: 0.24, sleeve: 'rolled', neck: 'laced', lace: [196, 168, 122], trim: [62, 44, 30], flare: 0.3 }, sash: [40, 34, 28], bracer: { side: 1 }, strap: { col: [70, 50, 34], a: [0.05, 0.505], b: [-0.075, 0.345] },
  legs: { col: [46, 46, 38], boots: { col: [40, 32, 26], top: 0.105 } },
  // (30 Dec) the hunter's paint: a band of soot and green across the eyes from temple to temple, the eyes themselves
  // left clear, and two fine lines from it down each cheek; from above it gives the open face the dark eye-line the
  // owl mask had
  facePaint: (x, y, z, dx, dy) => {
    const ax = Math.abs(x), band = SM((0.0048 - Math.abs(dy - 0.0008)) / 0.0012) * SM((0.03 - ax) / 0.004) * SM((ax - 0.0035) / 0.002);
    const eye = SM((1 - Math.hypot(dx / 0.0056, (dy - 0.0001) / 0.0024)) / 0.25);
    const lines = SM((0.0007 - Math.abs(dx - 0.002 + 0.12 * (dy + 0.004))) / 0.0004) * SM((-dy - 0.003) / 0.001) * SM((dy + 0.016) / 0.003);
    return [[26, 32, 24], 0.88 * Math.max(band * (1 - eye), lines)];
  } });
const SM = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const FG = SC.figure(KIND, DR, { build: 'f', preset: { stance: 1.25 }, girth: { thigh_L: 1.44, thigh_R: 1.44, shin_L: 1.38, shin_R: 1.38, uarm_L: 1.44, uarm_R: 1.44, farm_L: 1.36, farm_R: 1.36, pelvis: 1.28, spine: 1.28, chest: 1.28 } });
const P0 = SF.preset(FG), PS = P0.h / 0.7;

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
// (deathFps 20: the Court's deaths are the falling ones since 30 Dec; at 12 a second the first fifth of a second, the
// hands leaving the weapon, lost a sixth of the height between baked frames)
const IC = H.infantryClips(P0, { via: 'ready@0', id: KIND, death: 0, deathFps: 20, idleFps: 10, strike: { fps: 30, readyFps: 10 } });
export const meta = {
  variants: SC.variants(),
  id: 'archer', name: 'Briar Archer', kind: 'unit', faction: 'court', class: 'infantry-fine',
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
  if (outline) SD.outline(K, options.outline === 2);
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'archer', paint: DR.paint, outline });
  if (!outline) SC.faces(K, FG, lod, DR);
  // (27 Dec, the owner: "give her black hair and make it not be a pony tail") black hair worn long and loose, falling
  // from under the crest over the nape to the shoulder blades
  // (30 Dec, the owner wants it real hair, not one rigid sheet: overlapping locks that stir and stream back in the run)
  const F = SF.context(K, FG, KIND); F.huntCloth = [];
  F.huntCloth.push(...SC.hairLocks(F, FG, lod, DR, { n: 9, span: 1.1, drop: 0.19, seed: 7 }));
  const HM = C.huntMats(K), team = SC.wornDye(K), d = F.d, Hh = F.H, belt = d.hipY + 0.03 * Hh;
  // (30 Dec, the owner: "lets not have the mask covering their face, but I like the horns going backwards though, make
  // them slightly bigger and remove the top strip going backwards") no mask and no crest: an open face with the
  // hunter's paint across the eyes (painted on the skin, DR.facePaint), and the two horned tufts of bone swept back
  // from the brow, longer and thicker than they were
  for (const sd of [1, -1]) W.horn(K, { from: SC.headAnchor(FG, sd * 0.72, 0.52, 0.002), path: [[sd * 0.012, 0.02, -0.034], [sd * 0.025, 0.034, -0.088], [sd * 0.032, 0.036, -0.146]], r: 0.0135, mat: 'bone', color: 0xcfc2a4, seg: [5, 3, 3], steps: [5, 3, 1] });
  // the long hunting cloak in the owner's worn colour, to the knee, thrown back off the bow arm
  // (cut as a swallow-tail: two long points behind and a deep notch between them, which flare in the run and the draw)
  C.hunterCape(F, { len: 0.42, span: 175, spread: 0.32, rag: 0.03, cols: 9, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], lining: HM.wool(0x24221c), seed: 5, curve: 0.75,
    hem: (u) => 1 - 0.42 * Math.exp(-((u / 0.16) ** 2)) + 0.12 * Math.exp(-(((Math.abs(u) - 0.42) / 0.15) ** 2)) });
  // (30 Dec, the owner: "make archer's cape cover their shoulders") a hooded capelet over both shoulders and the upper
  // arms, falling at the back into the swallow-tail; the hood thrown back over it
  C.hunterCape(F, { len: 0.15, span: 170, off: 0.016, drop: 0.01, spread: 0.12, rag: 0.012, cols: 11, folds: 5, foldAmp: 0.005, curve: 0.25, hang: 0.6, rows: [[0, 0.1, 0.3, 0.55, 0.8, 1], [0, 0.4, 1]], zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], lining: HM.wool(0x24221c), seed: 9, label: 'capelet' });
  C.hoodDown(F, { mat: team });
  C.beltKit(F, { y: belt, pouches: 1 });
  // (LOD 0) a hardened bracer on the bow arm (the string's guard), and the shoulder's quiver strap's cord
  W.bracer(K, FG, { bone: 'farm_L', t0: 0.35, t1: 0.9 });
  // the great bow of horn and living wood, nearly her height, and the long black-fletched arrows
  W.warBow(K, { bone: 'prop_L', string: 'string', length: 0.74 * PS, nock: [0, 0.075 * PS, 0.01 * PS] });
  if (F.has('arrow') && lod < 2) W.warArrow(K, { bone: 'arrow', length: 0.44 * PS });
  // where her arrows leave: the bow's arrow rest at the grip (the bow's frame: the string at +y, so the shot flies to
  // -y), tagged with her weapon for the effects' muzzle picker (no flash: a bow has none)
  K.emit('muzzle', { bone: 'prop_L', pos: [0, -0.012 * PS, 0.004 * PS], dir: [0, -1, 0], when: 'shot', size: [0, 0], weapon: 'thorn' });
  W.warQuiver(K, { bone: 'pack', pos: [0.0, -0.12, -0.05], rot: [0.3, 0, 0.45], length: 0.26 * PS, arrows: 8 });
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
