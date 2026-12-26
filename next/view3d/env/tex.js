// The environment's painted textures, made once on canvases: bark per kind of tree (colour and bump), leaf and needle
// atlases per species (sprigs for close zoom, clumps for the game camera), palm fronds, bare twig sprays, the ground
// cover atlas (grasses, reeds, ferns, flowers) and the rock detail used by the triplanar rock shader. Cut-out textures
// get their own mip levels with the alpha rescaled so a leaf mass keeps the same coverage far away (otherwise distant
// crowns thin to nothing), and colour bled into the empty pixels so filtering shows no dark fringe.
import * as K from './kit.js';
const THREE = K.THREE, TAU = Math.PI * 2, { clamp, lerp, smooth, rng } = K;

const cache = {}, byKey = {};
// painting time per texture (ms), for the load measurements in dev/env3d.js
export const PAINT_MS = {};
// Lazy mode (the geometry workers): a texture is only named, not painted: a placeholder carrying its key, which the
// page swaps for the real one (painted in a worker, read from IndexedDB or from view3d/env/baked/).
export const PAINT = { lazy: false };
const PAIRS = /^(bark:|rock$|masonry$)/;      // painters that return { map, bump }
function keyed(key, v) { if (v.isTexture) { v.userData.key = key; byKey[key] = v; } else for (const k of Object.keys(v)) if (v[k] && v[k].isTexture) { v[k].userData.key = key + '.' + k; byKey[key + '.' + k] = v[k]; } return v; }
const once = (key, make) => {
  if (cache[key]) return cache[key];
  if (PAINT.lazy) { const ph = (k) => { const t = new THREE.Texture(); t.userData.key = k; return t; }; return (cache[key] = PAIRS.test(key) ? { map: ph(key + '.map'), bump: ph(key + '.bump') } : ph(key)); }
  const t0 = performance.now(); cache[key] = keyed(key, make()); PAINT_MS[key] = (PAINT_MS[key] || 0) + performance.now() - t0; return cache[key];
};
// a canvas on the page, or an OffscreenCanvas in a worker
function canvas(w, h) { if (typeof document === 'undefined') return new OffscreenCanvas(w, h || w); const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
function texOf(c, o = {}) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (o.color !== false) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---- textures as plain data, to move between workers, IndexedDB and files. A record: { key, w, h, data (level 0,
// rows bottom up as a DataTexture wants them), mips (custom levels, or null: the GPU makes them), color, wrap, aniso }.
export function serialTex(t) {
  const key = t.userData.key, img = t.image;
  let w, h, data, mips = null;
  if (t.isDataTexture) {
    w = img.width; h = img.height; data = img.data;
    if (t.mipmaps && t.mipmaps.length) mips = t.mipmaps.slice(1).map((m) => new Uint8Array(m.data.buffer, m.data.byteOffset, m.data.byteLength));
  } else {
    w = img.width; h = img.height;
    const src = img.getContext('2d').getImageData(0, 0, w, h).data; data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) data.set(src.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  }
  return { key, w, h, data: new Uint8Array(data.buffer, data.byteOffset, data.byteLength), mips, color: t.colorSpace === THREE.SRGBColorSpace, wrap: t.wrapS === THREE.RepeatWrapping ? 'r' : 'c', aniso: t.anisotropy };
}
export function texFromSerial(r) {
  const t = new THREE.DataTexture(r.data, r.w, r.h, THREE.RGBAFormat);
  if (r.mips) { let w = r.w, h = r.h; t.mipmaps = [{ data: r.data, width: w, height: h }]; for (const m of r.mips) { w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); t.mipmaps.push({ data: m, width: w, height: h }); } t.generateMipmaps = false; }
  else t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = r.wrap === 'r' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = r.aniso || 4;
  t.colorSpace = r.color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.userData.key = r.key; t.needsUpdate = true;
  return t;
}
// the textures painted so far (real ones), and real ones put in from records (so a worker that bakes an impostor, or
// the page, uses them instead of painting)
export function texture(key) { return byKey[key]; }
// forget the placeholders (a worker turning from naming textures to really using them)
export function dropPlaceholders() { for (const [k, v] of Object.entries(cache)) if (v.isTexture ? !v.image : !(v.map && v.map.image)) delete cache[k]; }
// a record no larger than max pixels a side (graphics memory by quality tier): a cut-out drops its top mips (made
// with coverage kept), anything else is halved by a box filter; the record given is left as it was
export function shrink(r, max) {
  if (!max || Math.max(r.w, r.h) <= max) return r;
  let { w, h, data } = r, mips = r.mips ? r.mips.slice() : null;
  while (Math.max(w, h) > max) {
    const w2 = Math.max(1, w >> 1), h2 = Math.max(1, h >> 1);
    if (mips && mips.length) data = mips.shift();
    else {
      const d = new Uint8Array(w2 * h2 * 4);
      for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) for (let c = 0; c < 4; c++) {
        const a = ((y * 2) * w + x * 2) * 4 + c, b = a + 4, e = a + w * 4, f = e + 4;
        d[(y * w2 + x) * 4 + c] = (data[a] + data[b] + data[e] + data[f] + 2) >> 2;
      }
      data = d; mips = null;
    }
    w = w2; h = h2;
  }
  return Object.assign({}, r, { w, h, data, mips });
}
export function install(records, max) {
  for (let r of records) {
    r = shrink(r, max);
    const t = byKey[r.key] = texFromSerial(r), m = /^(.*)\.(map|bump)$/.exec(r.key);
    if (m) { let o = cache[m[1]]; if (!o || !o.map || !o.map.image) o = cache[m[1]] = Object.assign({}, o && o.map && o.map.image ? o : {}); o[m[2]] = t; }
    else cache[r.key] = t;
  }
}
export function painted() { const out = []; for (const v of Object.values(cache)) { if (v.isTexture) out.push(v); else for (const t of Object.values(v)) if (t && t.isTexture) out.push(t); } return out.filter((t) => t.image); }
// a texture from view3d/env/baked/ (see dev/env3d.js prebake): its colour as an opaque PNG and, where it has one, its
// alpha as a grey PNG (opaque images decode as they were; an image with alpha would come back premultiplied, losing
// the colour bled into the clear pixels). Colour is JPEG for painted textures, PNG for impostors. Rows are stored
// bottom up, as the record keeps them.
export async function decodeBaked(it, base) {
  const px = async (file) => {
    const b = await (await fetch(base + file)).blob(), bm = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const c = new OffscreenCanvas(bm.width, bm.height), x = c.getContext('2d'); x.drawImage(bm, 0, 0); return x.getImageData(0, 0, bm.width, bm.height).data;
  };
  const [rgb, al] = await Promise.all([px(it.file), it.alpha ? px(it.alpha) : null]);
  const data = new Uint8Array(rgb.buffer);
  if (al) for (let i = 3; i < data.length; i += 4) data[i] = al[i - 3];
  const mips = it.cutout ? cutoutMips(data, it.w, it.h).slice(1).map((m) => m.data) : null;
  return { key: it.key, w: it.w, h: it.h, data, mips: mips && mips.map((m) => new Uint8Array(m.buffer)), color: it.color, wrap: it.wrap, aniso: it.aniso };
}
// paint one texture by its key (the worker's paint jobs): the painters below, by name
export function paintKey(key) {
  const base = key.replace(/\.(map|bump)$/, ''), [n, arg] = base.split(':');
  const fn = { bark, leaf: leafAtlas, frond: frondAtlas, twig: twigAtlas, ground: groundAtlas, rock: rockTex, mottle, endgrain: endGrain, masonry: masonryTex, drift: driftTex }[n];
  if (!fn) throw new Error('no painter for ' + key);
  const v = fn(arg);
  return v.isTexture ? [v] : Object.values(v);
}

// fill a canvas per pixel: fn(u, v) -> grey or [r, g, b] (0..1)
function pix(c, fn) {
  const x = c.getContext('2d'), W = c.width, H = c.height, im = x.createImageData(W, H), d = im.data;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const v = fn(i / W, j / H), q = (j * W + i) * 4;
    if (typeof v === 'number') d[q] = d[q + 1] = d[q + 2] = clamp(v) * 255; else { d[q] = clamp(v[0]) * 255; d[q + 1] = clamp(v[1]) * 255; d[q + 2] = clamp(v[2]) * 255; }
    d[q + 3] = 255;
  }
  x.putImageData(im, 0, 0);
}
const fbm = K.fbm, noise2 = K.noise2;
const hexRGB = (h) => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const css = (c, k = 1, a = 1) => `rgba(${clamp(c[0] * k) * 255 | 0},${clamp(c[1] * k) * 255 | 0},${clamp(c[2] * k) * 255 | 0},${a})`;

