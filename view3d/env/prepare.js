// Getting a theme's props ready without holding up the page: everything heavy runs in workers (worker.js) in
// parallel: the geometry, the painting of textures, the baking of tree impostors. Painted and baked textures are kept
// in IndexedDB (keyed by a hash of the modules that make them, so an edit makes them again) and, when present, read
// from view3d/env/baked/ (written by `node dev/env3d.js prebake`). The page itself only makes the three.js objects and
// uploads them. After `await prepare(theme)`, build() returns the prepared props at once.
import { THREE, snowUniform } from './common.js';
import { install, texture } from './tex.js';
import { partsFromSerial, texKeys } from './serial.js';
import { FAMILIES, PREPARED, preparedKey } from './index.js';

// (worked out when first asked: in a worker this module is loaded from a blob and has no folder)
let here = null;
const HERE_ = () => here || (here = new URL('./', import.meta.url).href);
// the version: a hash of the modules whose output is cached (textures and impostors)
let versionP = null;
export function version() {
  return versionP || (versionP = (async () => {
    let h = 0x811c9dc5;
    for (const f of ['tex.js', 'trees.js', 'common.js']) { const s = await (await fetch(HERE_() + f)).text(); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } }
    return (h >>> 0).toString(36);
  })());
}

// ---- the workers
let pool = null;
function workers(n) {
  if (pool && pool.length >= n) return pool;
  pool = pool || [];
  while (pool.length < n) {
    const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }), wait = new Map(); let seq = 0;
    w.onmessage = (e) => { const p = wait.get(e.data.id); wait.delete(e.data.id); if (e.data.err) p.no(new Error(e.data.err)); else p.ok(e.data); };
    w.onerror = (e) => { for (const p of wait.values()) p.no(new Error('env worker: ' + (e.message || 'failed to start'))); wait.clear(); };
    pool.push({ w, ask: (msg, transfer) => new Promise((ok, no) => { const id = ++seq; wait.set(id, { ok, no }); w.postMessage(Object.assign({ id }, msg), transfer || []); }) });
  }
  return pool;
}
export function stopWorkers() { if (pool) for (const p of pool) p.w.terminate(); pool = null; }
// spread jobs over the workers, a few at a time, so a slow one does not hold the rest
async function spread(W, jobs, size, send) {
  const out = new Array(jobs.length); let next = 0;
  await Promise.all(W.map(async (w) => { while (next < jobs.length) { const i = next; next += size; const r = await send(w, jobs.slice(i, i + size)); r.forEach((x, k) => { out[i + k] = x; }); } }));
  return out;
}

