// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// (attack and ready, where the kind fights: infantryClips({ strike }), the attack being the rig's 'strike': one blow or shot
// from the ready pose back to it, its `hit` on the shot, and ready held between shots.)
// The Flame Trooper of the Brass Concord (view3d/roster/concord.md, "Flame Trooper", G.5 [FIG-T], G.7's period rule):
// anti-infantry splash at close range. The broadest and most burdened of the infantry, on the rig's heavy preset.
// Read from the game camera: two tall tanks painted in the owner's colour rising past his head, a faceless black
// respirator under a blackened fireman's helmet with its comb in the owner's colour, a dark coat to the knee, a lance
// with a pilot flame that never goes out.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the human_body base, dressed by skin_dress.js),
// the heavy preset at girth 1.28. Painted on it: an oiled-leather greatcoat cinched at the belt with braces over it, a
// bib of the owner's colour down the coat's front between the braces with a black stencilled roundel, gaiters and
// black boots, the trousers the infantry's dark grey-blue. Added here: the coat's skirt to the knee (body.js skirt on
// the rig's skirt bones, since a long coat hangs between the legs), the full-face respirator (concord_masks.js: a hood
// of rubberised canvas, round glass eyepieces in brass rims that catch the light and glow faintly at night, a snout
// canister, a corrugated hose from the canister over the left shoulder to the pack) and the fireman's helmet over it,
// the gauntlets' flared cuffs. (27 Dec, the owner: no team-colour rims round the shoulders, a gas-mask head, the
// owner's colour by some other device: the shoulder cape and the goggled leather helmet went; the colour is now the
// tanks, the comb and the bib.) The gear (concord_arms.js): the tank pack on the rig's `pack` bone and the flame
// lance on `gun`, the fuel hose a soft part skinned from the pack through the right hip to the lance's rear, so it
// follows the lance as it sweeps. At LOD 1 and 2 the gear is this file's own lighter build of the same shapes.
//
// The pilot burner beside the nozzle burns at every hour (a small 'torch' emitter and a light); the jet itself is
// the fx's, drawn from the `muzzle` socket on the shot event.
//
// Clips (what the roster plays): idle (the rig's 16 s loop, variant 0: the lance held low across, the tanks hitched
// up), walk (the rig's laden run at the pace rule), attack (one burst from the braced aim and back to it, the first
// fifth of the rig's 4-cooldown sweep: the rig's 'strike'), ready (the braced aim, leaning into the jet, held between
// bursts), death (the rig's crumple, variant 0).
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SD from '../parts/skin_dress.js';
import * as BODY from '../parts/body.js';
import { flameLance, mats } from '../parts/concord.js';
import * as MK from '../parts/concord_masks.js';

