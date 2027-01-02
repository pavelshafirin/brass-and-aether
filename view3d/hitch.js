// The hitch recorder (dev only: loaded by view3d/index.js when the page's address has ?hitch; nothing of it runs
// otherwise). It answers "why did that frame take so long?" from inside the page: every gap between two animation
// frames over GAP ms is kept with what ran in it, by phase, and memory is sampled every few seconds.
//
// How it sees the phases without code spread through the game: it wraps functions from outside. game.js's top-level
// functions are properties of the window, so replacing window.frame (say) changes what the game itself calls; the 3D
// view's parts are objects whose methods index.js calls through the object (S.actors.sync...), so those are wrapped
// in place when the view is built (attach). Work that is not a wrapped function shows up as what it is not: the gap
// less everything accounted for.
//   phases     wrapped calls, by name (nested calls are kept under their own names too, so the parts of a frame show)
//   gl         texture and buffer uploads (bytes and the main thread's time in the call), mipmap generation, shader
//              compiles and program links, read-backs; three.js's program count before and after
//   workers    messages from every worker made after this loads (the bake pool, the terrain and environment workers)
//              and from the simulation (onMsg, with the snapshot's text length), with the handler's time
//   bake       view3d/bakery.js's own trace (globalThis.BAKE_TRACE): unpacking, kindFromData, detail layers, cache writes
//   heap       performance.memory where the browser has it (Chromium): a drop of more than 2 MB between frames is taken
//              as a garbage collection, with its size; Firefox has no such measure (dev/hitch3d.js reads its GC log)
//   longtask   PerformanceObserver 'longtask' entries where supported (Chromium; Firefox has none)
// window.HITCH.report() returns everything as plain data (dev/hitch3d.js reads it); HITCH.reset() starts again.
// (?hitchgap=33 keeps the gaps over 33 ms too: a frame missed at 30 fps; the scenario runs of dev/hitch3d.js use it)
const GAP = +(new URLSearchParams(location.search).get('hitchgap') || 50);
const now = () => performance.now();
// the page's classic-script globals (let / const: not properties of the window), read by name in the global scope
const glob = (name) => { try { return (0, eval)(name); } catch (e) { return undefined; } };
const R = {
  t0: now(), frames: 0, gaps: [], hist: [0, 0, 0, 0, 0, 0], longtasks: [], samples: [], totals: {}, glTot: {}, glBy: {}, bufBy: {}, msgTot: {},
  snapGaps: [], lastSnap: 0, programs: 0, label: '', progSeen: new Set(), progList: [], counts: { over50: 0, over100: 0, over200: 0, over500: 0 },
};
// what ran since the last animation frame
let cur = newBin(), depth = 0;
function newBin() { return { ph: {}, gl: { up: 0, upMs: 0, upN: 0, mip: 0, mipMs: 0, compile: 0, link: 0, linkMs: 0, read: 0, readMs: 0, statusMs: 0 }, msg: {}, top: 0, heapDrop: 0, bake: [] }; }
function addPh(name, ms, self = ms) {
  const p = cur.ph[name] || (cur.ph[name] = [0, 0, 0]); p[0] += ms; p[1]++; p[2] += self;
  const t = R.totals[name] || (R.totals[name] = [0, 0, 0, 0]); t[0] += ms; t[1]++; if (ms > t[2]) t[2] = ms; t[3] += self;
}

// a function that times itself under `name` (and counts toward the frame's accounted time when not nested)
// (each call's own time, less the wrapped calls inside it, is kept too: the cause of a long frame is the phase whose
// own time was largest, not the frame function that contains everything)
const kids = [], names = [];
export function wrap(fn, name) {
  if (typeof fn !== 'function' || fn.__hitch) return fn;
  const w = function (...a) {
    const t = now(); depth++; kids.push(0); names.push(name);
    try { return fn.apply(this, a); } finally { depth--; names.pop(); const ms = now() - t, k = kids.pop(); if (kids.length) kids[kids.length - 1] += ms; addPh(name, ms, ms - k); if (!depth) cur.top += ms; }
  };
  w.__hitch = true; w.__orig = fn;
  return w;
}
function wrapIn(obj, key, name) { if (obj && typeof obj[key] === 'function') obj[key] = wrap(obj[key], name || key); }

