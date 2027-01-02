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
// brow (skin_dress.js helmet), the leather yoke where the tube rubs and the rack's two leather straps. The gear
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

// [fig19] The leather yoke the tube rides on, laid on the figure's own skin. (It was a band round the chest cut straight
// across under the collar: from the front a barrel-shaped bib standing off the chest, from the side a breastplate, and
// the shoulders, where the tube's weight rests, bare above it.) Now a saddle over the shoulders: from a collar clear of
// the coat's own round the neck, over the trapezius and out to each shoulder's point, down the chest and the shoulder
// blades a hand's breadth, thicker on the right shoulder under the tube. Each point is found by a ray from inside the
// upper chest through a guide point, to the skin's outer surface there (the fitted LOD 0 skin, F.skinMesh), lifted off it,
// and takes the skin's own weights where it lands, so it moves with the clavicles and the upper arms as the skin does.
// (low: the straps' soup, down to the belt: the waist's sides there are the legs' islands, and the arms, hanging
// beside the waist, are left out below the chest. m: the skin of the level being built, FG.lods[lod], whose coarser
// surface lies elsewhere than the fitted one between its vertices: laid on LOD 0's, the yoke let the coat of LOD 1
// and 2 show through in dark patches and the straps stood off the small of the back)
function skinSoup(F, low = false, m = F.skinMesh) {
  const P = m.position, t = [];
  for (let k = 0; k < m.isl.length; k++) {
    const r = m.isl[k], a = m.index[k * 3], b = m.index[k * 3 + 1], c = m.index[k * 3 + 2], y = Math.max(P[a * 3 + 1], P[b * 3 + 1], P[c * 3 + 1]);
    if (low ? !(r === 'trunk' || r === 'leg1' || r === 'leg_1' || ((r === 'arm1' || r === 'arm_1') && y > F.d.chestY)) : r !== 'trunk' && r !== 'arm1' && r !== 'arm_1' && r !== 'head') continue;
    if (y < F.d.chestY - 0.2 * F.H || (r === 'head' && y > F.d.neckY + 0.05 * F.H)) continue;
    t.push(a, b, c);
  }
  return { P, t, w: (a) => { const o = {}; for (let j = 0; j < 4; j++) { const wt = m.weights[a * 4 + j]; if (wt > 0) { const n = m.bones[m.joints[a * 4 + j]]; o[n] = (o[n] || 0) + wt; } } return o; } };
}
// the outermost crossing of the ray from o through q (within 1.35 times as far as q), lifted by lift along the ray
function onSkin(S, o, q, lift) {
  const d = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], L = Math.hypot(...d); d[0] /= L; d[1] /= L; d[2] /= L;
  const p = S.P, T = S.t; let bt = -1, ba = 0;
  for (let k = 0; k < T.length; k += 3) {
    const a = 3 * T[k], b = 3 * T[k + 1], c = 3 * T[k + 2];
    const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]], e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const h = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * h[0] + e1[1] * h[1] + e1[2] * h[2];
    if (Math.abs(det) < 1e-12) continue;
    const s = [o[0] - p[a], o[1] - p[a + 1], o[2] - p[a + 2]], u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / det; if (u < 0 || u > 1) continue;
    const qq = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * qq[0] + d[1] * qq[1] + d[2] * qq[2]) / det; if (v < 0 || u + v > 1) continue;
    const t = (e2[0] * qq[0] + e2[1] * qq[1] + e2[2] * qq[2]) / det; if (t > 0 && t < L * 1.35 && t > bt) { bt = t; ba = T[k]; }
  }
  if (bt < 0) return { p: q, w: null };
  const t = bt + lift; return { p: [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], w: S.w(ba) };
}
// (extra: a little more lift for the coarse levels, whose few rows and columns cut their chords across the coat's
// curve; skin: the level's own skin to lie on, FG.lods[lod])
function yoke(F, K, mat, rows, seg, extra = 0, skin = F.skinMesh) {
  const { d, H } = F, S = skinSoup(F, false, skin), O = [0, d.shY - 0.07 * H, F.ring('torso', d.shY).c[2]], W = [];
  const XS = Math.abs(F.J.uarm_L[0]) * 1.12, rows0 = [];
  for (let i = 0; i < rows; i++) {
    const v = i / (rows - 1), ring = [];
    for (let k = 0; k < seg; k++) {
      const a = k / seg * PI * 2, sa = Math.sin(a), ca = Math.cos(a);
      // (the collar: outside the coat's standing collar; the edge: to the shoulder's point at the sides, a hand's
      // breadth down the chest in front and a little further down the shoulder blades behind, under the rack)
      const col = [sa * 0.068 * H, d.neckY - 0.004 * H, O[2] + ca * 0.062 * H];
      const drop = (ca > 0 ? 0.085 : 0.11) * H * ca * ca, ey = d.shY + 0.012 * H - drop, r = F.ring('torso', ey);
      const edge = [sa * XS, ey, r.c[2] + ca * (ca > 0 ? r.rf : r.rb) * 1.1];
      // (between them the guide bows outward, so the rays fan over the shoulder's top rather than into the neck)
      const g = [col[0] + (edge[0] - col[0]) * v, col[1] + (edge[1] - col[1]) * v + 0.03 * H * Math.sin(PI * v) * sa * sa, col[2] + (edge[2] - col[2]) * v];
      // (thicker on the right shoulder (-x), the pad under the tube)
      const pad = sa < 0 ? 0.012 * H * Math.max(0, -sa) ** 3 * Math.sin(PI * Math.min(1, v * 1.15)) : 0;
      const hit = onSkin(S, O, g, (0.013 + 0.006 * v) * H + pad + extra);
      ring.push(hit.p); W.push(hit.w || F.weights.torso(0, ...hit.p));
    }
    rows0.push(ring);
  }
  // (the sheet's vertices run row by row, each row's first point repeated to close it: BODY.sheet)
  const ws = []; for (let i = 0; i < rows; i++) for (let k = 0; k <= seg; k++) ws.push(W[i * seg + (k % seg)]);
  K.skin(BODY.sheet(K.THREE, rows0), mat, (q) => ws[q], { label: 'yoke' });
}

