// Gallery: the fey figure. An archer (slim body, leaf-scale cuirass, skirt and pauldrons, boots, a recurve bow on the
// left grip with its string on its own bone, a quiver on the back) and a warden (broad build, braid, crook staff),
// on a small humanoid skeleton with the humanoid rig's bone names and the Briar Archer's proportions (0.71 tall);
// the weapons laid out beside them. Clip attack draws the string. Not the Archer model: its artist assembles that.
import * as C from '../court.js';
const PI = Math.PI;
export const meta = {
  id: 'court_fey', name: 'Court parts: fey figure', kind: 'unit', faction: 'court', class: 'large', radius: 0.8, height: 0.75,   // two figures side by side: twice the infantry budget fits 'large'
  clips: { idle: { dur: 2, loop: true, fps: 10 }, attack: { dur: 1, loop: true, fps: 30 } },
};
export function skeleton(K, pre, x, z, armUp) {
  const n = (s) => pre + s, B = (s, parent, pos, rot) => K.bone(n(s), { parent: parent ? n(parent) : 'root', pos, rot });
  B('pelvis', null, [x, 0.391, z]); B('spine', 'pelvis', [0, 0.051, 0]); B('chest', 'spine', [0, 0.058, 0]); B('neck', 'chest', [0, 0.091, 0]); B('head', 'neck', [0, 0.037, 0]);
  for (const [s, sd] of [['L', 1], ['R', -1]]) {
    B('uarm_' + s, 'chest', [sd * 0.085, 0.079, 0]);
    const up = armUp === s;
    B('farm_' + s, 'uarm_' + s, up ? [sd * 0.035, -0.02, 0.125] : [sd * 0.01, -0.132, 0]);
    B('hand_' + s, 'farm_' + s, up ? [sd * 0.01, -0.01, 0.11] : [sd * 0.005, -0.103, 0.01]);
    B('prop_' + s, 'hand_' + s, up ? [0, 0, 0.035] : [0, -0.035, 0.01], up ? [-PI / 2, 0, 0] : [PI, 0, 0]);
    B('thigh_' + s, 'pelvis', [sd * 0.037, 0, 0]); B('shin_' + s, 'thigh_' + s, [0, -0.177, 0.004]); B('foot_' + s, 'shin_' + s, [0, -0.186, -0.006]); B('toe_' + s, 'foot_' + s, [0, -0.018, 0.06]);
  }
  B('pack', 'chest', [0, 0.014, -0.054]);
  const names = {}; for (const k of Object.keys(C.HUMANOID)) names[k] = n(k);
  return names;
}
export function build(K) {
  const a = skeleton(K, 'a.', -0.25, 0, 'L');
  K.bone('a.string', { parent: 'a.prop_L', pos: [0, 0.075, 0.01] });
  C.feyBody(K, { bones: a, boots: true, hair: 'long', hairColor: 0xe8dcc0 });
  C.leafScale(K, { bones: a, pieces: ['cuirass', 'skirt', 'pauldrons', 'bracers'] });
  C.feyBoots(K, { bones: a });
  C.feyBow(K, { bone: 'a.prop_L', string: 'a.string', length: 0.52 });
  C.quiver(K, { bone: 'a.pack', pos: [0.02, -0.12, -0.03], rot: [0.25, 0, -0.35] });
  C.thornArrow(K, { bone: 'a.prop_L', pos: [0, 0.075, 0.01], rot: [-PI / 2, 0, 0], length: 0.3 });
  const w = skeleton(K, 'w.', 0.25, 0, 'R');
  C.feyBody(K, { bones: w, boots: true, build: 'broad', hair: 'braid', hairColor: 0x6a4a30, skin: C.CPAL.skinWarm, eyes: C.CPAL.amber });
  C.leafScale(K, { bones: w, build: 'broad', pieces: ['cuirass', 'greaves', 'pauldrons'], color: 0x8a6a42 });
  C.feyBoots(K, { bones: w, color: 0x4a3626 });
  C.feyStaff(K, { bone: 'w.prop_R', head: 'crook', length: 0.95 });
  // the weapons laid out in front
  const lay = (name, x, z, ry = 0) => K.bone(name, { pos: [x, 0.03, z], rot: [0, ry, PI / 2] });
  lay('x.spear', -0.45, 0.45); C.feySpear(K, { bone: 'x.spear' });
  lay('x.thorn', -0.45, 0.6); C.feySpear(K, { bone: 'x.thorn', head: 'thorn', length: 0.8 });
  lay('x.forked', 0.15, 0.45); C.feyStaff(K, { bone: 'x.forked', head: 'forked', gem: C.CPAL.violet });
  lay('x.orb', 0.15, 0.62); C.feyStaff(K, { bone: 'x.orb', head: 'orb', gem: C.CPAL.amber, team: true });
  lay('x.sickle', 0.75, 0.45); C.feySickle(K, { bone: 'x.sickle' });
  lay('x.bow', 0.75, 0.0, PI / 2); C.feyBow(K, { bone: 'x.bow', string: null });
  return {};
}
export function pose(P, clip, ph) {
  if (clip === 'attack') P.B['a.string'].position.y += 0.12 * Math.sin(ph * PI);
}
