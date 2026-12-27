// The bakery: where a page gets its baked kinds without stalling and without baking twice.
//
//   import { getBakery } from './bakery.js';
//   const bakery = getBakery();                       // one per page
//   const kind = await bakery.model('walker');        // a model file in view3d/models/
//   const kind2 = await bakery.stand('barracks', data.buildings.barracks, true);   // a stand-in from the kind's data
//
// Each kind comes from the first of these that has it:
//   1. view3d/baked/<id>.bin, written by `node dev/bake3d.js`, when its hash matches the sources (below);
//   2. IndexedDB (this browser baked it before, same hash);
//   3. a pool of Web Workers (bakeworker.js) running rig.js's bakeData; the result is then put in IndexedDB.
// and becomes a drawable kind through rig.js's kindFromData on the page (milliseconds).
//
// The hash covers the model's source and every relative module it imports (its rig in view3d/anim/, say), the data
// files they load (.bin), kit.js, the part of rig.js that bakes, BAKE_VERSION, and the options and page query values
// the model reads: change any of them and the old bake is ignored. A stand-in's hash covers standin.js, the fields of
// the kind's data it reads, kit.js and rig.js's baking part. Two things are left out because they cannot change a
// bake's result: whole-line comments (in every file hashed), and the parts of rig.js between '// @bake-hash off' and
// '// @bake-hash on' (the page's half: detail arrays, kindFromData, shaders, batches). `node dev/bake3d.js --check`
// lists the baked files whose hash no longer matches.
//
// The painted detail layers (kit.js canvases) are kept in IndexedDB too, each valid for its
// painter's source AND the contents of every library module the asking model loads (view3d/parts/, view3d/anim/, kit.js:
// everything its imports reach except the model file itself), so a fix in a function a painter calls (court_tex.js)
// repaints the layer. Entries are kept per layer and library set; an entry under an older key of the same set is
// overwritten, so the cache grows only with the number of library sets. A layer the page lacks is painted in a bake
// worker (rig.js setPainter), not on the page.
//
// Before a layer is painted it is looked up among the shipped layers, view3d/baked/layers/ (written by
// `node dev/layers3d.js`): image files of every layer the roster registers, with a manifest that gives for each layer
// the signature of each of its painters (KIT.canvasSig without the page's registration order) and the files its
// painters can depend on (every module and data file all of its kinds load, with their hashes). An entry whose
// signatures and files all still match is decoded in a bake worker and arrives as a painted layer would (RIG.PIXELS);
// anything else is painted as before. So a first visit paints nothing, and a stale file is never drawn.
//
// URL flags: ?nobin (skip baked files), ?nocache (skip and do not write IndexedDB), ?clearcache (empty IndexedDB
// first; the console says "[bakery] cache cleared"), ?workers=n, ?paintlayers (skip the shipped layers: paint them).
// bakery.clear() does the same as ?clearcache from a page.
import * as KIT from './kit.js';
import * as RIG from './rig.js';
import { standIn } from './models/standin.js';

const BASE = new URL('.', import.meta.url);
const flags = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();
let single = null;
// The detail layers a baked kind's geometry uses: { all: [names], own: [its own pages: names prefixed '<id>.'] }
export const MAX_PAGES = 4;
export function layerUse(D, id) {
  const used = new Set();
  for (const L of D.lods) for (const g of Object.values(L.g)) if (g && g.aMisc) for (let i = 0; i < g.aMisc.length; i += 4) used.add(g.aMisc[i]);
  const all = [...used].map((i) => D.layers[i]).filter(Boolean).sort(), pre = String(D.id || id).replace(/^stand-/, '') + '.';
  return { all, own: all.filter((n) => n.startsWith(pre)) };
}
// A trace of the page's own blocking work (for dev tools: set globalThis.BAKE_TRACE = [] first): [what, kind, start
// ms, length ms] for each synchronous step, so a long pause between frames can be put down to its parts.
function mark(what, name, t0) { const T = globalThis.BAKE_TRACE; if (T) T.push([what, name || '', t0, performance.now() - t0]); }
export function getBakery(opt = {}) { return single || (single = makeBakery(opt)); }