// A cut-out texture from a painted canvas: bleed colour into empty pixels, then build mip levels by halving with the
// alpha scaled so the share of pixels over the cut (0.5) stays what it is at full size.
function cutout(c) {
  const W0 = c.width, H0 = c.height, src = c.getContext('2d').getImageData(0, 0, W0, H0).data;
  // rows flipped so v runs up as in UVs (a DataTexture is not flipped on upload)
  let d = new Uint8ClampedArray(W0 * H0 * 4);
  for (let y = 0; y < H0; y++) d.set(src.subarray((H0 - 1 - y) * W0 * 4, (H0 - y) * W0 * 4), y * W0 * 4);
  bleed(d, W0, H0);
  return cutoutTex(d, W0, H0);
}
// the mip levels of a cut-out (level 0 already bled), the alpha of each scaled so its coverage stays that of level 0
export function cutoutMips(d, W0, H0) {
  const cover = (dd) => { let n = 0; for (let i = 3; i < dd.length; i += 4) if (dd[i] >= 128) n++; return n / (dd.length / 4); };
  const c0 = cover(d), mips = [{ data: d, width: W0, height: H0 }];
  let w = W0, h = H0, prev = d, a0 = null;
  while (w > 1 || h > 1) {
    const pw = w, ph = h; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1);
    // halve: colour weighted by alpha (no dark fringe), alpha averaged
    const m = new Uint8ClampedArray(w * h * 4), al = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, aa = 0, cr = 0, cg = 0, cb = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const X = Math.min(pw - 1, x * 2 + dx), Y = Math.min(ph - 1, y * 2 + dy), i = (Y * pw + X) * 4, a = prev[i + 3] / 255 + 0.004;
        r += prev[i] * a; g += prev[i + 1] * a; b += prev[i + 2] * a; aa += a; cr += prev[i]; cg += prev[i + 1]; cb += prev[i + 2];
      }
      const o = (y * w + x) * 4; m[o] = r / aa; m[o + 1] = g / aa; m[o + 2] = b / aa;
      al[y * w + x] = a0 ? 0 : 0;
      let as = 0; for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) { const X = Math.min(pw - 1, x * 2 + dx), Y = Math.min(ph - 1, y * 2 + dy); as += prev[(Y * pw + X) * 4 + 3]; }
      al[y * w + x] = as / 4;
    }
    // the alpha scale that keeps the coverage (capped, so the smallest levels do not turn solid)
    let lo = 0.5, hi = w >= 128 ? 2 : w >= 32 ? 1.4 : 1.05;
    for (let it = 0; it < 12; it++) { const k = (lo + hi) / 2; let n = 0; for (let i = 0; i < al.length; i++) if (al[i] * k >= 128) n++; if (n / al.length < c0) lo = k; else hi = k; }
    const k = (lo + hi) / 2;
    for (let i = 0; i < al.length; i++) m[i * 4 + 3] = Math.min(255, al[i] * k);
    mips.push({ data: m, width: w, height: h }); prev = m;
  }
  return mips;
}
function cutoutTex(d, W0, H0) {
  const mips = cutoutMips(d, W0, H0);
  const t = new THREE.DataTexture(d, W0, H0, THREE.RGBAFormat);
  t.mipmaps = mips; t.generateMipmaps = false;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}
// colour of the nearest painted pixels into the see-through ones (alpha kept), a few passes
function bleed(d, W, H) {
  const has = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) has[i] = d[i * 4 + 3] > 8 ? 1 : 0;
  for (let it = 0; it < 6; it++) {
    const nh = has.slice();
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; if (has[i]) continue;
      let n = 0, r = 0, g = 0, b = 0, j;
      // the four neighbours, unrolled (this runs for a million pixels a pass: no arrays made per pixel)
      if (x + 1 < W && has[j = i + 1]) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; n++; }
      if (x > 0 && has[j = i - 1]) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; n++; }
      if (y + 1 < H && has[j = i + W]) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; n++; }
      if (y > 0 && has[j = i - W]) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; n++; }
      if (n) { d[i * 4] = r / n; d[i * 4 + 1] = g / n; d[i * 4 + 2] = b / n; nh[i] = 1; }
    }
    has.set(nh);
  }
  // anything still empty takes the average leaf colour
  let n = 0, r = 0, g = 0, b = 0;
  for (let i = 0; i < W * H; i++) if (has[i]) { r += d[i * 4]; g += d[i * 4 + 1]; b += d[i * 4 + 2]; n++; }
  if (n) for (let i = 0; i < W * H; i++) if (!has[i]) { d[i * 4] = r / n; d[i * 4 + 1] = g / n; d[i * 4 + 2] = b / n; }
}

