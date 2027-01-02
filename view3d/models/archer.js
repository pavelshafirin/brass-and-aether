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
// strap across the chest, dark leggings and boots. Added here: the hair's masses (skin_court.js hairMasses; 27 Dec: black,
// no ponytail), the horned tufts, the capelet and the cloak with its hood thrown back (court_hunt.js hunterCape, hem cut as a swallow-tail),
// the belt's pouch, the war bow, the arrow and the long black quiver (court_war.js).
//   viewer.html?m=archer        opts={"outline":1}: flat black (DESIGN.md L1)
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SC from '../parts/skin_court.js';
import * as SD from '../parts/skin_dress.js';
import * as FACE from '../parts/face.js';
import * as C from '../parts/court.js';
import * as W from '../parts/court_war.js';

const KIND = 'archer';
const L2 = (lod) => (lod === 0 ? 3 : lod === 1 ? 2 : 1), L3 = (lod, a, b, c) => (lod === 0 ? a : lod === 1 ? b : c);
// Her head (30 Dec, the owner: "the archer and surgeon don't look good ... try to make a more believable design"): a
// designed head (view3d/parts/face.js), a lean fey hunter: a narrow jaw and a small firm chin, high cheekbones with the
// plane falling in under them, a long narrow nose, narrowed eyes tilted up at their outer corners under long brows
// that rise to the temples, an easy mouth; very dark brown hair drawn back off the brow.
// Her hunter's paint (30 Dec, the owner: "the archer face paint, lets not have it just be rectangles"): marks shaped
// to the face and put on with a brush (FACE.brush: a stroke that swells and tapers, uneven at its edge), light
// enough that the eyes and brows stay the strongest things in the face. Four designs, PAINT chooses:
//   falcon  a hunting bird's malar stripe: from under the outer half of the eye down the cheek, tapering, and a
//           short wing from the eye's outer corner back to the temple
//   thorns  three thorn ticks over the outer brow, a line narrowing down the nose's bridge, a dot under each eye
//   sweep   one broad dry stroke along the cheekbone from beside the nose to the temple, and a stroke on the chin
//   talons  three claw strokes raked down each cheek from the cheekbone, and a tick between the brows
const WOAD = [36, 58, 48], MADDER = [138, 44, 36], MOSS = [42, 80, 58], MOSS_D = [30, 76, 54];
const PAINTS = {
  falcon: (x, y, sd) => [WOAD, 0.8 * Math.max(FACE.brush(x, y, [0.0138, 0.5699], [0.0172, 0.5640], [0.0160, 0.5552], 0.0015, 0.00025, { belly: 0.12, wm: 0.0017, seed: sd }),
    FACE.brush(x, y, [0.0186, 0.5729], [0.0228, 0.5731], [0.0266, 0.5762], 0.0010, 0.0002, { belly: 0.2, seed: sd + 4 }))],
  thorns: (x, y, sd) => [MADDER, 0.78 * Math.max(...[0.0112, 0.0152, 0.0190].map((bx, i) => FACE.brush(x, y, [bx, 0.5822 + 0.0004 * i - 0.9 * Math.max(0, bx - 0.0155) * 0.3], [bx + 0.0008, 0.5842], [bx + 0.0022 + 0.0004 * i, 0.5868 + 0.0006 * i], 0.00085, 0.0001, { belly: 0.1, seed: sd + i, dry: 0.15 })),
    FACE.brush(x, y, [0, 0.5768], [0, 0.570], [0, 0.5622], 0.0010, 0.0002, { belly: 0.15, seed: 3 }), SM((0.00095 - Math.hypot(x - 0.0119, y - 0.5668)) / 0.0004))],
  // (31 Dec, the owner: "make the face paint a bit more prominent": the sweep wider and longer, a deeper green laid
  //  on fuller, cleaner at its edge and less dry, so that from the game's camera it shows as a touch of colour)
  sweep: (x, y, sd) => [MOSS_D, 0.86 * Math.max(FACE.brush(x, y, [0.0058, 0.5667], [0.0192, 0.5624], [0.0294, 0.5748], 0.0007, 0.00035, { belly: 0.5, wm: 0.0026, seed: sd, dry: 0.5, edge: 0.6 }),
    FACE.brush(x, y, [0, 0.5450], [0, 0.5415], [0, 0.5378], 0.0011, 0.0003, { belly: 0.2, seed: 5, edge: 0.6 }))],
  talons: (x, y, sd) => [WOAD, 0.78 * Math.max(...[0, 1, 2].map((i) => FACE.brush(x, y, [0.0146 + 0.0027 * i, 0.5662 + 0.0007 * i], [0.0150 + 0.0029 * i, 0.5610], [0.0128 + 0.0031 * i, 0.5532 + 0.0022 * i], 0.00095, 0.00015, { belly: 0.15, seed: sd + i })),
    FACE.brush(x, y, [0, 0.5812], [0, 0.5795], [0, 0.5778], 0.0007, 0.0002, { belly: 0.3, seed: 9 }))],
};
const PAINT = 'sweep';
const CIRCLET = 'horn';
const HEAD = FACE.make({ id: KIND, skin: [212, 164, 136], eyes: [96, 118, 66], hair: { col: [44, 31, 24], style: 'back' }, brow: [34, 26, 22], browK: 1.0,
  lip: [158, 100, 92], lipTint: 0.4, blush: 0.1, jaw: 0.2, chinW: 0.0085, cheek: 0.0017, hollow: 0.0014,
  tilt: 0.0007, lidU: 0.0020, lidL: 0.0012, arch: 0.0015, browY: 0.5788, point: 1,
  noseW: [[0.556, 0.0038], [0.559, 0.0041], [0.5625, 0.0033], [0.568, 0.0028], [0.5735, 0.0032]], ala: 0.003, alaX: 0.0047,
  upper: 0.0012, lower: 0.0016, lipU: 0.0024, lipL: 0.0031, mouthW: 0.0098, turn: -0.0001,
  // (the two sides by the same brush, not the same stroke: a hand does not repeat itself)
  mark: (x, y) => PAINTS[PAINT](Math.abs(x), y, x < 0 ? 11 : 1) });