const PI = Math.PI;
const KIND = 'flamer';
// The bib in the owner's colour down the coat's front, between the braces, from the collar to the belt, with a black
// stencilled roundel on the chest: the colour from the front, as the tanks give it from behind and above.
function bib(p, n, region, side, out) {
  const [x, y, z] = p, ax = Math.abs(x);
  if (region !== 'trunk' || z < 0.01 || y < SD.Y.belt + SD.Y.beltW || y > 0.5 || ax > 0.031 - (y - 0.36) * 0.04) return;
  const r = Math.hypot(x, y - 0.44), edge = 0.031 - (y - 0.36) * 0.04 - ax;
  out.c = SD.COL.light; out.team = 1; out.shade = (0.88 + 0.12 * n[1] + 0.04 * n[2]) * (edge < 0.0025 ? 0.8 : 1); out.h += 0.3;
  if (Math.abs(r - 0.0115) < 0.0024 || (r < 0.0115 && Math.abs(x) < 0.0018)) { out.c = [22, 20, 18]; out.team = 0; }
}
// the one skin in the Flame Trooper's dress (view3d/parts/skin_dress.js): an oiled-leather greatcoat to the knee with
// a dark stand collar and gauntlet cuffs, the tank harness's braces, the belt with its pouches, drab trousers into
// canvas gaiters, a clean-shaven face; on the heavy preset, the broadest of the six
const DR = SD.dress({
  face: 'shaven', coat: { col: [62, 46, 33], collar: [34, 26, 21], cuffs: [34, 26, 21], hem: 0.19, buttons: 0, straps: false },
  trousers: [90, 84, 64], legs: { kind: 'gaiters', col: [122, 112, 82] }, pouches: [0.045, -0.045], strap: 'braces', strapCol: [40, 30, 24],
  pack: [0.08, 0.36, 0.5], cap: SD.Y.cap - 0.004, extra: bib,
});
const FG = SD.figure(KIND, DR, { girth: { spine: 1.3, chest: 1.2, pelvis: 1.2, uarm_L: 1.3, uarm_R: 1.3, farm_L: 1.25, farm_R: 1.25, thigh_L: 1.28, thigh_R: 1.28, shin_L: 1.2, shin_R: 1.2 } });
const P0 = SF.preset(FG);
const PS = P0.h / 0.7;                 // the rig's prop scale (PROPS are for a 0.70 figure)
const RUN_DUR = H.clipInfo('run', P0).dur, RUN_DIST = H.stride('run', P0);
const NHOSE = 6;                       // bones in the hose's chain
let HOSE = null, CURVE = null;         // the hose's control points and chain (set in build, read in pose); THREE's CatmullRomCurve3
const LANCE_L = 0.33;                  // flameLance length: its fore grip (z0 + 0.62 L) lands on PROPS.lance's left grip (0.14)
const TANK_H = 0.36;                   // tank pack height (its frame, before PS): the domes 0.13 over the helmet

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { death: 0, idleFps: 6, strike: { fps: 30, readyFps: 6 } });
export const meta = {
  // (the respirator hides the face: no face variants)
  variants: [],
  id: 'flamer', name: 'Flame Trooper', kind: 'unit', faction: 'concord', class: 'infantry',
  radius: 0.40, height: 0.80,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
    // the jet held: the rig's whole sweep (4 cooldowns) as a loop, its phase running on from a burst's first shot
    attack_hold: { dur: H.clipInfo('attack', P0).dur, loop: true, fps: 30, hit: H.clipInfo('attack', P0).ev || 0 },
    // the jet held on the move: the jog's legs (played by the ground covered, as the jog, so the feet stay planted)
    // under the held jet's body and arms, its sweep once to a stride
    attack_hold_move: { dur: IC.clips.jog.dur, loop: true, fps: 30, dist: IC.clips.jog.dist, hit: 0 },
  },
  // (MODELS.md attackHold: while the shots keep coming the jet is one burst, attack_hold, not a burst restarted at each)
  attackHold: true,
};
const CLIP = Object.assign(IC.map, { attack_hold: 'attack', attack_hold_move: 'attack' });

const D = P0.dim, Hh = D.H;
// the period kit's hat is head() of concord_figures.js drawn for its own head: these place it on body.js's head (as
// rifleman.js does, scaled from the Rifleman's 0.61 stature to this one's)

// a point in the rest model space of bone `b` + local offset (rest rotations are the identity)
const rest = (F, b, p = [0, 0, 0]) => [F.J[b][0] + p[0], F.J[b][1] + p[1], F.J[b][2] + p[2]];
const smooth = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;

