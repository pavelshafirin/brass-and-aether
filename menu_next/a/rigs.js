// Everything in the vale that is a model of the new kit (view3d/kit.js, view3d/MODELS.md): the town's buildings, the
// camp, the forest's watchers, the units the Codex visits. Each kind is baked once by view3d/rig.js and drawn as one
// instanced batch per level of detail, so a street of forty houses costs the same draw call as one house.
//
// An instance is a plain object the scene may change at any time (x, y, z, yaw, clip, phase); static ones are placed
// once. Each frame: culled against the camera, given a level of detail by the height it covers on screen, and pushed
// into its batch. Shadows are cast only near the camera's target (and from one level coarser), so the far town and
// forest never enter the shadow pass.
import * as THREE from 'three';
import * as RIG from '../../view3d/rig.js';
import * as KIT from '../../view3d/kit.js';
import { pack, unpack, layerUse } from '../../view3d/bakery.js';

// The menu's own models (houses, works, the wood's watchers) baked once per browser: the bake kept in IndexedDB under a
// hash of the model's file and everything it imports, with rig.js's version, so any edit to them bakes afresh. A kept
// bake is used only if every painted layer it draws with is already on the page or travels with it (a layer is carried
// by the bake that first painted it), else it is baked again here. ?nocache skips it.
const NOCACHE = typeof location !== 'undefined' && /[?&]nocache\b/.test(location.search);
let dbP = null;
const db = () => dbP || (dbP = NOCACHE || typeof indexedDB === 'undefined' ? Promise.resolve(null) : new Promise((res) => {
  const r = indexedDB.open('ba-menu-bake', 1); r.onupgradeneeded = () => r.result.createObjectStore('kinds');
  r.onsuccess = () => res(r.result); r.onerror = () => res(null); r.onblocked = () => res(null); }));