const DR = SC.dress({ id: KIND, head: HEAD, skin: [214, 162, 132], eyes: [86, 104, 62], hair: { col: [44, 31, 24], style: 'long' },
  tunic: { col: [52, 50, 40], hem: 0.24, sleeve: 'rolled', neck: 'laced', lace: [196, 168, 122], trim: [62, 44, 30], flare: 0.3 }, sash: [40, 34, 28], bracer: { side: 1 }, strap: { col: [70, 50, 34], a: [0.05, 0.505], b: [-0.075, 0.345] },
  legs: { col: [46, 46, 38], boots: { col: [40, 32, 26], top: 0.105 } } });
const SM = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const FG = SC.figure(KIND, DR, { build: 'f', shoes: 'soft', preset: { stance: 1.25 }, girth: { thigh_L: 1.44, thigh_R: 1.44, shin_L: 1.38, shin_R: 1.38, uarm_L: 1.44, uarm_R: 1.44, farm_L: 1.36, farm_R: 1.36, pelvis: 1.28, spine: 1.28, chest: 1.28 } });
const P0 = SF.preset(FG), PS = P0.h / 0.7;
// (30 Dec, the owner: "test a version with their cape being longer too") The cloak's length, for him to choose: 'knee'
// (to just above the knee, as she had it) or 'long' (to mid-calf: the swallow-tail's points to the calf, the notch
// between them to the back of the knee). The model's option `cape` overrides it (viewer.html?m=archer&opts={"cape":"long"}).
// (30 Dec, the owner: "go with the longer cape.")
export const CAPE = 'long';
const ARM_HOLD = { L: 0.85, R: 0.6 }, ARM_BACK = 0.1, ARM_RAMP = 0.12;     // ([fig20] the mantle at the shoulder's point on the upper arm: build)
const CLOAK = { knee: { len: 0.42, spread: 0.32, notch: 0.42 }, long: { len: 0.6, spread: 0.3, notch: 0.3 } };

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
// (deathFps 20: the Court's deaths are the falling ones since 30 Dec; at 12 a second the first fifth of a second, the
// hands leaving the weapon, lost a sixth of the height between baked frames)
// (the via, the pose a change of clip passes through: the bow held up before her at the shot's SET, the legs the crouch's,
// so that she settles from the stance into the crouch in two movements, the hips first, and the bow goes round the legs)
const IC = H.infantryClips(P0, { via: 'attack@' + H.BOW_T.set, id: KIND, death: 0, deathFps: 20, idleFps: 10, strike: { fps: 30, readyFps: 10 } });
export const meta = {
  variants: SC.variants(),
  id: 'archer', name: 'Briar Archer', kind: 'unit', faction: 'court', class: 'infantry-fine',
  radius: 0.32, height: 0.8,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
    drawIn: { dur: H.BOW_IN.dur, loop: false, fps: 30, hit: H.BOW_IN.hit },
  },
  // (30 Dec, the owner: "we dont need animations on damage taken (like in the archer for instance)": she never plays
  // her 'hit'; it stays baked only because its blend slot also carries the 'via' pose, actors.js)
  flinch: false,
  // the shot's wind-up begins at the bow's SET (humanoid.js BOW_T): actors.js plays it from there into the loose
  // and a wind-up begun from rest plays 'drawIn' (up out of the crouch and drawing in one movement) into the loose
  windSeg: { w0: H.BOW_T.set, first: 'drawIn' },
};
const CLIP = { ...IC.map, drawIn: 'drawIn' };

