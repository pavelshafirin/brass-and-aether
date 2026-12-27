// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// (attack and ready, where the kind fights: infantryClips({ strike }), the attack being the rig's 'strike': one blow or shot
// from the ready pose back to it, its `hit` on the shot, and ready held between shots.)
// The Marksman of the Brass Concord (view3d/roster/concord.md, "Marksman", G.5 [FIG-T], G.7's period rule): the range
// 11 caster-killer with a heavy scoped rifle. Read from the game camera: a drab figure under a team-colour shoulder cape
// and a deerstalker, kneeling behind the longest gun of the faction on its shooting sticks.
//
// The body: one painted skin (view3d/parts/skin_figure.js on the human_body base, dressed by skin_dress.js),
// the marksman preset. Painted on it: a bearded, weathered face, a drab olive field coat cinched at the belt with a
// team-colour collar, drab trousers into gaiters, black boots. Added here: the Inverness cape (a shoulder cape in the
// team colour, open at the front, to the elbows) and the deerstalker (brown tweed, peaks before and behind, a
// team-colour band) fitted to the head (skin_dress.js headRing). The gun (concord_arms.js rifle, o.long): the elephant
// gun, 0.64 at the rig's prop scale, its brass telescope along the right of the barrel, a turning bolt (o.bolt) driven
// by the rig's action bone, a muzzle brake (o.brake); and on bones of this model's own the shooting sticks (two legs
// under the fore end, folded along the barrel on the march, swung down to the ground and drawn out to length whenever
// he aims, set in pose() from where the gun is) and the telescope's red glint (shown only while he takes a Snipe).
//
// Clips (what the roster plays): idle (the rig's 16 s loop, variant 0: standing, the gun sloped on the shoulder,
// once brought up to scan the distance), walk (the rig's run at the pace rule, gun on the shoulder), kneel (0.5 s down
// to the kneeling aim, the sticks swung down), attack (one 2.5 s cooldown kneeling: the shot at phase 0, the bolt
// worked, settled back on the aim; baked as the engine's attack from the shot to the settle, 'strike' in the rig),
// ready (the kneeling aim, held between shots), work (the 1.5 s Snipe channel: still on the aim, the glint lit), prone_down (from the kneel onto the belly), prone_ready and prone_attack (lying behind the gun on its sticks), death (thrown back, the
// rig's variant 2).
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SD from '../parts/skin_dress.js';
import * as BODY from '../parts/body.js';
import { rifle, mats } from '../parts/concord.js';

const PI = Math.PI;
const KIND = 'sniper';
// the one skin in the Marksman's dress (view3d/parts/skin_dress.js): a drab tunic with a collar in the owner's colour
// and dark cuffs, drab trousers into canvas gaiters, the belt with its pouches, a full beard; the cape in the owner's
// colour, the deerstalker (cut to the head), the long rifle and its sticks are add-ons below
const DR = SD.dress({
  face: 'beard', coat: { col: [85, 85, 58], collar: 'team', cuffs: [62, 62, 42], hem: 0.265, buttons: 5, straps: false },
  trousers: [74, 72, 52], legs: { kind: 'gaiters', col: [122, 112, 82] }, pouches: [0.045, -0.045], cap: SD.Y.cap,
});
const FG = SD.figure(KIND, DR);
const P0 = SF.preset(FG);
const PS = P0.h / 0.7;
const GUN_K = [1.2, 1.2, 1];
const RUN_DUR = H.clipInfo('run', P0).dur, RUN_DIST = H.stride('run', P0);
const info = (c) => H.clipInfo(c, P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
const IC = H.infantryClips(P0, { death: 2, idleFps: 6, deaths: 2, strike: { fps: 15, readyFps: 4 } });
export const meta = {
  variants: SD.variants(KIND),
  id: 'sniper', name: 'Marksman', kind: 'unit', faction: 'concord', class: 'infantry',
  radius: 0.34, height: 0.68,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
    kneel: { dur: info('kneel').dur, loop: false, fps: 30 },
    // (the Snipe's 1.5 s channel: the simulation marks him working, snapshot bit 64, and the engine plays 'work')
    work: { dur: info('snipe').dur, loop: true, fps: 4 },
    prone_down: { dur: info('prone_down').dur, loop: false, fps: 15 },
    prone_ready: { dur: info('prone_ready').dur, loop: true, fps: 4 },
    prone_attack: { dur: info('prone_attack').dur, loop: true, fps: 12 },
  },
};
const CLIP = Object.assign(IC.map, { kneel: 'kneel', work: 'snipe', prone_down: 'prone_down', prone_ready: 'prone_ready', prone_attack: 'prone_attack' });
// how far the sticks are down in each clip (0 folded along the barrel, 1 on the ground); kneel deploys them as it goes
const STICKS = { attack: 1, ready: 1, work: 1, prone_down: 1, prone_ready: 1, prone_attack: 1 };