// [fig20] The rack's two straps, flat and lying on the coat. (They were round team-colour tubes on the chest bone in a
// fixed curve: rigid, and from the side their front ends hung in loops in the air before the chest.) Each runs from
// under the yoke's edge, where the yoke hides its end, down the chest to a brass buckle on the belt over the pouch, and
// its twin down the back, under the rack, to the belt. Dark leather, not the owner's colour: on the coat, which is,
// a team-colour strap lying flat does not show. Every point is found as the yoke's are, by a ray to the skin's outer
// surface (here straight through the trunk, front to back, at the strap's own breadth), lifted off it, with the skin's
// weights where it lands, so the straps bend with the chest and the shoulders; on each level's own skin.
function straps(F, K, mat, brass, lod) {
  const { d, H } = F, S = skinSoup(F, true, FG.lods[lod]), yB = SD.Y.belt, lift = (lod ? 0.007 : 0.0055) * H, th = 0.0035 * H, w = 0.0125 * H;
  // (an open band: the outer face and its two edges, the face on the coat never seen; at LOD 1 a low ridge, two faces.
  // Each ray runs straight through the trunk front to back, so the band lies where it is drawn across)
  const XS = lod ? [[-1, 0], [0, 1], [1, 0]] : [[-1, 0], [-1, 1], [1, 1], [1, 0]];
  const band = (pts, m, label) => {
    const rows = [], W = [];
    for (const [x, y, fz, wk = 1, up = 0] of pts) {
      const r = F.ring('torso', y), o = [x, y, r.c[2]], g = [x, y, r.c[2] + fz * (fz > 0 ? r.rf : r.rb) * 1.5];
      const ring = [], ws = [];
      for (const [dx, t] of XS) {
        // (a ray that slips through the seam between two islands of the skin is tried again a millimetre aside)
        const hw = dx * wk * w / 2; let hit = null;
        for (const e of [0, 0.002, -0.002]) { hit = onSkin(S, [o[0] + hw + e, o[1], o[2]], [g[0] + hw + e, g[1], g[2]], lift + up + t * th); if (hit.w) break; }
        ring.push(hit.p); ws.push(hit.w || F.weights.torso(0, ...hit.p));
      }
      rows.push(ring); W.push(ws);
    }
    const wq = [].concat(...W);
    K.skin(BODY.sheet(K.THREE, rows, { open: true }), m, (q) => wq[q], { label });
  };
  for (const s of [-1, 1]) for (const fz of [1, -1]) {
    // from under the yoke (its front edge a hand's breadth down the chest, its back edge a little lower) to the belt
    const yTop = d.shY + 0.012 * H - (fz > 0 ? 0.085 : 0.11) * H + 0.03 * H, yBot = yB + 0.004, n = lod ? 3 : 5, pts = [];
    const x0 = s * 0.055 * H, x1 = s * 0.072 * H;
    for (let i = 0; i <= n; i++) { const v = i / n; pts.push([x0 + (x1 - x0) * v, yTop + (yBot - yTop) * v, fz]); }
    band(pts, mat, 'straps');
    // the buckle on the belt: a brass plate a little wider than the strap, standing on its end
    if (!lod) band([[x1, yB + 0.011 * H, fz, 1.5, 0.002 * H], [x1, yB - 0.006 * H, fz, 1.5, 0.002 * H]], brass, 'straps');
  }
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
  const team = M.cloth({ team: 1 }), leather = M.hide({ color: 0x5c3d26, rough: 0.6, side: 'double' });
  const brass2 = M.custom({ ...m.brass, side: 'double' });     // the tube's bore shows at its open ends
  // ---- the body and its dress
  // the one skin (bones, painted dress, the face variants), and the context the yoke is laid on
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'rocketeer', paint: DR.paint, outline: !!options.outline });
  if (!options.outline) SD.faces(K, FG, lod, KIND, DR.spec.cap);
  const F = SF.context(K, FG, KIND);
  // the leather helmet, the goggles pushed up on the brow
  SD.helmet(K, FG, lod, { goggles: 'brow', flap: false, col: 0x4a3524 });
  // (LOD 2: one-sided, its underside never seen from that far, for the third row that keeps its chords out of the coat)
  // (fig22: LOD 0's yoke 22 columns round, from 24, toward the boots' triangles: skin_dress.js boots)
  yoke(F, K, lod === 2 ? M.hide({ color: 0x5c3d26, rough: 0.6 }) : leather, L0 ? 6 : 3, L0 ? 22 : lod === 1 ? 14 : 10, [0, 0.007, 0.009][lod] * Hh, FG.lods[lod]);
  // ---- helmet with goggles, belt, pouches
  // the rack's straps, from under the yoke down the chest to buckles on the belt and down the back past the rack
  if (lod < 2) straps(F, K, M.hide({ color: 0x3e2818, rough: 0.55 }), M.custom({ ...m.brass }), lod);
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

