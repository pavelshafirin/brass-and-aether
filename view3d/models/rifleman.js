// (The motion meta here, IC, stride, speed, gaits and the rig's clips in meta.clips and CLIP, is the infantry motion author's: humanoid.js infantryClips.)
// Rifleman, rebuilt as ONE skin with the uniform painted on (DESIGN.md section 9, "People are living things too"; the
// proof beside view3d/models/rifleman.js). The body is view3d/parts/skin_figure.js's: the CC0 sculpted male with his
// head, reshaped heroic on the humanoid rig, the anatomy smoothed away under the clothes, the collar, belt, cuffs
// and gaiters' tops as steps of the same skin, the uniform and a plain face painted on it, three faces to a squad
// (view3d/parts/skin_dress.js). Add-ons only: the kepi (cut to the head), the knapsack with the rolled blanket on it,
// the rifle (concord_arms.js), each with a painted contact shadow.
//   viewer.html?m=rifleman                      opts={"outline":1}: flat black (DESIGN.md L1)
// The dress and the face are view3d/parts/skin_dress.js's (shared by the six Concord infantry); this file says only
// what is the Rifleman's.
import * as H from '../anim/humanoid.js';
import * as SF from '../parts/skin_figure.js';
import * as SD from '../parts/skin_dress.js';
import { rifle } from '../parts/concord.js';

const KIND = 'rifleman';
// the line soldier: the tunic in the owner's colour with a dark collar and cuffs, dark grey-blue trousers, leather
// gaiters, the belt with two pouches, the cross-strap, five brass buttons, the knapsack's shadow on his back
const DR = SD.dress({ face: 'moustache', coat: { col: 'team', buttons: 5 }, legs: { kind: 'gaiters' }, pouches: [0.042, -0.042], strap: 'cross', pack: [0.065, 0.39, 0.49] });
// on the move the rifle is carried at the port (humanoid.js RIFLE.carry 'port'): across the chest in both hands, the
// muzzle up by the left shoulder, the right hand at the wrist of the stock by the right hip, the elbows in (the owner's
// wish, 26 Dec; the rig's default, the trail in one hand, stays for the other kinds on the rifle set)
const FG = SD.figure(KIND, DR, { preset: { carry: 'port' } });
const P0 = SF.preset(FG), PS = P0.h / 0.7;
const RUN_DUR = H.clipInfo('run', P0).dur, RUN_DIST = H.stride('run', P0);

// the rig's locomotion (walk and jog by speed), turns, hit, three idles and three deaths
// (the pose a change of clip passes through, actors.js [court7], is the rest's own carry: it was the aim, so a Rifleman
// at rest brought his rifle up to the shoulder for an instant each time he turned or set off, 0.14 tiles above either
// end. Through the carry no change lifts it, and the rifle keeps as clear of the legs as it did through the aim, or
// clearer (dev check: the rifle's line against the legs' through every change from and to the rest, the walk, the jog,
// the turns and the shot); a plain blend, with no via pose, let it pass 0.01 tiles deeper into a leg from the walk or
// jog into the shot)
const IC = H.infantryClips(P0, { via: 'idle:0@0', death: 2, idleFps: 6 });
export const meta = {
  variants: SD.variants(KIND),
  id: 'rifleman', name: 'Rifleman', kind: 'unit', faction: 'concord', class: 'infantry',
  radius: 0.32, height: 0.66,
  stride: IC.clips.jog.dist, speed: P0.speed, gaits: IC.gaits,
  clips: {
    ...IC.clips,
    attack: { dur: H.clipInfo('attack', P0).dur, loop: true, fps: 30, hit: H.clipInfo('attack', P0).ev || 0 },   // (the shot at the loop's start)
  },
};
const CLIP = { ...IC.map, attack: 'attack' };
let LEVER = null;