// The tank pack at this LOD, on the `pack` bone (the frame of concord_arms.js tankPack: its origin at the shoulder
// blades, the tanks behind along -z, rising along +y): two tanks with copper domes, their bodies in the owner's colour, brass
// caps; at LOD 0 the steel pressure bottle between them and the manifold with its gauge. Returns the hose outlet (a socket on `pack`).
function tanks(K, m, lod, team) {
  const r = 0.042 * PS, th = TANK_H * PS, y0 = -TANK_H * 0.42 * PS, z = -0.06 * PS, sg = [9, 6, 4][lod];
  const prof = lod < 2 ? [[0, 0], [r * 0.8, r * 0.22], [r, r * 0.6], [r, th - r * 0.6], [r * 0.8, th - r * 0.22], [0, th]] : [[0, 0], [r, r * 0.45], [r, th - r * 0.45], [0, th]];
  // each tank: copper domes, the body between them painted in the owner's colour (27 Dec: the tanks are the figure's
  // broadest surface from the game camera, so they carry the colour), brass bands at the seams and one round the waist
  const dome = lod === 0 ? [[0, 0], [r * 0.8, r * 0.22], [r, r * 0.6]] : [[0, 0], [r, r * 0.45]], d1 = dome[dome.length - 1][1];
  for (const s of [-1, 1]) {
    const x = s * (0.042 + 0.004) * PS;
    K.mesh(K.lathe(dome, sg), m.copper, { bone: 'pack', pos: [x, y0, z], label: 'tanks' });
    K.mesh(K.lathe(dome.slice().reverse().map(([a, b]) => [a, -b]), sg), m.copper, { bone: 'pack', pos: [x, y0 + th, z], label: 'tanks' });
    K.mesh(K.cyl(r, r, th - 2 * d1, sg, true), team, { bone: 'pack', pos: [x, y0 + th / 2, z], label: 'tanks' });
    for (const k of (lod === 0 ? [d1 / th + 0.02, 1 - d1 / th - 0.02] : lod === 1 ? [0.5] : [])) K.mesh(K.cyl(r * 1.07, r * 1.07, 0.018 * PS, sg, true), m.brass, { bone: 'pack', pos: [x, y0 + th * k, z], label: 'tanks' });
    if (lod === 0) K.mesh(K.cyl(0.012 * PS, 0.016 * PS, 0.016 * PS, 6), m.brass, { bone: 'pack', pos: [x, y0 + th + 0.004 * PS, z], label: 'tanks' });
  }
  if (lod === 0) {
    K.mesh(K.lathe([[0, 0], [0.019, 0.008], [0.019, TANK_H * 0.5], [0, TANK_H * 0.56]].map(([a, b]) => [a * PS, b * PS]), 6), m.grey, { bone: 'pack', pos: [0, (-TANK_H * 0.3) * PS, -0.112 * PS], label: 'tanks' });
    K.mesh(K.cyl(0.014 * PS, 0.014 * PS, 0.008 * PS, 8), m.brass, { bone: 'pack', pos: [0.03 * PS, y0 + 0.05 * PS, -0.11 * PS], rot: [PI / 2, 0, 0], label: 'tanks' });
  }
  if (lod === 0) K.mesh(K.box(0.12 * PS, 0.03 * PS, 0.03 * PS, 0), m.brass, { bone: 'pack', pos: [0, y0 + 0.03 * PS, z], label: 'tanks' });
  return { bone: 'pack', pos: [-0.06 * PS, y0 + 0.03 * PS, z] };
}

// The respirator's air hose: ribbed black rubber from under the snout canister, down across the chest, over the left
// shoulder and back to the top of the pack. Skinned to the head at the mask, to the chest along the body and to the
// pack at its end, so it bends at the neck as he turns his head. ([fig15] It crosses the chest and the shoulder close
// in by the collar: laid farther out, his left upper arm came through it as he fell, up to 11 vertices a frame.)
function airHose(K, F, m, lod, mask) {
  if (lod > 0) return;
  const { d, H } = F, ch = F.ring('torso', d.shY - 0.06 * H), pk = F.J.pack, o = mask.outlet;
  const pts = [o, [0.018, o[1] - 0.04 * H, o[2] - 0.008], [0.038 * H, d.shY - 0.02 * H, ch.c[2] + ch.rf + 0.012 * H],
    [d.shX * 0.55, d.shY + 0.05 * H, -0.01 * H], [0.07 * H, pk[1] + 0.12 * H, pk[2] - 0.02 * H], [0.06 * H, pk[1] + 0.09 * H, pk[2] - 0.06 * H]];
  MK.corrugated(K, pts, 0.008 * PS, m.rubber, (u) => u < 0.12 ? { head: 1 } : u < 0.3 ? { head: 1 - (u - 0.12) / 0.18, chest: (u - 0.12) / 0.18 } : u < 0.75 ? { chest: 1 } : { chest: 1 - (u - 0.75) / 0.25, pack: (u - 0.75) / 0.25 },
    { segs: 20, radial: 4, ribs: 10, label: 'airhose' });
}

