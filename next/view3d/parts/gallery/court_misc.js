// Gallery: the rest of the kit on a grid, each labelled by its place in COURT.md: field stone, moonstone (block,
// slab, menhir), rune stone, rune gem, crystals, emblems, ribbon, torn cloth, litter, embers, broken bough, sap split,
// bark charms, growth cocoon (half grown), hatching cocoon (opening in clip attack), moth and hornet wings, the
// dragon's membrane wing (folding in clip attack), a lashing.
import * as C from '../court.js';
export const meta = {
  id: 'court_misc', name: 'Court parts: the rest', kind: 'building', faction: 'court', class: 'building-huge', radius: 3, height: 1.5,
  clips: { idle: { dur: 2, loop: true, fps: 10 }, attack: { dur: 2, loop: true, fps: 20 } },
};
export function build(K) {
  const d = {}; let n = 0;
  const at = (x, z, ry = 0) => K.bone('g' + n++, { pos: [x, 0, z], rot: [0, ry, 0] });
  C.fieldstone(K, { bone: at(-2.4, -1.6), size: [0.3, 0.22, 0.26], moss: 0.5, lichen: 0.6 });
  C.moonstone(K, { bone: at(-1.6, -1.6), form: 'block' });
  C.moonstone(K, { bone: at(-0.8, -1.6), form: 'slab' });
  C.moonstone(K, { bone: at(0, -1.6), form: 'menhir' });
  C.runeStone(K, { bone: at(0.8, -1.6), h: 0.5, w: 0.3 });
  C.runeGem(K, { bone: at(1.6, -1.6) });
  C.crystal(K, { bone: at(2.4, -1.6), count: 6, height: 0.4 });
  C.emblem(K, { bone: at(-2.4, -0.6), pos: [0, 0.15, 0], size: 0.22 });
  C.emblem(K, { bone: at(-1.8, -0.6), pos: [0, 0.15, 0], size: 0.22, carved: true });
  const rb = at(-1.2, -0.6); d.ribbon = C.ribbon(K, { bone: rb, pos: [0, 0.4, 0], length: 0.35 }).cloth;
  const tc = at(-0.6, -0.6); d.torn = C.tornCloth(K, { bone: tc, pos: [0, 0.55, 0], w: 0.35, h: 0.45 }).cloth;
  C.litter(K, { bone: at(0.1, -0.6), r: 0.3 });
  C.embers(K, { bone: at(0.8, -0.6), r: 0.2 });
  C.brokenBough(K, { bone: at(1.5, -0.6), length: 0.6 });
  C.sapSplit(K, { bone: at(2.3, -0.6), pos: [0, 0.2, 0] });
  for (let t = 1; t <= 3; t++) C.barkCharm(K, { bone: at(-2.4 + t * 0.35, 0.4), pos: [0, 0.35, 0], tier: t });
  d.growth = C.growthCocoon(K, { bone: at(-0.3, 0.6), w: 0.9, h: 0.5 }).growth;
  d.hatch = C.hatchCocoon(K, { bone: at(0.9, 0.5), r: 0.25 }).hatch;
  const wg = at(2.4, 1.4);
  d.moth = [1, -1].map((s) => C.insectWing(K, { bone: wg, pos: [0, 0.5, 0], kind: 'moth', span: 0.35, side: s }).wing);
  d.hornet = [1, -1].map((s) => C.insectWing(K, { bone: wg, pos: [0, 0.5, -0.4], kind: 'hornet', span: 0.15, side: s }).wing);
  const dw = at(0, 2.6);
  d.dragon = [1, -1].map((s) => C.membraneWing(K, { bone: dw, pos: [s * 0.15, 0.6, 0], side: s, span: 1.4, chord: 0.6 }).wing);
  C.lashing(K, { bone: at(-2.2, 1.5), pos: [0, 0.3, 0], r: 0.03 });
  return { data: d };
}
export function pose(P, clip, ph) {
  const d = P.data, a = ph * Math.PI * 2;
  C.clothPose(P, d.ribbon, ph, 0.8); C.clothPose(P, d.torn, ph, 0.6);
  C.growthPose(P, d.growth, clip === 'attack' ? ph : 0.6);
  C.hatchPose(P, d.hatch, clip === 'attack' ? 0.5 - 0.5 * Math.cos(a) : 0.3);
  for (const w of d.moth) C.insectWingPose(P, w, Math.sin(a * 2) * 0.6);
  for (const w of d.hornet) C.insectWingPose(P, w, Math.sin(a * 8) * 0.5);
  for (const w of d.dragon) C.membraneWingPose(P, w, clip === 'attack' ? 0.5 + 0.5 * Math.cos(a) : 1, 0);
}