export function build(K, { lod, options = {} }) {
  if (lod < 0) lod = 0;
  const outline = !!options.outline, THREE = K.THREE;
  if (outline) SD.outline(K);                                             // (L1: every material flat black)
  const M = K.M, J = SF.bones(K, FG);
  K.bone('case', { parent: 'gun', pos: [0, 0.012 * PS, 0.035 * PS] });
  SF.skin(K, FG, lod, { name: 'rifleman', paint: DR.paint, outline });
  if (!outline) SD.faces(K, FG, lod, KIND);
  SD.kepi(K, FG, lod, { low: true });
  // ---- the knapsack and the rolled blanket on it, rigid on the chest, against the back of the skin
  if (lod < 2) {
    const L0 = FG.lods[0], cy = J.chest[1] + 0.025; let zb = 0;
    for (let i = 0; i < L0.position.length; i += 3) if (Math.abs(L0.position[i]) < 0.03 && Math.abs(L0.position[i + 1] - cy) < 0.03) zb = Math.min(zb, L0.position[i + 2]);
    const leather = M.hide({ color: 0x3a2a1c, rough: 0.7 }), canvas = M.cloth(0x6a6250, { rough: 0.95 }), blanket = M.cloth(0x4a4a52, { rough: 1, bump: 2 });
    const w = 0.13, hh = 0.1, d = 0.045, c = [0, cy, zb - d / 2 + 0.004];
    K.mesh(K.box(w, hh, d, lod === 0 ? 0.008 : 0), canvas, { bone: 'chest', space: 'model', pos: c, label: 'pack' });
    if (lod === 0) K.mesh(K.box(w * 0.9, 0.004, d * 1.05, 0), leather, { bone: 'chest', space: 'model', pos: [0, cy + hh * 0.2, c[2]], label: 'pack' });
    K.mesh(K.cyl(0.022, 0.022, w * 1.25, lod === 0 ? 10 : 6, true), blanket, { bone: 'chest', space: 'model', pos: [0, cy + hh / 2 + 0.02, c[2] + 0.004], rot: [0, 0, Math.PI / 2], label: 'bedroll' });
  }
  // ---- the rifle on the gun bone, its lever on the rig's action
  const R = rifle(K, 'gun', { m: new THREE.Matrix4().makeScale(PS, PS, PS), bright: true, bayonet: true });
  LEVER = R.bones.lever;
  const mz = R.sockets.muzzle, mp = mz.pos;
  if (!outline) {
    K.emit('muzzle', { bone: mz.bone, pos: mp, dir: [0, 0, 1], when: 'shot', size: [0.08, 0.18], life: 0.08 });
    K.emit('smoke', { bone: mz.bone, pos: [mp[0], mp[1], mp[2] + 0.03], dir: [0, 0.3, 1], when: 'shot', size: [0.06, 0.35], life: 2.2, speed: 0.15, rise: 0.05, color: 0xf2f0ea });
    K.light({ bone: mz.bone, pos: [mp[0], mp[1], mp[2] + 0.02], color: K.PAL.fire, size: 0.5, day: 0.6, night: 1.5, when: 'shot' });
  }
  K.socket('muzzle', { bone: mz.bone, pos: mp });
  return { data: { lever: LEVER } };
}

export function pose(P, clip, phase, o) {
  const Dt = (o && o.data) || {}, out = H.pose(CLIP[clip] || 'idle:0', phase, P0, { seed: 0 });
  for (const n in out) {
    const B = P.B[n]; if (!B) continue;
    const r = out[n];
    B.quaternion.set(r.q[0], r.q[1], r.q[2], r.q[3]);
    B.position.set(B.userData.p0.x + r.t[0], B.userData.p0.y + r.t[1], B.userData.p0.z + r.t[2]);
  }
  const lv = P.B[Dt.lever || LEVER];
  if (lv && out.action) lv.quaternion.set(out.action.q[0], out.action.q[1], out.action.q[2], out.action.q[3]);
  if (P.B.case) P.B.case.scale.setScalar(0.0001);
  // (26 Dec, the owner: weapons a bit bigger and thicker so they read) the rifle drawn thicker by a fifth: its bone
  // scaled about the right hand's grip, its length kept (so the left hand's grip on it does not move)
  if (P.B.gun) P.B.gun.scale.set(1.2, 1.2, 1);
}
