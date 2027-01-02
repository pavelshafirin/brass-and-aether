// Mip levels that keep an alpha-cut layer's coverage. The GPU's own mipmaps average alpha, so a thin blade (a primary,
// a tuft, a tail fan) that is mostly transparent fades below the cut (0.42) a few levels down and the card vanishes
// at a distance, which is exactly where LOD 2 shows it. For each detail layer marked `alpha` (kit.js K.layer), every
// level is made here from the one above (colour weighted by alpha, so no dark fringe) and its alpha scaled until the
// share of texels over the cut matches the full-size layer's (Castano's coverage-preserving mipmaps), then written
// over the GPU's level in the shared detail array. Cheap: only the alpha layers, each made once and written again
// after each update of the array (rig.js detailArrays: a new array, or new layers added to it).
// fixCutoutMips(renderer) is called by actors.update and the viewer each frame; it does nothing until rig.js's
// detail array (SHARED.uDetA) is replaced.
import { SHARED } from './rig.js';
import * as KIT from './kit.js';

const CUT = 0.42 * 255;
let done = null, doneRev = 0;
// each alpha layer's levels, made once per layer and size (an update of the array re-uploads them: the GPU's mipmap
// pass after a partial upload rewrites every layer's levels)
const levelsOf = new Map();
export const cutMipStats = { arrays: 0, layers: 0, ms: 0, names: [] };   // (what was done, for tests)
const coverage = (d, n) => { let c = 0; for (let i = 3; i < n * 4; i += 4) if (d[i] > CUT) c++; return c / n; };
function scaledCoverage(d, n, s) { let c = 0; for (let i = 3; i < n * 4; i += 4) if (Math.min(255, Math.round(d[i] * s)) > CUT) c++; return c / n; }   // (as stored: rounded)
// the next level down: colour averaged weighted by alpha, alpha averaged
function half(src, S) {
  const H = S >> 1, out = new Uint8Array(H * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < H; x++) {
    let r = 0, g = 0, b = 0, a = 0, w = 0;
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const i = ((y * 2 + dy) * S + x * 2 + dx) * 4, al = src[i + 3], ww = al + 1;
      r += src[i] * ww; g += src[i + 1] * ww; b += src[i + 2] * ww; w += ww; a += al;
    }
    const o = (y * H + x) * 4; out[o] = r / w; out[o + 1] = g / w; out[o + 2] = b / w; out[o + 3] = a / 4;
  }
  return out;
}
// the levels below the top of one S x S RGBA layer, each with alpha scaled to the top's coverage
export function coverageMips(top, S) {
  const c0 = coverage(top, S * S), levels = [];
  let cur = top, s = S;
  while (s > 1) {
    const nxt = half(cur, s); s >>= 1;
    const n = s * s;
    // (raw averaged alpha carries the next level down, so the scaling never compounds)
    let lo = 1, hi = 1; if (c0 > 0) { while (scaledCoverage(nxt, n, hi) < c0 && hi < 64) hi *= 2; for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (scaledCoverage(nxt, n, m) < c0) lo = m; else hi = m; } }
    // (alpha comes in steps, so no scale may hit the coverage exactly: the nearer of the two bounds, as stored)
    const scale = (k) => { const o = new Uint8Array(nxt); if (k > 1) for (let i = 3; i < n * 4; i += 4) o[i] = Math.min(255, Math.round(nxt[i] * k)); return o; };
    const A = scale(lo), B = scale(hi), out = Math.abs(coverage(A, n) - c0) < Math.abs(coverage(B, n) - c0) ? A : B;   // (a tie keeps it visible)
    levels.push({ size: s, data: out });
    cur = nxt;
  }
  return levels;
}
export function fixCutoutMips(renderer) {
  const tex = SHARED.uDetA.value;
  if (!tex || (tex === done && (tex.userData.rev || 0) === doneRev) || !renderer) return;
  const L = KIT.LAYERS, img = tex.image, S = img.width, N = Math.min(img.depth, tex.userData.layers ?? img.depth);   // (layers: the slices sent and filled so far, rig.js; 0 before the first)
  const alpha = []; for (let i = 0; i < Math.min(N, L.length); i++) if (L[i].alpha) alpha.push(i);
  done = tex; doneRev = tex.userData.rev || 0;
  const t0 = performance.now();
  if (!alpha.length || !tex.generateMipmaps) return;
  renderer.initTexture(tex);                     // (uploads it now, with the GPU's mipmaps, which these then replace)
  const gl = renderer.getContext(), h = renderer.properties.get(tex).__webglTexture;
  if (!h) return;
  renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, h);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  for (const li of alpha) {
    const key = L[li].name + '|' + S;
    // (the array's bytes may have been let go, rig.js releaseDetail: the levels are kept here by then)
    if (!levelsOf.has(key)) { if (!img.data) continue; levelsOf.set(key, coverageMips(img.data.subarray(li * S * S * 4, (li + 1) * S * S * 4), S)); }
    levelsOf.get(key).forEach((m, k) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, k + 1, 0, 0, li, m.size, m.size, 1, gl.RGBA, gl.UNSIGNED_BYTE, m.data));
  }
  renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  cutMipStats.arrays++; cutMipStats.layers = alpha.length; cutMipStats.names = alpha.map((i) => L[i].name); cutMipStats.ms = Math.round(performance.now() - t0);
}
