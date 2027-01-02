// The Bloom's veins drawn off the page's thread (view3d/bloom.js veinLayer): the same drawing as on the page, onto an
// OffscreenCanvas, ten pictures a second while any vein grows or goes, each sent back as an ImageBitmap.
//   page -> worker  { t: 'init', w, h }, { t: 'whole' } (the next picture whole), { t: 'src', list: [[id, x, z, half size, reach]], blk: Uint8Array | null }
//   worker -> page  { bitmap } (the whole picture) | { px, x, y, w, h } (a part of it as RGBA bytes, at x, y) | { fail: reason }
import { makeVeins, PX } from './bloom_veins.js';
let V = null, canvas = null, timer = 0, last = 0;
function run() {
  const t = performance.now(), dt = Math.min(0.25, (t - last) / 1000); last = t;
  // (the first picture whole; after it only the rectangle that changed, with where it goes: a 1024-pixel picture with
  // its mipmaps took the page 7-14 ms to upload ten times a second while veins grew; one building's veins are a
  // fraction of it)
  if (V.step(dt)) {
    const r = V.rect;
    if (!r) { const bitmap = canvas.transferToImageBitmap(); postMessage({ bitmap }, [bitmap]); }
    else if (r[2] > 0 && r[3] > 0) {
      // (as bytes: an ImageBitmap's upload took the page about 10 ms however small it was, dev/hitch3d.js; bytes go up
      // as they are)
      const px = canvas.getContext('2d').getImageData(r[0], r[1], r[2], r[3]).data;
      postMessage({ px, x: r[0], y: r[1], w: r[2], h: r[3] }, [px.buffer]);
    }
  }
  if (!V.busy) { clearInterval(timer); timer = 0; }
}
onmessage = (e) => {
  const m = e.data;
  try {
    if (m.t === 'init') {
      canvas = new OffscreenCanvas(m.w * PX, m.h * PX);
      if (!canvas.getContext('2d')) throw new Error('no 2d context');
      V = makeVeins(m.w, m.h, canvas);
    } else if (m.t === 'whole' && V) {
      // (the page could not place a part: the next picture whole)
      V.whole(); if (!timer) { last = performance.now(); timer = setInterval(run, 50); run(); }
    } else if (m.t === 'src' && V) {
      V.setSources(m.list, m.blk || undefined);
      if (!timer) { last = performance.now(); timer = setInterval(run, 50); run(); }
    }
  } catch (err) { postMessage({ fail: String(err) }); }
};