// ---------------------------------------------------------------- bark
// u runs round the trunk, v up it; both repeat. Each kind: a height field (ridges, plates, rings) and a colour ramp.
const BARK = {
  // oak, broadleaf: deep vertical fissures between corky ridges that split and rejoin, grey-brown with lichen
  oak: { c: [[0.20, 0.16, 0.12], [0.42, 0.36, 0.29], [0.56, 0.52, 0.45]], h: (n, m, u, v) => { const w = fbm(m, u * 4, v * 2, 3); const r = Math.abs(Math.sin((u * 7 + w * 1.6) * Math.PI)); return smooth(r * 1.25 - 0.1) * 0.75 + fbm(n, u * 16, v * 32, 3) * 0.25 - smooth((fbm(m, u * 16, v * 4, 2) - 0.62) * 6) * 0.3; }, lichen: 0.35 },
  // birch: chalk white with dark horizontal lenticels and black diamond scars, peeling grey patches
  birch: { c: [[0.10, 0.09, 0.08], [0.62, 0.60, 0.56], [0.90, 0.89, 0.85]], h: (n, m, u, v) => { const len = fbm(n, u * 4, v * 32, 2), streak = smooth((len - 0.6) * 8) * smooth((fbm(m, u * 8, v * 4, 2) - 0.45) * 5); const scar = smooth((fbm(m, u * 4 + 3, v * 8, 3) - 0.7) * 7); return clamp(0.85 - streak * 0.75 - scar * 0.85 + (fbm(n, u * 16, v * 16, 2) - 0.5) * 0.12); } },
  // Scots pine: thin flaking plates, warm orange-brown, darker in the cracks between them
  pine: { c: [[0.18, 0.10, 0.07], [0.50, 0.30, 0.18], [0.70, 0.46, 0.30]], h: (n, m, u, v) => { const cx = u * 6 + fbm(m, u * 4, v * 4, 2) * 0.8, cy = v * 10 + fbm(n, u * 4, v * 4, 2) * 0.8 + Math.floor(cx) * 0.37; const fx = cx - Math.floor(cx), fy = cy - Math.floor(cy); const e = Math.min(fx, 1 - fx, (fy) * 1.6, (1 - fy) * 1.6); return smooth(e * 5) * (0.65 + fbm(n, u * 16, v * 16, 2) * 0.35); } },
  // spruce: fine grey-brown scales
  spruce: { c: [[0.14, 0.11, 0.09], [0.34, 0.28, 0.24], [0.50, 0.44, 0.38]], h: (n, m, u, v) => { const cx = u * 12 + fbm(m, u * 4, v * 4, 2) * 0.6, cy = v * 24 + Math.floor(cx) * 0.5; const fx = cx - Math.floor(cx), fy = cy - Math.floor(cy); return smooth(Math.min(fx, 1 - fx, fy * 1.3, (1 - fy) * 2) * 5) * 0.7 + fbm(n, u * 16, v * 32, 2) * 0.3; } },
  // cherry and blossom: smooth glossy grey-brown with long horizontal lenticels
  smooth: { c: [[0.16, 0.11, 0.10], [0.34, 0.25, 0.22], [0.48, 0.38, 0.33]], h: (n, m, u, v) => { const l = smooth((fbm(n, u * 4, v * 48, 2) - 0.62) * 9) * smooth((fbm(m, u * 16, v * 4, 2) - 0.4) * 6); return clamp(0.6 + (fbm(m, u * 4, v * 4, 3) - 0.5) * 0.3 - l * 0.5); } },
  // willow and ash: coarse interlacing ridges, grey
  willow: { c: [[0.17, 0.15, 0.13], [0.38, 0.35, 0.31], [0.55, 0.53, 0.48]], h: (n, m, u, v) => { const w = fbm(m, u * 4, v * 4, 3); const a = Math.abs(Math.sin((u * 9 + w * 2.5 + v * 0.8) * Math.PI)), b = Math.abs(Math.sin((u * 9 + w * 2.5 - v * 0.8) * Math.PI)); return smooth(Math.max(a, b) * 1.3 - 0.3) * 0.8 + fbm(n, u * 16, v * 16, 2) * 0.2; } },
  // pale ashwood (the volcanic crimson trees): silver-grey ridges, smoke-stained in the cracks
  ash: { c: [[0.12, 0.10, 0.10], [0.46, 0.42, 0.40], [0.70, 0.67, 0.63]], h: (n, m, u, v) => { const w = fbm(m, u * 4, v * 2, 3); return smooth(Math.abs(Math.sin((u * 8 + w * 1.4) * Math.PI)) * 1.2 - 0.15) * 0.75 + fbm(n, u * 16, v * 32, 2) * 0.25; } },
  // bone: dead wood long stripped of bark and bleached, long twisting splits and grey weathering in the grooves
  bone: { c: [[0.36, 0.34, 0.31], [0.70, 0.68, 0.64], [0.86, 0.85, 0.81]], h: (n, m, u, v) => { const w = fbm(m, u * 3, v * 1.5, 3), g = Math.abs(Math.sin((u * 6 + v * 0.6 + w * 1.4) * Math.PI)); return clamp(0.68 + (fbm(n, u * 8, v * 24, 3) - 0.5) * 0.4 - smooth((0.16 - g) * 10) * 0.55); } },
  // date palm: rings of old leaf bases, fibrous between
  palm: { c: [[0.34, 0.28, 0.2], [0.48, 0.40, 0.29], [0.6, 0.52, 0.4]], h: (n, m, u, v) => { const yy = v * 4 + Math.sin(u * TAU * 2) * 0.12 + fbm(m, u * 4, v * 4, 2) * 0.3; const f = yy - Math.floor(yy); return smooth(f * 3) * smooth((1 - f) * 8) * 0.8 + fbm(n, u * 32, v * 8, 2) * 0.25; } },
  // charred: black, crazed into blocks like burnt timber, a little ash grey on the edges
  char: { c: [[0.03, 0.025, 0.025], [0.08, 0.07, 0.065], [0.26, 0.24, 0.22]], h: (n, m, u, v) => { const cx = u * 8 + fbm(m, u * 4, v * 4, 2) * 0.5, cy = v * 12 + Math.floor(cx) * 0.43; const fx = cx - Math.floor(cx), fy = cy - Math.floor(cy); return smooth(Math.min(fx, 1 - fx, fy, 1 - fy) * 7) * (0.6 + fbm(n, u * 16, v * 16, 2) * 0.4); } },
  // thorn scrub: grey, rough, fissured in a net
  // sawn, weathered timber (pit props, sleepers, bridge decks, fences): long grain along v, a few knots, grey with age
  timber: { c: [[0.16, 0.13, 0.10], [0.40, 0.33, 0.25], [0.58, 0.50, 0.40]], h: (n, m, u, v) => { const w = fbm(m, u * 3, v * 1, 3); const g = Math.abs(Math.sin((u * 14 + w * 2.2) * Math.PI)); const k = smooth((fbm(n, u * 3 + 7, v * 6, 2) - 0.72) * 10); return clamp(0.62 + (g - 0.5) * 0.22 + (fbm(n, u * 32, v * 4, 2) - 0.5) * 0.2 - k * 0.4); } },
  thorn: { c: [[0.16, 0.14, 0.12], [0.40, 0.36, 0.31], [0.58, 0.54, 0.47]], h: (n, m, u, v) => { const w = fbm(m, u * 8, v * 4, 3); return smooth(Math.abs(Math.sin((u * 10 + w * 3) * Math.PI)) * 1.3 - 0.2) * 0.7 + fbm(n, u * 16, v * 16, 2) * 0.3; } },
};
export function bark(kind) {
  return once('bark:' + kind, () => {
    const B = BARK[kind] || BARK.oak, n = noise2(311 + kind.length * 7, 32), m = noise2(377 + kind.length * 3, 16), ln = noise2(399, 16);
    const W = 256, H = 512, hc = canvas(W, H), cc = canvas(W, H);
    const hv = new Float32Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) hv[j * W + i] = clamp(B.h(n, m, i / W, j / H));
    pix(hc, (u, v) => hv[Math.floor(v * H) * W + Math.floor(u * W)]);
    pix(cc, (u, v) => {
      const h = hv[Math.floor(v * H) * W + Math.floor(u * W)], c = h < 0.5 ? B.c.slice(0, 2) : B.c.slice(1, 3), k = h < 0.5 ? h * 2 : (h - 0.5) * 2;
      let r = lerp(c[0][0], c[1][0], k), g = lerp(c[0][1], c[1][1], k), b = lerp(c[0][2], c[1][2], k);
      const tone = 0.85 + fbm(ln, u * 4, v * 8, 3) * 0.3; r *= tone; g *= tone; b *= tone;
      if (B.lichen) { const l = smooth((fbm(ln, u * 8 + 5, v * 16, 3) - 0.66) * 8) * B.lichen * h; r = lerp(r, 0.58, l); g = lerp(g, 0.62, l); b = lerp(b, 0.46, l); }
      return [r, g, b];
    });
    return { map: texOf(cc), bump: texOf(hc, { color: false }) };
  });
}

