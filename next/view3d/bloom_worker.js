// The Bloom's veins drawn off the page's thread (view3d/bloom.js veinLayer): the same drawing as on the page, onto an
// OffscreenCanvas, ten pictures a second while any vein grows or goes, each sent back as an ImageBitmap.
//   page -> worker  { t: 'init', w, h }, { t: 'src', list: [[id, x, z, half size, reach]], blk: Uint8Array | null }
//   worker -> page  { bitmap } | { fail: reason }
import { makeVeins, PX } from './bloom_veins.js';
let V = null, canvas = null, timer = 0, last = 0;
function run() {
  const t = performance.now(), dt = Math.min(0.25, (t - last) / 1000); last = t;
  // (transferToImageBitmap leaves the canvas blank: each picture is drawn whole, so nothing is lost)
  if (V.step(dt)) { const bitmap = canvas.transferToImageBitmap(); postMessage({ bitmap }, [bitmap]); }
  if (!V.busy) { clearInterval(timer); timer = 0; }
}
onmessage = (e) => {
  const m = e.data;
  try {
    if (m.t === 'init') {
      canvas = new OffscreenCanvas(m.w * PX, m.h * PX);
      if (!canvas.getContext('2d')) throw new Error('no 2d context');
      V = makeVeins(m.w, m.h, canvas);
    } else if (m.t === 'src' && V) {
      V.setSources(m.list, m.blk || undefined);
      if (!timer) { last = performance.now(); timer = setInterval(run, 50); run(); }
    }
  } catch (err) { postMessage({ fail: String(err) }); }
};