export function build(K, { lod, options = {} }) {
  if (lod < 0) lod = 0;
  const outline = !!options.outline;
  if (outline) SD.outline(K, options.outline === 2);
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'archer', paint: DR.paint, outline });
  if (!outline) SC.faces(K, FG, lod, DR);
  // (27 Dec, the owner: "give her black hair and make it not be a pony tail"; 30 Dec: real hair, not one rigid sheet,
  // and a believable head) long loose hair, a very dark brown, in five large masses with a body of their own that lie
  // on the skull from the crown, pass behind the pointed ears and fall over the hood's roll to the shoulder blades;
  // they stir and stream back in the run (skin_court.js hairMasses)
  const F = SF.context(K, FG, KIND); F.huntCloth = [];
  F.huntCloth.push(...SC.hairMasses(F, FG, lod, DR, { drop: 0.19, seed: 7 }));
  const HM = C.huntMats(K), team = SC.wornDye(K), d = F.d, Hh = F.H, belt = d.hipY + 0.03 * Hh;
  // (30 Dec, the owner: "make archers horn things on their head a headband/brace", "I also don't want the backwards
  // horns gone", then: "make it one solid piece instead of a band and make the things going backwards longer") one
  // carved horn circlet: a half-crown on the brow and temples that runs on back into two long prongs swept back over
  // her hair, band and prongs one piece (skin_court.js hornCirclet; CIRCLET chooses among its designs)
  // ([fig17] 31 Dec, the owner: "make archer headware a little thicker": the band's thickness off the head 0.0024 ->
  // 0.0031 and the prongs' radius 0.0042 -> 0.0053, about 30 % and 26 %; the same course over the head and the same
  // height of band, its inner face still on the skin and hair, so it reads as a solid piece from the game camera)
  SC.hornCirclet(K, FG, lod, { design: CIRCLET, t: 0.0031, rr: 0.0053 });
  // the hunting cloak in the owner's worn colour, hung from behind the shoulders so that it falls down her back behind
  // the arms (30 Dec: at 175 deg it came round over the arms and read from above as cloth on the sides of her shoulders),
  // cut as a swallow-tail: two long points behind and a deep notch between them, which flare in the run and the draw.
  // Its length is CAPE's (the owner's choice; options.cape in the viewer shows the other). (30 Dec, the owner: "i dont
  // like how the cape makes the archer's shoulders look very large") it hangs from the back only (span 70: its edges
  // behind the shoulder blades, armOut -0.04: inside the shoulders' points), thin and close (off 0.006 H, shallow
  // folds), so it falls straight down her back and never stands out past her arms
  // ([archer9] the quiver is strapped on over the cloak: its line on the back in the rest pose, under which the cloth
  // is held to the back (hunterCape's pin) instead of swinging out through it)
  const QV = { pos: H.BOW_QUIVER.pos, rot: H.BOW_QUIVER.rot, length: H.BOW_QUIVER.len * PS };   // (the rig reaches into it: humanoid.js BOW_QUIVER)
  const qv = (yy) => { const v = new K.THREE.Vector3(0, yy, 0).applyEuler(new K.THREE.Euler(...QV.rot)); return [F.J.pack[0] + QV.pos[0] + v.x, F.J.pack[1] + QV.pos[1] + v.y, F.J.pack[2] + QV.pos[2] + v.z]; };
  const pin = F.J.pack && options.pin !== 'off' ? [{ a: qv(0), b: qv(QV.length), r: 0.03 * PS }] : [];
  const cl = CLOAK[(options.cape in CLOAK) ? options.cape : CAPE], caped = options.cape !== 'none';   // ('none': bare shoulders, for measuring)
  // ([fig22] its upper sides drawn in: in the jog her upper arms swung into the cloak's top corners (3.5 and 1.9 vertices
  // a frame inside them). The whole fall narrowed (span 60) cured that but let the mantle laid over it sink into the arms
  // (3.1 and 2.4), so only the top is narrowed: 57 degrees each side under the shoulders, widening to the full 70 by 0.4
  // of its length, the fall and the swallow-tail as they were (hunterCape's open(t) caps the span down the cloak). Jog:
  // the cloak 0.9 against the right arm, the mantle 0.3 (was 0.9), its largest stretch 2.35x as before; dev/cloth3d.mjs)
  // ([fig23] the drawn-in top brought the cloak's left edge onto her left collarbone in the jog, 1.3 vertices a frame,
  // where the bow shoulder comes forward. Held closer to the back (hug 0.012 -> 0.017) and 3 degrees narrower below
  // (67), it clears it: jog, the collarbone 0.1, the cloak on the arms 0.4 (right only), the mantle 0.1, largest
  // stretch over all clips 2.30x; the mantle touches the right shoulder a little more in the shot (attack 11.4 a frame
  // in all, was 10.3))
  const spanAt = (t) => (57 + 10 * Math.min(1, Math.max(0, t / 0.4)) ** 1.5) * Math.PI / 180;
  if (caped) C.hunterCape(F, { pin, len: cl.len, span: 67, open: (t) => Math.PI - 0.03 - spanAt(t), armOut: -0.04, off: 0.006, foldAmp: 0.005, hug: 0.017, hang: 0.8, spread: cl.spread, rag: 0.03, cols: 9, zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], lining: HM.wool(0x24221c), seed: 5, curve: 0.5,
    hem: (u) => 1 - cl.notch * Math.exp(-((u / 0.16) ** 2)) + 0.12 * Math.exp(-(((Math.abs(u) - 0.42) / 0.15) ** 2)) });
  // (30 Dec, the owner: "make archer's cape cover their shoulders"; 30 Dec: "the cape is still on the sides of their
  // shoulders") a mantle over both shoulders and the tops of the upper arms, closed round the base of the neck at the
  // throat and parting a little below it, falling at the back over the cloak; the hood thrown back over it. Thin and
  // close on the skin (hug 0.008 H, off 0.002 H, no flare), short (0.1 H: it ends on the deltoid), and its sides go
  // with the upper arms (armFollow), so the caped shoulders are her own shoulders' width (measured from the front:
  // within about 8 to 11% of the bare figure, crouched, standing and running), not a padded line
  // ([archer10] its front is one closed edge round the base of the throat: the hem rises to the collar over the front
  // quarter on each side (o.hem), and the two sides meet there instead of parting in a V; the flaps' two points on her
  // chest read as two red tags)
  // ([fig13] hug 0.013 H, was 0.009: the mantle laid a little closer over the shoulders goes into her less often at
  //  the draw, 10,434 cloth vertex-frames inside the body, the cloak's and the mantle's, against 11,528, its worst
  //  stretch kept under 1.95; the 9,006 it had before armBack, which cost a 4x tear at the back of the drawing shoulder,
  //  was not reached: lifting the cloth behind the shoulder or a wider stand-off put more of it inside)
  // ([fig14] reached by the body instead: the cloak's capsules a little fuller (humanoid.js CLOAK_R) and the quiver a
  //  little farther off her back (BOW_QUIVER), 4,676 at LOD 0 and 2,594 at LOD 1, was 3,755. Riding the cloth under the
  //  quiver's strap on the pack bone took the quiver out of it too but tore the mantle at the loose, 2.9x)
  const nMantle = K.parts.length;
  if (caped) C.hunterCape(F, { pin, len: 0.1, span: 180, vee: 0.06, hem: (u) => { const k = Math.min(1, Math.max(0, (Math.abs(u) - 0.5) / 0.42)); return 1 - 0.8 * k * k * (3 - 2 * k); }, off: 0.002, hug: 0.013, armOut: -0.02, armFollow: 1, armBack: 0.3, weltBlur: 2, drop: 0, spread: 0, rag: 0.006, cols: 11, folds: 5, foldAmp: 0.003, curve: 0.3, hang: 0.9, cleanFront: true, rows: [[0, 0.1, 0.3, 0.55, 0.8, 1], [0, 0.4, 1]], zones: [{ u0: -1, u1: 1, t0: 0, t1: 1, mat: team }], lining: HM.wool(0x24221c), seed: 9, label: 'capelet' });
  // ([fig20] the mantle against her arms in the jog: her upper arms swung through its sides at the shoulder's point,
  //  just behind the joint, where hunterCape's armBack leaves the arm only a share of the cloth that lies on it (the
  //  jog's mantle inside the upper arms, 15 vertices a frame). Out at the shoulder's point and under the shoulder's
  //  line the mantle takes more of the upper arm (ARM_HOLD, the drawing right arm less), front and back as far as a
  //  hand's breadth behind the joint (ARM_BACK, H); over the top, towards the spine and on the shoulder blade it keeps
  //  the weights it had, so the draw's pull of the arm back does not tear it from the back. The rest pose, and so the
  //  idle look, is unchanged)
  // ([fig21] the hold fades in over a longer way behind the joint, ARM_RAMP 0.12 H from ARM_BACK 0.1 H behind it (was
  //  0.03 from 0.05): changed within 0.02 tiles, the short edges behind the shoulder stretched to 3.03x (now 2.35x, the
  //  draw's), and the jog's mantle inside the upper arms went from 2.2 vertices a frame to 0.9)
  if (caped) { const { d } = F, Hh = F.H, sm = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
    for (let q = nMantle; q < K.parts.length; q++) { const p = K.parts[q]; if (p.type !== 'skin' || typeof p.weights !== 'function' || !/capelet/.test(p.src)) continue;
      const w0 = p.weights; p.weights = (i, x, y, z) => { const w = w0(i, x, y, z), S = x > 0 ? 'L' : 'R', k = ARM_HOLD[S] * sm((Math.abs(x) - 0.45 * d.shX) / (0.55 * d.shX)) * sm((d.shY + 0.01 * Hh - y) / (0.08 * Hh)) * sm((z - F.J['uarm_' + S][2] + ARM_BACK * Hh) / (ARM_RAMP * Hh));
        if (!(k > 0) || !F.J['uarm_' + S]) return w; const o = {}; for (const n in w) o[n] = w[n] * (1 - k); o['uarm_' + S] = (o['uarm_' + S] || 0) + k; return o; }; } }
  if (caped) C.hoodDown(F, { mat: team });
  C.beltKit(F, { y: belt, pouches: 1 });
  // (LOD 0) a hardened bracer on the bow arm (the string's guard), and the shoulder's quiver strap's cord
  W.bracer(K, FG, { bone: 'farm_L', t0: 0.35, t1: 0.9 });
  // the great bow of horn and living wood, nearly her height, and the long black-fletched arrows
  // (options.noGear: no bow, arrows or quiver, for measuring the shoulders' outline; never in the game)
  if (!options.noGear) W.warBow(K, { bone: 'prop_L', string: 'string', length: 0.74 * PS, nock: [0, 0.075 * PS, 0.01 * PS] });
  if (F.has('arrow') && lod < 2 && !options.noGear) W.warArrow(K, { bone: 'arrow', length: H.BOW_QUIVER.arrow * PS });
  // (30 Dec, the owner: "the archers exta damage shot being ready ... make it a glowing arrow held ready in their bow")
  // the nocked arrow's two ends, where the effects layer lays its glow while her empowered shot is ready (fx.js)
  K.socket('arrowNock', { bone: 'arrow', pos: [0, 0, 0.04 * PS] }); K.socket('arrowHead', { bone: 'arrow', pos: [0, 0, (H.BOW_QUIVER.arrow - 0.01) * PS] });
  // where her arrows leave: the bow's arrow rest at the grip (the bow's frame: the string at +y, so the shot flies to
  // -y), tagged with her weapon for the effects' muzzle picker (no flash: a bow has none)
  K.emit('muzzle', { bone: 'prop_L', pos: [0, -0.012 * PS, 0.004 * PS], dir: [0, -1, 0], when: 'shot', size: [0, 0], weapon: 'thorn' });
  if (!options.noGear) W.warQuiver(K, { bone: 'pack', pos: QV.pos, rot: QV.rot, length: QV.length, arrows: 6, out: (H.BOW_QUIVER.out - 0.012) * PS });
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