// ---------------------------------------------------------------- leaves
// One leaf at (x, y), pointing along ang, length L, width w. shape: ovate | lobed | lance | serrate | heart | needle.
function leafPath(c, shape, L, w, R) {
  c.beginPath();
  if (shape === 'lobed') {           // an oak leaf: four or five rounded lobes a side, narrowing to the stalk
    const n = 4 + (R() < 0.5 ? 1 : 0), pts = [];
    for (let s of [1, -1]) {
      const side = [];
      for (let i = 0; i <= 40; i++) { const t = i / 40, env = Math.sin(Math.pow(t, 0.8) * Math.PI) * (0.6 + 0.4 * t), lobe = 0.62 + 0.38 * Math.abs(Math.sin(t * Math.PI * n + 0.4)); side.push([t * L, s * w * env * lobe]); }
      pts.push(s > 0 ? side : side.reverse());
    }
    c.moveTo(0, 0); for (const p of pts[0]) c.lineTo(p[0], p[1]); for (const p of pts[1]) c.lineTo(p[0], p[1]); c.closePath();
    return;
  }
  if (shape === 'serrate' || shape === 'heart') {     // birch: a little triangle-ovate leaf with a toothed edge
    const pts = [];
    for (const s of [1, -1]) {
      const side = [];
      for (let i = 0; i <= 24; i++) { const t = i / 24, env = shape === 'heart' ? Math.sin(Math.pow(t, 0.6) * Math.PI) : Math.sin(Math.pow(t, 0.55) * Math.PI) * (1 - t * 0.25), tooth = i % 2 ? 1 : 0.9; side.push([t * L, s * w * env * tooth]); }
      pts.push(s > 0 ? side : side.reverse());
    }
    c.moveTo(0, 0); for (const p of pts[0]) c.lineTo(p[0], p[1]); for (const p of pts[1]) c.lineTo(p[0], p[1]); c.closePath();
    return;
  }
  if (shape === 'needle') { c.moveTo(0, -w * 0.5); c.lineTo(L, 0); c.lineTo(0, w * 0.5); c.closePath(); return; }
  const k = shape === 'lance' ? 0.9 : 1;              // ovate and lance: two curves meeting at a point
  c.moveTo(0, 0); c.bezierCurveTo(L * 0.25, -w * 1.15 * k, L * 0.7, -w * 0.9 * k, L, 0); c.bezierCurveTo(L * 0.7, w * 0.9 * k, L * 0.25, w * 1.15 * k, 0, 0); c.closePath();
}
// a leaf painted: a fold down the midrib (one half lit, one shaded), veins, an edge a shade darker
function leaf(c, x, y, ang, L, w, shape, col, R, o = {}) {
  c.save(); c.translate(x, y); c.rotate(ang);
  const tone = 0.82 + R() * 0.32, a = css(col, tone * 1.08), b = css(col, tone * 0.8), e = css(col, tone * 0.62);
  if (L > 4) { c.strokeStyle = o.stalk || css(col, 0.6); c.lineWidth = Math.max(1, w * 0.12); c.beginPath(); c.moveTo(-L * 0.12, 0); c.lineTo(L * 0.05, 0); c.stroke(); }
  leafPath(c, shape, L, w, R);
  const g = c.createLinearGradient(0, -w, 0, w); g.addColorStop(0, a); g.addColorStop(0.48, css(col, tone)); g.addColorStop(0.52, b); g.addColorStop(1, css(col, tone * 0.88));
  c.fillStyle = g; c.fill();
  if (w > 3) {
    c.strokeStyle = e; c.lineWidth = Math.max(0.6, w * 0.05); c.stroke();
    c.strokeStyle = css(col, tone * 1.25, 0.7); c.lineWidth = Math.max(0.7, w * 0.07); c.beginPath(); c.moveTo(1, 0); c.lineTo(L * 0.92, 0); c.stroke();
    if (w > 7) { c.lineWidth = Math.max(0.5, w * 0.035); c.strokeStyle = css(col, tone * 1.15, 0.45); for (let i = 1; i < 6; i++) for (const s of [-1, 1]) { const t = i / 6.5; c.beginPath(); c.moveTo(L * t, 0); c.lineTo(L * (t + 0.13), s * w * 0.6 * Math.sin(t * Math.PI)); c.stroke(); } }
  }
  c.restore();
}
// a twig drawn as a tapering curve; returns points along it for leaves
function twig(c, x0, y0, x1, y1, w0, w1, col, R, bow = 0.2) {
  const mx = (x0 + x1) / 2 + (R() - 0.5) * Math.hypot(x1 - x0, y1 - y0) * bow, my = (y0 + y1) / 2 + (R() - 0.5) * Math.hypot(x1 - x0, y1 - y0) * bow * 0.5;
  const pts = [], n = 12;
  for (let i = 0; i <= n; i++) { const t = i / n, a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, d = t * t; pts.push([a * x0 + b * mx + d * x1, a * y0 + b * my + d * y1]); }
  c.strokeStyle = col; c.lineCap = 'round';
  for (let i = 0; i < n; i++) { c.lineWidth = lerp(w0, w1, i / n); c.beginPath(); c.moveTo(pts[i][0], pts[i][1]); c.lineTo(pts[i + 1][0], pts[i + 1][1]); c.stroke(); }
  return pts;
}
// Species leaf dress: shape, leaf size (px in a 512 cell), colours (a few, picked per leaf), twig colour, layout.
const LEAF = {
  broadleaf: { shape: 'ovate', L: [52, 82], w: 0.36, cols: [0x4f8a34, 0x5e9a3c, 0x3f7a30, 0x6ea648], twig: '#5a4630' },
  oak: { shape: 'lobed', L: [60, 92], w: 0.34, cols: [0x4c6e28, 0x5a7c2e, 0x40642a, 0x687e34], twig: '#5a4630' },
  autumn: { shape: 'lobed', L: [60, 92], w: 0.34, cols: [0xd09a2c, 0xc8702a, 0xb8532a, 0xd8b440, 0x9a6a2a], twig: '#4e3a26' },
  birch: { shape: 'serrate', L: [34, 50], w: 0.42, cols: [0x7aa63e, 0x8cb446, 0x6a9838, 0x9cbc52], twig: '#3e3028', droop: true },
  birch_autumn: { shape: 'serrate', L: [34, 50], w: 0.42, cols: [0xe0c040, 0xd8b030, 0xeacc5a, 0xc89a2a], twig: '#3e3028', droop: true },
  willow: { shape: 'lance', L: [56, 80], w: 0.13, cols: [0x7aa04a, 0x8eb05a, 0x6a9044, 0x9cbc6c], twig: '#7a6a3a', hang: true },
  crimson: { shape: 'lance', L: [40, 56], w: 0.26, cols: [0x8e2a24, 0x6c2230, 0xac4428, 0x561c20, 0xbc5a2e, 0x3c2624], twig: '#3a2a26', compound: true },   // (deep reds, some leaves ember-bright, some scorched near black: a lighter, even red read from above as one flat red mass)
  blossom: { shape: 'ovate', L: [36, 50], w: 0.36, cols: [0x6a8a3a, 0x7a9a44], twig: '#3a2a26', flowers: [0xf6dce6, 0xf0c4d4, 0xffeef4, 0xe8aec4] },
  thorn: { shape: 'ovate', L: [12, 18], w: 0.4, cols: [0x7c8a44, 0x6e7a3c, 0x8a9450, 0x9a9a58], twig: '#4a4036', compound: true, thorns: true },
  scrub_dry: { shape: 'ovate', L: [12, 18], w: 0.4, cols: [0x8a8450, 0x9a8a56, 0x7a7444], twig: '#4a4036', compound: true, thorns: true },
};
// a sprig: a forked twig with leaves along its ends. clump: several sprigs crowded into the cell.
function sprig(c, cx, cy, size, sp, R, dir = -Math.PI / 2) {
  const D = LEAF[sp], cols = D.cols.map(hexRGB), sc = size / 512;
  const pick = () => cols[(R() * cols.length) | 0];
  const L0 = D.L[0] * sc, L1 = D.L[1] * sc;
  const branchesN = D.hang ? 1 : 3 + (R() * 3 | 0);
  const tipX = cx + Math.cos(dir) * size * 0.88, tipY = cy + Math.sin(dir) * size * 0.88;
  if (D.hang) {                                           // willow: a long hanging strand with narrow leaves along it
    const pts = twig(c, cx, cy, tipX, tipY, 3 * sc, 1 * sc, D.twig, R, 0.1);
    for (let i = 1; i < pts.length; i++) for (let k = 0; k < 3; k++) { const [x, y] = pts[i], a = dir + (k - 1) * 0.5 + (R() - 0.5) * 0.4; leaf(c, x + (R() - 0.5) * 6 * sc, y, a, lerp(L0, L1, R()), lerp(L0, L1, 0.5) * D.w, D.shape, pick(), R); }
    return;
  }
  const main = twig(c, cx, cy, tipX, tipY, 7 * sc, 2 * sc, D.twig, R, 0.25), leaves = [];
  for (let b = 0; b < branchesN; b++) {
    const t = 0.25 + b / branchesN * 0.6, [x, y] = main[Math.round(t * 12)], side = b % 2 ? 1 : -1;
    const a = dir + side * (0.55 + R() * 0.4), l = size * (0.35 + R() * 0.25) * (D.droop ? 1.1 : 1), ex = x + Math.cos(a) * l, ey = y + Math.sin(a) * l + (D.droop ? l * 0.25 : 0);
    const p = twig(c, x, y, ex, ey, 4 * sc, 1.2 * sc, D.twig, R, 0.3);
    for (let i = 3; i < p.length; i += 2) leaves.push([p[i][0], p[i][1], a, i === p.length - 1]);
  }
  for (let i = 4; i < main.length; i += 2) leaves.push([main[i][0], main[i][1], dir, i === main.length - 1]);
  leaves.sort(() => R() - 0.5);
  for (const [x, y, a, tip] of leaves) {
    const n = tip ? 3 : 2;
    for (let k = 0; k < n; k++) {
      const s = k % 2 ? 1 : -1, la = a + (tip && k === 2 ? 0 : s * (0.7 + R() * 0.5)) + (D.droop ? 0.3 : 0), L = lerp(L0, L1, R());
      if (D.compound) {                                   // a stalk with leaflets in pairs (ash, acacia)
        const ex = x + Math.cos(la) * L * 2.2, ey = y + Math.sin(la) * L * 2.2;
        const p = twig(c, x, y, ex, ey, 1.6 * sc, 0.8 * sc, D.twig, R, 0.1);
        for (let j = 2; j < p.length; j += 2) for (const ss of [-1, 1]) leaf(c, p[j][0], p[j][1], la + ss * 1.0, L * 0.7, L * 0.7 * D.w, D.shape, pick(), R);
        if (D.thorns) { c.strokeStyle = '#d8ccb0'; c.lineWidth = 1.2 * sc; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(la + 1.6) * L * 0.6, y + Math.sin(la + 1.6) * L * 0.6); c.stroke(); }
      } else leaf(c, x, y, la, L, L * D.w, D.shape, pick(), R);
    }
  }
  if (D.flowers) {                                        // blossom: five-petalled flowers crowding the twigs
    const fc = D.flowers.map(hexRGB);
    for (const [x, y] of leaves) for (let k = 0; k < 3; k++) {
      const fx = x + (R() - 0.5) * 50 * sc, fy = y + (R() - 0.5) * 50 * sc, r = (14 + R() * 8) * sc, col = fc[(R() * fc.length) | 0], a0 = R() * TAU;
      for (let p = 0; p < 5; p++) { const a = a0 + p / 5 * TAU; c.fillStyle = css(col, 0.9 + R() * 0.15); c.beginPath(); c.ellipse(fx + Math.cos(a) * r * 0.55, fy + Math.sin(a) * r * 0.55, r * 0.5, r * 0.38, a, 0, TAU); c.fill(); }
      c.fillStyle = '#e8c860'; c.beginPath(); c.arc(fx, fy, r * 0.2, 0, TAU); c.fill();
    }
  }
}
// spruce: a flat bough seen from above, a midrib with side shoots, every shoot dense with short needles
function bough(c, cx, cy, size, R, cols, o = {}) {
  const sc = size / 512, dir = -Math.PI / 2, tipX = cx, tipY = cy - size * 0.92;
  const main = twig(c, cx, cy, tipX, tipY, 6 * sc, 2 * sc, '#4a3a2a', R, 0.08);
  const shoots = [];
  for (let i = 2; i < main.length; i++) for (const s of [-1, 1]) {
    const t = i / main.length, l = size * (0.42 * Math.sin(Math.PI * Math.min(1, t * 1.25)) + 0.05) * (0.8 + R() * 0.3), a = dir + s * (0.75 + R() * 0.25);
    shoots.push(twig(c, main[i][0], main[i][1], main[i][0] + Math.cos(a) * l, main[i][1] + Math.sin(a) * l, 2.6 * sc, 1 * sc, '#4a3a2a', R, 0.15));
  }
  shoots.push(main);
  c.lineCap = 'round';
  for (const p of shoots) for (let i = 0; i < p.length * 2 - 1; i++) {
    const A = p[i >> 1], B = p[Math.min(p.length - 1, (i + 1) >> 1)], x = (A[0] + B[0]) / 2, y = (A[1] + B[1]) / 2, n = o.dense || 22;
    for (let k = 0; k < n; k++) {
      const a = R() * TAU, L = (o.len || 17) * sc * (0.6 + R() * 0.6), col = cols[(R() * cols.length) | 0], tone = 0.75 + R() * 0.5;
      c.strokeStyle = css(col, tone); c.lineWidth = (o.w || 2.6) * sc;
      c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L * 0.8); c.stroke();
    }
  }
}
// Scots pine: tufts of long paired needles standing round the shoot tips
function tuft(c, cx, cy, size, R, cols) {
  const sc = size / 512;
  for (let t = 0; t < 7; t++) {
    const a0 = -Math.PI / 2 + (R() - 0.5) * 1.6, l = size * (0.25 + R() * 0.2), x = cx + Math.cos(a0) * l * 0.6 + (R() - 0.5) * size * 0.3, y = cy + Math.sin(a0) * l * 0.6;
    twig(c, cx + (R() - 0.5) * 30 * sc, cy, x, y, 5 * sc, 2 * sc, '#6a4a30', R, 0.2);
    for (let k = 0; k < 70; k++) {
      const a = a0 + (R() - 0.5) * 2.6, L = size * (0.12 + R() * 0.1), col = cols[(R() * cols.length) | 0];
      c.strokeStyle = css(col, 0.75 + R() * 0.45); c.lineWidth = 2.4 * sc; c.lineCap = 'round';
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a) * L * 0.5, y + Math.sin(a) * L * 0.5 - 4 * sc, x + Math.cos(a) * L, y + Math.sin(a) * L); c.stroke();
    }
  }
}
// A species atlas, 2 x 2 cells of 512: [sprig, sprig, clump, clump] (cells by u0 v0 u1 v1, v up as in UVs).
export const CELLS = [[0, 0.5, 0.5, 1], [0.5, 0.5, 1, 1], [0, 0, 0.5, 0.5], [0.5, 0, 1, 0.5]];
export function leafAtlas(sp) {
  return once('leaf:' + sp, () => {
    const S = 512, c = canvas(S * 2), x = c.getContext('2d'), R = rng(500 + sp.length * 31 + sp.charCodeAt(0));
    for (let k = 0; k < 4; k++) {
      const ox = (k % 2) * S, oy = (k >> 1) * S;
      x.save(); x.beginPath(); x.rect(ox, oy, S, S); x.clip();
      if (sp === 'spruce' || sp === 'fir') {
        const cols = (sp === 'fir' ? [0x2c4a36, 0x34543c, 0x26402e, 0x3e6044] : [0x34583e, 0x3e6446, 0x2c4c36, 0x4c7650, 0x5a8058]).map(hexRGB);
        if (k < 2) bough(x, ox + S / 2, oy + S - 6, S, R, cols);
        else for (let j = 0; j < 3; j++) bough(x, ox + S * (0.3 + j * 0.2), oy + S - 6 - j * 30, S * (0.92 - j * 0.1), R, cols, { dense: 24 });
      } else if (sp === 'pine') {
        const cols = [0x48683e, 0x557446, 0x3e5c38, 0x62804e].map(hexRGB);
        if (k < 2) tuft(x, ox + S / 2, oy + S * 0.75, S, R, cols);
        else for (let j = 0; j < 4; j++) tuft(x, ox + S * (0.25 + (j % 2) * 0.5), oy + S * (0.55 + (j >> 1) * 0.3), S * 0.8, R, cols);
      } else if (k < 2) sprig(x, ox + S / 2 + (R() - 0.5) * 40, oy + S - 4, S * (LEAF[sp].hang ? 1.05 : 0.95), sp, R);
      else {
        const n = LEAF[sp].hang ? 4 : 5;
        for (let j = 0; j < n; j++) { const a = -Math.PI / 2 + (j - (n - 1) / 2) * (LEAF[sp].hang ? 0.12 : 0.3); sprig(x, ox + S / 2 + (j - (n - 1) / 2) * (LEAF[sp].hang ? 90 : 26), oy + S - 4, S * (LEAF[sp].hang ? 1.0 : 0.7), sp, R, a); }
      }
      x.restore();
    }
    return cutout(c);
  });
}
// palm fronds: a long rachis with narrow leaflets either side; cell 0..1 green, 2 dry (hanging dead fronds), 3 young
export function frondAtlas() {
  return once('frond', () => {
    const S = 512, c = canvas(S * 2), x = c.getContext('2d'), R = rng(733);
    const draw = (ox, oy, cols, dry) => {
      x.save(); x.beginPath(); x.rect(ox, oy, S, S); x.clip();
      const cx = ox + S / 2, pts = twig(x, cx, oy + S - 2, cx, oy + 6, 9, 2, dry ? '#8a6a40' : '#7a8a40', R, 0.02);
      for (let i = 1; i < pts.length; i++) for (let j = 0; j < 6; j++) for (const s of [-1, 1]) {
        const t = (i + j / 6) / pts.length, y = lerp(oy + S - 2, oy + 6, t), L = S * 0.46 * Math.sin(Math.PI * Math.min(1, 0.15 + t * 0.95)) * (0.85 + R() * 0.2), a = -Math.PI / 2 + s * (1.15 - t * 0.5) + (R() - 0.5) * 0.15;
        const col = cols[(R() * cols.length) | 0];
        x.save(); x.translate(cx, y); x.rotate(a);
        x.fillStyle = css(col, 0.8 + R() * 0.35); x.beginPath(); x.moveTo(0, -4); x.quadraticCurveTo(L * 0.5, -9, L, (dry ? 8 : 3)); x.quadraticCurveTo(L * 0.5, 5, 0, 4); x.fill();
        x.strokeStyle = css(col, 1.25, 0.5); x.lineWidth = 0.8; x.beginPath(); x.moveTo(0, 0); x.lineTo(L * 0.9, 1); x.stroke();
        x.restore();
      }
      x.restore();
    };
    draw(0, 0, [0x5e8a36, 0x6a9440, 0x4e7a30, 0x7aa04a].map(hexRGB));
    draw(S, 0, [0x5a8434, 0x6a9244, 0x547c30, 0x80a450].map(hexRGB));
    draw(0, S, [0x9a7a44, 0x8a6a3a, 0xa88a52, 0x7a6034].map(hexRGB), true);
    draw(S, S, [0x7aa448, 0x8ab454, 0x6a9440].map(hexRGB));
    return cutout(c);
  });
}
// bare twigs: a fan of fine forking twigs (the bare winter tree and the snag's last twigs). 2 x 2 variants.
export function twigAtlas(kind = 'bare') {
  return once('twig:' + kind, () => {
    const S = 512, c = canvas(S * 2), x = c.getContext('2d'), R = rng(811 + kind.length);
    const col = kind === 'char' ? '#1a1412' : '#4a3e36';
    for (let k = 0; k < 4; k++) {
      const ox = (k % 2) * S, oy = (k >> 1) * S;
      x.save(); x.beginPath(); x.rect(ox, oy, S, S); x.clip();
      const grow = (x0, y0, a, l, w, d) => {
        const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l;
        twig(x, x0, y0, x1, y1, w, w * 0.65, col, R, 0.3);
        if (kind === 'bare' && d <= 1 && R() < 0.5) { x.fillStyle = '#6a5040'; x.beginPath(); x.arc(x1, y1, w * 0.9, 0, TAU); x.fill(); }   // buds
        if (d > 0) { const n = 2 + (R() < 0.3 ? 1 : 0); for (let i = 0; i < n; i++) grow(x1, y1, a + (i - (n - 1) / 2) * (0.5 + R() * 0.3), l * (0.62 + R() * 0.12), w * 0.66, d - 1); }
      };
      grow(ox + S / 2, oy + S - 2, -Math.PI / 2 + (R() - 0.5) * 0.3, S * 0.3, k >= 2 ? 9 : 7, k >= 2 ? 5 : 4);
      x.restore();
    }
    return cutout(c);
  });
}
// ground cover, 4 x 2 cells of 256 (u0 v0 u1 v1 by name): grass blades, dry grass, reeds with heads, a fern frond,
// white and yellow flowers, purple and red flowers, broad weeds, dead stems
export const GCELL = {};
['grass', 'dry', 'reed', 'fern', 'flowerA', 'flowerB', 'weed', 'stems'].forEach((n, i) => { GCELL[n] = [(i % 4) / 4, (1 - (i >> 2)) / 2, (i % 4 + 1) / 4, (2 - (i >> 2)) / 2]; });
export function groundAtlas() {
  return once('ground', () => {
    const S = 256, c = canvas(S * 4, S * 2), x = c.getContext('2d'), R = rng(919);
    const cell = (i, fn) => { const ox = (i % 4) * S, oy = (i >> 2) * S; x.save(); x.beginPath(); x.rect(ox, oy, S, S); x.clip(); x.translate(ox, oy); fn(); x.restore(); };
    const blade = (x0, y0, h, lean, w, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(x0 - w, y0); x.quadraticCurveTo(x0 + lean * 0.4, y0 - h * 0.6, x0 + lean, y0 - h); x.quadraticCurveTo(x0 + lean * 0.4 + w * 0.3, y0 - h * 0.6, x0 + w, y0); x.closePath(); x.fill(); };
    const blades = (n, cols, hmin, w = 3.2) => { for (let i = 0; i < n; i++) { const x0 = S * 0.5 + (R() - 0.5) * S * 0.55, h = S * (hmin + R() * (0.95 - hmin)), col = cols[(R() * cols.length) | 0]; blade(x0, S, h, (x0 - S / 2) * 0.9 + (R() - 0.5) * 50, w + R() * 2, css(col, 0.75 + R() * 0.45)); } };
    cell(0, () => blades(70, [0x4e7a2e, 0x5e8a36, 0x6e9a40, 0x3e6a28, 0x86a650].map(hexRGB), 0.35));
    cell(1, () => blades(60, [0xa89a5a, 0x9a8a4e, 0xbaa868, 0x8a7a48, 0x7a8a4a].map(hexRGB), 0.3));
    cell(2, () => {          // reeds and rushes: tall straight stems, a few with brown cattail heads
      blades(36, [0x5a7a3a, 0x6a8a44, 0x7a9a4a, 0x4a6a34].map(hexRGB), 0.6, 2.4);
      for (let i = 0; i < 4; i++) { const x0 = S * (0.3 + R() * 0.4), h = S * (0.75 + R() * 0.2); x.strokeStyle = '#6a7a40'; x.lineWidth = 2.4; x.beginPath(); x.moveTo(x0, S); x.lineTo(x0 + 6, S - h); x.stroke(); x.fillStyle = '#5a3a22'; x.beginPath(); x.ellipse(x0 + 5, S - h + 28, 6, 22, 0.04, 0, TAU); x.fill(); x.strokeStyle = '#4a2e1a'; x.lineWidth = 1; x.stroke(); }
    });
    cell(3, () => {          // a fern frond: a curved rachis, pinnae either side, each toothed into pinnules
      const pts = twig(x, S * 0.5, S, S * 0.56, S * 0.04, 4, 1.5, '#4a6a2a', R, 0.3);
      for (let i = 1; i < pts.length; i++) for (let j = 0; j < 2; j++) for (const s of [-1, 1]) {
        const t = (i + j / 2) / pts.length, [px, py] = pts[Math.min(pts.length - 1, i)], L = S * 0.36 * Math.sin(Math.PI * Math.min(1, 0.1 + t)) , a = -Math.PI / 2 + s * (1.25 - t * 0.4);
        x.save(); x.translate(px, py + j * 6); x.rotate(a);
        for (let q = 0; q < 8; q++) { const u = q / 8; x.fillStyle = css(hexRGB(0x4e8030), 0.8 + R() * 0.35); x.beginPath(); x.ellipse(L * u + 4, 0, L * 0.08, L * 0.11 * (1 - u * 0.6), 0, 0, TAU); x.fill(); }
        x.restore();
      }
    });
    const flowers = (cols) => { blades(30, [0x4e7a2e, 0x5e8a36, 0x6e9a40].map(hexRGB), 0.3, 2.4); for (let i = 0; i < 16; i++) { const x0 = S * (0.2 + R() * 0.6), y0 = S * (0.15 + R() * 0.45), col = cols[i % cols.length]; x.strokeStyle = '#4a7030'; x.lineWidth = 2; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x0 + (R() - 0.5) * 20, S); x.stroke(); const r = 9 + R() * 6; for (let p = 0; p < 6; p++) { const a = p / 6 * TAU; x.fillStyle = css(hexRGB(col), 0.9 + R() * 0.15); x.beginPath(); x.ellipse(x0 + Math.cos(a) * r * 0.6, y0 + Math.sin(a) * r * 0.6, r * 0.5, r * 0.32, a, 0, TAU); x.fill(); } x.fillStyle = '#e0b030'; x.beginPath(); x.arc(x0, y0, r * 0.28, 0, TAU); x.fill(); } };
    cell(4, () => flowers([0xf4f0e4, 0xf2d050, 0xfaf6ea]));
    cell(5, () => flowers([0xa47ad8, 0xd85a4a, 0x8a6ad0]));
    cell(6, () => { for (let i = 0; i < 14; i++) leaf(x, S * 0.5 + (R() - 0.5) * 40, S - 4, -Math.PI / 2 + (R() - 0.5) * 2.2, 70 + R() * 50, 22 + R() * 10, 'ovate', hexRGB([0x4e7a32, 0x5a8a3a, 0x46702c][i % 3]), R); });
    cell(7, () => { for (let i = 0; i < 30; i++) { const x0 = S * 0.5 + (R() - 0.5) * 70, a = -Math.PI / 2 + (R() - 0.5) * 1.4, l = S * (0.4 + R() * 0.5); twig(x, x0, S, x0 + Math.cos(a) * l, S + Math.sin(a) * l, 2.5, 1, css(hexRGB([0x8a7a5a, 0x7a6a4a, 0x9a8a62][i % 3]), 0.9), R, 0.3); } });
    return cutout(c);
  });
}