const D = P0.dim, Hh = D.H, HS = Hh / 0.61;
const STICK = 0.1;                     // the sticks' length at rest (tiles); pose() draws them out to the ground
let BOLT = null, T3 = null;
const smooth = (k) => { k = Math.min(1, Math.max(0, k)); return k * k * (3 - 2 * k); };
const lerp = (a, b, k) => a + (b - a) * k;

// The Inverness cape: an open shell round the back and sides from the collar to the elbows, wide over the shoulders,
// open at the front so the arms come forward out of it. Rigid on the chest.
function cape(F, K, mat) {
  const { d, H, lod } = F, ts = lod === 0 ? [0, 0.12, 0.35, 0.65, 1] : lod === 1 ? [0, 0.3, 1] : [0, 1];
  const deg = lod === 0 ? [55, 80, 105, 130, 155, 180, 205, 230, 255, 280, 305] : lod === 1 ? [60, 100, 140, 180, 220, 260, 300] : [65, 120, 180, 240, 295];
  const A = deg.map((x) => x * PI / 180), e = 2 / 2.4;
  const top = F.ring('torso', d.neckY), sh = F.ring('torso', d.shY - 0.03 * H);
  const rings = ts.map((t) => {
    const y = d.shY + 0.045 * H - t * 0.25 * H, w = smooth(t * 3.2), r = F.ring('torso', Math.min(y, d.shY - 0.03 * H)), off = 0.064 * H + 0.034 * H * t;
    const rx = lerp(top.rx + 0.04 * H, Math.max(r.rx, sh.rx, d.shX + 0.04 * H) + off, w);
    const rf = lerp(top.rf + 0.03 * H, r.rf + off, w), rb = lerp(top.rb + 0.045 * H, r.rb + off + 0.01 * H, w), zc = lerp(top.c[2], r.c[2], w);
    return A.map((a) => { const s = Math.sin(a), c = Math.cos(a), sx = Math.sign(s) * Math.abs(s) ** e, sz = Math.sign(c) * Math.abs(c) ** e; return [sx * rx, y, zc + sz * (c >= 0 ? rf : rb)]; });
  });
  K.skin(BODY.sheet(K.THREE, rings, { open: true }), mat, () => ({ chest: 1 }), { label: 'cape' });
}

// The deerstalker on the head bone: a round crown of brown tweed, a team-colour band, a peak before and one behind
// (drooping a little).
function deerstalker(K, tweed, band, lod, R) {
  const THREE = K.THREE, sg = [10, 7, 5][lod], y0 = R.y - 0.003, h = R.top - y0 + 0.008, rx = R.rx * 1.07, rz = R.rz * 1.07, at = { bone: 'head', space: 'model', label: 'hat' };
  K.mesh(new THREE.SphereGeometry(1, sg, Math.max(3, sg >> 1), 0, PI * 2, 0, PI * 0.5).scale(rx, h, rz), tweed, { ...at, pos: [0, y0, R.cz] });
  if (lod < 2) K.mesh(K.cyl(1, 1, 0.012, sg, true), band, { ...at, pos: [0, y0 + 0.006, R.cz], scale: [rx * 1.02, 1, rz * 1.02] });
  for (const s of [1, -1]) {
    // (the back peak smaller and drooping more: the gun sloped on the shoulder passes close behind the head)
    const pr = s > 0 ? 0.82 : 0.62, peak = new THREE.CylinderGeometry(rx * pr, rx * pr, 0.004, Math.max(4, sg >> 1), 1, false, s > 0 ? -PI / 2 : PI / 2, PI).scale(1, 1, 0.75);
    K.mesh(peak, tweed, { ...at, pos: [0, y0 - 0.001, R.cz + s * rz * (s > 0 ? 0.7 : 0.62)], rot: [s * (s > 0 ? 0.28 : 0.5), 0, 0] });
  }
}