// ---- the game page's own functions (classic script globals)
const PAGE = ['onMsg', 'snapIn', 'frame', 'frameWork', 'frameShow', 'frameScreen', 'drawMinimap', 'minimapBase', 'renderTop', 'renderPanel', 'renderGroups', 'renderQuick', 'renderCard',
  'onMouseMove', 'entAt', 'applyFog', 'handleEvent', 'sfxAt', 'showMsg', 'clockStep', 'walked', 'onSnap', 'computeFog', 'fogPictures', 'refreshBloom', 'decodeBloom',
  'startGame', 'paintTerrain', 'terrainWorker', 'hudTheme', 'coopStart', 'computeBlocked'];
function wrapPage() {
  for (const k of PAGE) if (typeof window[k] === 'function' && !window[k].__hitch) { try { window[k] = wrap(window[k], 'page.' + k); } catch (e) { /* not writable */ } }
  for (const [o, ks, p] of [[glob('SNAPENTS'), ['take', 'place', 'whole'], 'snapents.'], [glob('SFX'), ['at', 'play', 'death'], 'sfx.'], [glob('MUSIC'), ['excite', 'tick', 'update'], 'music.'], [glob('TRACKS'), ['update', 'draw', 'frame', 'fromSnap'], 'tracks.'], [glob('OV'), ['prebakeKinds', 'bakeAhead'], 'ov.'], [glob('V3B'), ['gameStart'], 'v3b.'], [glob('R'), ['minimap'], 'R.']]) if (o) for (const k of ks) wrapIn(o, k, p + k);
  // the simulation's messages: the socket's handler (JSON.parse and onMsg), with the text's length, and the time since
  // the last snapshot (a late one: the simulation's tick, or this page's thread, held it)
  const ws = glob('ws');
  if (ws && ws.onmessage && !ws.onmessage.__hitch) {
    const f = ws.onmessage;
    ws.onmessage = Object.assign(function (ev) {
      const t = now(), d = ev.data, n = typeof d === 'string' ? d.length : 0, snap = typeof d === 'string' && d.startsWith('{"t":"s"');
      depth++; kids.push(0);
      try { return f.call(this, ev); } finally {
        depth--; const ms = now() - t, k = kids.pop(); if (!depth) cur.top += ms;
        const key = snap ? 'sim snapshot' : 'sim message';
        addPh(key, ms, ms - k);
        const m = cur.msg[key] || (cur.msg[key] = [0, 0, 0]); m[0]++; m[1] += n; m[2] += ms;
        const M = R.msgTot[key] || (R.msgTot[key] = [0, 0, 0, 0]); M[0]++; M[1] += n; M[2] += ms; if (n > M[3]) M[3] = n;
        if (snap) { if (R.lastSnap) { const G = glob('G'); R.snapGaps.push([G ? G.tick | 0 : -1, Math.round(t - R.lastSnap), Math.round(t - R.t0)]); } R.lastSnap = t; if (R.snapGaps.length > 20000) R.snapGaps.splice(0, 10000); }
      }
    }, { __hitch: true });
  }
}

