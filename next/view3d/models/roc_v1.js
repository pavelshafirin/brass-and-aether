// The Roc of the Verdant Court (view3d/roster/court.md, U14): a huge raptor, a sea eagle's white head on a golden
// eagle's frame. Hooked yellow beak, heavy brow, amber eyes; dark brown body and coverts, darker flight feathers with
// grey bars; feathered trousers to the tarsus, bare yellow feet with black talons. War regalia in the owner's colour:
// a band across the middle third of each wing's coverts, a band across the tail, a braid of war-plumes behind the head
// on a team cord, a ribbon round each ankle.
//
// The motion is view3d/anim/winged.js (preset 'roc'); this file adds only surfaces. The skeleton is the rig's own (the
// same bones, parents and rest joints, rest rotations the identity) under one bone of the model's own, 'lift', which
// carries the rig's root: the engine places the model's origin at the flying height (meta.fly, the body centre), and
// the clips that leave it (the stoop, the death) move 'lift' down from there. Banking: 'lift' is also turned by the
// engine's 'steer' channel (0.3 x the turn rate, at most 0.6), so the whole bird rolls into its turns (sheet: up to
// 35 degrees in the glide turn), on top of whatever clip plays.
//
// Wings, tail and body plumage come from the Court parts library (view3d/parts/court.js: featherWing 'eagle',
// featherTail, plumage): overlapping feather cards, primaries, secondaries, tertials and three rows of coverts, the fan
// bones they hang on. The library's wing has its own thirteen bones and a simple pose of its own (featherWingPose:
// one fold amount and a raise at the shoulder). It is not used here: the rig's wing pose (the beat's lag along the
// span, the pronation and supination, the fold on the upstroke, the fingers spreading and closing, the stoop's tuck)
// drives the library's bones directly, bone for bone: humerus, forearm and hand take the rig's hum, fore and hand;
// the five primary fan bones take five of the rig's seven finger bones, turned from the library's rest (feathers
// pointing back) to the rig's (fingers fanned out from the wrist); the four secondary fan bones and the tertial bone
// take the rig's sec0, sec1 and tert. The rig's own wing bones are not made. The tail's five fan bones open with the
// rig's tail spread and the fan pitches and twists with the rig's tail bone.
//
// The owner's colour is small and deliberate, as a falconer's bird would wear it, in the bird's own feathers (the
// library's take none, so these are dyed feathers of the same atlas shapes, see bird_model.js dyedLayer): war-paint
// along the leading edge of the outer arm, the tail feathers' dyed tips, a low crest of dyed feathers and three long
// dyed war-plumes on the head, a dyed jess on each ankle. The plumage itself stays a natural brown (the sheet's
// covert war-band was tried and read from above as a large flat patch: dropped at the lead's review).
//
// Clips: idle (the slow circling glide over the spot: never a stationary hover), fly (cruising: four powerful beats
// then a glide on flat wings with the fingers spread and curling up), attack (the air brawl, one 2.0 s cooldown:
// phase 0 the rake), stoop (a whole diving pass at a ground target, 3.5 s: rolling into the stoop, falling to just
// above the target, the flare and rake at clipInfo('stoop').hit, climbing back), glide, flap, hit and death (shot
// down: tumbling out of the sky to the ground below).
import * as W from '../anim/winged.js';
import * as C from '../parts/court.js';
import * as BM from '../anim/bird_model.js';