// ---- IndexedDB
function idb() {
  return new Promise((ok) => {
    if (typeof indexedDB === 'undefined') return ok(null);
    const r = indexedDB.open('ba-env-props', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('tex');
    r.onsuccess = () => ok(r.result); r.onerror = () => ok(null);
  });
}
const idbGet = (db, keys) => new Promise((ok) => { if (!db) return ok([]); const st = db.transaction('tex').objectStore('tex'), out = []; let n = keys.length; if (!n) ok(out); keys.forEach((k, i) => { const q = st.get(k); q.onsuccess = () => { out[i] = q.result; if (!--n) ok(out); }; q.onerror = () => { if (!--n) ok(out); }; }); });
const idbPut = (db, recs) => new Promise((ok) => { if (!db || !recs.length) return ok(); const tx = db.transaction('tex', 'readwrite'), st = tx.objectStore('tex'); for (const [k, r] of recs) st.put(r, k); tx.oncomplete = ok; tx.onerror = ok; });
export async function clearCache() { const db = await idb(); if (db) await new Promise((ok) => { const tx = db.transaction('tex', 'readwrite'); tx.objectStore('tex').clear(); tx.oncomplete = ok; tx.onerror = ok; }); }

// ---- what a theme needs: every kind that belongs there, every variant and LOD (the game's set)
export function themeItems(theme, o = {}) {
  const items = [];
  for (const [family, F] of Object.entries(FAMILIES)) {
    if (family === 'built' && !o.built) continue;
    for (const [kind, d] of Object.entries(F.meta.kinds)) {
      if ((d.themes && !d.themes.includes(theme)) || (d.rare && !o.rare)) continue;     // (rare landmarks: on request)
      // (a tree's far level has two shapes per species: the other variants would only build the same thing again)
      for (let v = 0; v < (d.variants || 3); v++) for (const lod of o.lods || [0, 1, 2]) if (!(family === 'trees' && lod === 2 && v >= 2)) items.push({ family, o: { kind, variant: v, lod, theme, seed: 1 } });
    }
  }
  return items;
}

// prepare(theme, { items, lods, workers, maxTex, renderer, cache, baked, onProgress }) -> stats; maxTex: the largest
// texture side kept (1024 on High, 512 on Medium, 256 on Low: what a tier can afford in graphics memory); lods: which levels to make
// ready (the game wants [1, 2]: LOD 0 is only for zooming in and is built when first needed, its textures ready)
export async function prepare(theme, o = {}) {
  const t0 = performance.now(), st = { theme, painted: 0, baked: 0, fromCache: 0, fromFiles: 0, ms: {} };
  const items = (o.items || themeItems(theme, { lods: o.lods })).filter((it) => !PREPARED.has(preparedKey(it.family, it.o)));
  // (at most four by default: the game's terrain and model workers run at the same time)
  const n = Math.max(1, Math.min(o.workers || ((navigator.hardwareConcurrency || 4) - 1), o.workers ? 8 : 4));
  const W = workers(n), prog = (k) => o.onProgress && o.onProgress(k);
  const [ver, db, man] = await Promise.all([version(), o.cache === false ? null : idb(),
    o.baked === false ? null : fetch(HERE_() + 'baked/manifest.json').then((r) => r.ok ? r.json() : null).catch(() => null)]);
  const files = man && man.version === ver ? man.tex : null;
  // 1. geometry, in all workers (textures only named)
  const res = await spread(W, items, 6, async (w, jobs) => (await w.ask({ op: 'build', jobs })).res);
  st.ms.build = performance.now() - t0; prog(0.4);
  // 2. the textures they name: in memory, in IndexedDB, in the baked files, or painted now
  const keys = new Set(); for (const r of res) texKeys(r, keys);
  const want = [...keys].filter((k) => !texture(k)), records = [];
  const got = await idbGet(db, want.map((k) => ver + '|' + k));
  const fresh = [];
  let left = want.filter((k, i) => { if (got[i]) { records.push(got[i]); st.fromCache++; return false; } return true; });
  if (files) {
    const fromFiles = left.filter((k) => files[k]);
    if (fromFiles.length) {
      const dec = await spread(W, fromFiles.map((k) => Object.assign({ key: k }, files[k])), 4, async (w, its) => (await w.ask({ op: 'decode', items: its, base: HERE_() + 'baked/' })).res);
      records.push(...dec); st.fromFiles += dec.length; left = left.filter((k) => !files[k]);
    }
  }
  const paint = [...new Set(left.filter((k) => !k.startsWith('imp:')).map((k) => k.replace(/\.(map|bump)$/, '')))];
  if (paint.length) {
    // the slowest painters first, one key per message, so the workers share the load evenly
    paint.sort((a, b) => (b.startsWith('leaf') || b.startsWith('twig')) - (a.startsWith('leaf') || a.startsWith('twig')));
    const p = await spread(W, paint, 1, async (w, ks) => [(await w.ask({ op: 'paint', keys: ks })).res]);
    for (const rs of p) { records.push(...rs); fresh.push(...rs); st.painted += rs.length; }
  }
  st.ms.textures = performance.now() - t0; prog(0.7);
  // 3. impostors not found anywhere: baked in the workers, from the tree's LOD 0 and its real textures
  const imps = [...new Set(left.filter((k) => k.startsWith('imp:')).map((k) => k.slice(4, -2)))];
  st.bakedKeys = imps;    // (which: a shipped file a page needs and lacks, for its log)
  if (imps.length) {
    const rec = new Map(records.map((r) => [r.key, r]));
    const lod0 = new Map(); items.forEach((it, i) => { if (it.family === 'trees' && it.o.lod === 0) lod0.set([it.o.kind, it.o.variant, it.o.theme, it.o.seed].join('|'), res[i]); });
    const jobs = imps.map((ik) => { const [kind, , v, th, seed] = ik.split('|'); return { o: { kind, variant: +v, theme: th, seed: +seed }, src: lod0.get([kind, v, th, seed].join('|')) }; });
    const b = await spread(W, jobs, 1, async (w, js) => {
      const ks = new Set(); for (const j of js) if (j.src) texKeys(j.src, ks);
      const textures = [...ks].map((k) => rec.get(k) || null).filter(Boolean);
      return [(await w.ask({ op: 'bake', jobs: js.map((j) => ({ o: j.o })), textures })).res];
    });
    for (const rs of b) { records.push(...rs); fresh.push(...rs); st.baked += rs.length / 2; }
  }
  st.ms.impostors = performance.now() - t0; prog(0.85);
  // 4. on the page: textures, then materials and geometry; new textures kept for next time
  st.saved = idbPut(db, fresh.map((r) => [ver + '|' + r.key, r]));
  const t4 = performance.now();
  install(records, o.maxTex);
  items.forEach((it, i) => PREPARED.set(preparedKey(it.family, it.o), partsFromSerial(res[i], snowUniform)));
  if (o.renderer) for (const r of records) o.renderer.initTexture(texture(r.key));
  st.ms.page = performance.now() - t4; st.ms.total = performance.now() - t0; st.items = items.length; st.workers = n;
  if (o.keep) st.records = records;
  prog(1);
  return st;
}
