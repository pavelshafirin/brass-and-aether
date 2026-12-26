// Procedural ground textures for the 3D terrain, as three.js textures: the painting itself is in tex_paint.js and
// runs in a worker (tex_worker.js) while the page builds the map; the textures exist at once (flat mid-grey detail)
// and are filled when the worker answers (ready).
import * as THREE from 'three';
import { TS, TILE_SPAN, THEME_LAYERS, paintLayers, fbmMaker, worley, rng, clamp } from './tex_paint.js';
export { TS, TILE_SPAN, THEME_LAYERS };

const cache = new Map();
// Painted layers are kept in the browser (IndexedDB), so only a machine's first game on a theme waits for the
// painting. TEX_VERSION: raise it whenever a painter changes.
const TEX_VERSION = 5;
function idb() {
  return new Promise((res) => {
    try { const r = indexedDB.open('ba-view3d', 1); r.onupgradeneeded = () => r.result.createObjectStore('tex'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); } catch (e) { res(null); }
  });
}
async function idbGet(key) {
  const db = await idb(); if (!db) return null;
  return new Promise((res) => { try { const q = db.transaction('tex').objectStore('tex').get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } });
}
async function idbPut(key, v) {
  const db = await idb(); if (!db) return;
  try { db.transaction('tex', 'readwrite').objectStore('tex').put({ alb: v.alb, nrm: v.nrm }, key); } catch (e) { /* full or private: painted again next time */ }
}
export function groundLayers(theme, seed = 1) {
  const names = THEME_LAYERS[theme] || THEME_LAYERS.temperate, key = names.join() + '|' + seed + '|v' + TEX_VERSION + '|' + TS;
  if (cache.has(key)) return cache.get(key);
  const L = names.length, N = TS * TS;
  const alb = new Uint8Array(N * 4 * L).fill(128), nrm = new Uint8Array(N * 4 * L);
  for (let i = 0; i < N * L; i++) { nrm[i * 4] = 128; nrm[i * 4 + 1] = 128; nrm[i * 4 + 2] = 255; nrm[i * 4 + 3] = 255; }
  const mk = (data, srgb) => {
    const t = new THREE.DataArrayTexture(data, TS, TS, L);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  // (both as plain data: the albedo is a detail factor applied to the sRGB vertex colour before it is linearised)
  const out = { alb: mk(alb, false), nrm: mk(nrm, false), names };
  const fill = (r) => { out.alb.image.data.set(r.alb); out.nrm.image.data.set(r.nrm); out.alb.needsUpdate = true; out.nrm.needsUpdate = true; };
  out.ready = idbGet(key).then((hit) => hit ? fill(hit) : new Promise((res) => {
    const done = (r) => { fill(r); idbPut(key, r); res(); };
    let w = null;
    try { w = new Worker(new URL('./tex_worker.js', import.meta.url), { type: 'module' }); } catch (e) { w = null; }
    const local = () => setTimeout(() => done(paintLayers(theme, seed)), 0);
    if (!w) return local();
    w.onmessage = (e) => { w.terminate(); done(e.data); };
    w.onerror = (e) => { e.preventDefault && e.preventDefault(); w.terminate(); local(); };
    w.postMessage({ theme, seed });
  }));
  cache.set(key, out);
  return out;
}
// a low-frequency macro noise (r, g: two octaves sets; b: a third), repeating every 64 tiles, to break up repeats
let macro = null;
export function macroTex() {
  if (macro) return macro;
  const S = 256, d = new Uint8Array(S * S * 4), a = fbmMaker(901, 4, 5), b = fbmMaker(902, 16, 4), c = fbmMaker(903, 8, 4);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const k = (j * S + i) * 4, u = i / S, v = j / S;
    d[k] = a(u, v) * 255; d[k + 1] = b(u, v) * 255; d[k + 2] = c(u, v) * 255; d[k + 3] = 255;
  }
  macro = new THREE.DataTexture(d, S, S); macro.wrapS = macro.wrapT = THREE.RepeatWrapping;
  macro.minFilter = THREE.LinearMipmapLinearFilter; macro.magFilter = THREE.LinearFilter; macro.generateMipmaps = true; macro.needsUpdate = true;
  return macro;
}
// two water normal maps (small and large ripples) in one texture's rg / ba (tangent x, y)
let waterN = null;
export function waterNormals() {
  if (waterN) return waterN;
  const S = 256, d = new Uint8Array(S * S * 4), h1 = new Float32Array(S * S), h2 = new Float32Array(S * S);
  const a = fbmMaker(611, 8, 4), b = fbmMaker(612, 4, 3);
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { h1[j * S + i] = a(i / S, j / S); h2[j * S + i] = b(i / S, j / S); }
  for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const k = j * S + i, l = (j * S + ((i + 1) % S)), r = (j * S + ((i + S - 1) % S)), u = (((j + 1) % S) * S + i), dn = (((j + S - 1) % S) * S + i);
    d[k * 4] = clamp(0.5 - (h1[l] - h1[r]) * 6) * 255; d[k * 4 + 1] = clamp(0.5 - (h1[u] - h1[dn]) * 6) * 255;
    d[k * 4 + 2] = clamp(0.5 - (h2[l] - h2[r]) * 4) * 255; d[k * 4 + 3] = clamp(0.5 - (h2[u] - h2[dn]) * 4) * 255;
  }
  waterN = new THREE.DataTexture(d, S, S); waterN.wrapS = waterN.wrapT = THREE.RepeatWrapping;
  waterN.minFilter = THREE.LinearMipmapLinearFilter; waterN.magFilter = THREE.LinearFilter; waterN.generateMipmaps = true; waterN.needsUpdate = true;
  return waterN;
}
export { fbmMaker, worley, rng };
