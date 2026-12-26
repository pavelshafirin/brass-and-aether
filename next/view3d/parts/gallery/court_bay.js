// Gallery: woven and laid work. A wattle wall bay (two woven panels and a daubed one, curved, on a stone sill) under
// a dyed leaf-shingle cone roof, a thatched gable beside it, a seed lantern on a bracket, a swallow-tail banner on a
// pole, an emblem over the door, on a yard plot with its lights. Clip idle sways the lantern and ripples the cloth.
import * as C from '../court.js';
export const meta = {
  id: 'court_bay', name: 'Court parts: wattle, roofs, lantern, banner', kind: 'building', faction: 'court', class: 'building-huge', radius: 1.3,   // a showcase of several buildings' parts, not one building height: 1.6,
  clips: { idle: { dur: 4, loop: true, fps: 15 } },
};
export function build(K) {
  const data = {};
  C.yard(K, { size: 2.6, door: [0, 0.9], lights: 6 });
  // the hut: three panels round a circle of radius 0.55, a cone of shingles over it
  for (const [i, a] of [[0, -1.05], [1, 0.0], [2, 1.05]]) {
    K.bone('wall' + i, { pos: [Math.sin(a + Math.PI) * 0.55, 0, Math.cos(a + Math.PI) * 0.55], rot: [0, a, 0] });
    C.wattle(K, { bone: 'wall' + i, w: 0.55, h: 0.62, arc: 0.55, daub: i === 1, peeled: 0.25, seed: 3 + i });
  }
  K.bone('roof', { pos: [0, 0.6, -0.05] });
  C.leafShingle(K, { bone: 'roof', form: 'cone', r: 0.82, h: 0.7, size: 0.16, curl: 0.6 });
  K.bone('shed', { pos: [0.95, 0, -0.3] });
  C.wattle(K, { bone: 'shed', pos: [0, 0, 0.25], w: 0.5, h: 0.4, seed: 9 });
  C.thatch(K, { bone: 'shed', pos: [0, 0.4, 0], form: 'gable', w: 0.6, d: 0.6, h: 0.32 });
  // the lantern on a bent bracket by the door, the banner on a pole
  K.bone('bracket', { pos: [-0.45, 0.62, 0.32] });
  C.barkLimb(K, { bone: 'bracket', path: [[0, -0.6, 0], [0, 0, 0], [0.02, 0.1, 0.06], [0.0, 0.12, 0.16]], r: [0.025, 0.012], knots: 1, burls: 0, moss: 0.2 });
  K.bone('lamp', { parent: 'bracket', pos: [0, 0.11, 0.16] });
  data.lamp = 'lamp';
  const lan = C.lantern(K, { bone: 'lamp', kind: 'amber' });
  data.swing = lan.bones.swing;
  K.bone('pole', { pos: [0.6, 0, 0.75] });
  C.barkLimb(K, { bone: 'pole', path: [[0, 0, 0], [0.01, 0.6, 0], [0, 1.3, 0]], r: [0.022, 0.016], species: 'birch', knots: 2, burls: 0, moss: 0 });
  data.banner = C.banner(K, { bone: 'pole', pos: [0, 1.28, 0.02], w: 0.3, h: 0.55 }).cloth;
  K.bone('sign', { pos: [0, 0.5, 0.56] });
  C.emblem(K, { bone: 'sign', size: 0.16 });
  return { data };
}
export function pose(P, clip, ph) {
  const a = ph * Math.PI * 2;
  C.turn(P, P.data.swing, Math.sin(a) * 0.12, 0, Math.cos(a) * 0.08);
  C.clothPose(P, P.data.banner, ph, 0.7);
}