export function makeBakery(opt = {}) {
  const useBin = opt.bins !== false && !flags.has('nobin'), useShip = opt.ship !== false && !flags.has('paintlayers') && !!(globalThis.crypto && crypto.subtle), useIdb = opt.idb !== false && !flags.has('nocache') && typeof indexedDB !== 'undefined';
  const nWorkers = Math.max(1, +(flags.get('workers') || opt.workers || Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 4) - 1))));
  const stats = { model: 0, stand: 0, bin: 0, idb: 0, worker: 0, page: 0, ms: {}, layers: { shipped: 0, painted: 0, stale: [] }, workMs: { unpack: 0, ship: 0, paint: 0, bake: 0 } };
  const inflight = new Map();
  // the kinds ever asked for on the screen (prio 0: once()), whose unpacking and layers go first in the pool (PRIO)
  const urgentKinds = new Set();
  // (a bake's packed bytes for the cache, made in its worker with the bake: packing on the page took 10 to 200 ms a kind)
  const packedOf = new WeakMap();

  // ---- the worker pool (module workers; if they cannot start, bake on the page)
  // (broken: the page has never got a worker to start: after START_FAILS failed starts with none ever answering,
  // bakes run on the page. A worker that dies after it has worked is replaced and its job retried, up to RETRIES.)
  const pool = { workers: [], idle: [], queue: [], jobs: new Map(), seq: 0, broken: false, startFails: 0, everOk: false };
  const START_FAILS = 3, RETRIES = 2;
  function spawn() {
    let w;
    // (the page's query string goes with it, so a model that reads location.search, e.g. ?carry=low, sees in a worker
    // what it would see on the page; modelHash puts those values in the bake hash)
    try { const u = new URL('./bakeworker.js', BASE); if (typeof location !== 'undefined') u.search = location.search; w = new Worker(u, { type: 'module' }); } catch (e) { pool.broken = true; return null; }
    w.onmessage = (ev) => {
      w.ok = true; pool.everOk = true;
      const tm = performance.now(), { job, D, px, maps, bytes, error, stack } = ev.data, j = pool.jobs.get(job); pool.jobs.delete(job);
      if (j && j.paint && layerAt.get(j.paint.layer) === w) layerAt.delete(j.paint.layer);
      // (the workers' time by job, for the dev tools: from the job's posting to its answer)
      if (j && j.t0) stats.workMs[j.bytes ? 'unpack' : j.ship ? 'ship' : j.paint ? 'paint' : 'bake'] += tm - j.t0;
      if (D && bytes) packedOf.set(D, bytes);
      mark('worker message', j && j.name, tm);
      if (j) { if (error) { const e = new Error(error); e.stack = stack || e.stack; j.reject(e); } else j.resolve(px || maps || D); }
      pool.idle.push(w); pump();
    };
    w.onerror = (ev) => {
      // A worker that dies (an error outside a job's own try, a failed start) is dropped and its job goes back to the
      // front of the queue for a fresh worker, RETRIES times, then to the page. Only a page whose workers never start
      // at all (no module workers) gives up on them for good.
      ev.preventDefault();
      try { w.terminate(); } catch (e) { /* gone */ }
      pool.workers = pool.workers.filter((x) => x !== w); pool.idle = pool.idle.filter((x) => x !== w);
      if (!w.ok && !pool.everOk && ++pool.startFails >= START_FAILS) pool.broken = true;
      console.warn('[bakery] a bake worker failed' + (ev && ev.message ? ' (' + ev.message + ')' : '') + (pool.broken ? '; workers do not start on this page: baking on the page' : '; starting another'));
      for (const [l, x] of layerAt) if (x === w) layerAt.delete(l);
      for (const [job, j] of pool.jobs) if (j.w === w) {
        pool.jobs.delete(job);
        if (pool.broken || (j.tries = (j.tries || 0) + 1) > RETRIES) j.fallback(); else pool.queue.unshift(j);
      }
      if (pool.broken) { const q = pool.queue.splice(0); for (const j of q) j.fallback(); } else pump();
    };
    pool.workers.push(w); return w;
  }
  // The order of the pool's jobs (lower first): unpacking a baked file of a kind on the screen (PRIO.unpack0), decoding
  // a shipped layer of a kind on the screen (ship0), unpacking the rest (unpack), decoding the other shipped layers
  // (ship), then painting detail layers (a layer of a kind on the screen, or kit.js's shared ones, PRIO.paint0, then
  // the rest, PRIO.paint), then bakes (0 on the screen, 1 preloading). Measured on a cold load (fresh browser
  // profile, tutorial, 62 kinds from baked files, Dec 2026): the 306 layer paintings took 218 s of worker time
  // against 14 s for every unpack, and with painting first the last kinds' models came a minute after the start; a
  // kind drawn with its layers still to come shows their mean colours for those seconds instead. A shipped layer's
  // decoding takes about 35 ms (two files fetched, decoded and read back), and they go several to a message.
  const PRIO = { unpack0: -5, ship0: -4, unpack: -3, ship: -2.5, paint0: -2, paint: -1 }, SHIP_BATCH = 8;
  // A layer's maps (albedo, height, roughness, team) are painted in one worker one after another, never in several at
  // once: a painter's costly part is often shared by its maps and kept by the worker that ran it (the Dire Wolf's
  // skin works out its atlas for 20 s, and three workers each did it again for their own map).
  const layerAt = new Map();   // layer name -> the worker painting one of its maps now
  const eligible = (j, w) => !j.paint || !layerAt.has(j.paint.layer) || layerAt.get(j.paint.layer) === w;
  function pump() {
    while (pool.queue.length) {
      let w = pool.idle.pop();
      if (!w && pool.workers.length < nWorkers && !pool.broken) w = spawn();
      if (!w) return;
      // (the most urgent job this worker may take: lowest prio, then a layer it painted before, then the oldest)
      let bi = -1;
      for (let i = 0; i < pool.queue.length; i++) {
        const q = pool.queue[i]; if (!eligible(q, w)) continue;
        if (bi < 0) { bi = i; continue; }
        const b = pool.queue[bi];
        if (q.prio < b.prio || (q.prio === b.prio && q.paint && b.paint && w.painted && w.painted.has(q.paint.layer) && !w.painted.has(b.paint.layer))) bi = i;
      }
      if (bi < 0) { pool.idle.push(w); return; }
      let j = pool.queue.splice(bi, 1)[0];
      // (shipped layers go SHIP_BATCH to a message, of the same urgency: each job's answer waits for the page's main
      // thread, which is busy while a game loads, and the batch's files are fetched together)
      if (j.ship && !Array.isArray(j.ship)) {
        const parts = [j];
        for (let i = 0; i < pool.queue.length && parts.length < SHIP_BATCH; i++) if (pool.queue[i].ship && pool.queue[i].prio === j.prio) parts.push(pool.queue.splice(i--, 1)[0]);
        j = { job: ++pool.seq, ship: parts.map((p) => p.ship), prio: j.prio, name: 'ship ' + parts.length, tries: 0,
          resolve: (arr) => parts.forEach((p, i) => (arr && arr[i] ? p.resolve(arr[i]) : p.reject())), reject: () => parts.forEach((p) => p.reject()), fallback: () => parts.forEach((p) => p.fallback()) };
      }
      j.w = w; j.t0 = performance.now(); pool.jobs.set(j.job, j);
      if (j.paint) { layerAt.set(j.paint.layer, w); (w.painted || (w.painted = new Set())).add(j.paint.layer); }
      if (j.bytes) w.postMessage({ job: j.job, bytes: j.bytes }, [j.bytes.buffer]);
      else w.postMessage(j.paint ? { job: j.job, paint: j.paint, reg: j.reg } : j.ship ? { job: j.job, ship: j.ship } : { job: j.job, spec: j.spec });
    }
  }
  // baking on the page (no workers): slow and it stalls the page, so say so, naming the kinds (once each)
  const pageWarned = new Set();
  function pageWarn(spec) {
    const k = spec.id || ('stand-' + spec.stand); if (pageWarned.has(k)) return; pageWarned.add(k);
    console.warn('[bakery] baking ' + k + ' ON THE PAGE (no bake workers: ' + (typeof Worker === 'undefined' ? 'Worker is unavailable' : 'the workers failed') + '); the page stalls until it is done. Kinds baked on the page so far: ' + [...pageWarned].join(', '));
  }
  function bakeInWorker(spec, mod, prio = 1, name = null) {
    const bo = { options: spec.options, hero: !!spec.hero };
    if (pool.broken || typeof Worker === 'undefined') { stats.page++; pageWarn(spec); return Promise.resolve().then(() => RIG.bakeData(mod, bo)); }
    return new Promise((resolve, reject) => {
      const j = { job: ++pool.seq, spec, prio, name, resolve, reject, fallback: () => { stats.page++; pageWarn(spec); try { resolve(RIG.bakeData(mod, bo)); } catch (e) { reject(e); } } };
      pool.queue.push(j); pump();
    });
  }

  // A detail layer the page lacks, painted in a worker (rig.js setPainter): after the unpacking and ahead of every
  // bake, as a kind already drawn waits for it (PRIO); null when there are no workers or the worker cannot paint it
  // (the page paints it then). A layer of a kind on the screen, or one of kit.js's own (reg null: shared by many
  // kinds), goes first; j.kind lets it move up when its kind turns up on the screen later (once()).
  function paintInWorker(name, reg) {
    if (pool.broken || typeof Worker === 'undefined') return Promise.resolve(null);
    return new Promise((res) => {
      // (saved to the cache a moment after it comes, under the library sets that missed it)
      const resolve = (px) => { res(px); if (px) setTimeout(() => layersOut(null), 0); };
      const kind = reg && reg.id ? reg.id : null, prio = !kind || urgentKinds.has(kind) ? PRIO.paint0 : PRIO.paint;
      stats.layers.painted++;
      const j = { job: ++pool.seq, paint: name, reg, prio, kind, name: 'paint ' + name.canvas, resolve, reject: () => resolve(null), fallback: () => resolve(null) };
      pool.queue.push(j); pump();
    });
  }
  RIG.setPainter((name, reg) => shipped(name).then((px) => px || paintInWorker(name, reg)));
  // A baked file's or cache entry's bytes unpacked in a worker (ahead of bakes, as the kind is wanted now); on the page
  // when there are no workers. (The bytes are handed over, not copied: the caller must not use them after.)
  function unpackAway(bytes, name) {
    if (pool.broken || typeof Worker === 'undefined') return unpack(bytes, name);
    return new Promise((resolve, reject) => {
      const own = new Uint8Array(bytes);   // (its own buffer, whole, to transfer)
      // (tries: no retry in another worker, as the bytes went with the dead one: the page unpacks its own copy)
      const j = { job: ++pool.seq, bytes: own, prio: urgentKinds.has(name) ? PRIO.unpack0 : PRIO.unpack, kind: name, tries: 1e9, name, resolve, reject, fallback: () => unpack(bytes, name).then(resolve, reject) };
      pool.queue.push(j); pump();
    });
  }

  // ---- IndexedDB: 'kinds' (id -> { hash, D }) and 'layers' (canvas signature -> pixels)
  let dbP = null;
  const writes = new Set();   // cache writes under way (flush() waits for them)
  function db() {
    if (!useIdb) return Promise.resolve(null);
    return dbP || (dbP = new Promise((res) => {
      // (version 2: layers by name with their key inside; older stores are dropped)
      const r = indexedDB.open('ba-rig-bake', 2);
      r.onupgradeneeded = () => { const d = r.result; for (const n of [...d.objectStoreNames]) d.deleteObjectStore(n); d.createObjectStore('kinds'); d.createObjectStore('layers'); };
      r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null);
    }));
  }
  const idb = (store, mode, fn) => db().then((d) => d && new Promise((res) => {
    try { const tx = d.transaction(store, mode), rq = fn(tx.objectStore(store)); tx.oncomplete = () => res(rq ? rq.result : true); tx.onerror = tx.onabort = () => res(null); } catch (e) { res(null); }
  }));
  const idbGet = (store, key) => idb(store, 'readonly', (s) => s.get(key));
  const idbPut = (store, key, v) => idb(store, 'readwrite', (s) => s.put(v, key));

  // ---- source hashes
  const texts = new Map();
  const text = (url) => texts.get(url) || (texts.set(url, fetch(url, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : '')).catch(() => '')), texts.get(url));
  const IMPORT = /(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)|^\s*import\s*['"](\.{1,2}\/[^'"]+)['"]/gm;
  async function crawl(url, seen) {
    if (seen.has(url) || /\/lib\//.test(url)) return;
    seen.set(url, '');
    const t = await text(url); seen.set(url, t);
    const subs = []; let m; IMPORT.lastIndex = 0;
    while ((m = IMPORT.exec(t))) subs.push(new URL(m[1] || m[2] || m[3], url).href);
    await Promise.all([...subs.map((u) => crawl(u, seen)), ...assetsOf(t, url).map((u) => asset(u, seen))]);
  }
  // Data files a module loads count in the hash too, by their bytes: a literal path ending in .bin (relative to the
  // module, baked files excepted), and a base mesh named to base.js's loader (BASE.load('wolf') -> view3d/base/wolf.bin,
  // in a module that imports base.js). A model that builds such a name at run time must name it in a literal as well.
  const ASSET = /['"`]((?:\.{1,2}\/|\/)?[\w./-]+\.bin)['"`]/g, BASELOAD = /\b(?:\w+\.)?load\(\s*['"]([\w-]+)['"]/g, BASEIMP = /['"]((?:\.{1,2}\/)+(?:[\w-]+\/)*base\.js)['"]/;
  function assetsOf(t, url) {
    const out = []; let m;
    ASSET.lastIndex = 0; while ((m = ASSET.exec(t))) if (!/(^|\/)baked\//.test(m[1]) && !/\.\.\.|\s/.test(m[1])) out.push(new URL(m[1], url).href);
    const bi = BASEIMP.exec(t);
    if (bi) { const b = new URL(bi[1], url); BASELOAD.lastIndex = 0; while ((m = BASELOAD.exec(t))) out.push(new URL('base/' + m[1] + '.bin', b).href); }
    return out;
  }
  async function asset(url, seen) {
    if (seen.has(url)) return;
    seen.set(url, '');
    seen.set(url, 'asset ' + await assetHash(url));
  }
  // (each data file fetched and hashed once a page: the shipped layers' checks hash the same files)
  const assetHashes = new Map();
  function assetHash(url) {
    if (!assetHashes.has(url)) assetHashes.set(url, (async () => {
      try {
        const r = await fetch(url, { cache: 'no-cache' });
        if (r.ok) { const buf = await r.arrayBuffer(); return globalThis.crypto && crypto.subtle ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('') : String(buf.byteLength) + ':' + [...new Uint8Array(buf)].reduce((a, b) => (Math.imul(a, 31) + b) | 0, 7); }
      } catch (e) { /* (missing: hashed as such, and the model's own load reports it) */ }
      return 'missing';
    })());
    return assetHashes.get(url);
  }
  // the page's query parameters a model's sources read (a file using location.search that names the parameter in a
  // literal): they change what the model builds, so they are part of its hash
  function queryOf(seen) {
    if (typeof location === 'undefined' || !location.search) return '';
    const src = [...seen.values()].filter((t) => /location\.search/.test(t)).join('\n'); if (!src) return '';
    const out = []; for (const [k, v] of new URLSearchParams(location.search)) if (new RegExp('[\'"`]' + k.replace(/[^\w]/g, '') + '[\'"`]').test(src)) out.push(k + '=' + v);
    return out.sort().join('&');
  }
  let coreP = null;
  const core = () => coreP || (coreP = Promise.all([text(new URL('kit.js', BASE).href), text(new URL('rig.js', BASE).href)]).then(([kit, rig]) => 'v' + RIG.BAKE_VERSION + '\n' + forHash(kit) + '\n' + forHash(bakingPart(rig))));
  // a source as hashed: without its whole-line comments (they cannot change a bake), and rig.js without its drawing half
  const forHash = (t) => t.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
  function bakingPart(t) {
    let on = true; const out = [];
    for (const l of t.split('\n')) { if (/^\/\/ @bake-hash off\b/.test(l)) on = false; else if (/^\/\/ @bake-hash on\b/.test(l)) on = true; else if (on) out.push(l); }
    return out.join('\n');
  }
  async function hashOf(parts) {
    const s = (await core()) + '\n' + parts.join('\n');
    if (globalThis.crypto && crypto.subtle) {
      const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
      return [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; }
    return (a >>> 0).toString(16) + (b >>> 0).toString(16);
  }
  // the model's bake hash, and its libraries' (everything it loads but itself: the key of the layers it paints)
  const libHashes = new Map(), sourcesOf = new Map();
  async function modelHash(id, options = '') {
    const own = new URL('models/' + id + '.js', BASE).href, seen = new Map(); await crawl(own, seen);
    if (!sourcesOf.has(id)) sourcesOf.set(id, [...seen.keys()].map(relPath).sort());
    // (each file goes into the hash under its path within the site, never its whole address: a file outside view3d/
    // used to keep its origin and port, so every baked file that reached one read as stale on any other server,
    // the real site included, and was baked again in each player's browser)
    const files = [...seen.keys()].map((k) => [k, relPath(k)]).sort((x, y) => (x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : 0)).map(([k, r]) => [k, r + '\n' + forHash(seen.get(k))]);
    if (!libHashes.has(id)) libHashes.set(id, hashOf(['lib', ...files.filter(([k]) => k !== own).map((f) => f[1])]));
    return hashOf(['options ' + options, 'query ' + queryOf(seen), ...files.map((f) => f[1])]);
  }
  const ROOT = new URL('..', BASE).href, relPath = (k) => (/\/view3d\//.test(k) ? k.replace(/^.*\/view3d\//, '') : k.startsWith(ROOT) ? '../' + k.slice(ROOT.length) : k.replace(/^[a-z]+:\/\/[^/]*/, ''));
  const standFields = (d) => { d = d || {}; return JSON.stringify({ radius: d.radius, size: d.size, air: d.air, tags: d.tags }); };
  async function standHash(gameKind, d, bld) { return hashOf(['stand ' + gameKind + ' ' + standFields(d) + ' ' + !!bld, forHash(await text(new URL('models/standin.js', BASE).href))]); }

  // ---- baked files
  async function fromBin(name, hash) {
    if (!useBin) return null;
    try {
      const r = await fetch(new URL('baked/' + name + '.bin', BASE), { cache: 'no-cache' });
      if (!r.ok) return null;
      const D = await unpackAway(new Uint8Array(await r.arrayBuffer()), name);
      return D && D.hash === hash && D.v === RIG.BAKE_VERSION ? D : null;
    } catch (e) { return null; }
  }

  // ---- painted layers: load what is cached before building the arrays, save what was painted after
  // (each layer is read once, however many kinds ask for it at the same time: 77 kinds loading together each read
  // every 1 MB layer before)
  // An entry is kept per layer AND library set (IndexedDB key 'name|libs'): one entry per name, overwritten by whichever
  // kind painted it last, made kinds with other libraries miss it on every load and paint it again (0.3 to 2 s each).
  // A layer painted for one kind is saved under every library set that missed it (wanted).
  // A kind waits for these reads at most LAYER_WAIT ms: on a cold load the cache's reads queue behind its writes of
  // freshly painted layers (a megabyte each), and kinds whose models were in waited 13 to 31 s for reads that all
  // missed. A read that comes later still fills its layer (PIXELS) if it has not been painted meanwhile.
  const LAYER_WAIT = 1500;
  const layerReads = new Map(), wanted = new Map(), layerKey = (n, lib) => KIT.canvasSig(n) + '|' + lib;
  async function layersIn(lib) {
    const names = new Map(); for (const L of KIT.LAYERS) if (L.sig !== null) for (const k of MAPS) if (L[k] && !RIG.PIXELS.has(L[k]) && !RIG.PIXELS_DONE.has(L[k])) names.set(L[k], L);   // (DONE: in the arrays already, let go)
    let timer = null;
    const cap = new Promise((res) => { timer = setTimeout(res, LAYER_WAIT); });
    await Promise.race([cap, Promise.all([...names.keys()].map((n) => {
      const rk = n + '|' + lib;
      // (a layer shipped ready-made and still fresh is not looked for in the cache: it is never written there)
      if (!layerReads.has(rk)) layerReads.set(rk, layerShip(names.get(n)).then((e) => e || idbGet('layers', rk).then((v) => {
        if (v && v.key === layerKey(n, lib) && v.px && v.px.length === KIT.TS * KIT.TS * 4) { if (!RIG.PIXELS.has(n) && !RIG.PIXELS_DONE.has(n)) RIG.PIXELS.set(n, v.px); }
        else (wanted.get(n) || wanted.set(n, new Set()).get(n)).add(lib);
      })));
      return layerReads.get(rk);
    }))]);
    clearTimeout(timer);
  }
  function layersOut(lib) {
    if (!useIdb) { RIG.PIXELS_NEW.clear(); RIG.dropPixels(); return; }
    for (const n of RIG.PIXELS_NEW) {
      if (shippedCanvases.has(n)) continue;
      const libs = new Set(wanted.get(n) || []); if (lib) libs.add(lib);
      for (const l of libs) idbPut('layers', n + '|' + l, { key: layerKey(n, l), px: RIG.PIXELS.get(n) });
      wanted.delete(n);
    }
    RIG.PIXELS_NEW.clear();
    RIG.dropPixels();   // (saved: what is in the arrays now can be let go, rig.js)
  }
  // ---- shipped layers (view3d/baked/layers/, dev/layers3d.js; see the head of this file)
  let manP = null;
  const manifest = () => manP || (manP = !useShip ? Promise.resolve(null) : fetch(new URL(SHIP_DIR + 'manifest.json', BASE), { cache: 'no-cache' })
    .then((r) => (r.ok ? r.json() : null)).catch(() => null).then((m) => (m && m.v === SHIP_VERSION && m.ts === KIT.TS && m.layers && Array.isArray(m.files) ? m : null)));
  // a source as the manifest hashes it: a module without its whole-line comments (as the bake hash takes it), a data
  // file by its bytes
  const fileHashes = new Map();
  function fileHash(rel) {
    if (!fileHashes.has(rel)) { const url = new URL(rel, BASE).href; fileHashes.set(rel, /\.m?js$/.test(rel) ? text(url).then((t) => (t ? sha(forHash(t)) : 'missing')) : assetHash(url)); }
    return fileHashes.get(rel);
  }
  // A registered layer's manifest entry when every painter's signature and every file it may depend on still match
  // (else null: it is painted). Checked once a layer and page.
  const shipFresh = new Map(), shipJobs = new Map(), shippedCanvases = new Set();
  let staleSay = null;
  function layerShip(L) {
    if (!useShip || !L || L.sig === null || !L.name) return Promise.resolve(null);
    if (!shipFresh.has(L.name)) shipFresh.set(L.name, (async () => {
      const m = await manifest(), e = m && m.layers[L.name];
      if (!e) return null;
      const stale = (why) => {
        stats.layers.stale.push(L.name + ' (' + why + ')');
        // (said once for all, a moment after the first: after a change to a library every layer it reaches is stale)
        if (!staleSay) staleSay = setTimeout(() => { staleSay = null; const s = stats.layers.stale; console.info('[bakery] ' + s.length + ' shipped detail layer' + (s.length > 1 ? 's are' : ' is') + ' stale and painted instead (node dev/layers3d.js --check): ' + s.slice(0, 6).join(', ') + (s.length > 6 ? ', ...' : '')); }, 3000);
        return null;
      };
      if (MAPS.some((k) => !!L[k] !== !!e.sig[k]) || !!L.alpha !== !!e.alpha) return stale('maps');
      const sigs = await Promise.all(MAPS.map((k) => (L[k] ? sha(shipSig(L[k])) : null)));
      if (MAPS.some((k, i) => L[k] && sigs[i] !== e.sig[k])) return stale('painter');
      // (e.deps: indices into m.files, [path within view3d/, its hash when the layer was written])
      const ds = e.deps.map((i) => m.files[i]); if (ds.some((d) => !d)) return stale('manifest');
      const hs = await Promise.all(ds.map((d) => fileHash(d[0]))), bad = ds.filter((d, i) => hs[i] !== d[1]).map((d) => d[0]);
      return bad.length ? stale(bad.join(', ')) : e;
    })().catch(() => null));
    return shipFresh.get(L.name);
  }
  // one map of a layer from the shipped files (null: paint it); the layer's files are decoded once, for all its maps
  function shipped(name) {
    if (!useShip) return Promise.resolve(null);
    const L = KIT.LAYERS[KIT.layerIndex(name.layer)];
    return layerShip(L).then((e) => {
      if (!e) return null;
      // (the decoded maps are let go once each of the layer's maps has been asked for: kept here, they held every
      // shipped layer's pixels for the whole game after rig.js had let go of them, PIXELS_DONE)
      let job = shipJobs.get(L.name);
      if (!job) shipJobs.set(L.name, job = { p: decodeAway(L, e), left: MAPS.filter((k) => L[k]).length });
      if (--job.left <= 0) shipJobs.delete(L.name);
      // (marked as shipped: rig.js need not keep it for the cache, PIXELS_NEW, so it can let it go once in the arrays)
      return job.p.then((maps) => { const px = (maps && maps[name.map]) || null; if (px) px.shipped = true; return px; });
    }).catch(() => null);
  }
  // decoded in a bake worker (createImageBitmap and a 2D canvas there), after the unpacking of the kinds on the screen
  // (PRIO.ship0 for a layer one of them uses), on the page when there are no workers
  function decodeAway(L, e) {
    const base = new URL(SHIP_DIR, BASE).href, url = (f) => (f ? base + f + '?v=' + e.v : null);
    const spec = { c: url(e.c), m: url(e.m), al: url(e.al), mc: e.mc, maps: MAPS.filter((k) => L[k]), ts: KIT.TS };
    const done = (maps) => {
      if (maps) { stats.layers.shipped++; for (const k of MAPS) if (L[k]) shippedCanvases.add(L[k]); } else stats.layers.stale.push(L.name + ' (unreadable)');
      return maps;
    };
    const onPage = () => decodeShipped(spec).then(done, () => done(null));
    if (pool.broken || typeof Worker === 'undefined') return onPage();
    return new Promise((res) => {
      const kinds = e.kinds || [], prio = !kinds.length || kinds.some((k) => urgentKinds.has(k)) ? PRIO.ship0 : PRIO.ship;
      const j = { job: ++pool.seq, ship: spec, prio, kinds, name: 'ship ' + L.name, resolve: (m) => res(done(m)), reject: () => res(done(null)), fallback: () => onPage().then(res) };
      pool.queue.push(j); pump();
    });
  }

  // empty the cache (kinds and layers): ?clearcache, bakery.clear()
  async function clear() {
    if (typeof indexedDB === 'undefined') return false;
    const d = dbP ? await dbP : null; if (d) d.close(); dbP = null;
    const ok = await new Promise((r) => { const q = indexedDB.deleteDatabase('ba-rig-bake'); q.onsuccess = () => r(true); q.onerror = q.onblocked = () => r(false); });
    console.info('[bakery] cache cleared' + (ok ? '' : ' (blocked: another page has it open)'));
    stats.cleared = ok; return ok;
  }
  const clearing = flags.has('clearcache') ? clear() : Promise.resolve();

  // ---- one kind
  async function get(name, spec, mod, hashP, binName = name, libP = null) {
    await clearing;
    const t0 = performance.now(), hash = await hashP, lib = libP ? await libP : 'stand', tH = performance.now();
    let D = binName ? await fromBin(binName, hash) : null, src = 'bin';
    // (the cache keeps the packed bytes, as a baked file: a structured clone of the raw arrays is several times larger
    // and was slower to read back than baking afresh)
    if (!D && useIdb) { const v = await idbGet('kinds', name); if (v && v.hash === hash && v.bytes) { try { const U = await unpackAway(v.bytes, name); if (U.v === RIG.BAKE_VERSION) { D = U; D.hash = hash; src = 'idb'; } } catch (e) { /* stale or broken: bake */ } } }
    if (!D) {
      D = await bakeInWorker(useIdb && spec ? Object.assign({ pack: true }, spec) : spec, mod, prioOf.get(name) ?? 1, name); src = 'worker';
      D.hash = hash;
      if (useIdb) { const pb = packedOf.get(D), w = (pb ? Promise.resolve(pb) : pack(D, name)).then((bytes) => { const tp = performance.now(), r = idbPut('kinds', name, { hash, bytes }); mark('idb put', name, tp); return r; }); writes.add(w); w.finally(() => writes.delete(w)); }
    }
    stats[src]++;
    const tL = performance.now();
    await layersIn(lib);
    const tY = performance.now(), kind = RIG.kindFromData(D, mod), tK = performance.now();
    mark('kindFromData', name, tY);
    const tO = performance.now(); layersOut(lib); mark('layers out', name, tO);
    kind.source = src; kind.hash = hash;
    // a model's root motion (rootMotion(clip, u) -> { x, z, yaw }: a skid's own travel and turn), for actors.js
    kind.rootMotion = mod && typeof mod.rootMotion === 'function' ? mod.rootMotion : null;
    // the detail layers it draws with, and its own painted pages among them (named '<id>.…'): a creature may paint up to
    // MAX_PAGES of its own (MODELS.md, painted pages); more is flagged
    const use = layerUse(D, name); kind.layerUse = use;
    if (use.own.length > MAX_PAGES) { const m = name + ': ' + use.own.length + ' painted pages of its own (' + use.own.join(', ') + '), over ' + MAX_PAGES; kind.issues = (kind.issues || []).concat([{ level: 'warn', msg: m }]); console.warn('[model] ' + m); }
    kind.timing = Object.assign({}, kind.timing, { source: src, ready: Math.round(performance.now() - t0), split: { hash: Math.round(tH - t0), load: Math.round(tL - tH), layers: Math.round(tY - tL), build: Math.round(tK - tY), reg: kind.timing.reg || 0 } });
    stats.ms[name] = kind.timing.ready; made.set(name, kind);
    return kind;
  }
  // ---- the order kinds are made in: at most ACTIVE at a time (hash, baked file or cache, bake, kindFromData), the
  // most urgent first: prio 0 for a kind on the screen now, 1 (the default) for preloading, in the order asked. A kind
  // asked for again more urgently moves up, its bake job too. (Without this, 75 kinds asked for at once all ran
  // together and the first ones needed came 10 to 27 s late.) A call made from inside a kind's own work (prio < 0)
  // never waits for a slot, so it cannot wait on itself.
  const ACTIVE = Math.max(6, nWorkers * 2 + 2), waiting = [], prioOf = new Map(), made = new Map();
  let active = 0, wseq = 0;
  function once(name, fn, prio = 1) {
    if (prio <= 0) urgentKinds.add(name);
    if (inflight.has(name)) {
      if (prio < (prioOf.get(name) ?? 9)) {
        prioOf.set(name, prio);
        for (const w of waiting) if (w.name === name) w.prio = prio;
        // (its bake, unpacking and layers in the pool's queue move up too)
        for (const j of pool.queue) {
          if (j.name === name && !j.bytes) j.prio = prio;
          else if (j.kind === name || (j.kinds && j.kinds.includes(name))) j.prio = Math.min(j.prio, j.bytes ? PRIO.unpack0 : j.ship ? PRIO.ship0 : PRIO.paint0);
        }
        next(); pump();
      }
      return inflight.get(name);
    }
    const p = new Promise((res, rej) => { waiting.push({ name, prio, seq: ++wseq, run: () => fn().then(res, rej) }); });
    inflight.set(name, p); prioOf.set(name, prio); p.catch(() => inflight.delete(name));
    next();
    return p;
  }
  function next() {
    while (waiting.length) {
      let bi = 0; for (let i = 1; i < waiting.length; i++) { const a = waiting[i], b = waiting[bi]; if (a.prio < b.prio || (a.prio === b.prio && a.seq < b.seq)) bi = i; }
      if (active >= ACTIVE && waiting[bi].prio >= 0) return;
      const w = waiting.splice(bi, 1)[0]; active++;
      w.run().finally(() => { active--; prioOf.delete(w.name); next(); });
    }
  }
  return {
    stats,
    // the cache writes still under way, done (a page about to close or reload)
    flush() { return Promise.all([...writes]); },
    clear,
    // a model file's kind (view3d/models/<id>.js); the page imports the module too (its meta, its detail layers)
    // options: bake-time choices a model offers (a carry style...), passed to its build and pose as `options`; each
    // set of options is a kind of its own
    // how: { hero: true } asks for the hero level (lod -1) in LOD 0's place, for a model whose meta.hero says it has
    // one (else the ordinary kind): baked lazily, the first time something asks, and cached as a kind of its own
    // how.prio: 0 for a kind wanted on the screen now, 1 (the default) for preloading (see once())
    model(id, options, how = {}) {
      stats.model++;
      const hero = !!how.hero, okO = options && Object.keys(options).length ? JSON.stringify(options) : '', ok = okO + (hero ? '#hero' : ''), name = ok ? id + '#' + ok : id;
      // (imported with the hash in the URL, here and in the worker: a module the browser cached before an edit would
      // otherwise be baked under the new hash)
      return once(name, async () => {
        const h = await modelHash(id, ok), mod = await import(new URL('models/' + id + '.js?v=' + h, BASE).href);
        if (hero && !(mod.meta && mod.meta.hero)) return this.model(id, options, { prio: -1 });
        return get(name, { id, v: h, options, hero }, mod, h, ok ? null : id, libHashes.get(id));
      }, how.prio ?? 1);
    },
    // whether view3d/models/<id>.js exists (and names itself <id>): how a kind finds its model, so a new model file
    // is drawn without a list to edit. One small fetch per kind, kept for the page's life.
    hasModel(id) {
      if (!/^[a-z0-9_]+$/i.test(id) || id === 'standin' || id === 'index') return Promise.resolve(false);
      // (meta exported as such, destructured from a maker: `export const { meta, build, pose } = make(...)`, or in an
      // export list; a file there that exports none of these is drawn as a stand-in, and says so)
      return text(new URL('models/' + id + '.js', BASE).href).then((t) => {
        if (!t) return false;
        if (/export\s+(const|let|var)\s+meta\b|export\s+(const|let|var)\s*\{[^}]*\bmeta\b[^}]*\}\s*=|export\s*\{[^}]*\bmeta\b[^}]*\}/.test(t)) return true;
        if (/^\s*(import|export)\b/m.test(t)) console.warn('[model] models/' + id + '.js exports no meta that this check can see: ' + id + ' is drawn as a stand-in');
        return false;
      });
    },
    // a stand-in's kind, made from the game kind's data
    stand(gameKind, d, bld, prio = 1) {
      stats.stand++;
      const name = 'stand-' + gameKind;
      return once(name, () => get(name, { stand: gameKind, d: d ? JSON.parse(standFields(d)) : {}, bld: !!bld }, standIn(gameKind, d, bld), standHash(gameKind, d, bld)), prio);
    },
    // for dev/bake3d.js --check: a kind's current hash, and the hash and version in its baked file (null: no file)
    async check(spec, binName) {
      const want = spec.stand ? await standHash(spec.stand, spec.d ? JSON.parse(standFields(spec.d)) : {}, spec.bld) : await modelHash(spec.id);
      let have = null, v = null;
      try { const r = await fetch(new URL('baked/' + binName + '.bin', BASE), { cache: 'no-cache' }); if (r.ok) { const D = await unpack(new Uint8Array(await r.arrayBuffer())); have = D && D.hash; v = D && D.v; } } catch (e) { have = null; }
      return { want, have, v, fresh: have === want && v === RIG.BAKE_VERSION };
    },
    // for dev/bake3d.js: the data and hash of a kind, baked fresh in a worker
    async bakeFresh(spec) {
      if (spec.stand) { const d = spec.d ? JSON.parse(standFields(spec.d)) : {}; const D = await bakeInWorker({ stand: spec.stand, d, bld: !!spec.bld }, standIn(spec.stand, d, spec.bld)); D.hash = await standHash(spec.stand, d, spec.bld); return D; }
      const h = await modelHash(spec.id), mod = await import(new URL('models/' + spec.id + '.js?v=' + h, BASE).href), D = await bakeInWorker({ id: spec.id, v: h }, mod); D.hash = h; return D;
    },
    // for dev/layers3d.js: a layer's map painted fresh in a worker (null when the worker cannot: paint it on the page),
    // the sources a kind loads (paths within view3d/), a source's hash, and the shipped layers' manifest and checks
    paint(name, reg) { return paintInWorker(name, reg); },
    async sources(name) {
      if (/^stand-/.test(name)) { const seen = new Map(); await crawl(new URL('models/standin.js', BASE).href, seen); return [...seen.keys()].map(relPath).sort(); }
      const id = name.replace(/#.*$/, ''); if (!sourcesOf.has(id)) await modelHash(id); return sourcesOf.get(id);
    },
    fileHash,
    manifest,
    layerShip,
    // (for the dev tools' timings: the kinds made so far by name, and those asked for on the screen)
    made, urgentKinds,
    dispose() { for (const w of pool.workers) w.terminate(); pool.workers.length = 0; pool.idle.length = 0; if (single === this) single = null; },
  };
}

