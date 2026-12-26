// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// (attack and ready, where the kind fights: infantryClips({ strike }), the attack being the rig's 'strike': one blow or shot
// from the ready pose back to it, its `hit` on the shot, and ready held between shots.)
// The Briar Archer of the Verdant Court (view3d/roster/court.md, U2): core ranged, air and ground. Read from the game
// camera: a slight, tall woman in buckskin under a hooded capelet in the owner's colour, the recurve bow in her left
// hand, a quiver of fletched thorn arrows on her back.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the female base, dressed by skin_court.js), the rig's
// archer preset. Painted on it: the face with pointed ears (in the skin), the russet hair drawn back (standing off the skull in the skin), a tunic of dark
// hide (well apart from her skin) to mid-thigh, laced at the throat in pale thong, its hem bound darker, the sleeves rolled (bare forearms, a hide bracer on the bow arm), a
// team-colour sash under the belt, the quiver's strap across the chest, wool leggings, hide boots. Added here: the
// braid from the tie at the nape, the hooded capelet in the owner's colour (worn wool: skin_court.js wornDye) to the shoulder blades
// with its hood thrown back, the belt's pouches, the bow and a nocked arrow (court_hunt.js, court_fey.js) and the
// quiver of brown hide (skin_court.js quiver: the gallery's birch bark read as a white tube from above).
//   viewer.html?m=archer        opts={"outline":1}: flat black (DESIGN.md L1)
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SC from '../parts/skin_court.js';
import * as SD from '../parts/skin_dress.js';
import * as C from '../parts/court.js';

const KIND = 'archer';
const DR = SC.dress({ id: KIND, skin: [214, 162, 132], eyes: [86, 104, 62], hair: { col: [116, 60, 34], style: 'tied' },
  tunic: { col: [104, 74, 50], hem: 0.24, sleeve: 'rolled', neck: 'laced', lace: [196, 168, 122], trim: [62, 44, 30], flare: 0.3 }, sash: 'team', bracer: { side: 1 }, strap: { col: [70, 50, 34], a: [0.05, 0.505], b: [-0.075, 0.345] },
  tabard: { col: 'team', w: 0.05, bottom: 0.3 }, legs: { col: [78, 74, 58], boots: { col: [62, 46, 34], top: 0.105 } } });
const FG = SC.figure(KIND, DR, { build: 'f', preset: { stance: 1.08 }, girth: { thigh_L: 1.44, thigh_R: 1.44, shin_L: 1.38, shin_R: 1.38, uarm_L: 1.44, uarm_R: 1.44, farm_L: 1.36, farm_R: 1.36, pelvis: 1.28, spine: 1.28, chest: 1.28 } });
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
  // a hooded capelet in the owner's colour, worn and faded, to the shoulder blades and open at the front so that the
  // tunic, the quiver's strap and the hood thrown back all show
  C.hunterCape(F, { len: 0.14, span: 150, spread: 0.12, rag: 0.045, cols: 11, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], lining: HM.wool(0x5a4c3a), seed: 5 });
  C.hoodDown(F, { mat: team });
  C.beltKit(F, { y: belt, pouches: 2 });
  C.feyBow(K, { bone: 'prop_L', string: 'string', length: 0.56 * PS });
  if (F.has('arrow') && lod < 2) C.thornArrow(K, { bone: 'arrow', length: 0.4 * PS });
  // where her arrows leave: the bow's arrow rest at the grip (the bow's frame: the string at +y, so the shot flies to
  // -y), tagged with her weapon for the effects' muzzle picker (no flash: a bow has none)
  K.emit('muzzle', { bone: 'prop_L', pos: [0, -0.012 * PS, 0.004 * PS], dir: [0, -1, 0], when: 'shot', size: [0, 0], weapon: 'thorn' });
  SC.quiver(K, { bone: 'pack', pos: [0.0, -0.08, -0.05], rot: [0.3, 0, 0.4], length: 0.24 * PS, arrows: 5 });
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