// ---------------------------------------------------------------- rock
// Near-white grain with mineral flecks for the triplanar shader (the theme's rock colour comes from vertex colours),
// and a bump of fine cracks and pits. Tiles every two tiles of world (uTri 0.5).
export function rockTex() {
  return once('rock', () => {
    const S = 512, n = noise2(1201, 64), m = noise2(1202, 16), q = noise2(1203, 128);
    const cc = canvas(S), hc = canvas(S);
    const H = new Float32Array(S * S);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const u = i / S, v = j / S, crack = 1 - smooth(Math.abs(fbm(m, u * 16 + fbm(n, u * 8, v * 8, 2) * 2, v * 16, 3) - 0.5) * 18);
      H[j * S + i] = clamp(0.55 + (fbm(n, u * 64, v * 64, 4) - 0.5) * 0.6 - crack * 0.4 + (q(u * 128, v * 128) > 0.82 ? 0.15 : 0));
    }
    pix(hc, (u, v) => H[Math.floor(v * S) * S + Math.floor(u * S)]);
    pix(cc, (u, v) => {
      const h = H[Math.floor(v * S) * S + Math.floor(u * S)], f = q(u * 128, v * 128), b = 0.72 + h * 0.36 + (fbm(m, u * 16, v * 16, 3) - 0.5) * 0.22;
      const fleck = f > 0.86 ? 1.18 : f < 0.12 ? 0.78 : 1;
      return [b * fleck, b * fleck * 0.99, b * fleck * 0.97];
    });
    return { map: texOf(cc), bump: texOf(hc, { color: false }) };
  });
}
// a mottle for coal, ice, snow and the like (grey, repeats): kit textures cover wood, stone and metal
export function mottle() { return once('mottle', () => { const c = canvas(256), n = noise2(1301, 32); pix(c, (u, v) => 0.78 + fbm(n, u * 32, v * 32, 4) * 0.36); return texOf(c); }); }
// end grain of cut or broken timber: growth rings round a dark pith, radial checks (cracks), a ring of bark
export function endGrain() {
  return once('endgrain', () => {
    const S = 256, c = canvas(S), n = noise2(1401, 16), R = rng(1402);
    pix(c, (u, v) => {
      const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y) * 2, a = Math.atan2(y, x);
      if (r > 0.92) return [0.24, 0.18, 0.13];
      const ring = 0.5 + 0.5 * Math.sin((r + (n(a * 2.5 + 8, r * 4) - 0.5) * 0.06) * 70), k = 0.62 + ring * 0.16 + (1 - r) * 0.12;
      return [0.74 * k, 0.58 * k, 0.4 * k];
    });
    const x = c.getContext('2d'); x.strokeStyle = 'rgba(40,26,16,.7)'; x.lineWidth = 2;
    for (let i = 0; i < 5; i++) { const a = R() * TAU; x.beginPath(); x.moveTo(S / 2 + Math.cos(a) * 8, S / 2 + Math.sin(a) * 8); x.lineTo(S / 2 + Math.cos(a + 0.05) * S * (0.25 + R() * 0.2), S / 2 + Math.sin(a + 0.05) * S * (0.25 + R() * 0.2)); x.stroke(); }
    return texOf(c);
  });
}
// dressed stone masonry for bridges, tunnel portals, walls and ruins: courses of ashlar (4 per repeat), blocks of
// uneven length with staggered joints, each its own shade, edges worn, mortar recessed (in the bump). Used through
// the triplanar shader, so courses run level whatever the wall's direction.
export function masonryTex() {
  return once('masonry', () => {
    const S = 512, n = noise2(1501, 32), m = noise2(1502, 8), R = rng(1503), rows = 4, H = new Float32Array(S * S), C = new Float32Array(S * S);
    const cuts = []; for (let r = 0; r < rows; r++) { const c = [0]; let x = R() * 0.3; while (x < 1) { c.push(x); x += 0.28 + R() * 0.3; } c.push(1); cuts.push(c.sort((a, b) => a - b)); }
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const u = i / S, v = j / S, r = Math.floor(v * rows), fv = v * rows - r, c = cuts[r];
      let k = 0; while (k < c.length - 2 && u >= c[k + 1]) k++;
      const du = Math.min(u - c[k], c[k + 1] - u) * 6, dv = Math.min(fv, 1 - fv) * 1.5, e = Math.min(du, dv);
      const wear = (fbm(n, u * 32, v * 32, 3) - 0.5) * 0.06;
      const face = smooth((e - 0.012 - wear) * 30);
      H[j * S + i] = face * (0.75 + (fbm(n, u * 64, v * 64, 3) - 0.5) * 0.35);
      const tone = 0.78 + K.hash(r * 31 + k, 7) * 0.32 + (fbm(m, u * 8, v * 8, 2) - 0.5) * 0.15;
      C[j * S + i] = face ? tone * (0.92 + (fbm(n, u * 48, v * 48, 3) - 0.5) * 0.25) * lerp(0.6, 1, face) : 0.55;
    }
    const cc = canvas(S), hc = canvas(S);
    pix(hc, (u, v) => H[Math.floor(v * S) * S + Math.floor(u * S)]);
    pix(cc, (u, v) => { const c = C[Math.floor(v * S) * S + Math.floor(u * S)]; return [c, c * 0.97, c * 0.92]; });
    return { map: texOf(cc), bump: texOf(hc, { color: false }) };
  });
}