// ---------------------------------------------------------------------------------------------- shipped layers
// The files dev/layers3d.js writes, by layer: '<layer>.c.webp' its albedo (RGB), '<layer>.m.webp' its height, roughness
// and team maps packed into the channels named by the entry's mc ({ h: 0, r: 1, team: 2 }: each is grey, and rig.js's
// detailArrays reads only one channel of each: height's red, roughness's green, team's red) and '<layer>.al.webp' the
// albedo's alpha where the layer has one (kept apart: a 2D canvas premultiplies, which would spoil the colour of
// thin pixels). Lossless or lossy, as the tool chose; decoding gives the pixels rig.js keeps (PIXELS).
export const SHIP_DIR = 'baked/layers/', SHIP_VERSION = 1;
const MAPS = ['a', 'h', 'r', 'team'];
// a canvas's painter signature (KIT.canvasSig) without the page's registration order: a model's own layer's canvas is
// named '<layer>#<index>:<fill>', and the index depends on which models a page happened to load first
export const shipSig = (canvas) => KIT.canvasSig(canvas).replace(/^([^|#]*)#\d+:/, '$1#:');
const hex = (buf, n) => [...new Uint8Array(buf)].slice(0, n).map((b) => b.toString(16).padStart(2, '0')).join('');
export const sha = async (s) => hex(await crypto.subtle.digest('SHA-256', typeof s === 'string' ? new TextEncoder().encode(s) : s), 16);
// spec: { c, m, al: urls or null, mc: { h, r, team: channel in m }, maps: the layer's maps, ts } -> { a, h, r, team }
export async function decodeShipped(spec) {
  const TS = spec.ts, n = TS * TS;
  const img = async (url) => {
    const r = await fetch(url); if (!r.ok) throw new Error(url + ': ' + r.status);
    const bm = await createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    if (bm.width !== TS || bm.height !== TS) throw new Error(url + ': ' + bm.width + ' x ' + bm.height);
    const c = new OffscreenCanvas(TS, TS), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bm, 0, 0); bm.close();
    return x.getImageData(0, 0, TS, TS).data;
  };
  const [c, m, al] = await Promise.all([spec.c, spec.m, spec.al].map((u) => (u ? img(u) : null)));
  const out = {};
  if (spec.maps.includes('a')) {
    if (!c) throw new Error('no albedo file');
    if (al) for (let i = 0; i < n; i++) c[i * 4 + 3] = al[i * 4]; else for (let i = 3; i < n * 4; i += 4) c[i] = 255;
    out.a = c;
  }
  for (const k of ['h', 'r', 'team']) {
    if (!spec.maps.includes(k)) continue;
    if (!m || spec.mc[k] === undefined) throw new Error('no ' + k + ' map');
    const p = new Uint8ClampedArray(n * 4), ch = spec.mc[k];
    for (let i = 0; i < n; i++) { const v = m[i * 4 + ch], o = i * 4; p[o] = p[o + 1] = p[o + 2] = v; p[o + 3] = 255; }
    out[k] = p;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------- baked file format
// gzip of: 'BAKB', u32 version, u32 JSON length, the JSON (the data with every typed array replaced by a reference),
// padding to 4 bytes, then the arrays. Positions are stored as 16-bit fractions of their bounding box and normals as
// signed bytes (a 4-tile building to 0.06 mm, normals to under a degree); everything else as it is.
const TYPES = { Float32Array, Uint8Array, Uint16Array, Uint32Array, Int8Array, Int16Array };
export async function pack(D, name) {
  const t0 = performance.now();
  const blobs = []; let off = 0;
  const add = (arr) => { const pad = (4 - (off % 4)) % 4; off += pad; blobs.push({ pad, arr }); const o = off; off += arr.byteLength; return o; };
  const json = JSON.stringify(D, function (key, v) {
    if (!ArrayBuffer.isView(v)) return v;
    if (key === 'position' && v instanceof Float32Array) {
      const n = v.length / 3, mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < v.length; i++) { const k = i % 3; if (v[i] < mn[k]) mn[k] = v[i]; if (v[i] > mx[k]) mx[k] = v[i]; }
      const q = new Uint16Array(v.length); for (let i = 0; i < v.length; i++) { const k = i % 3, r = mx[k] - mn[k] || 1; q[i] = Math.round((v[i] - mn[k]) / r * 65535); }
      return { $: 'Q16', o: add(q), n: v.length, mn, mx, c: n };
    }
    if (key === 'normal' && v instanceof Float32Array) { const q = new Int8Array(v.length); for (let i = 0; i < v.length; i++) q[i] = Math.round(Math.max(-1, Math.min(1, v[i])) * 127); return { $: 'N8', o: add(q), n: v.length }; }
    return { $: v.constructor.name, o: add(v), n: v.length };
  });
  const jb = new TextEncoder().encode(json), head = 12 + jb.length, hpad = (4 - (head % 4)) % 4, total = head + hpad + off;
  const out = new Uint8Array(total), dv = new DataView(out.buffer);
  out.set([66, 65, 75, 66], 0); dv.setUint32(4, 1, true); dv.setUint32(8, jb.length, true); out.set(jb, 12);
  let p = head + hpad; for (const b of blobs) { p += b.pad; out.set(new Uint8Array(b.arr.buffer, b.arr.byteOffset, b.arr.byteLength), p); p += b.arr.byteLength; }
  mark('pack', name, t0);
  return new Uint8Array(await new Response(new Blob([out]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
}
export async function unpack(gz, name) {
  const buf = new Uint8Array(await new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const t0 = performance.now();
  try { return unpackBuf(buf); } finally { mark('unpack', name, t0); }
}
function unpackBuf(buf) {
  if (buf[0] !== 66 || buf[1] !== 65 || buf[2] !== 75 || buf[3] !== 66) return null;
  const dv = new DataView(buf.buffer), jl = dv.getUint32(8, true), head = 12 + jl, base = head + (4 - (head % 4)) % 4;
  return JSON.parse(new TextDecoder().decode(buf.subarray(12, head)), (key, v) => {
    if (!v || typeof v !== 'object' || !v.$) return v;
    if (v.$ === 'Q16') { const q = new Uint16Array(buf.buffer, base + v.o, v.n), f = new Float32Array(v.n); for (let i = 0; i < v.n; i++) { const k = i % 3; f[i] = v.mn[k] + q[i] / 65535 * (v.mx[k] - v.mn[k]); } return f; }
    if (v.$ === 'N8') { const q = new Int8Array(buf.buffer, base + v.o, v.n), f = new Float32Array(v.n); for (let i = 0; i < v.n; i += 3) { const x = q[i] / 127, y = q[i + 1] / 127, z = q[i + 2] / 127, l = Math.hypot(x, y, z) || 1; f[i] = x / l; f[i + 1] = y / l; f[i + 2] = z / l; } return f; }
    const T = TYPES[v.$]; return T.from(new T(buf.buffer, base + v.o, v.n));   // a copy: aligned and its own buffer
  });
}