// ---- workers made from now on: their messages timed (the handler, and the message's size where it can be told)
function sizeOf(d, k = 0) {
  if (d == null || k > 4) return 0;
  if (typeof d === 'string') return d.length * 2;
  if (ArrayBuffer.isView(d)) return d.byteLength;
  if (d instanceof ArrayBuffer) return d.byteLength;
  if (Array.isArray(d)) { let s = 0; for (let i = 0; i < Math.min(d.length, 64); i++) s += sizeOf(d[i], k + 1); return d.length > 64 ? s * d.length / 64 : s; }
  if (typeof d === 'object') { let s = 0; for (const v of Object.values(d)) s += sizeOf(v, k + 1); return s; }
  return 8;
}
function wrapWorkers() {
  const W = globalThis.Worker; if (!W || W.__hitch) return;
  const label = (u) => { const s = String(u).split('?')[0].split('/').pop(); return 'worker ' + s; };
  const H = class extends W {
    constructor(u, o) { super(u, o); this.__label = label(u); }
    set onmessage(fn) { super.onmessage = typeof fn === 'function' ? timed(fn, this.__label) : fn; }
    get onmessage() { return super.onmessage; }
    addEventListener(type, fn, o) { return super.addEventListener(type, type === 'message' && typeof fn === 'function' ? timed(fn, this.__label) : fn, o); }
  };
  H.__hitch = true;
  globalThis.Worker = H;
}
function timed(fn, name) {
  return function (ev) {
    const t = now(); depth++; kids.push(0);
    let n = 0;
    try { n = sizeOf(ev.data); return fn.call(this, ev); } finally {
      depth--; const ms = now() - t, k = kids.pop(); if (!depth) cur.top += ms; addPh(name, ms, ms - k);
      const m = cur.msg[name] || (cur.msg[name] = [0, 0, 0]); m[0]++; m[1] += n; m[2] += ms;
      const M = R.msgTot[name] || (R.msgTot[name] = [0, 0, 0, 0]); M[0]++; M[1] += n; M[2] += ms; if (n > M[3]) M[3] = n;
    }
  };
}

// ---- WebGL: uploads, mipmaps, compiles, links, read-backs (time in the call on this thread; the GPU's own work is
// not seen here, only when a later call waits for it)
const UP = { texImage2D: 1, texSubImage2D: 1, texImage3D: 1, texSubImage3D: 1, compressedTexImage2D: 1, compressedTexSubImage2D: 1, bufferData: 2, bufferSubData: 2 };
function bytesOfUp(name, a) {
  // (bufferSubData(target, offset, array, start, count): a range of the array, not all of it)
  if (name === 'bufferSubData' && a[2] && a[2].BYTES_PER_ELEMENT) return (typeof a[4] === 'number' && a[4] > 0 ? a[4] : a[2].length - (a[3] || 0)) * a[2].BYTES_PER_ELEMENT;
  // (texSubImage2D(target, level, x, y, w, h, format, type, array, offset): a block of the array, sent with a row
  // length; counting the whole array made the fog's 16-tile blocks look like the whole texture each time)
  if (name === 'texSubImage2D' && a.length >= 9 && ArrayBuffer.isView(a[8]) && typeof a[4] === 'number') {
    const ch = { 0x1903: 1, 0x8227: 2, 0x1907: 3, 0x1908: 4 }[a[6]] || 4;
    return Math.min(a[8].byteLength, a[4] * a[5] * ch * a[8].BYTES_PER_ELEMENT);
  }
  for (let i = a.length - 1; i >= 0; i--) { const v = a[i]; if (v && (ArrayBuffer.isView(v) || v instanceof ArrayBuffer)) return v.byteLength; if (v && v.width && v.height && typeof v !== 'number') return v.width * v.height * 4; }
  // (bufferData with a size only allocates: nothing crosses to the GPU; scenery.js's pools are made and grown so)
  return 0;
}
let glDone = null;
function wrapGL(gl) {
  if (!gl || glDone === gl) return; glDone = gl;
  for (const k of Object.keys(UP)) {
    const f = gl[k]; if (typeof f !== 'function') continue;
    gl[k] = function (...a) { const t = now(); try { return f.apply(gl, a); } finally { const ms = now() - t, b = bytesOfUp(k, a); cur.gl.up += b; cur.gl.upMs += ms; cur.gl.upN++; const T = R.glTot[k] || (R.glTot[k] = [0, 0, 0]); T[0]++; T[1] += b; T[2] += ms;
      // (and by the wrapped call it came from)
      const w = k + ' in ' + (names[names.length - 1] || '-'), P = R.glBy[w] || (R.glBy[w] = [0, 0, 0]); P[0]++; P[1] += b; P[2] += ms;
      // (buffers by the size of the array behind them: a size often names its owner, e.g. 4096 x 4 floats)
      if (UP[k] === 2) { const arr = a[2] && a[2].BYTES_PER_ELEMENT ? a[2] : a[1]; const z = k + ' ' + (arr && arr.BYTES_PER_ELEMENT ? arr.constructor.name + '[' + arr.length + ']' : String(arr)); const Z = R.bufBy[z] || (R.bufBy[z] = [0, 0]); Z[0]++; Z[1] += b; }
      // (this frame's large ones by kind and size, kept with a gap: what a big frame sent)
      if (b > 262144) { const z = k + ' ' + (UP[k] === 2 ? ((a[2] && a[2].BYTES_PER_ELEMENT ? a[2] : a[1]) || {}).constructor.name + '[' + (((a[2] && a[2].BYTES_PER_ELEMENT ? a[2] : a[1]) || {}).length) + ']' : ''), B = cur.big || (cur.big = {}); B[z] = (B[z] || 0) + b; } } };
  }
  const time = (k, field, msField) => { const f = gl[k]; if (typeof f !== 'function') return; gl[k] = function (...a) { const t = now(); try { return f.apply(gl, a); } finally { const ms = now() - t; cur.gl[field]++; if (msField) cur.gl[msField] += ms; const T = R.glTot[k] || (R.glTot[k] = [0, 0, 0]); T[0]++; T[2] += ms; } }; };
  time('generateMipmap', 'mip', 'mipMs'); time('compileShader', 'compile', null); time('linkProgram', 'link', 'linkMs'); time('readPixels', 'read', 'readMs');
  // (a program's link status is read the first time it is used: that is where a lazy compile's wait shows)
  const gp = gl.getProgramParameter, gs = gl.getShaderParameter;
  gl.getProgramParameter = function (...a) { const t = now(); try { return gp.apply(gl, a); } finally { const ms = now() - t; cur.gl.statusMs += ms; const T = R.glTot.programStatus || (R.glTot.programStatus = [0, 0, 0]); T[0]++; T[2] += ms; } };
  gl.getShaderParameter = function (...a) { const t = now(); try { return gs.apply(gl, a); } finally { const ms = now() - t; cur.gl.statusMs += ms; const T = R.glTot.shaderStatus || (R.glTot.shaderStatus = [0, 0, 0]); T[0]++; T[2] += ms; } };
}