// setts: a road of small squared stones in courses (v: along the road, eight courses to the texture; u: across it),
// each course's joints broken against the last, every stone its own tone and domed evenly to all four sides, sand in
// the joints. (The bridges' road had the wall masonry's long ashlar courses, shaded top to bottom by their bump: from
// above, rows of roof tiles.)
export function settsTex() {
  return once('setts', () => {
    const S = 512, n = noise2(1701, 32), m = noise2(1702, 8), R = rng(1703), rows = 8, H = new Float32Array(S * S), C = new Float32Array(S * S * 3);
    const cuts = []; for (let r = 0; r < rows; r++) { const c = [0]; let x = R() * 0.1; while (x < 1) { if (x > 0.02) c.push(x); x += 0.1 + R() * 0.06; } c.push(1); cuts.push(c.sort((a, b) => a - b)); }
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const u = i / S, v = j / S, r = Math.floor(v * rows), fv = v * rows - r, c = cuts[r];
      let k = 0; while (k < c.length - 2 && u >= c[k + 1]) k++;
      const w = c[k + 1] - c[k], du = Math.min(u - c[k], c[k + 1] - u) / w, dv = Math.min(fv, 1 - fv);
      const wobble = (fbm(n, u * 24, v * 24, 3) - 0.5) * 0.08, e = Math.min(du, dv) + wobble;
      const face = smooth((e - 0.07) * 9), dome = Math.sqrt(Math.max(0, Math.min(1, du * 2.2) * Math.min(1, dv * 2.2)));
      H[j * S + i] = face * (0.55 + dome * 0.4 + (fbm(n, u * 64, v * 64, 3) - 0.5) * 0.15);
      const id = r * 31 + k, tone = 0.7 + K.hash(id, 9) * 0.38 + (fbm(m, u * 6, v * 6, 2) - 0.5) * 0.12, warm = (K.hash(id, 13) - 0.5) * 0.08;
      const st = tone * (0.9 + (fbm(n, u * 40, v * 40, 3) - 0.5) * 0.25), sand = 0.62 + (fbm(n, u * 50, v * 50, 2) - 0.5) * 0.1;
      const q = (j * S + i) * 3, f = lerp(0.35, 1, face);
      C[q] = lerp(sand * 1.02, st * (1 + warm), f); C[q + 1] = lerp(sand * 0.96, st, f); C[q + 2] = lerp(sand * 0.84, st * (1 - warm), f);
    }
    const cc = canvas(S), hc = canvas(S);
    pix(hc, (u, v) => H[Math.floor(v * S) * S + Math.floor(u * S)]);
    pix(cc, (u, v) => { const q = (Math.floor(v * S) * S + Math.floor(u * S)) * 3; return [C[q], C[q + 1], C[q + 2]]; });
    return { map: texOf(cc), bump: texOf(hc, { color: false }) };
  });
}

// the snow drift's alpha: opaque along the middle, fading to nothing at the rim over a wide soft band, with streaks
// along the wind (u) so the edge is ragged like wind-blown snow, not a cut outline
export function driftTex() {
  return once('drift', () => {
    const S = 256, c = canvas(S), n = noise2(1601, 16), m = noise2(1602, 8);
    pix(c, (u, v) => {
      const x = u * 2 - 1, y = v * 2 - 1, r = Math.hypot(x * 0.9, y * 1.1) + (fbm(n, u * 3, v * 12, 3) - 0.5) * 0.35 + (fbm(m, u * 6, v * 2, 2) - 0.5) * 0.15;
      return 1 - smooth((r - 0.35) / 0.6);
    });
    const t = texOf(c, { color: false, clamp: true });
    return t;
  });
}