// the gun at LOD 1 and 2: the same outline (butt, stock, barrel with its brake, telescope), lighter; the bolt on the
// library's bone (its rest carries the prop scale, so its parts are at the library's unscaled sizes)
function gunLight(K, m, lod) {
  const zb = -0.17, L = 0.7, zr = 0.03, zm = zb + L, s = PS, Z = [PI / 2, 0, 0];
  BOLT = K.bone('longRifle.bolt', { parent: 'gun', pos: [0, 0.012 * s, 0], scale: [s, s, s] });
  K.mesh(K.box(0.02 * s, 0.05 * s, 0.17 * s, 0), m.walnut, { bone: 'gun', pos: [0, -0.02 * s, (zb + 0.075) * s], rot: [-0.12, 0, 0], label: 'gun' });
  K.mesh(K.box(0.016 * s, 0.02 * s, (zm - 0.12 - zr) * s, 0), m.walnut, { bone: 'gun', pos: [0, -0.006 * s, (zr + zm - 0.12) / 2 * s], label: 'gun' });
  K.mesh(K.cyl(0.0075 * s, 0.0065 * s, (zm - zr) * s, lod === 1 ? 5 : 4, true), m.iron, { bone: 'gun', pos: [0, 0.006 * s, (zm + zr) / 2 * s], rot: Z, label: 'gun' });
  K.mesh(K.cyl(0.006 * s, 0.006 * s, L * 0.6 * s, lod === 1 ? 5 : 4, true), m.brass, { bone: 'gun', pos: [-0.012 * s, 0.016 * s, (zr + L * 0.18) * s], rot: Z, label: 'gun' });
  if (lod === 1) {
    K.mesh(K.cyl(0.012 * s, 0.012 * s, 0.035 * s, 5, true), m.iron, { bone: 'gun', pos: [0, 0.006 * s, (zm - 0.012) * s], rot: Z, label: 'gun' });
    K.mesh(K.cyl(0.0025, 0.0025, 0.03, 3), m.steel, { bone: BOLT, pos: [-0.015, -0.007, -0.002], rot: [0, 0, PI / 2 - 0.35], label: 'gun' });
  }
  return { muzzle: { bone: 'gun', pos: [0, 0.006 * s, zm * s] } };
}

export function build(K, { lod, options = {} }) {
  if (options.outline) SD.outline(K);                                     // (L1: every material flat black)
  const M = K.M, m = mats(K), L0 = lod === 0, THREE = K.THREE;
  T3 = THREE;
  const team = M.custom({ ...M.cloth({ team: 1, rough: 0.95, bump: 1.5 }), side: 'double' }), drab = M.cloth(0x55553a, { rough: 0.95, bump: 1.2 });
  const tweed = M.cloth(0x6e5a3e, { rough: 1, bump: 2 });
  // ---- the body and its dress
  SF.bones(K, FG);
  SF.skin(K, FG, lod, { name: 'sniper', paint: DR.paint, outline: !!options.outline });
  if (!options.outline) SD.faces(K, FG, lod, KIND, DR.spec.cap);
  const F = SF.context(K, FG, KIND);
  cape(F, K, team);
  deerstalker(K, tweed, M.cloth({ team: 1 }), lod, SD.headRing(FG));
  // ---- the gun on the rig's gun bone, its bolt on the rig's action
  let muzzle;
  if (L0) {
    const R = rifle(K, 'gun', { m: new THREE.Matrix4().makeScale(PS, PS, PS), long: true, bolt: true, brake: true, sling: false });
    BOLT = R.bones.bolt; muzzle = R.sockets.muzzle;
  } else muzzle = gunLight(K, m, lod).muzzle;
  // ---- the shooting sticks: two legs hinged under the fore end (the rig's bipod point), each along its own -y
  const bp = H.PROPS.longgun.bipod.map((v) => v * PS);
  for (const [n, s] of [['stick_L', 1], ['stick_R', -1]]) {
    K.bone(n, { parent: 'gun', pos: [s * 0.006, bp[1], bp[2]] });
    if (lod < 2) {
      K.mesh(K.cyl(0.0035, 0.0028, STICK, L0 ? 4 : 3, true), m.oak, { bone: n, pos: [0, -STICK / 2, 0], label: 'sticks' });
    }
  }
  // ---- the telescope's red glint (only in the Snipe)
  K.bone('glint', { parent: 'gun', pos: [-0.012 * PS, 0.016 * PS, (0.03 + 0.7 * 0.48 + 0.017) * PS] });
  K.mesh(K.ball(0.008, 4, 3), M.glow(0xff2a1a, 3), { bone: 'glint', label: 'glint', shadow: false });
  // the shot: a great flash, the long cloud from the brake's side ports (fx draws them at the muzzle)
  K.emit('muzzle', { bone: muzzle.bone, pos: muzzle.pos, dir: [0, 0, 1], when: 'shot', size: [0.12, 0.26], life: 0.1 });
  K.emit('smoke', { bone: muzzle.bone, pos: muzzle.pos, dir: [1, 0.2, 0.2], when: 'shot', size: [0.08, 0.4], life: 2.6, speed: 0.25, rise: 0.04, color: 0xf2f0ea });
  K.emit('smoke', { bone: muzzle.bone, pos: muzzle.pos, dir: [-1, 0.2, 0.2], when: 'shot', size: [0.08, 0.4], life: 2.6, speed: 0.25, rise: 0.04, color: 0xf2f0ea });
  K.light({ bone: muzzle.bone, pos: muzzle.pos, color: K.PAL.fire, size: 0.6, day: 0.7, night: 1.6, when: 'shot' });
  K.socket('muzzle', { bone: muzzle.bone, pos: muzzle.pos });
  return { data: { bolt: BOLT } };
}

