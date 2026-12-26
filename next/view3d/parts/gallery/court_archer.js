// Gallery: the archer of court_fey alone, to hold the library to the Briar Archer's budget ("infantry": LOD 1 at
// most 1,000 triangles): body, head, cuirass, skirt, pauldrons, bracers, boots, bow with its string bone, quiver.
import * as C from '../court.js';
import { skeleton } from './court_fey.js';
export const meta = { id: 'court_archer', name: 'Court parts: archer budget', kind: 'unit', faction: 'court', class: 'infantry', radius: 0.2, height: 0.75,
  clips: { idle: { dur: 2, loop: true, fps: 10 }, attack: { dur: 1, loop: true, fps: 30 } } };
export function build(K) {
  const a = skeleton(K, 'a.', 0, 0, 'L');
  K.bone('a.string', { parent: 'a.prop_L', pos: [0, 0.075, 0.01] });
  C.feyBody(K, { bones: a, boots: true, hair: 'long' });
  C.leafScale(K, { bones: a, pieces: ['cuirass', 'skirt', 'pauldrons', 'bracers'] });
  C.feyBoots(K, { bones: a });
  C.feyBow(K, { bone: 'a.prop_L', string: 'a.string', length: 0.52 });
  C.quiver(K, { bone: 'a.pack', pos: [0.02, -0.12, -0.03], rot: [0.25, 0, -0.35] });
  return {};
}
export function pose(P, clip, ph) { if (clip === 'attack') P.B['a.string'].position.y += 0.12 * Math.sin(ph * Math.PI); }