const idb = (mode, fn) => db().then((d) => d && new Promise((res) => { try { const tx = d.transaction('kinds', mode), rq = fn(tx.objectStore('kinds')); tx.oncomplete = () => res(rq.result); tx.onerror = tx.onabort = () => res(null); } catch (e) { res(null); } }));
const texts = new Map(), IMPORT = /(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g;
const text = (u) => texts.get(u) || (texts.set(u, fetch(u, { cache: 'no-cache' }).then((r) => (r.ok ? r.text() : '')).catch(() => '')), texts.get(u));
async function crawl(u, seen) { if (seen.has(u)) return; seen.set(u, ''); const t = await text(u); seen.set(u, t); const sub = []; let m; const re = new RegExp(IMPORT.source, 'g'); while ((m = re.exec(t))) sub.push(new URL(m[1] || m[2], u).href); await Promise.all(sub.map((x) => crawl(x, seen))); }
// (the hash names each file by its path below the repository's root, never by its URL: the web server's origin and the
// folder the site is served from are not part of what a model is made of, so a bake shipped from one place is current
// in every other, GitHub Pages under /<repo>/next/ included)
const ROOT = new URL('../../', import.meta.url).href, rel = (u) => (u.startsWith(ROOT) ? u.slice(ROOT.length) : u);
const hashes = new Map(), LOADS = { busy: 0, waiting: 0 };
function srcHash(url) { return hashes.get(url) || (hashes.set(url, (async () => { const seen = new Map(); await crawl(url, seen); let a = 2166136261, b = 5381; const s = 'v' + RIG.BAKE_VERSION + [...seen.keys()].sort().map((k) => rel(k) + seen.get(k)).join('');
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = (Math.imul(b, 33) + c) | 0; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); })()), hashes.get(url)); }
// kept bakes are unpacked in two workers (unpackworker.js), so the page only builds the kind from ready arrays; where
// workers cannot start, on the page as before
let UNP = null, unpSeq = 0;
const unpWait = new Map();
function unpWorkers() {
  if (UNP === null) { try { UNP = [0, 1, 2].map(() => { const w = new Worker(new URL('./unpackworker.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => { const r = unpWait.get(e.data.id); unpWait.delete(e.data.id); if (r) e.data.err ? r[1](new Error(e.data.err)) : r[0](e.data); }; return w; }); } catch (e) { UNP = false; } }
  return UNP;
}
// a kept bake looked for, checked and read wholly in a worker (unpackworker.js 'load'): { h, D } (D null: none kept, or
// an old one), or null where workers cannot start. Each model file's kinds go to one worker, which then reads that
// file and its imports once.
function loadOff(key, src) {
  const W = unpWorkers(); if (!W) return Promise.resolve(null);
  let k = 0; for (let i = 0; i < src.length; i++) k = (k * 31 + src.charCodeAt(i)) | 0;
  const id = ++unpSeq, w = W[Math.abs(k) % W.length];
  return new Promise((ok, no) => { unpWait.set(id, [ok, no]); w.postMessage({ id, op: 'load', key, src, ver: RIG.BAKE_VERSION, nocache: NOCACHE }); }).catch(() => null);
}
function unpackOff(bytes) {
  unpWorkers();
  if (!UNP) return unpack(bytes);
  const id = ++unpSeq, w = UNP[id % UNP.length], u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return new Promise((ok, no) => { unpWait.set(id, [ok, no]); w.postMessage({ id, gz: u8 }, [u8.buffer]); }).then((r) => r.D).catch(() => null);
}
// The menu's own models are baked in a worker of their own (bakeworker.js) when this browser has no kept bake of them, as
// view3d's bakery does for the game's: forty of them baked on the page made a first visit's start-up a run of one- and
// two-second stalls. (As many workers as the machine has cores to spare, up to six: a first visit's town is thirty
// kinds, and three workers left it waiting.) Where the worker cannot start or fails, on the page.
let BAKER = null, bakeSeq = 0;
// (one queue for all of them, each job to the first worker free: dealt out in turn, a slow model held the kinds queued
// behind it while other workers stood idle)
const bakeQ = [];
function bakeNext() {
  for (const w of BAKER) { if (w.job || !bakeQ.length) continue; const j = w.job = bakeQ.shift(); w.postMessage({ id: j.id, src: j.src, key: j.key }); }
}
function bakeOff(src, key) {
  if (BAKER === null) { try { BAKER = Array.from({ length: Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 2)) }, () => {
    const w = new Worker(new URL('./bakeworker.js', import.meta.url), { type: 'module' });
    const done = (D) => { const j = w.job; w.job = null; if (j) j.ok(D); bakeNext(); };
    w.onmessage = (e) => { const j = w.job; done(e.data.err ? (console.warn('rigs: bake worker failed for ' + (j && j.key) + ', baking here: ' + e.data.err), null) : e.data.D); };
    w.onerror = (e) => { console.warn('rigs: a bake worker stopped: ' + (e && e.message)); done(null); };
    return w; }); } catch (e) { BAKER = false; } }
  if (!BAKER || !src) return Promise.resolve(null);
  const id = ++bakeSeq; return new Promise((ok) => { bakeQ.push({ id, src, key, ok }); bakeNext(); });
}
async function cachedKind(key, m, src) {
  const off = await loadOff(key, src);
  const h = off ? off.h : (await srcHash(src)) + '|' + key, v = off ? (off.D ? { h, D: off.D } : null) : await idb('readonly', (s) => s.get(key));
  if (v && v.h === h) { try { const D = v.D || await unpackOff(v.bytes), ok = () => layerUse(D, key).all.every((n) => KIT.layerIndex(n) >= 0 || (D.layerPix && D.layerPix[n]));
    // (a layer this bake draws with but another carries: wait while other kinds still loading might bring it)
    if (D && D.v === RIG.BAKE_VERSION && !ok()) { LOADS.waiting++; const t = performance.now(); while (!ok() && LOADS.waiting < LOADS.busy && performance.now() - t < 5000) await new Promise((r) => setTimeout(r, 30)); LOADS.waiting--; }
    if (D && D.v === RIG.BAKE_VERSION && ok()) { const kd = RIG.kindFromData(D, m); kd.source = 'idb'; return kd; } } catch (e) { /* (unreadable: baked again) */ } }
  const t0 = performance.now(), D = (await bakeOff(src, key)) || RIG.bakeData(m);
  pack(D).then((bytes) => idb('readwrite', (s) => s.put({ h, bytes }, key)));
  const kd = RIG.kindFromData(D, m); kd.ms = Math.round(performance.now() - t0); kd.source = 'page'; return kd;
}

// (window.SLOW, where a page keeps it: every piece of this file's work that held the page over 30 ms, for the start-up
// measurements: what the gaps between frames were)
const slow = (what, t0) => { const ms = performance.now() - t0; if (ms > 30 && self.SLOW) self.SLOW.push([what, Math.round(t0), Math.round(ms)]); };
const LOD0_PX = 260, LOD2_PX = 70, HYST = 0.15;

// Lit windows: the kit lights every pane at night. A town at dusk has some rooms lit and most not, in different
// lamps: each window (its glass found by the night glow, grouped by where it is) keeps its light with chance `frac`,
// warmer or paler, and the rest go almost dark.
function litWindows(kd, frac, seed) {
  let a = seed * 9301 + 49297;
  const rnd = () => { a = (a * 9301 + 49297) % 233280; return a / 233280; };
  const pick = new Map();
  for (const L of kd.lods) for (const g of [L.opaque, L.blend]) {
    if (!g) continue;
    const P = g.attributes.position.array, M = g.attributes.aMisc, E = g.attributes.aEmi, n = M.count;
    for (let i = 0; i < n; i++) {
      if (M.array[i * 4 + 2] === 0) continue;
      const key = Math.round(P[i * 3] / 0.3) + ':' + Math.round(P[i * 3 + 1] / 0.3) + ':' + Math.round(P[i * 3 + 2] / 0.3);
      let k = pick.get(key);
      if (!k) pick.set(key, k = rnd() < frac ? [0.55 + rnd() * 0.7, rnd()] : [0.04 + rnd() * 0.05, 0]);
      M.array[i * 4 + 2] = Math.min(255, Math.round(M.array[i * 4 + 2] * k[0]));
      if (k[1] > 0.7) { E.array[i * 4] = 255; E.array[i * 4 + 1] = 150; E.array[i * 4 + 2] = 70; }
    }
    M.needsUpdate = true; E.needsUpdate = true;
  }
}

export function makeRigs(stage, o = {}) {
  const root = new THREE.Group(), shadowRoot = new THREE.Group(); root.name = 'rigs'; shadowRoot.name = 'rig-shadows';
  stage.scene.add(root, shadowRoot);
  RIG.attachShadows(stage, [shadowRoot]);
  // (o.detail: the room the detail arrays are made with from the first kind on, rig.js reserveDetail: an array outgrown is
  // made anew and sent whole, 250 to 290 MB in one frame, 0.4 to 0.5 s, when the Codex's kinds were readied or shown)
  if (o.detail) RIG.reserveDetail(o.detail);
  const kinds = new Map(), pending = new Map(), list = [], fromBakery = new Set();
  const frustum = new THREE.Frustum(), _m = new THREE.Matrix4(), _s = new THREE.Sphere(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
  const teams = new Map(), team = (c) => { let t = teams.get(c); if (!t) teams.set(c, t = new THREE.Color(c)); return t; };
  const st = { tris: 0, calls: 0, sTris: 0, sCalls: 0, drawn: 0, shadows: 0, kinds: 0, bakeMs: 0 };
  // Once the first picture is up (live()), a kind that arrives afterwards fades in over FADE ms (its instances' opacity,
  // which the batches draw dithered) and casts its shadow from halfway, instead of appearing in one frame: the page no
  // longer waits for every kind before its first picture, and nothing pops.
  let liveAt = 0; const FADE = 900;

  // a kind from a model module (or a promise of one); opt.scale draws it larger (units: the game's 1.15)
  function load(key, mod, opt = {}) {
    if (kinds.has(key)) return Promise.resolve(kinds.get(key));
    if (pending.has(key)) return pending.get(key);
    // opt.kind: a function giving the ready kind (the bakery's: baked off the page and cached). The bakery hands out one
    // kind per model, so a second key drawing the same model at another scale bakes its own copy here instead
    const shared = opt.kind && opt.kindId && fromBakery.has(opt.kindId), tq = performance.now(); LOADS.busy++;
    if (opt.kind && opt.kindId) fromBakery.add(opt.kindId);
    const p = (opt.kind && !shared ? opt.kind().catch((e) => { console.warn('rigs: bakery failed for ' + key + ', baking here', e); return null; }) : Promise.resolve(null)).then((kd0) => kd0 ? [kd0, null] : Promise.resolve(typeof mod === 'function' ? mod() : mod).then((m) => [null, m])).then(([kd0, m]) => {
      const t0 = performance.now();
      return (kd0 ? Promise.resolve(kd0) : opt.src ? cachedKind(key, m, opt.src) : Promise.resolve(RIG.bakeKind(m))).then((kd) => {
      st.bakeMs += performance.now() - t0; const ts = performance.now();
      if (o.patch) for (const mt of Object.values(RIG.kindMaterials(kd))) o.patch(mt);
      if (opt.lit != null) litWindows(kd, opt.lit, opt.seed || 1);
      RIG.setDrawScale(kd, opt.scale || 1);
      const K = { key, kind: kd, main: [], shad: [], lights: kd.lights, emitters: kd.emitters, px: opt.lodPx || [LOD0_PX, LOD2_PX] };
      // (o.lean, the Medium tier: a building is never drawn at its finest level, which then is never made or uploaded;
      // its middle level stands in close up. A building's finest level is most of its geometry.)
      // (opt.lazy0: a kind seen only now and then, one at a time (the Codex's): its batches are made when it is first shown
      // or readied (need0) and kept from then on, hidden and empty, costing nothing to draw. Given back when another kind
      // was shown (drop0), every visit made them anew and sent its geometry to the graphics card again in the frame that
      // first drew it: a second visit as slow as the first. The Codex's 62 kinds' geometry on the card is about
      // 100 MB, menu_next/a/README.md)
      // (o.auto0: on High a building's finest level is made when one of its instances first comes close enough to want it,
      // and given back a few seconds after the last has gone: most of the town is seen from afar from most stops)
      // (on Medium, lean, every unit's finest level is made the same way: the town's figures are seen close at one stop or two)
      const auto = !!o.auto0 && !opt.lazy0 && (o.lean ? K.px[0] < 700 : K.px[0] >= 700);
      const skip0 = (o.lean && K.px[0] >= 700) || auto; K.px0 = K.px; if (skip0) K.px = [Infinity, K.px[1]]; K.lazy = auto; K.auto = auto; K.t0 = 0; K.skip0 = skip0;
      K.whole = !!opt.lazy0;
      if (!K.whole) build(K);
      slow('kind ' + key, ts); if (self.KINDT) self.KINDT.push([key, Math.round(performance.now()), RIG.SHARED && RIG.SHARED.uDetA && RIG.SHARED.uDetA.value ? RIG.SHARED.uDetA.value.userData.layers : -1]);
      K.born = liveAt ? performance.now() : 0;
      kinds.set(key, K); st.kinds = kinds.size; kd.wall = Math.round(performance.now() - tq); kd.cpu = Math.round(performance.now() - t0);
      return K;
    }); }).finally(() => { pending.delete(key); LOADS.busy--; });
    pending.set(key, p);
    return p;
  }

  // place an instance: { x, y, z, yaw, team (hex), clip, phase (0..1, or null: from the clock), rate (clip speed),
  // bits, seed, shadow (false: never casts), lod (a fixed level), hidden }. Returns it, to move or hide later.
  function add(key, i) {
    const inst = Object.assign({ key, x: 0, y: 0, z: 0, yaw: 0, team: 0x2e5cb8, clip: 'idle', phase: null, rate: 1, bits: 0, seed: Math.random(), shadow: true, lodNow: -1, hidden: false, op: 1 }, i);
    inst.tc = team(inst.team);
    list.push(inst);
    return inst;
  }
  // a static instance's lights and smoke in the world (rest pose), for the page's own glows and smoke
  function worldOf(K, inst, e) {
    const kd = K.kind, ds = kd.drawScale || 1;
    _w.set(...(e.pos || [0, 0, 0])).applyMatrix4(kd.rest[e.b]).multiplyScalar(ds);
    const s = Math.sin(inst.yaw), c = Math.cos(inst.yaw);
    return { x: inst.x + _w.x * c + _w.z * s, y: inst.y + _w.y, z: inst.z - _w.x * s + _w.z * c };
  }

  function update(now, camera, shadowAt, shadowR) {
    const t0 = performance.now();
    _m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(_m);
    const H = stage.renderer.domElement.height, ppu = H / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / (camera.zoom || 1);
    for (const K of kinds.values()) { for (const b of K.main) b.begin(); for (const b of K.shad) b.begin(); }
    RIG.setTime(now); RIG.setNight(o.night ? o.night() : 0.6);
    let drawn = 0, shadows = 0;
    for (const a of list) {
      // (cx: left out while the Codex looks past it at its subject, muster.js)
      // (n-menu-c hook: fade, 0..1, what the Codex's line of sight is fading out, muster.js / fade.js)
      const K = kinds.get(a.key); if (!K || a.hidden || a.cx || !K.main.length || (a.fade != null && a.fade < 0.02)) continue;
      const kd = K.kind, B = kd.bound, ds = kd.drawScale || 1;
      _s.center.set(a.x, a.y + B.sphere.y * ds, a.z); _s.radius = B.sphere.r * ds;
      const inView = frustum.intersectsSphere(_s);
      let inShadow = false;
      if (a.shadow && shadowAt) { const dx = a.x - shadowAt.x, dz = a.z - shadowAt.z; inShadow = dx * dx + dz * dz < (shadowR + _s.radius) * (shadowR + _s.radius); }
      if (!inView && !inShadow) continue;
      const dist = Math.max(0.1, _v.copy(_s.center).distanceTo(camera.position)), px = _s.radius * 2 * ppu / dist;
      let lod = a.lod != null ? a.lod : a.lodNow;
      if (K.auto && inView && px > K.px0[0]) { if (!K.has0) { need0(a.key); if (a.lod == null) lod = -1; } K.t0 = t0; }
      if (a.lod == null) {
        const [P0, P2] = K.px;
        if (lod < 0) lod = px > P0 ? 0 : px > P2 ? 1 : 2;
        else if (lod === 0 && px < P0 * (1 - HYST)) lod = 1;
        else if (lod === 1 && px > P0 * (1 + HYST)) lod = 0;
        else if (lod === 1 && px < P2 * (1 - HYST)) lod = 2;
        else if (lod === 2 && px > P2 * (1 + HYST)) lod = 1;
        a.lodNow = lod;
      }
      const c = kd.clips[a.clip] ? a.clip : 'idle', ci = kd.clips[c];
      const ph = a.phase != null ? a.phase : ((now * a.rate / ci.dur + a.seed * 7) % 1);
      const fr = RIG.frameOf(kd, c, ph);
      // (clip2, mix: a second clip blended over the first, by weight; its phase runs with the clock)
      const c2 = a.clip2 && a.mix > 0.001 && kd.clips[a.clip2] ? a.clip2 : null, fr2 = c2 ? RIG.frameOf(kd, c2, (now * a.rate / kd.clips[c2].dur + a.seed * 7) % 1) : fr, wb = c2 ? a.mix : 0;
      const fk = (K.born ? Math.min(1, (t0 - K.born) / FADE) : 1) * (a.fade == null ? 1 : a.fade);
      if (inView) { K.main[lod].push(a.x, a.y, a.z, a.yaw, fr, fr2, wb, a.bits, a.tc, a.op * fk, 1, 0, 0, a.seed, a.ch || null); drawn++; }
      if (inShadow && fk > 0.5) { K.shad[Math.min(2, lod + 1)].push(a.x, a.y, a.z, a.yaw, fr, fr2, wb, a.bits, a.tc, 1, 1, 0, 0, a.seed, a.ch || null); shadows++; }
    }
    let tris = 0, calls = 0, sTris = 0, sCalls = 0;
    for (const K of kinds.values()) if (K.auto && K.has0 && t0 - K.t0 > 6000) drop0(K.key);
    for (const K of kinds.values()) {
      for (const b of K.main) { b.end(); if (b.count) { tris += b.tris * b.count; calls += b.meshes.length; } }
      for (const b of K.shad) { b.end(); if (b.count) { sTris += b.tris * b.count; sCalls += b.meshes.length; } }
    }
    Object.assign(st, { tris, calls, sTris, sCalls, drawn, shadows, ms: performance.now() - t0 });
  }
  // Make the given kinds ready to draw before they are first seen: each of their batches given one instance out of
  // sight, the scene's programs for them compiled at once (compileAsync is no help: Firefox runs it on the main thread
  // all the same and it froze the page for tens of seconds; warm is called where a short block is acceptable, behind the
  // loading cover or for a kind the Codex has just asked for), then one frame drawn
  // into a tiny target so their buffers and textures are uploaded. The next update() empties the batches again.
  // (Without it the Codex's first view of the parade stalled for up to two seconds while forty kinds were readied.)
  async function warm(keys, scene, camera) {
    const Ks = keys.map((k) => kinds.get(k)).filter(Boolean); if (!Ks.length) return;
    const fill = () => { for (const K of Ks) for (const b of new Set([...K.main, ...K.shad])) { b.begin(); b.push(0, -500, 0, 0, 0, 0, 0, 0, team(0x3a5a8c), 1, 1, 0, 0, 0, null); b.end(); } };
    const r = stage.renderer; fill();
    r.compile(scene, camera);
    fill();
    const rt = new THREE.WebGLRenderTarget(4, 4), prev = r.getRenderTarget();
    r.setRenderTarget(rt); r.render(scene, camera); r.setRenderTarget(prev); rt.dispose();
  }
  // a kind's batches: every level, or (skip0) all but the finest, the middle level standing in for it
  function build(K) {
    for (let l = K.skip0 ? 1 : 0; l < 3; l++) { K.main[l] = RIG.makeBatch(K.kind, l, 'main', 8); K.shad[l] = RIG.makeBatch(K.kind, l, 'shadow', 8); root.add(K.main[l].group); shadowRoot.add(K.shad[l].group); }
    if (K.skip0) { K.main[0] = K.main[1]; K.shad[0] = K.shad[1]; }
  }
  function need0(key) { const ts = performance.now(); need0_(key); slow('need0 ' + key, ts); }
  function need0_(key) {
    const K = kinds.get(key); if (!K) return;
    if (K.whole) { if (!K.main.length) { build(K); for (const a of list) if (a.key === key) a.lodNow = -1; } return; }
    if (!K.lazy || K.has0) return;
    K.main[0] = RIG.makeBatch(K.kind, 0, 'main', 8); K.shad[0] = RIG.makeBatch(K.kind, 0, 'shadow', 8); root.add(K.main[0].group); shadowRoot.add(K.shad[0].group);
    K.px = K.px0; K.has0 = true; for (const a of list) if (a.key === key) a.lodNow = -1;
  }
  function drop0(key) {
    const K = kinds.get(key); if (!K) return;
    if (K.whole) return;   // (kept: see lazy0 in load)
    if (!K.has0) return;
    for (const b of [K.main[0], K.shad[0]]) { b.group.removeFromParent(); for (const m of b.meshes || b.group.children) m.geometry.dispose(); }
    K.main[0] = K.main[1]; K.shad[0] = K.shad[1]; K.px = [Infinity, K.px0[1]]; K.has0 = false; for (const a of list) if (a.key === key) a.lodNow = -1;
  }
  // every kind asked for so far, loaded (and any asked for while waiting)
  async function settled() { while (pending.size) await Promise.all([...pending.values()].map((p) => p.catch(() => null))); }
  return { load, add, update, worldOf, warm, settled, need0, drop0, kinds, list, live: () => { liveAt = liveAt || performance.now(); }, stats: () => Object.assign({ instances: list.length }, st), root };
}