// ---- the 3D view's parts (index.js calls attach(S) when it has built them, attachStage(stage) at once)
let S = null, gpuMem = null, RIGm = null, bakeryM = null;
export function attachStage(stage) {
  wrapGL(stage.renderer.getContext());
  wrapIn(stage, 'render', 'v3.stage.render');
  wrapIn(stage, 'fitShadow', 'v3.stage.fitShadow');
  wrapIn(stage, 'setTier', 'v3.stage.setTier');
}
export function attach(s) {
  S = s;
  wrapPage();
  for (const [o, ks, p] of [
    [s.actors, ['sync', 'update', 'event', 'preload'], 'v3.actors.'], [s.fx, ['sync', 'update', 'event', 'fields', 'track'], 'v3.fx.'],
    [s.scenery, ['update', 'setBloom', 'bloomGrow', 'setTier', 'prebuild'], 'v3.scenery.'], [s.overlay, ['update', 'drawScreen', 'placing'], 'v3.overlay.'],
    [s.terrain, ['setBloom', 'setWear', 'bloomTick', 'setBloomSources'], 'v3.terrain.'], [s.fog, ['update'], 'v3.fog.'],
  ]) if (o) for (const k of ks) wrapIn(o, k, p + k);
}
export function attachV3(V3) { for (const k of ['frame', 'frameA', 'frameB', 'event', 'pickEnt', 'fields', 'toWorld']) wrapIn(V3, k, 'v3.' + k); }
// (for dev/hitch3d.js --stress: a quality step forced from outside)
export function setTier(name) { if (S && S.stage) { S.stage.setTier(name); return S.stage.tierName; } return null; }
export function modules(m) { gpuMem = m.gpuMemory; RIGm = m.RIG; bakeryM = m.bakery; }