export function build(K, { lod, options = {} }) {
  if (options.outline) SD.outline(K);                                     // (L1: every material flat black)
  const M = K.M, m = mats(K), L0 = lod === 0, THREE = K.THREE;
  CURVE = THREE.CatmullRomCurve3;
  const leather = M.hide({ color: 0x33261d, rough: 0.55 }), leatherDark = M.hide({ color: 0x221a15, rough: 0.5 });
  const paint = M.paint({ team: 1 });
  // ---- the body and its dress: the greatcoat to the knee, drab trousers into tall boots
  // the one skin (bones, painted dress, the face variants), and the context the cape is laid on
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'flamer', paint: DR.paint, outline: !!options.outline });
  const F = SF.context(K, FG, KIND);
  // the greatcoat's skirt to the knee, on the rig's skirt bones (a long coat cannot be the skin: it hangs between
  // the legs), its leather the painted coat's; at LOD 2 the painted hem alone (the budget)
  if (lod < 2) BODY.skirt(F, { mat: M.hide({ color: 0x3e2e21, rough: 0.55 }), len: 0.2, flare: 0.07 });
  // the respirator and the fireman's helmet over it (view3d/parts/concord_masks.js)
  const mask = MK.fullMask(K, FG, lod, { mat: M.hide({ color: 0x1f1c1a, rough: 0.5 }), rim: m.brass, canister: M.darkIron({ rough: 0.45 }),
    lens: M.glass({ color: 0x6f8478, emissive: 0xffc070, glow: 0.03, night: 1.3 }) });
  MK.fireHelmet(K, FG, lod, { steel: M.custom({ name: 'blacked', color: 0x1c1c1f, metal: 0.45, rough: 0.48, layer: 'metal', bump: 0.5, side: 'double' }), comb: M.custom({ ...paint, side: 'double' }), brass: m.brass });
  if (lod < 2) for (const S of ['L', 'R']) {
    const w = F.J['hand_' + S], fa = F.J['farm_' + S];
    K.mesh(K.cyl(0.048 * Hh, 0.036 * Hh, 0.055 * Hh, L0 ? 10 : 5, true), leatherDark, { bone: 'farm_' + S, pos: [0, w[1] + 0.03 * Hh - fa[1], 0], label: 'gauntlets' });
  }

  // ---- the gear: tank pack on the back, lance on the gun bone, the hose between
  const hoseA = tanks(K, m, lod, paint);
  airHose(K, F, m, lod, mask);
  let hoseB, pilot, nozzle;
  if (L0) {
    const Lc = flameLance(K, 'gun', { m: new THREE.Matrix4().makeScale(PS, PS, PS), length: LANCE_L, bright: true });
    hoseB = Lc.sockets.hose; pilot = Lc.sockets.pilot; nozzle = Lc.sockets.nozzle;
  } else {
    // the lance, lighter: the pipe, the rear grip, (LOD 1) the fore grip and the nozzle, the pilot. (26 Dec: pipe and
    // nozzle in polished brass, the nozzle a third larger: a dark lance on the dark greatcoat did not read from the
    // game camera at any thickness; a bright one does)
    const z0 = -0.06 * PS, Ll = LANCE_L * PS, pol = M.brass({ rough: 0.22 });
    K.mesh(K.cyl(0.011 * PS, 0.011 * PS, Ll, 4, true), pol, { bone: 'gun', pos: [0, 0.02 * PS, z0 + Ll / 2], rot: [PI / 2, 0, 0], label: 'lance' });
    K.mesh(K.box(0.022 * PS, 0.05 * PS, 0.035 * PS, 0), m.walnut, { bone: 'gun', pos: [0, -0.008 * PS, 0], rot: [0.2, 0, 0], label: 'lance' });
    if (lod === 1) {
      K.mesh(K.cyl(0.016 * PS, 0.016 * PS, 0.07 * PS, 4, true), m.walnut, { bone: 'gun', pos: [0, 0.02 * PS, z0 + LANCE_L * 0.62 * PS], rot: [PI / 2, 0, 0], label: 'lance' });
      K.mesh(K.cyl(0.01 * PS, 0.024 * PS, 0.055 * PS, 5, true), pol, { bone: 'gun', pos: [0, 0.02 * PS, z0 + Ll + 0.02 * PS], rot: [-PI / 2, 0, 0], label: 'lance' });
      K.mesh(K.cone(0.008 * PS, 0.025 * PS, 3), m.fire, { bone: 'gun', pos: [0, 0.035 * PS, z0 + Ll + 0.022 * PS], label: 'lance' });
    }
    hoseB = { bone: 'gun', pos: [0, 0.02 * PS, z0] };
    pilot = { bone: 'gun', pos: [0, 0.035 * PS, z0 + Ll + 0.022 * PS] }; nozzle = { bone: 'gun', pos: [0, 0.02 * PS, z0 + Ll + 0.055 * PS] };
  }
  // the hose: black rubber from the manifold's outlet down past the right hip in a slack loop, outside the
  // greatcoat's skirt (which flares to about 0.23 of the stature), and up to the lance's rear. Its curve runs through
  // points carried by the pack, the pelvis and the lance; pose() lays a chain of the model's own bones along that curve
  // as posed (hoseBones), and the tube is skinned to the chain, so it follows the lance wherever the rig takes it.
  const pelv = (p) => [p[0] - F.J.pelvis[0], p[1] - F.J.pelvis[1], p[2] - F.J.pelvis[2]];
  const ctl = [[hoseA.bone, hoseA.pos], [hoseA.bone, [hoseA.pos[0] - 0.03 * Hh, hoseA.pos[1] - 0.07 * Hh, hoseA.pos[2] - 0.02 * Hh]],
    ['pelvis', pelv([-0.25 * Hh, D.hipY - 0.12 * Hh, -0.07 * Hh])], ['pelvis', pelv([-0.25 * Hh, D.hipY - 0.13 * Hh, 0.07 * Hh])],
    [hoseB.bone, [hoseB.pos[0], hoseB.pos[1] - 0.03 * PS, hoseB.pos[2] - 0.07 * PS]], [hoseB.bone, hoseB.pos]];
  const curve = new THREE.CatmullRomCurve3(ctl.map(([b, o]) => new THREE.Vector3(...rest(F, b, o))), false, 'centripetal');
  const HB = [];
  for (let i = 0; i < NHOSE; i++) {
    const u = i / (NHOSE - 1), p = curve.getPointAt(u), t = curve.getTangentAt(u);
    HB.push({ name: K.bone('hose' + i, { pos: p.toArray() }), p: p.toArray(), t: t.toArray() });
  }
  if (lod < 2) {
    const segs = L0 ? 12 : 9, radial = L0 ? 4 : 3;
    const g = new THREE.TubeGeometry(curve, segs, 0.0085 * PS, radial, false);
    // weights by the arc parameter (TubeGeometry: (segs + 1) rings of (radial + 1) vertices, ring k at getPointAt(k / segs))
    K.skin(g, m.rubber, (i) => {
      const f = Math.floor(i / (radial + 1)) / segs * (NHOSE - 1), a = Math.min(NHOSE - 2, Math.floor(f)), k = f - a;
      return { ['hose' + a]: 1 - k, ['hose' + (a + 1)]: k };
    }, { label: 'hose' });
  }
  HOSE = { ctl, bones: HB };
  // the pilot burner: a small flame at every hour, and its light; the jet leaves from the muzzle socket
  K.emit('torch', { bone: pilot.bone, pos: pilot.pos, rate: 8, scale: 0.12, size: [0.03, 0.06], life: 0.3 });
  K.light({ bone: pilot.bone, pos: pilot.pos, color: K.PAL.fire, size: 0.25, day: 0.15, night: 0.8, flicker: 0.4 });
  K.light({ bone: nozzle.bone, pos: nozzle.pos, color: K.PAL.fire, size: 0.9, day: 0.5, night: 1.6, flicker: 0.5, when: 'shot' });
  K.socket('muzzle', { bone: nozzle.bone, pos: nozzle.pos });
  return { data: { hose: HOSE } };
}


