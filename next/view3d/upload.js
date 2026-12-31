// Uploads of only what changed. A buffer the page rewrites every frame (the overlay's marks, the lamps' glow sprites,
// the staked plots) mostly holds what it held the frame before: a standing building's lamps, a selection ring that
// did not move. sendChanged keeps a copy of what the GPU was last sent and marks for upload only the span between the
// first and the last value that differ, or nothing at all. (dev/hitch3d.js counted these buffers sent whole or nearly
// whole every frame: 1.3 GB of the overlay's and 2.7 GB of the plots' in a 10-minute game, most of all uploads.)
//
// Values are compared by their bits (a NaN equals itself). The ranges are left for three.js to clear when it uploads
// them (it does at the next draw of the object); clearing them here would lose a span written by an earlier update
// that was never drawn (a frame skipped, a hidden object), and the copy would then disagree with the GPU. So many
// spans are folded into one.
const mirrors = new WeakMap();

function bitsOf(A) { return A.BYTES_PER_ELEMENT === 4 ? new Uint32Array(A.buffer, A.byteOffset, A.length) : A.BYTES_PER_ELEMENT === 2 ? new Uint16Array(A.buffer, A.byteOffset, A.length) : new Uint8Array(A.buffer, A.byteOffset, A.byteLength); }

function mark(a, lo, n) {
  const R = a.updateRanges;
  if (R.length >= 8) {
    let s = lo, e = lo + n;
    for (const r of R) { if (r.start < s) s = r.start; if (r.start + r.count > e) e = r.start + r.count; }
    a.clearUpdateRanges(); a.addUpdateRange(s, e - s);
  } else a.addUpdateRange(lo, n);
  a.needsUpdate = true;
}

// a: a BufferAttribute; count: how many array elements from the start are in use (items x itemSize). Returns the
// number of elements marked for upload.
export function sendChanged(a, count) {
  const A = a.array;
  let m = mirrors.get(a);
  if (!m || m.of !== A) {
    // (new, or the array was replaced: all of the used part goes up)
    const copy = A.slice();
    m = { of: A, cur: bitsOf(A), was: bitsOf(copy) };
    mirrors.set(a, m);
    if (count > 0) mark(a, 0, count);
    return count;
  }
  const C = m.cur, W = m.was;
  let lo = 0;
  while (lo < count && C[lo] === W[lo]) lo++;
  if (lo >= count) return 0;
  let hi = count;
  while (hi > lo && C[hi - 1] === W[hi - 1]) hi--;
  W.set(C.subarray(lo, hi), lo);
  mark(a, lo, hi - lo);
  return hi - lo;
}

// Rows y0..y1 (inclusive) of a DataTexture of bytes (RG or RGBA, no mipmaps) sent in place, for a texture rewritten
// a little at a time (the fog of war as units walk, the Bloom's tiles easing): three.js sends a DataTexture whole on
// needsUpdate, and its update ranges assume four channels. Returns false when the texture is not on the GPU yet (the
// caller sets needsUpdate then, for the whole first upload).
export function sendRows(renderer, tex, y0, y1) {
  if (!renderer || y1 < y0) return y1 < y0;
  const p = renderer.properties.get(tex);
  if (!p || !p.__webglTexture || p.__version !== tex.version) return false;
  const gl = renderer.getContext(), img = tex.image, ch = tex.format === THREE_RG ? 2 : 4;
  renderer.state.bindTexture(gl.TEXTURE_2D, p.__webglTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y0, img.width, y1 - y0 + 1, ch === 2 ? gl.RG : gl.RGBA, gl.UNSIGNED_BYTE, img.data, y0 * img.width * ch);
  return true;
}
const THREE_RG = 1030;   // (THREE.RGFormat, without importing three here)

// Rectangles of such a texture sent in place: rects as [x, y, w, h, ...] in texels. Returns false as sendRows does.
export function sendRects(renderer, tex, rects) {
  if (!renderer) return false;
  if (!rects.length) return true;
  const p = renderer.properties.get(tex);
  if (!p || !p.__webglTexture || p.__version !== tex.version) return false;
  const gl = renderer.getContext(), img = tex.image, ch = tex.format === THREE_RG ? 2 : 4, fmt = ch === 2 ? gl.RG : gl.RGBA;
  renderer.state.bindTexture(gl.TEXTURE_2D, p.__webglTexture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, img.width);
  for (let k = 0; k < rects.length; k += 4) { const x = rects[k], y = rects[k + 1]; gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, rects[k + 2], rects[k + 3], fmt, gl.UNSIGNED_BYTE, img.data, (y * img.width + x) * ch); }
  // (three.js expects the row length left at 0)
  gl.pixelStorei(gl.UNPACK_ROW_LENGTH, 0);
  return true;
}
