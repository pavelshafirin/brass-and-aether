// Gallery: the Court hunters' kit (court_hunt.js) on the Court's sculpted heads (base_head.js: the lean male or the
// female head with pointed ears, on the procedural fey body): the stormcaller, dressed and armed, on the rig's idle, run
// and attack. ?opts={"hood":"up"|"down"} raises or throws back the hood; {"old":1} keeps the procedural head.
import * as C from '../court.js';
import * as BH from '../base_head.js';
await BH.loadCourt();
const U = 'stormcaller';
export const meta = { id: 'court_hunt_' + U, name: 'Court hunters: ' + U, kind: 'unit', faction: 'court', class: 'infantry', radius: 0.2, height: 0.8, clips: C.hunterClips(U) };
export function build(K, { lod, options = {} } = {}) {
  const l = Math.max(0, lod | 0), F = C.hunter(K, U, { hood: options.hood, ...(options.old ? {} : { figure: (FIG) => BH.figure(K, l, options, FIG) }) });
  return { data: { cloth: F.huntCloth } };
}
export function pose(P, clip, ph, o) { C.hunterPose(P, U, clip, ph, (o && o.data) || P.data || {}); }
