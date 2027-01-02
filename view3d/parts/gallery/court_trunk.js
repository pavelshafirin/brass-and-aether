// Gallery: leaves and bark. An old oak's foot: a root flare and buttress fins, a knotted, mossy trunk with a broken
// stub, bracket fungi and a moss cushion, toadstools, ferns and a field stone at its foot, a crown of broadleaf
// cards with team blossom; beside it a pine, a willow, a gold-leaved and a violet-black sapling (the five species).
import * as C from '../court.js';
export const meta = {
  id: 'court_trunk', name: 'Court parts: bark, roots, leaves, fungi', kind: 'building', faction: 'court', class: 'building-large', radius: 1.8, height: 3,
  clips: { idle: { dur: 4, loop: true, fps: 10 } },
};
export function build(K) {
  K.bone('oak', { pos: [0, 0, 0] });
  C.rootFoot(K, { bone: 'oak', r: 0.32, roots: 7, reach: 1.0, height: 0.4, moss: 0.5 });
  C.buttress(K, { bone: 'oak', r: 0.3, n: 4, height: 0.75, reach: 0.75 });
  C.barkLimb(K, { bone: 'oak', path: [[0, 0.3, 0], [0.04, 1.0, 0.02], [-0.02, 1.7, 0.05], [0.05, 2.2, 0]], r: [0.32, 0.2], knots: 3, burls: 2, moss: 0.6, lichen: 0.4, seed: 4 });
  C.barkLimb(K, { bone: 'oak', path: [[0.1, 1.5, 0.1], [0.45, 1.75, 0.3], [0.7, 1.85, 0.45]], r: [0.1, 0.06], stub: true, moss: 0.3, seed: 6 });
  C.leafCards(K, { bone: 'oak', species: 'broad', crown: { center: [0, 2.5, 0], radius: [1.0, 0.6, 1.0], count: 160, size: 0.55 } });
  C.blossom(K, { bone: 'oak', crown: { center: [0, 2.5, 0], radius: [1.0, 0.6, 1.0], count: 30 }, size: 0.2 });
  C.bracketFungus(K, { bone: 'oak', pos: [0.3, 0.9, 0.12], rot: [0, 0.4, 0], count: 4, size: 0.1 });
  C.mossCushion(K, { bone: 'oak', pos: [-0.45, 0, 0.45], r: 0.22, h: 0.08 });
  C.toadstool(K, { bone: 'oak', pos: [0.55, 0, 0.55], count: 3, height: 0.2 });
  C.fern(K, { bone: 'oak', pos: [-0.6, 0, 0.0], fronds: 7, length: 0.4 });
  C.fieldstone(K, { bone: 'oak', pos: [0.7, 0, -0.3], size: [0.3, 0.2, 0.25], moss: 0.5, lichen: 0.5 });
  C.crystal(K, { bone: 'oak', pos: [-0.75, 0, -0.5], count: 5, height: 0.3, team: true });
  const sap = (name, x, z, species, bark, h) => {
    K.bone(name, { pos: [x, 0, z] });
    C.barkLimb(K, { bone: name, path: [[0, 0, 0], [0.02, h * 0.5, 0], [0, h, 0]], r: [0.06, 0.035], species: bark, knots: 1, burls: 0, moss: 0.1 });
    C.leafCards(K, { bone: name, species, crown: { center: [0, h + 0.2, 0], radius: [0.4, 0.35, 0.4], count: 50, size: 0.4 } });
  };
  sap('pine', 1.6, 0.4, 'needle', 'pine', 1.0); sap('willow', -1.6, 0.4, 'strap', 'birch', 1.0); sap('gold', 1.4, -1.2, 'gold', 'yew', 0.8); sap('violet', -1.4, -1.2, 'violet', 'oak', 0.8);
  return {};
}
export function pose() {}
