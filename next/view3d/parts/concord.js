// The Brass Concord parts library: one import for artists. Every recurring sub-assembly of the Concord and the
// Syndicate kinds (view3d/roster/concord.md, G.3) is built here once, as a parametric builder with three levels of
// detail, named sockets and its moving parts returned apart. The catalogue (CONCORD.md beside this file) lists each
// builder's options, sockets, moving parts and triangle counts; gallery_concord.html shows them all.
//
//   import * as C from '../parts/concord.js';
//   export function build(K, { lod }) {
//     K.bone('hull', { pos: [0, 1.4, 0] });
//     const b = C.boiler(K, 'hull', { size: 'm', name: 'boiler' });     // a medium boiler with its fittings
//     C.stack(K, b.sockets.stack, { type: 'F', seat: 0.225 });          // a stack on the boiler's socket
//     const g = C.autocannon(K, 'gunL', { name: 'gunL' });              // g.bones.barrel recoils in pose()
//     return { data: { gun: g } };
//   }
export * from './concord_core.js';
export * from './concord_mech.js';
export * from './concord_motion.js';
export * from './concord_running.js';
export * from './concord_arms.js';
export * from './concord_air.js';
export * from './concord_build.js';
export * from './concord_site.js';
export * from './concord_figures.js';
export * from './concord_town.js';
export { CATALOG, SHEETS } from './concord_catalog.js';