// ---- geometries given back (dispose) in play, by who gave them back: one drawn again after that is sent to the GPU
// whole once more (bufferData), so a geometry disposed and remade every few frames shows here
import * as THREE from 'three';
{
  const d = THREE.BufferGeometry.prototype.dispose;
  THREE.BufferGeometry.prototype.dispose = function () {
    try {
      let b = 0; for (const k in this.attributes) b += this.attributes[k].array ? this.attributes[k].array.byteLength : 0;
      if (this.index) b += this.index.array.byteLength;
      const at = (new Error().stack || '').split('\n').slice(1, 4).map((l) => l.replace(/^.*\/(view3d\/)?/, '').replace(/\?v=[^:]*/, '')).join(' < ');
      const D = R.disposed || (R.disposed = {}), e = D[at] || (D[at] = [0, 0]); e[0]++; e[1] += b;
    } catch (e) { /* */ }
    return d.call(this);
  };
}

// ---- big buffers marked for upload (needsUpdate on an attribute of over 64k numbers), by who marked them: what
// the "buffer uploads by array" lines come from
{
  const P = THREE.BufferAttribute.prototype, dsc = Object.getOwnPropertyDescriptor(P, 'needsUpdate');
  if (dsc && dsc.set) Object.defineProperty(P, 'needsUpdate', { configurable: true, get: dsc.get, set(v) {
    try {
      if (v && this.array && this.array.length > 65536) {
        const at = (new Error().stack || '').split('\n').slice(1, 4).map((l) => l.replace(/^.*\/(view3d\/)?/, '').replace(/\?v=[^:]*/, '')).join(' < ');
        const D = R.marked || (R.marked = {}), e = D[at] || (D[at] = [0, 0]); e[0]++; e[1] += this.array.byteLength;
        const M = cur.marked || (cur.marked = {}); M[at] = (M[at] || 0) + this.array.byteLength;
      }
    } catch (e) { /* */ }
    dsc.set.call(this, v);
  } });
}