// the bones the jog keeps in attack_hold_move (the legs, the hips and the skirt that hangs from them); the rest is the jet's
const LEGS = /^(root|pelvis|thigh|shin|foot|toe|skirt)/;
export function pose(P, clip, phase, o) {
  const out = H.pose(CLIP[clip] || 'idle:0', phase, P0, { seed: 0 });
  if (clip === 'attack_hold_move') { const J = H.pose('jog', phase, P0, { seed: 0 }); for (const n in J) if (LEGS.test(n)) out[n] = J[n]; }
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n];
    B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  SD.skirtSwing(P, H, clip === 'attack_hold_move' ? 'jog' : CLIP[clip] || 'idle:0', phase, P0);
  hoseBones(P, (o && o.data && o.data.hose) || HOSE);
  // (26 Dec, the owner: weapons a bit bigger and thicker so they read) the weapon drawn thicker by a fifth: its bone
  // scaled about the right hand's grip, its length kept (so the other hand's grip on it does not move)
  if (P.B.gun) P.B.gun.scale.set(1.22, 1.22, 1);
}
// the hose's chain along the curve through its control points as posed: each bone at its share of the length, turned
// from its rest tangent to the posed one (the chain hangs from the root, so these are model-space places)
function hoseBones(P, hz) {
  const V3 = P.B.root.position.constructor, pts = hz.ctl.map(([b, o]) => new V3(...o).applyMatrix4(P.world(b)));
  const c = new CURVE(pts, false, 'centripetal'), q = P.B.root.quaternion.clone();
  hz.bones.forEach((hb, i) => {
    const u = i / (NHOSE - 1), B = P.B[hb.name], p = c.getPointAt(u), t = c.getTangentAt(u);
    B.position.copy(p);
    B.quaternion.copy(q.setFromUnitVectors(new V3(...hb.t), t));
  });
}
