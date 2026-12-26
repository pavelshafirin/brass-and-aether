// A bake worker for the menu's own models (rigs.js): imports the model's file, takes the named model from it (or the
// file itself, when it is one model), bakes it with rig.js's bakeData and sends the plain data back, its arrays
// transferred, not copied.
//   in:  { id, src, key }      out: { id, D } or { id, err }
import { bakeData, transferables } from '../../view3d/rig.js';

self.onmessage = async (e) => {
  const { id, src, key } = e.data;
  try {
    const M = await import(src), mod = M[key] && M[key].meta ? M[key] : M;
    const D = bakeData(mod);
    self.postMessage({ id, D }, transferables(D));
  } catch (err) { self.postMessage({ id, err: String((err && err.message) || err) }); }
};