// ---- the frame clock: our own animation-frame loop, so a gap is measured whatever the game's loop does
let last = 0, lastHeap = 0, lastSample = 0;
// (Chromium: performance.memory; Firefox: performance.mozMemory.gc with the preference dom.enable_memory_stats, which
// dev/hitch3d.js sets: the GC heap's bytes and the count of collections, so a collection is seen in the frame it ran in)
const mozGC = () => { try { return performance.mozMemory && performance.mozMemory.gc; } catch (e) { return null; } };
const mem = () => { if (performance.memory) return performance.memory.usedJSHeapSize; const g = mozGC(); return g ? g.gcBytes : 0; };
let lastGcN = -1, allocB = 0;
// what a program is, beyond three.js's name (often empty for a ShaderMaterial): the names of the uniforms its own code
// declares (three.js's built-in ones left out) and its defines, from the shaders' sources, so a late program can be
// traced to the material that asked for it
const BUILTIN_U = /^(modelMatrix|modelViewMatrix|projectionMatrix|viewMatrix|normalMatrix|cameraPosition|isOrthographic|toneMappingExposure|logDepthBufFC|diffuse|opacity|emissive|roughness|metalness|envMap\w*|flipEnvMap|ambientLightColor|lightProbe|directionalLights|directionalLightShadows|directionalShadowMap|directionalShadowMatrix|pointLights|pointLightShadows|pointShadowMap|pointShadowMatrix|hemisphereLights|spotLights\w*|rectAreaLights|ltc_\w+|map|mapTransform|alphaTest|alphaMap\w*|bindMatrix\w*|boneTexture|morph\w*|cameraNear|cameraFar|dithering|uvTransform|clippingPlanes|receiveShadow|refractionRatio|reflectivity|ior|lightMap\w*|aoMap\w*|normal\w*|bump\w*|displacement\w*|emissiveMap\w*|roughnessMap\w*|metalnessMap\w*|specular\w*|envMapIntensity|backgroundBlurriness|fogColor|fogNear|fogFar|fogDensity|referencePosition|nearDistance|farDistance)$/;
function progSig(renderer, p) {
  try {
    const gl = renderer.getContext(), sh = gl.getAttachedShaders(p.program) || [], out = new Set(), defs = new Set();
    for (const s of sh) {
      const src = gl.getShaderSource(s) || '';
      for (const m of src.matchAll(/^\s*uniform\s+\w+\s+(\w+)/gm)) if (!BUILTIN_U.test(m[1])) out.add(m[1]);
      for (const m of src.matchAll(/^#define\s+((?:RIG|ENV|IMP|FX|USE_INSTANCING|USE_SHADOWMAP|SHADOWMAP_TYPE|ALPHA_TO_COVERAGE|NUM_\w+_LIGHTS|DEPTH_PACKING|USE_ALPHAHASH|USE_COLOR)\w*)\s*(\S*)/gm)) defs.add(m[1] + (m[2] ? '=' + m[2] : ''));
    }
    return [...out].slice(0, 8).join(' ') + (defs.size ? ' | ' + [...defs].join(' ') : '');
  } catch (e) { return ''; }
}
function tick(t) {
  requestAnimationFrame(tick);
  t = now();
  if (globalThis.BAKE_TRACE && globalThis.BAKE_TRACE.length) { cur.bake = cur.bake.concat(globalThis.BAKE_TRACE.splice(0)); }
  const h = mem(); if (h && lastHeap && h < lastHeap - 2e6) cur.heapDrop += lastHeap - h;
  // (growth of the heap between frames: what was allocated, less what a collection freed in that frame)
  if (h && lastHeap && h > lastHeap) allocB += h - lastHeap;
  lastHeap = h;
  const g = mozGC(); if (g) { const n = g.gcNumber != null ? g.gcNumber : g.majorGCCount; if (lastGcN >= 0 && n > lastGcN) cur.gcs = n - lastGcN; lastGcN = n; }
  if (S && S.stage) {
    const P = S.stage.renderer.info.programs || [], n = P.length; cur.programsNew = n - R.programs; R.programs = n;
    // (each program the renderer made, once, with when: which ones are compiled in play is what a warm-up must cover)
    for (const p of P) if (!R.progSeen.has(p)) { R.progSeen.add(p); const G = glob('G'); R.progList.push([Math.round(t - R.t0), G ? G.tick | 0 : -1, p.name || '', String(p.cacheKey || '').slice(0, 160), progSig(S.stage.renderer, p), String(p.cacheKey || '')]); }
  }
  ptrFrame(t);
  if (last) {
    const gap = t - last;
    R.frames++;
    R.hist[gap < 20 ? 0 : gap < 34 ? 1 : gap < 50 ? 2 : gap < 100 ? 3 : gap < 200 ? 4 : 5]++;
    if (gap > GAP) {
      R.counts.over50++; if (gap > 100) R.counts.over100++; if (gap > 200) R.counts.over200++; if (gap > 500) R.counts.over500++;
      const ph = {}; for (const [k, v] of Object.entries(cur.ph)) if (v[0] >= 1) ph[k] = [+v[0].toFixed(1), v[1], +v[2].toFixed(1)];
      const gl = {}; for (const [k, v] of Object.entries(cur.gl)) if (v) gl[k] = +(+v).toFixed(1);
      const G = glob('G');
      R.gaps.push({ at: Math.round(t - R.t0), gap: Math.round(gap), acc: +cur.top.toFixed(1), tick: G ? G.tick : null, ph, gl, msg: cur.msg, heapDrop: cur.heapDrop, gc: cur.gcs || 0, prog: cur.programsNew || 0, label: R.label, big: cur.big || null, marked: cur.marked || null,
        bake: cur.bake.filter((b) => b[3] >= 2).slice(0, 12).map((b) => [b[0], b[1], +b[3].toFixed(1)]), loading: !!(globalThis.V3 && V3.loading && V3.loading()) });
      if (R.gaps.length > 4000) R.gaps.splice(0, 2000);
    }
  }
  // (per step of a scenario, every frame counted, not only the long ones: the largest upload in one frame, the
  // scenery's longest update, the frames over 33 / 50 / 100 ms: counts that hold on a busy machine beside the times)
  if (last && R.label) {
    const L = R.byLabel || (R.byLabel = {}), e = L[R.label] || (L[R.label] = { n: 0, worst: 0, o33: 0, o50: 0, o100: 0, upMax: 0, up: 0, scMax: 0, scParts: {}, gcs: 0 });
    const gap = t - last, sc = cur.ph['v3.scenery.update'];
    e.n++; if (gap > e.worst) e.worst = Math.round(gap); if (gap > 33) e.o33++; if (gap > 50) e.o50++; if (gap > 100) e.o100++;
    e.up += cur.gl.up; if (cur.gl.up > e.upMax) e.upMax = cur.gl.up; if (sc && sc[0] > e.scMax) e.scMax = +sc[0].toFixed(1); e.gcs += cur.gcs || 0;
    for (const k in cur.ph) if (k.startsWith('v3.scenery.') && k !== 'v3.scenery.update') e.scParts[k.slice(11)] = Math.max(e.scParts[k.slice(11)] || 0, +cur.ph[k][0].toFixed(1));
  }
  // (uploads in play, after the clock: the total and the largest frames, with what was being called)
  { const G = glob('G'); if (R.clock && G && G.tick > 0 && cur.gl.up) {
    R.upPlay = (R.upPlay || 0) + cur.gl.up;
    const top = R.upTop || (R.upTop = []);
    if (top.length < 8 || cur.gl.up > top[top.length - 1][0]) { top.push([cur.gl.up, G.tick, Object.entries(cur.ph).sort((x, y) => y[1][0] - x[1][0]).slice(0, 3).map((e) => e[0]).join(' ')]); top.sort((x, y) => y[0] - x[0]); top.length = Math.min(top.length, 8); }
  } }
  last = t; cur = newBin();
  if (t - lastSample > 5000) { lastSample = t; sample(t); }
}
// ---- memory every 5 s: the JS heap where measurable, the renderer's counts and the estimate of graphics memory,
// the bytes of painted layers kept on the page, the entity count, and the bakery's tally
function sample(t) {
  const o = { at: Math.round(t - R.t0), heap: mem() ? +(mem() / 1048576).toFixed(1) : null, allocMB: +(allocB / 1048576).toFixed(1), tier: S && S.stage ? S.stage.tierName : null };
  const gz = mozGC(); if (gz) { o.gcN = gz.gcNumber != null ? gz.gcNumber : gz.majorGCCount; o.gc = {}; for (const k in gz) if (typeof gz[k] === 'number' || typeof gz[k] === 'boolean') o.gc[k] = gz[k]; }
  try { const z = performance.mozMemory && performance.mozMemory.zone; if (z) { o.zone = {}; for (const k in z) if (typeof z[k] === 'number') o.zone[k] = z[k]; } } catch (e) { /* */ }
  const G = glob('G'); if (G && G.ents) { o.ents = G.ents.size; o.tick = G.tick; }
  if (S && S.stage) {
    const i = S.stage.renderer.info; o.tex = i.memory.textures; o.geo = i.memory.geometries; o.progs = i.programs ? i.programs.length : 0;
    if (gpuMem) { try { const g = gpuMem(S.stage); o.gpuMB = g.total; o.gpu = g.groups; } catch (e) { o.gpuErr = String(e); } }
  }
  if (RIGm && RIGm.PIXELS) { let b = 0; for (const v of RIGm.PIXELS.values()) b += v.byteLength || 0; o.pixelsMB = +(b / 1048576).toFixed(1); o.pixelsN = RIGm.PIXELS.size; }
  if (RIGm && RIGm.SHARED && RIGm.SHARED.uDetA && RIGm.SHARED.uDetA.value) { const a = RIGm.SHARED.uDetA.value.image; o.detLayers = a.depth; o.detMB = a.data ? +((a.data.buffer.byteLength * 2) / 1048576).toFixed(1) : 0; }
  if (bakeryM) { const st = bakeryM.getBakery().stats; o.bakery = { bin: st.bin, idb: st.idb, worker: st.worker, page: st.page, shipped: st.layers.shipped, painted: st.layers.painted }; }
  if (S && S.actors && S.actors.stats) { try { const a = S.actors.stats(); o.actors = { kinds: a.kinds, inst: a.instances != null ? a.instances : a.n }; } catch (e) { /* */ } }
  if (S && S.fx && S.fx.stats) { try { o.fx = S.fx.stats(); } catch (e) { /* */ } }
  if (S && S.scenery && S.scenery.resStats) o.res = JSON.parse(JSON.stringify(S.scenery.resStats));
  // what the scene holds, by its top-level groups (objects with a geometry, and distinct geometries), against the
  // renderer's count of geometries on the GPU: a geometry uploaded and no longer in the scene but never disposed is
  // the difference (a leak, or a cache)
  if (S && S.stage) {
    const by = {}, geos = new Set();
    for (const top of S.stage.scene.children) {
      let n = 0; top.traverse((x) => { if (x.geometry) { n++; geos.add(x.geometry); } });
      const k = (top.name || top.type || '?').replace(/\d+/g, '#'); by[k] = (by[k] || 0) + n;
    }
    o.scene = by; o.sceneGeo = geos.size;
  }
  R.samples.push(o);
}

// ---- the pointer: how long a mouse move waits for this page (the event's own time stamp to its handler: the queue),
// and to the next animation frame (when anything the page draws for it, a cursor drawn by the page included, can
// show). A system cursor waits for neither.
const PTR = { q: [], paint: [], pend: 0 };
addEventListener('pointermove', (ev) => { const t = now(); PTR.q.push(t - ev.timeStamp); if (!PTR.pend) PTR.pend = ev.timeStamp; if (PTR.q.length > 5000) PTR.q.splice(0, 2500); }, { capture: true, passive: true });
function ptrFrame(t) { if (PTR.pend) { PTR.paint.push(t - PTR.pend); PTR.pend = 0; if (PTR.paint.length > 5000) PTR.paint.splice(0, 2500); } }
function start() {
  globalThis.BAKE_TRACE = globalThis.BAKE_TRACE || [];
  wrapWorkers();
  wrapPage();
  try {
    if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes && PerformanceObserver.supportedEntryTypes.includes('longtask')) {
      new PerformanceObserver((l) => { for (const e of l.getEntries()) { R.longtasks.push([Math.round(e.startTime - R.t0), Math.round(e.duration), e.name]); if (R.longtasks.length > 4000) R.longtasks.splice(0, 2000); } }).observe({ entryTypes: ['longtask'] });
      R.longtaskOn = true;
    }
  } catch (e) { /* none */ }
  requestAnimationFrame(tick);
}
start();

function report() {
  const tot = Object.entries(R.totals).map(([k, v]) => [k, +v[0].toFixed(0), v[1], +v[2].toFixed(1), +v[3].toFixed(0)]).sort((a, b) => b[1] - a[1]);
  return { ua: navigator.userAgent, secs: Math.round((now() - R.t0) / 1000), frames: R.frames, hist: R.hist, counts: R.counts, gaps: R.gaps, longtaskOn: !!R.longtaskOn, longtasks: R.longtasks,
    samples: R.samples, clock: R.clock, pointer: { queue: PTR.q, toFrame: PTR.paint }, totals: tot, gl: R.glTot, glBy: R.glBy, bufBy: R.bufBy, disposed: R.disposed || {}, marked: R.marked || {}, msgs: R.msgTot, snapGaps: R.snapGaps, programs: R.programs, progList: R.progList, heapAPI: !!performance.memory, upPlay: R.upPlay || 0, upTop: R.upTop || [], byLabel: R.byLabel || {} };
}
// the moment the game's clock started (dev/hitch3d.js calls it): the report splits the loading tail from the rest
function markStart() { R.clock = Math.round(now() - R.t0); }
function reset() { R.t0 = now(); R.frames = 0; R.gaps = []; R.hist = [0, 0, 0, 0, 0, 0]; R.longtasks = []; R.totals = {}; R.glTot = {}; R.glBy = {}; R.bufBy = {}; R.disposed = {}; R.marked = {}; R.msgTot = {}; R.snapGaps = []; R.lastSnap = 0; for (const k in R.counts) R.counts[k] = 0; }
// (a scripted player's action now under way: each gap carries it, so a report can say what the player was doing)
// a part of a wrapped call timed by its owner (scenery.update's steps): shown under its own name, and taken out of the
// caller's own time so a long frame's cause names the part
function part(name, ms) { addPh(name, ms); if (kids.length) kids[kids.length - 1] += ms; }
function mark(label) { R.label = String(label || ''); return R.label; }
window.HITCH = { setTier, report, reset, markStart, mark, part, sample: () => sample(now()), R };
