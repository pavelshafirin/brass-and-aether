// A bake worker (view3d/bakery.js starts a pool of them): bakes one model or stand-in per message with rig.js's
// bakeData and sends the plain data back, its typed arrays transferred, not copied.
//   in:  { job, spec: { id, v, options, hero } | { stand, d, bld } }
//        { job, paint: { layer, map: 'a' | 'h' | 'r' | 'team' }, reg: { id, options } | null }: paints one of kit.js's detail layers (bakery.js: a layer the page lacks, painted
//        here instead of on the page)
//        { job, bytes }: unpacks a baked file's bytes (bakery.js unpack) for the page
//        { job, ship: [spec] }: decodes shipped detail layers' files (bakery.js decodeShipped) into their maps' pixels
//   out: { job, D, bytes (spec.pack: D packed for the cache) } or { job, px } or { job, maps } or { job, error }
import { bakeData, transferables } from './rig.js';
import * as KIT from './kit.js';
import { pack, unpack, decodeShipped } from './bakery.js';
import { standIn } from './models/standin.js';

// (?workercrash: for testing the pool, about one job in three kills its worker outside the job's own try, as an
// out-of-memory or a broken import would; the bakery must replace the worker and retry the job)
const CRASH = /[?&]workercrash\b/.test(self.location.search);
self.onmessage = async (ev) => {
  const { job, spec, paint, reg, bytes, ship } = ev.data;
  if (ship) {
    // (several layers a message, their files fetched together; a layer that fails comes back null and is painted)
    try { const maps = await Promise.all(ship.map((s) => decodeShipped(s).catch(() => null))); self.postMessage({ job, maps }, maps.flatMap((m) => (m ? Object.values(m).map((p) => p.buffer) : []))); }
    catch (e) { self.postMessage({ job, error: (e && e.message) || String(e) }); }
    return;
  }
  // (a baked file or cache entry unpacked here: its JSON and the dequantising loops took up to 200 ms of the page a kind)
  if (bytes) {
    try { const D = await unpack(bytes); self.postMessage({ job, D }, D ? transferables(D) : []); }
    catch (e) { self.postMessage({ job, error: (e && e.message) || String(e) }); }
    return;
  }
  if (paint) {
    try {
      // (a layer a model registers in its build(): unknown here until that model has been built in this worker, its
      // coarsest level first, as the page does; found by the layer's name, as this worker may have registered its
      // layers in another order than the page)
      const canvas = () => { const i = KIT.layerIndex(paint.layer); return i >= 0 ? KIT.LAYERS[i][paint.map] : null; };
      if (!canvas() && reg && reg.id) { const mod = await import('./models/' + reg.id + '.js'); for (let lod = 2; lod >= 0 && !canvas(); lod--) { try { mod.build(KIT.builder(reg.id, lod), { lod, options: reg.options || {} }); } catch (e) { /* tried */ } } }
      const c = canvas(); if (!c) throw new Error('detail layer ' + paint.layer + ' is not known in the worker');
      const px = new Uint8ClampedArray(KIT.canvasOf(c).getContext('2d').getImageData(0, 0, KIT.TS, KIT.TS).data); self.postMessage({ job, px }, [px.buffer]);
    } catch (e) { self.postMessage({ job, error: (e && e.message) || String(e) }); }
    return;
  }
  if (CRASH && Math.random() < 0.33) { setTimeout(() => { throw new Error('test crash'); }); return; }
  try {
    const mod = spec.stand ? standIn(spec.stand, spec.d, spec.bld) : await import('./models/' + spec.id + '.js' + (spec.v ? '?v=' + spec.v : ''));
    const D = bakeData(mod, { options: spec.options, hero: !!spec.hero });
    // (spec.pack: the bytes for the page's cache packed here too, so the page does not pack them itself)
    const bytes = spec.pack ? await pack(D) : null;
    self.postMessage({ job, D, bytes }, bytes ? transferables(D).concat([bytes.buffer]) : transferables(D));
  } catch (e) {
    self.postMessage({ job, error: (e && e.message) || String(e), stack: e && e.stack });
  }
};