export function pose(P, clip, phase, o) {
  const Dt = (o && o.data) || {}, out = H.pose(CLIP[clip] || 'idle:0', phase, P0, { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n];
    B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  // the bolt follows the rig's action bone (lift, draw back, home, down)
  const bb = P.B[Dt.bolt || BOLT];
  if (bb && out.action) { const a = out.action; bb.quaternion.set(a.q[0], a.q[1], a.q[2], a.q[3]); bb.position.set(bb.userData.p0.x + a.t[0], bb.userData.p0.y + a.t[1], bb.userData.p0.z + a.t[2]); }
  // (26 Dec, the owner: weapons a bit bigger and thicker so they read) the elephant gun drawn thicker by a fifth,
  // its length kept (so the fore hand's grip does not move), its bone scaled about the right hand's grip;
  // set before the sticks, which reach the ground from where the scaled gun puts them
  P.B.gun.scale.set(GUN_K[0], GUN_K[1], GUN_K[2]); P.B.gun.updateMatrixWorld?.(true);
  const down = clip === 'kneel' ? smooth((phase - 0.35) / 0.6) : STICKS[clip] || 0;
  sticks(P, down);
  if (clip !== 'work') P.B.glint.scale.setScalar(0.0001);
}

// The sticks: folded back along the barrel (down = 0), or swung down to the ground a little apart and a little ahead
// and drawn out to reach it (down = 1), in between by the share of the swing.
function sticks(P, down) {
  const T = T3, Wg = P.world('gun'), gq = new T.Quaternion().setFromRotationMatrix(Wg);
  const fwd = new T.Vector3().setFromMatrixColumn(Wg, 2).setY(0).normalize(), side = new T.Vector3().setFromMatrixColumn(Wg, 0).setY(0).normalize();
  for (const [n, s] of [['stick_L', 1], ['stick_R', -1]]) {
    const B = P.B[n], p = new T.Vector3().setFromMatrixPosition(P.world(n));
    const foot = p.clone().setY(0).add(side.clone().multiplyScalar(s * 0.05)).add(fwd.clone().multiplyScalar(0.03));
    const dWorld = foot.sub(p), len = dWorld.length();
    const folded = new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), PI / 2);          // -y onto -z: back along the barrel
    const wq = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, -1, 0), dWorld.normalize());   // -y onto the ground point
    const dep = gq.clone().invert().multiply(wq);
    B.quaternion.copy(folded).slerp(dep, down);
    B.scale.set(1, lerp(1, Math.max(0.5, len / STICK), down) / lerp(1, GUN_K[1], down), 1);
  }
}
