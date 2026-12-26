// The Verdant Court parts library: one import for artists. Every builder takes the model builder K (the one build(K)
// gets, view3d/MODELS.md) and an options object, records its parts on bones, and returns { sockets, bones, ... };
// COURT.md is the catalogue: signatures, options, sockets, bones, pose helpers, triangles.
//
//   import * as C from '../parts/court.js';
//   const bow = C.feyBow(K, { bone: 'prop_L' });       // -> { sockets: { nock, ... }, bones: { string } }
//
// The shared plumbing (Batch, sweep, strip, ringPath, colours, turn) is exported too, so a model can build its own
// pieces the same way.
export * from './court_base.js';
export { mats } from './court_mat.js';
export { lay, canvasOf, TEX_NAMES, FEATHER, featherUV } from './court_tex.js';
export * from './court_creature.js';
export * from './court_fey.js';
export * from './court_nature.js';
export * from './court_craft.js';
export * from './court_hunt.js';