const P0 = W.PRESETS.roc, SK = W.skeleton('roc'), FLY = P0.alt;
const ci = (c) => W.clipInfo(c, P0);
export const meta = {
  id: 'roc_v1', name: 'Roc (first approach, not loaded)', kind: 'unit', faction: 'court', class: 'medium', radius: 0.7, height: 0.35,
  speed: 4.2, fly: FLY,
  // a ground target is raked in a stoop (its talons land on the shot), an aircraft is struck in the air
  attackClip: { ground: 'stoop', air: 'attack' },
  clips: {
    idle: { dur: ci('idle').dur, loop: true, fps: 10 },
    fly: { dur: ci('cruise').dur, loop: true, fps: 15 },
    attack: { dur: ci('attack').dur, loop: true, fps: 30 },
    stoop: { dur: ci('stoop').dur, loop: false, fps: 30, hit: ci('stoop').hit },
    glide: { dur: ci('glide').dur, loop: true, fps: 8 },
    flap: { dur: ci('flap').dur, loop: true, fps: 30 },
    hit: { dur: ci('hit').dur, loop: false, fps: 30 },
    death: { dur: ci('death').dur, loop: false, fps: 30 },
  },
  // the whole bird rolls into its turns: actors.js gives steer = 0.3 x the turn rate (rad/s), at most 0.6, and + when
  // the facing turns the nose to the bird's right (yaw = pi/2 - face); + roll about +z dips the right wing (-x).
  // Rate 1: 0.6 rad (35 degrees, the sheet's glide turn) from a turn of 2 rad/s up
  // The turn's asymmetry: the head stays nearly level against the roll (as a raptor's does), the tail twists into the
  // turn, the inner wing's forearm flexes while the outer's stretches (the library wing's forearm bones, named
  // wingL.forearm / wingR.forearm), and the same turn of both humeri about z lifts the inner wing a little against the
  // roll and presses the outer one down (the inner wing held high, the outer driving). climb (tiles/s, + up) pitches
  // the bird into a climb or a descent and the head back toward level (several drivers on one bone, engine pass 2)
  drivers: [{ bone: 'lift', channel: 'steer', axis: [0, 0, 1], rate: 1.0 }, { bone: 'head', channel: 'steer', axis: [0, 0, 1], rate: -0.7 },
    { bone: 'tail', channel: 'steer', axis: [0, 0, 1], rate: 0.6 },
    // (+ about y flexes the right forearm forward and stretches the left: the same rate on both mirrors for left turns)
    { bone: 'wingL.forearm', channel: 'steer', axis: [0, 1, 0], rate: 0.3 }, { bone: 'wingR.forearm', channel: 'steer', axis: [0, 1, 0], rate: 0.3 },
    { bone: 'wingL.humerus', channel: 'steer', axis: [0, 0, 1], rate: -0.25 }, { bone: 'wingR.humerus', channel: 'steer', axis: [0, 0, 1], rate: -0.25 },
    { bone: 'lift', channel: 'climb', axis: [1, 0, 0], rate: -0.12 }, { bone: 'head', channel: 'climb', axis: [1, 0, 0], rate: 0.08 }],
};
// the game's clip names to the rig's
const CLIP = { idle: 'idle', fly: 'cruise', attack: 'attack', stoop: 'stoop', glide: 'glide', flap: 'flap', hit: 'hit', death: 'death' };

// ---------------------------------------------------------------- colours
const BROWN = 0x4a3222, DARK = 0x2a1e16, WHITE = 0xe9e2d2, YELLOW = 0xd9a63a, TALON = 0x1a1614, AMBER = 0xd08a20;

// ---------------------------------------------------------------- the rig's joints and the shared bird pieces
const { H, T, autoW } = BM.joints(SK), { add, sub, mul, lerp3, len } = BM.V3, { cardGeo, merge, segW, between, posOf } = BM;
const CELL = (type) => C.featherUV(type, false);
// which rig bone drives each library fan bone (primaries p0 inner .. p4 outer; secondaries s0 elbow .. s3 wrist), and
// how far each primary fan bone turns toward its finger at rest (the inner ones only part of the way: their feathers
// lie back along the hand's trailing edge and fill it, as an eagle's inner primaries do, while the outer ones fan out
// as the fingers)
const PMAP = ['prim6', 'prim5', 'prim3', 'prim1', 'prim0'], SMAP = ['sec1', 'sec1', 'sec0', 'sec0'], FRAC = [0.3, 0.5, 0.72, 0.9, 1];

export function build(K, { lod }) {
  const M = K.M;
  // ---- bones: 'lift' (the rig's root goes on it), then the rig's skeleton without its wing bones
  BM.bones(K, SK, H);
  // the three forward toes, each on a bone of its own under the rig's 'toe' (spread for the strike)
  for (const Sd of ['L', 'R']) for (const c of 'abc') K.bone('toe' + Sd + c, { parent: 'toe' + Sd, pos: [0, 0, 0] });
  // ---- materials
  const CM = C.mats(K);
  const mDyed = M.custom({ name: 'roc.dyed', color: 0xffffff, layer: BM.dyedLayer(K, 'roc.dyed'), alpha: 'cutout', side: 'double', team: 0.9, rough: 0.8, bump: 0.6, grime: 0, ao: 0.7 });
  const data = { wings: {}, tail: null, toes: {} };
  const plum = M.custom({ name: 'roc.plumage', color: BROWN, rough: 0.95, layer: 'fur', bump: 1.5 });
  const white = M.custom({ name: 'roc.head', color: WHITE, rough: 0.9, layer: 'fur', bump: 1 });
  const horn = M.custom({ name: 'roc.horn', color: YELLOW, rough: 0.45, layer: 'rough', bump: 0.6 });
  const cereM = M.custom({ name: 'roc.cere', color: 0xe8b848, rough: 0.6, layer: 'rough', bump: 0.4 });
  const talon = M.custom({ name: 'roc.talon', color: TALON, rough: 0.3 }), iris = M.glow(AMBER, 0.35, { night: 1.2 }), pupil = M.custom({ name: 'roc.pupil', color: 0x080605, rough: 0.1 });
  const jess = CM.dye('hide');
  // the library's feather atlas in the bird's own browns, for feathers of this model's own (tertials, the wrist),
  // and the underwing lining
  const mFeather = M.custom({ name: 'roc.feather', color: 0xd0bca8, layer: C.lay(K, 'feather'), alpha: 'cutout', side: 'double', rough: 0.85, bump: 0.6, grime: 0, ao: 0.7 });
  const mLining = M.custom({ name: 'roc.lining', color: 0x7a5a42, rough: 0.95, layer: 'fur', bump: 1.2, side: 'double' });
  const mMarg = M.custom({ name: 'roc.marginal', color: 0x7a5840, layer: C.lay(K, 'feather'), alpha: 'cutout', side: 'double', rough: 0.85, bump: 0.6, grime: 0, ao: 0.7 });
  const S = (n, min) => K.seg(n, min);
  const brownC = new K.THREE.Color(0x6a4a34), whiteC = new K.THREE.Color(0xf0ece2);

  // ---- body: a lofted teardrop from the tail coverts to the chest, brown, skinned along the spine; contour feathers
  // over it (the library's plumage) in overlapping rows, white toward the neck
  const bodyW = autoW(['tailBase', 'body', 'chest'], 5);
  {
    const L = P0.body, Hc = P0.hip, R = P0.bodyR;
    const zs = [-0.3, -0.22, -0.12, 0.0, 0.1, 0.2, 0.27], k = [0.3, 0.6, 0.88, 1, 0.98, 0.82, 0.55];
    const pick = lod === 2 ? [0, 2, 4, 6] : [0, 1, 2, 3, 4, 5, 6];
    const rings = pick.map((i) => ({ p: [0, Hc + (zs[i] > 0.05 ? 0.06 * (zs[i] - 0.05) / 0.22 : 0) + (zs[i] < -0.15 ? 0.01 : 0), zs[i] * L / 0.6], rx: R * k[i] * 0.95, ry: R * k[i] * 0.9, n: 2.1 }));
    K.skin(K.loft(rings, { seg: S(16, 6) }), plum, bodyW, { label: 'body' });
    C.plumage(K, { weights: (x, y, z) => bodyW(0, x, y, z), rings: rings.map((r) => ({ p: r.p, rx: r.rx * 1.02, ry: r.ry * 1.02 })), s: [0.06, 0.99], around: [-Math.PI * 0.98, Math.PI * 0.98],
      variant: 'eagle', rows: 15, cols: 14, size: 0.08, lift: 0.18, tint: (x, y, z) => (z > 0.19 ? whiteC : brownC) });
  }
  // ---- neck and head. In flight a raptor carries its head low and level, in line with the body (the rig: a short
  // neck, the head pitched a little down to look ahead and below). The face, from eagle references: a flat crown, a
  // heavy brow ridge standing out over a forward-set eye and shading it, a smooth feathered cheek (no cards on the
  // face), the yellow cere starting at the brow line, then the deep beak curving to its hook. Layered feathers only on
  // the neck behind the head (the hackles)
  {
    const hd = H('head'), ht = T('head'), at = (k, d = [0, 0, 0]) => add(lerp3(hd, ht, k), d);
    const neckW = autoW(['chest', 'neck1', 'neck2', 'head'], 6);
    // the skull: wider than deep (the flat crown), the cheeks full, narrowing to the cere
    const nr = [{ p: add(H('neck1'), [0, -0.03, -0.05]), rx: 0.1, ry: 0.1 }, { p: H('neck1'), rx: 0.085, ry: 0.088 }, { p: H('neck2'), rx: 0.075, ry: 0.076 },
      { p: at(0.04, [0, 0.004, 0]), rx: 0.07, ry: 0.064, n: 2.4 }, { p: at(0.22, [0, 0.006, 0]), rx: 0.068, ry: 0.058, n: 2.5 }, { p: at(0.4, [0, 0.002, 0]), rx: 0.06, ry: 0.05, n: 2.4 },
      { p: at(0.52, [0, -0.002, 0]), rx: 0.046, ry: 0.042, n: 2.2 }, { p: at(0.6, [0, -0.002, 0]), rx: 0.034, ry: 0.034 }];
    const nsel = lod === 2 ? [1, 3, 5, 7] : lod === 1 ? [0, 1, 2, 3, 5, 6, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
    K.skin(K.loft(nsel.map((i) => nr[i]), { seg: S(18, 6) }), white, neckW, { label: 'head' });
    if (lod < 2) C.plumage(K, { weights: (x, y, z) => neckW(0, x, y, z), rings: nr.slice(0, 4).map((r) => ({ p: r.p, rx: r.rx * 1.03, ry: r.ry * 1.03 })), s: [0.0, 0.85], around: [-Math.PI, Math.PI],
      variant: 'eagle', rows: 9, cols: 12, size: 0.05, lift: 0.12, tint: whiteC });
    for (const s of [1, -1]) {
      // the brow: a heavy ridge over the eye, low and wide, run into the skull (it shades the eye; it is not a
      // separate eyebrow)
      if (lod < 2) K.mesh(K.loft([{ p: at(0.24, [0.043 * s, 0.032, 0]), rx: 0.014, ry: 0.006 }, { p: at(0.4, [0.05 * s, 0.033, 0.002]), rx: 0.021, ry: 0.009 }, { p: at(0.53, [0.04 * s, 0.03, 0]), rx: 0.015, ry: 0.007 }, { p: at(0.6, [0.028 * s, 0.029, 0]), rx: 0.008, ry: 0.005 }], { seg: S(8, 4) }), white, { bone: 'head', space: 'model' });
      // the eye, set forward under the brow (eagles look ahead, their eyes on the front of the face's sides)
      if (lod < 2) {
        K.mesh(K.ball(0.015, S(10, 5), S(8, 4)), iris, { bone: 'head', space: 'model', pos: at(0.42, [0.05 * s, 0.012, 0]) });
        K.mesh(K.ball(0.008, S(8, 4), S(6, 3)), pupil, { bone: 'head', space: 'model', pos: at(0.44, [0.058 * s, 0.013, 0.006]) });
      }
      if (lod === 0) K.mesh(K.ball(0.006, 6, 4), pupil, { bone: 'head', space: 'model', pos: at(0.64, [0.021 * s, 0.014, 0]) });   // nostril in the cere
    }
    // the cere, starting at the brow line, then the beak: deep at the base, curving down to a sharp hook
    if (lod < 2) K.mesh(K.loft([{ p: at(0.56, [0, 0.008, 0]), rx: 0.036, ry: 0.032 }, { p: at(0.66, [0, 0.006, 0]), rx: 0.03, ry: 0.03 }], { seg: S(12, 6) }), cereM, { bone: 'head', space: 'model' });
    const bk = at(0.65);
    K.mesh(K.loft([{ p: add(bk, [0, 0.004, -0.01]), rx: 0.028, ry: 0.03 }, { p: add(bk, [0, 0.0, 0.035]), rx: 0.023, ry: 0.027 }, { p: add(bk, [0, -0.01, 0.07]), rx: 0.015, ry: 0.02 },
      { p: add(bk, [0, -0.028, 0.092]), rx: 0.008, ry: 0.011 }, { p: add(bk, [0, -0.05, 0.094]), rx: 0.003, ry: 0.004 }], { seg: S(12, 5) }), horn, { bone: 'head', space: 'model' });
    K.mesh(K.loft([{ p: add(bk, [0, -0.024, -0.005]), rx: 0.022, ry: 0.009 }, { p: add(bk, [0, -0.028, 0.035]), rx: 0.016, ry: 0.008 }, { p: add(bk, [0, -0.03, 0.065]), rx: 0.006, ry: 0.004 }], { seg: S(8, 4) }), horn, { bone: 'jaw', space: 'model' });
    // the hood crest and the war-plumes: dyed feathers lying back from the crown (a low crest, not a mohawk), and a
    // braid of three long dyed plumes behind the head
    const crest = [], nC = [7, 4, 2][lod];
    for (let i = 0; i < nC; i++) { const u = nC === 1 ? 0 : i / (nC - 1) - 0.5; crest.push(cardGeo(K, at(0.1 + 0.16 * (0.5 - Math.abs(u)), [u * 0.05, 0.05, 0]), [u * 0.25, 0.2, -1], 0.12 + 0.05 * (0.5 - Math.abs(u)), 0.022, { cell: CELL('covert'), n: 1 })); }
    for (let i = 0; i < (lod === 2 ? 1 : 3); i++) crest.push(cardGeo(K, add(hd, [0, 0.035, -0.01]), [(i - 1) * 0.16, 0.18, -1], 0.3, 0.036, { droop: 0.1, cell: CELL('tail') }));
    K.mesh(merge(K, crest), mDyed, { bone: 'head', space: 'model' });
  }
  // ---- the wings: the library's eagle wing at each shoulder (bird_model.js featheredWing). The plumage stays a
  // natural brown; the owner's colour on the wings is only the war-paint along the outer arm's leading edge (a
  // covert war-band read from above as a large flat patch, too much for a bird: the lead's review)
  for (const [Sd, s] of [['L', 1], ['R', -1]])
    data.wings[Sd] = BM.featheredWing(K, { SK, P0, H, T, lod }, { Sd, s, variant: 'eagle', tint: 0xe0d0c0, pmap: PMAP, frac: FRAC, band: false, paint: true,
      mats: { dyed: mDyed, marginal: mMarg, plum, dye: CM.dye('hide'), feather: mFeather, lining: mLining } });

  // ---- the tail: the library's fan on the rig's tail bone; the last third of its feathers dyed (the tail's tip, bold enough to find the owner from the game camera)
  {
    const t = C.featherTail(K, { bone: 'tail', pos: [0, 0, 0], variant: 'eagle', length: P0.tail, tint: 0xd8c8b8 });
    data.tail = t.tail;
    const n = [12, 8, 4][lod], base = H('tail'), xs = [0, 1, 2, 3, 4].map((j) => (j / 4 - 0.5) * 0.06), g = [];
    for (let i = 0; i < n; i++) {
      const k = n === 1 ? 0.5 : i / (n - 1), centre = 1 - Math.abs(k - 0.5) * 2, a = (k - 0.5) * 0.8, d = [-Math.sin(a), 0, -Math.cos(a)];
      const cl = P0.tail * (0.92 + centre * 0.08) / 0.92, r0 = add(base, [(k - 0.5) * 0.06, 0.004 * centre + 0.006, 0]);
      g.push(cardGeo(K, add(r0, mul(d, cl * 0.68)), d, cl * 0.34, cl * 0.14, { cell: CELL('tail'), v0: 0.68, v1: 1, n: 1 }));
    }
    // (each card swings with the fan bones that bracket its root, as the library's own feathers do: by vertex index,
    // six vertices a card once merged)
    K.skin(merge(K, g), mDyed, (i) => { const j = Math.floor(i / 6), k = n === 1 ? 0.5 : j / (n - 1); return between(t.tail.fan, xs, (k - 0.5) * 0.06); }, { label: 'tail tips' });
  }

  // ---- legs: feathered trousers down to the tarsus (a loft under layered feathers pointing down), bare yellow feet,
  // three forward toes on bones of their own (they spread wide for the strike, see pose()) and the hind toe, each
  // with a hooked black talon; a dyed leather jess on each ankle, trailing in flight
  for (const [Sd, s] of [['L', 1], ['R', -1]]) {
    const legW = autoW(['body', 'thigh' + Sd, 'shin' + Sd], 6), tr = [{ p: lerp3(H('shin' + Sd), T('shin' + Sd), 0.95), rx: 0.03, ry: 0.03 }, { p: H('shin' + Sd), rx: 0.046, ry: 0.046 }, { p: H('thigh' + Sd), rx: 0.056, ry: 0.056 }];
    K.skin(K.loft([tr[2], tr[1], tr[0]], { seg: S(10, 5) }), plum, legW, { label: 'trousers' });
    if (lod < 2) C.plumage(K, { weights: (x, y, z) => legW(0, x, y, z), rings: tr.map((r) => ({ p: r.p, rx: r.rx * 1.05, ry: r.ry * 1.05 })), s: [0, 1], around: [-Math.PI, Math.PI],
      variant: 'eagle', rows: 6, cols: 8, size: 0.05, lift: 0.3, tint: brownC });
    const ta = H('tars' + Sd), tb = T('tars' + Sd);
    K.mesh(K.cyl(0.015, 0.019, len(sub(tb, ta)), S(8, 4)), horn, { bone: 'tars' + Sd, space: 'model', pos: lerp3(ta, tb, 0.5), q: K.qUp(sub(tb, ta)) });
    // the jess: a dyed strap tied round the ankle with its end hanging free
    if (lod < 2) {
      K.mesh(K.torus(0.021, 0.006, 4, S(10, 5)), jess, { bone: 'tars' + Sd, space: 'model', pos: lerp3(ta, tb, 0.3), q: K.qUp(sub(tb, ta)) });
      K.mesh(K.box(0.016, 0.005, 0.15, 0), jess, { bone: 'tars' + Sd, space: 'model', pos: add(lerp3(ta, tb, 0.3), [0.012 * s, -0.035, -0.06]), rot: [0.5, 0.15 * s, 0] });
    }
    const ft = H('toe' + Sd), toes = [];
    const toe = (bn, d, L, r) => {
      const tip = add(ft, mul(d, L));
      K.mesh(K.cyl(r * 0.75, r, L, S(6, 3)), horn, { bone: bn, space: 'model', pos: lerp3(ft, tip, 0.5), q: K.qUp(d) });
      if (lod < 2) {
        // a talon hooked down from the tip: two cones, the second bent further
        const t1 = add(tip, mul(add(d, [0, -0.5, 0]), 0.022));
        K.mesh(K.cone(r * 0.85, 0.034, S(6, 3)), talon, { bone: bn, space: 'model', pos: t1, q: K.qUp(add(d, [0, -0.5, 0])) });
        if (lod === 0) K.mesh(K.cone(r * 0.55, 0.026, S(5, 3)), talon, { bone: bn, space: 'model', pos: add(t1, mul(add(d, [0, -1.6, 0]), 0.014)), q: K.qUp(add(d, [0, -1.6, 0])) });
      }
    };
    if (lod === 2) K.mesh(K.box(0.07, 0.022, 0.14, 0), horn, { bone: 'toe' + Sd, space: 'model', pos: add(ft, [0, 0, 0.06]) });
    else {
      [-0.38, 0, 0.38].forEach((a, i) => { const bn = 'toe' + Sd + 'abc'[i]; toes.push(bn); toe(bn, [Math.sin(a) * s, 0, Math.cos(a)], 0.11, 0.012); });
      toe('hallux' + Sd, [0, 0, -1], 0.08, 0.013);
    }
    data.toes[Sd] = toes;
  }
  K.socket('talons', { bone: 'tarsL', pos: [0, -0.2, 0] });
  return { data };
}

// ---------------------------------------------------------------- motion: the rig's pose (bird_model.js birdPose)
export function pose(P, clip, phase, o) {
  BM.birdPose(P, W.pose(CLIP[clip] || 'idle', phase, 'roc', { seed: 0, alt: FLY }), (o && o.data) || P.data || {}, { fly: FLY, pmap: PMAP, smap: SMAP });
}
