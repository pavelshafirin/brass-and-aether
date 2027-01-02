// Instanced rigs: how a model file becomes cheap to draw by the hundred.
//
// bakeKind(module) runs the model's build(K, { lod }) for LOD 0, 1 and 2, checks what it made (bones, parts, budgets,
// NaNs; every problem is reported with the model's name), merges every part of a LOD into ONE geometry whose vertices
// carry their material (colour, roughness, metalness, bump, detail layer, team mask, glow) and their bones, bakes
// ambient occlusion and grime into the vertex colour, and samples every clip of the model's pose() into a bone-matrix
// texture. makeBatch(kind, lod) then gives an InstancedMesh (one draw call) that draws any number of that kind at that
// LOD, each with its own place, facing, team colour, clip pair and phase, aim, tint and build / damage state; the vertex
// shader skins from the texture, so animation costs the CPU nothing.
//
// The shader is MeshStandardMaterial extended through onBeforeCompile, not a shader of our own: it keeps the stage's
// sun and its soft shadow map, the hemisphere light, the image-based reflections (PMREM), fog, tone mapping and the
// exact lighting response of the look demo's metal, and costs nothing extra per fragment except the two detail-array
// fetches and the bump taps the demo's bump maps already paid. Per-vertex values replace the material's uniforms.
//
// Shadows: each batch has a skinning depth material (customDepthMaterial). Ambient occlusion pass (GTAO): the pass
// draws the scene with a MeshNormalMaterial override that cannot skin, so every batch carries userData.noAO (a stock
// stage hides it from the pass) and userData.aoMaterial, a skinning normal material that a stage which knows it
// swaps in for the pass (view3d/stage.js here does; see the note there). Baked vertex occlusion carries the rest, and
// is what the Medium tier (no GTAO) relies on.
import * as THREE from './lib/three.module.js';   // relative: rig.js also runs in the bake workers (see kit.js)
import * as KIT from './kit.js';

const TEXW = 1024;                     // bone texture width in texels
// The bone texture: a header of one texel per bone (its offset in a frame, in texels, and how many drivers it sits
// under), then the frames, each frame every bone in turn: three texels for the rows of its 3 x 4 skin matrix, then
// two per driver over it (a texel of channel + 1 and pivot, a texel of axis and rate), the driven bone itself first,
// then the driven bones above it, nearest first, at most MAX_CHAIN (four, so one aim channel can turn a spine, chest,
// neck and head each by its own share). A bone under no driver takes three texels a frame (it took twelve before:
// long idles cost a quarter of what they did).
export const MAX_CHAIN = 4;
// where bone b's texels of frame f start in kind.frames (floats); layout: { H, fs, off } (header texels, texels a
// frame, each bone's offset)
export const boneBase = (L, f, b) => (L.H + f * L.fs + L.off[b]) * 4;
export const MAX_CHANNELS = 12, MAX_VARIANTS = 24;
export const SHARED = {                // uniforms every rig material shares: set once a frame by the page
  uTime: { value: 0 }, uNight: { value: 0 }, uDetA: { value: null }, uDetB: { value: null },
  uDebug: { value: 0 },                // 1: show the baked occlusion, 2: the base colour unlit (for checking bakes)
};
export const setTime = (t) => { SHARED.uTime.value = t; };
export const setNight = (n) => { SHARED.uNight.value = n; };

// @bake-hash off: what follows, to the next 'on', only draws; it does not change what bakeData makes (bakery.js)
// The stage's sub-pixel camera offset this frame (stage.js TAA), in normalised device units: units take it back out,
// so they hold still on the screen while the world under them is sampled at a new point each frame. And where the
// 4 x 4 dither pattern starts this frame (dithered card edges and fades): moved each frame under the temporal pass,
// which then averages the pattern into a smooth edge instead of a fixed screen-door.
SHARED.uJit = { value: new THREE.Vector2() };
SHARED.uDith = { value: new THREE.Vector2() };
// (1 while the pass is on: units then mark their pixels for it, below; other stages, the menu's, never see the mark)
SHARED.uMark = { value: 0 };
// (view3d/SMOOTH.md) the bump relief faded by uBumpBand where its texels shrink under a pixel: there its slopes,
// taken one pixel apart, only sparkled (and under the temporal pass changed from one offset to the next)
SHARED.uBumpBand = { value: 0.65 };
// ---------------------------------------------------------------------------------------------- detail texture arrays
let detVersion = -1;
// Painted layer pixels by canvas name. view3d/bakery.js fills it from its cache before the arrays are built and saves
// what was painted (PIXELS_NEW), so a warm page paints nothing.
export const PIXELS = new Map(), PIXELS_NEW = new Set();
// Once a layer is in the arrays (and saved to the cache, if it was painted), its pixels are let go (PIXELS_DONE notes
// the name): they were 1 MB a map, four maps a layer, 200 to 300 MB of a page's memory kept for nothing, as the arrays
// are all that draws (and all that three.js uploads again after a lost context). They are asked for again only when
// the arrays are made anew at another size (a quality change): from the shipped layer files, or painted in a worker.
export const PIXELS_DONE = new Set();
export function dropPixels() {
  const keep = new Set();
  for (let li = detFilled; li < KIT.LAYERS.length; li++) { const L = KIT.LAYERS[li]; for (const k of ['a', 'h', 'r', 'team']) if (L[k]) keep.add(L[k]); }
  for (let li = 0; li < Math.min(detFilled, KIT.LAYERS.length); li++) {
    const L = KIT.LAYERS[li];
    for (const k of ['a', 'h', 'r', 'team']) { const n = L[k]; if (n && PIXELS.has(n) && !PIXELS_NEW.has(n) && !keep.has(n)) { PIXELS.delete(n); PIXELS_DONE.add(n); } }
  }
}
// A map whose pixels are gone and that nobody can paint: a layer that came as pixels with a baked kind (layerFromPixels),
// let go once in the arrays (dropPixels), then asked for again when the arrays were made anew (a kind arriving after
// releaseDetail, or a size change), with a worker that could not paint it either (the model's current build() no
// longer registers that layer: the kind's bake is older than its code). It used to throw in kit.js's canvasOf on every
// frame; now it is said once per layer and its slice keeps its mean colour (LAYER_MEAN), plain and without team colour.
const LOST = new Set();
function lostMap(name) {
  if (LOST.has(name)) return;
  LOST.add(name);
  const L = KIT.LAYERS.find((l) => l.a === name || l.h === name || l.r === name || l.team === name), reg = registeredBy.get(name);
  console.warn('[rig] ' + (reg && reg.id ? reg.id : 'a baked kind') + ': detail layer "' + (L ? L.name : name) + '" cannot be painted again on this page or in a worker (its bake is stale: the model no longer registers it; run node dev/bake3d.js); drawn in its mean colour');
}
function pixelsOf(name) {
  if (!name) return null;
  let p = PIXELS.get(name);
  if (!p && !KIT.canPaint(name)) { lostMap(name); return null; }
  if (!p) {
    const t0 = performance.now(), c = KIT.canvasOf(name); p = c.getContext('2d').getImageData(0, 0, KIT.TS, KIT.TS).data; PIXELS.set(name, p); PIXELS_NEW.add(name);
    if (globalThis.BAKE_TRACE) globalThis.BAKE_TRACE.push(['paint on the page', name + (painting.get(name) === 'page' ? ' (the worker could not)' : ''), t0, performance.now() - t0]);
  }
  return p;
}
// Painting a layer the cache lacks takes 0.3 to 2 s of the page's time (a 512 x 512 canvas of noise and strokes), so
// with a painter away from the page (setPainter: bakery.js hands the job to a bake worker, which has kit.js's painters
// too) a missing layer is asked for there and the arrays wait for it: its slice draws plain until the pixels come
// (PIXELS, PIXELS_NEW; the arrays go on soon after). The painter resolves to the pixels, or to null when it cannot
// (a layer only the page knows): then it is painted here.
let painter = null;
const painting = new Map(), registeredBy = new Map();   // canvas name -> { id, options }: the model whose build() registered it   // canvas name -> 'away' (asked for) | 'page' (the painter could not: paint here)
export function setPainter(fn) { painter = fn; }
// (asked for by the layer's name and which of its maps: a canvas's own name carries the order the page registered its
// layers in, which a worker's need not share)
function ready(L, k) {
  const name = L[k];
  if (!name || PIXELS.has(name) || !painter || painting.get(name) === 'page') return true;
  if (!painting.has(name)) {
    painting.set(name, 'away');
    Promise.resolve().then(() => painter({ layer: L.name, map: k, canvas: name }, registeredBy.get(name) || null)).then((px) => {
      if (px && px.length === KIT.TS * KIT.TS * 4) { PIXELS.set(name, px); if (!px.shipped) PIXELS_NEW.add(name); painting.delete(name); } else painting.set(name, 'page');
    }, () => painting.set(name, 'page')).then(() => detailArraysSoon());
  }
  return false;
}
// The size the layers are kept at on the GPU: 512 (as painted) or 256 (a quarter of the memory: 0.7 MB a layer instead
// of 2.8, for the Medium and Low tiers; at the game camera the top mip level is never sampled anyway)
let detSize = 0;
export function setDetailSize(n) { n = n >= 512 ? 0 : 256; if (n !== detSize) { detSize = n; detVersion = -1; } }
// The arrays are kept with room for DET_ROOM more layers than registered: a kind that brings new layers has only its
// own slices filled and uploaded (texture.addLayerUpdate), not every layer again (that cost 150-770 ms a kind, 4.5 s
// over a match's 50 kinds). Only when the room runs out (or the size changes) are they made anew (a longer view on the
// same buffer, below). Called once a frame by actors.update (and the viewer), and soon after a kind arrives (kindFromData),
// so the kinds that arrive together share one update. texture.userData.rev counts the updates (cutmips.js redoes its
// levels after each).
// Each call fills layers for at most DET_BUDGET ms (painting a layer the cache lacks costs tens of ms), and the next
// call (the next frame) goes on: a layer not filled yet draws plain for those frames.
const DET_ROOM = 16, DET_BUDGET = 25, DET_FIRST = 80;
// The arrays' bytes live in one buffer each, made once at the room for MAX_LAYERS (an untouched page of a fresh
// ArrayBuffer costs no memory), and each array is a view on its start: growing it is a new view and a new texture,
// with nothing allocated, filled or copied (a growth used to make and fill two new arrays of up to 250 MB, copy the
// slices over and drop the old ones: pauses of 0.5 to 1 s, and as long again for the collector).
let detCap = 0, detFilled = 0, detS = 0, detA = null, detB = null, detSoon = false, detBufA = null, detBufB = null;
// The slices go up to the GPU a few at a time (DET_UP a call, about 16 MB with both arrays at 512): a new array is
// storage only (texStorage3D) with its slices sent as layer updates, never the whole array at once. Sent whole, a
// battle's array (room for 120 to 200 slices) was 250 to 430 MB in one frame: freezes of 0.8 to 1.2 s while it loaded.
// detPend: the slices with something new for the current arrays, not sent yet. detReserve: the room a new array is made
// with at least (reserveDetail: a battle knows roughly how many layers its rosters bring, so the array is not outgrown
// and made anew halfway through the load).
const DET_UP = 8;
let detPend = new Set(), detReserve = 0, detSentAt = -1e9;
export function reserveDetail(n) { detReserve = Math.max(0, Math.min(KIT.MAX_LAYERS + 1, n | 0)); }
// A layer's slice before its pixels come: its mean colour from the baked data (LAYER_MEAN, by layer name, bakeData's
// layerMean), else MEAN_GREY: never the white the arrays start as (a Dire Wolf drawn white for seconds of a cold
// load). detMean[li]: the slice holds its mean; detMeanAt: the lowest slice whose mean may be new.
export const LAYER_MEAN = new Map();
const MEAN_GREY = [128, 124, 118];
let detMean = [], detMeanAt = 0, plainB = [];
export function detailArrays() {
  const ver = KIT.LAYERS.version || 0;
  if (detVersion === ver && SHARED.uDetA.value && !detPend.size) return SHARED;
  const TS = KIT.TS, S = detSize || TS, st = TS / S, N = KIT.LAYERS.length, sz = S * S * 4;
  // (a smaller size: each texel the mean of its st x st block of the painted pixels)
  const down = (p) => {
    if (!p || st === 1) return p;
    const q = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) for (let c = 0; c < 4; c++) { let t = 0; for (let dy = 0; dy < st; dy++) for (let dx = 0; dx < st; dx++) t += p[((y * st + dy) * TS + x * st + dx) * 4 + c]; q[(y * S + x) * 4 + c] = t / (st * st); }
    return q;
  };
  const t0 = performance.now(), anew = !SHARED.uDetA.value || S !== detS || N > detCap || !detA;   // (!detA: let go, releaseDetail)
  if (anew) {
    // (grown by half again at least: each growth uploads the whole array, so it should happen a few times in a match,
    // not every 16 layers)
    // (and never under DET_FIRST: a match of two factions registers 50 to 60 layers as its kinds arrive during the
    // load, which grew the first array, made at about 47, once, to about 77: a frame of 0.25 s on the page and 0.3 s
    // more in the GPU process. Copying the old layers across on the GPU instead was tried and was slower in Firefox,
    // 0.8 to 1.2 s. Room for 80 from the start costs about 90 MB more at 512, 23 MB at 256.)
    const cap = Math.min(KIT.MAX_LAYERS + 1, Math.max(N + DET_ROOM, Math.ceil(N * 1.5), DET_FIRST, detReserve));
    if (S !== detS || !detBufA) {
      detBufA = new ArrayBuffer(sz * (KIT.MAX_LAYERS + 1)); detBufB = new ArrayBuffer(sz * (KIT.MAX_LAYERS + 1));
      detFilled = 0; detMean = []; detMeanAt = 0; plainB = []; PIXELS_DONE.clear();
    }
    detA = new Uint8Array(detBufA, 0, sz * cap); detB = new Uint8Array(detBufB, 0, sz * cap); detCap = cap; detS = S;
  }
  const from = Math.min(detFilled, N);
  let to = from;
  // (every missing layer from here on is asked for at once, so the painters work in parallel; the slices are filled in
  // order up to the first one still away)
  let waiting = false;
  for (let li = from; li < N; li++) { const L = KIT.LAYERS[li]; if (!['a', 'h', 'r', 'team'].map((k) => ready(L, k)).every(Boolean)) waiting = true; }
  for (let li = from; li < N; li++) {
    if (li > from && performance.now() - t0 > DET_BUDGET) break;
    { const L = KIT.LAYERS[li]; if (waiting && ![L.a, L.h, L.r, L.team].every((n) => !n || PIXELS.has(n) || painting.get(n) === 'page' || !painter)) break; }
    to = li + 1;
    const L = KIT.LAYERS[li], a = down(pixelsOf(L.a)), h = down(pixelsOf(L.h)), r = down(pixelsOf(L.r)), tm = down(pixelsOf(L.team)), o = li * sz;
    // (an albedo that is lost, lostMap: its mean colour, as before its pixels first came)
    const lostA = !a && L.a && LOST.has(L.a) ? LAYER_MEAN.get(L.name) || MEAN_GREY : null;
    // a canvas's first row is its top, and the top of a texture is v = 1: rows are turned over on the way in (a
    // data texture's first row is v = 0), so a layer is painted the right way up, as it will be seen
    for (let i = 0; i < S * S; i++) {
      const j = ((S - 1 - Math.floor(i / S)) * S + (i % S)) * 4, k = o + i * 4;
      if (a) { detA[k] = a[j]; detA[k + 1] = a[j + 1]; detA[k + 2] = a[j + 2]; detA[k + 3] = L.alpha ? a[j + 3] : 255; }
      else if (lostA) { detA[k] = lostA[0]; detA[k + 1] = lostA[1]; detA[k + 2] = lostA[2]; detA[k + 3] = 255; }
      else { detA[k] = detA[k + 1] = detA[k + 2] = detA[k + 3] = 255; }
      detB[k] = h ? h[j] : 128; detB[k + 1] = r ? r[j + 1] : 255; detB[k + 2] = tm ? tm[j] : L.team ? 0 : 255; detB[k + 3] = 255;
    }
  }
  // the slices still to come: their mean colour (or grey) meanwhile, each set once (again when its mean arrives)
  const meanUp = [];
  for (let li = Math.max(to, detMeanAt); li < N; li++) {
    const L = KIT.LAYERS[li], m = LAYER_MEAN.get(L.name), key = m ? 2 : 1;
    if (detMean[li] >= key) continue;
    detMean[li] = key; meanUp.push(li);
    const c = m || MEAN_GREY, o = li * sz;
    detA[o] = c[0]; detA[o + 1] = c[1]; detA[o + 2] = c[2]; detA[o + 3] = 255; let n = 4; while (n < sz) { detA.copyWithin(o + n, o, o + Math.min(n, sz - n)); n *= 2; }
    // (and the other map plain: flat, rough 1, no team; set with the first mean, the pattern doubled across the slice)
    if (key === 1 || !plainB[li]) { plainB[li] = 1; detB[o] = 128; detB[o + 1] = detB[o + 2] = detB[o + 3] = 255; n = 4; while (n < sz) { detB.copyWithin(o + n, o, o + Math.min(n, sz - n)); n *= 2; } }
  }
  detMeanAt = N;
  const mk = (data, srgb) => {
    const t = new THREE.DataArrayTexture(data, S, S, detCap);
    t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.userData.rev = 0; t.userData.layers = 0;
    // (three.js, given layer updates, allocates the storage and uploads only those slices into it: the slices not
    // sent yet are black, and nothing samples them until they are, below)
    t.userData.fresh = false;
    return t;
  };
  // (an array made anew in place of one in use, outgrown: every slice is sent at once, as before the batches; sent a
  // batch a frame, whatever was drawn from the slices not sent yet was black meanwhile, for seconds in the menu, whose
  // Codex grows the array as kinds are shown. A battle reserves its room, reserveDetail, and does not grow it)
  const regrown = anew && !!SHARED.uDetA.value;
  if (anew) {
    if (SHARED.uDetA.value) { SHARED.uDetA.value.dispose(); SHARED.uDetB.value.dispose(); }
    SHARED.uDetA.value = mk(detA, true); SHARED.uDetB.value = mk(detB, false);
    // (every slice with something in it: filled, or its mean colour)
    detPend = new Set(); for (let li = 0; li < N; li++) if (li < to || detMean[li]) detPend.add(li);
  } else {
    for (let li = from; li < to; li++) detPend.add(li);
    // (a slice still to come: its mean colour, and the first time its plain other map)
    for (const li of meanUp) if (li >= to) detPend.add(li);
  }
  // this call's share of the slices to send, lowest first (the kinds that came first are drawn first)
  if (detPend.size) {
    const send = [...detPend].sort((x, y) => x - y).slice(0, regrown ? detPend.size : DET_UP); detSentAt = performance.now();
    for (const li of send) detPend.delete(li);
    const shown = detPend.size ? Math.min(to, Math.min(...detPend)) : to;
    // (the GPU's mipmaps are made over the whole array with every batch, as they were before the batches came: made
    // only with the first batch and the last, the slices sent between were drawn black wherever they were sampled below
    // full size, and after the last batch too in Firefox (read back: the lower levels of all but the last batch's
    // slices still empty): the Codex's kinds black after the first one, at night most, and a kind arriving late in a
    // battle the same)
    for (const t of [SHARED.uDetA.value, SHARED.uDetB.value]) {
      for (const li of send) t.addLayerUpdate(li);
      t.userData.rev++; t.userData.layers = Math.max(t.userData.layers, shown); t.needsUpdate = true;
    }
  }
  detFilled = to; if (to >= N) detVersion = ver;
  if (to > from) dropPixels();
  if (globalThis.BAKE_TRACE && to > from) globalThis.BAKE_TRACE.push(['detail layers ' + from + '..' + to, '', t0, performance.now() - t0]);
  return SHARED;
}
// The arrays' bytes on the page, let go once every layer is in them and on the GPU (index.js, after the battle's
// warm-up): 2 MB a layer at 512 (both arrays), 370 MB for the 185 layers of a game whose sides' whole rosters are
// loaded, kept only for three.js to upload again. Should a layer come later (a kind no roster had) or the size change,
// the arrays are made anew (detailArrays: !detA) and every layer is asked for again, from the shipped files or the
// cache (PIXELS_DONE cleared): its slices draw in their mean colour for those seconds. After a lost and restored
// context the same (detailRefill, index.js). Returns the megabytes let go.
export function releaseDetail() {
  const A = SHARED.uDetA.value, B = SHARED.uDetB.value;
  if (!A || !detA || detFilled < KIT.LAYERS.length || detPend.size || A.userData.fresh || B.userData.fresh || (A.layerUpdates && A.layerUpdates.size) || (B.layerUpdates && B.layerUpdates.size)) return 0;
  const mb = (detFilled * detS * detS * 4 * 2) / 1048576;
  // (the textures keep their size and layer count; their data is gone, so nothing may upload them again: detailArrays
  // makes new ones first)
  A.image.data = null; B.image.data = null; detA = detB = null; detBufA = detBufB = null;
  return Math.round(mb);
}
export function detailRefill() { if (!detA && SHARED.uDetA.value) { detVersion = -1; detailArrays(); } }   // (new arrays with data at once, before any draw)
// Whether every registered layer's pixels are in the arrays. The game never waits for this (a layer still being
// painted draws plain meanwhile); a page that takes pictures must (view3d/viewer.html, base_show.html), or its first
// pictures show people as bare, plainly coloured bodies with their clothes still to come.
export function detailReady() { return !!SHARED.uDetA.value && detFilled >= KIT.LAYERS.length && !detPend.size; }
// (kindFromData: the arrays brought up to date a moment later, once for all the kinds arriving together)
function detailArraysSoon() {
  if (!SHARED.uDetA.value) detailArrays();
  if (detSoon || (detFilled >= KIT.LAYERS.length && !detPend.size)) return; detSoon = true;
  // (on again while it gets on; a layer still being painted away calls this again when it comes. The slices still to
  // send go up a batch a frame until none is left: a battle also sends them with each frame's call (actors.update), but
  // the menu makes no such call, and slices left waiting there were never sent, drawn black)
  const again = (f) => { if ((detFilled > f && detFilled < KIT.LAYERS.length) || detPend.size) detailArraysSoonNext(); };
  setTimeout(() => { detSoon = false; const f = detFilled; detailArrays(); again(f); }, 0);
}
// (a batch a frame in all: a frame whose own call, actors.update, has just sent one is left alone)
const detailArraysSoonNext = () => {
  const go = () => { if (performance.now() - detSentAt < 10) detailArraysSoonNext(); else detailArraysSoon(); };
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(go); else setTimeout(go, 16);
};

// @bake-hash on
// ---------------------------------------------------------------------------------------------- the bake
// The bake is two halves. bakeData(module) does all the work and returns plain data (typed arrays and plain objects,
// no three.js objects, no functions), so it can run in a Web Worker (view3d/bakery.js runs a pool of them), be kept in
// IndexedDB and be written to a file (dev/bake3d.js, view3d/baked/). kindFromData(data, module) then makes what the
// page draws with (geometries, the bone texture) in a few milliseconds. bakeKind(module) does both, on the page.
// Variant groups: sets of mutually exclusive variant bits, one picked per entity from a hash of its id (stable for
// its life, the same on every machine): the Concord infantry's faces, later skin tones, helmets, packs. Declared as
//   meta.variantGroups: [{ name, bits: [null, 'face_beard', ...], weights: [2, 1, ...] }]   (null: none of them)
// or on the variants themselves: meta.variants: [{ name: 'face_beard', group: 'face', weight: 1 }, ...], with the
// group's "none of them" choice weighted by `none` on any of its entries (default: not a choice).
export function variantGroups(meta) {
  const out = (meta.variantGroups || []).map((G) => ({ name: G.name || '?', bits: G.bits.slice(), weights: G.bits.map((_, i) => (G.weights && G.weights[i] != null ? G.weights[i] : 1)) }));
  const by = new Map();
  for (const v of meta.variants || []) if (v && typeof v === 'object' && v.group) {
    let G = by.get(v.group); if (!G) { G = { name: v.group, bits: [], weights: [], none: 0 }; by.set(v.group, G); out.push(G); }
    G.bits.push(v.name); G.weights.push(v.weight != null ? v.weight : 1); if (v.none) G.none = v.none;
  }
  for (const G of by.values()) { if (G.none) { G.bits.unshift(null); G.weights.unshift(G.none); } delete G.none; }
  return out;
}
// the variant-unless pairs a bake appended to its variants ('k2&!k4', see mergeParts): [bit, variant's bit, unless's bit]
export function combosOf(variants) {
  const out = [];
  variants.forEach((n, i) => { const m = /^(.+)&!(.+)$/.exec(n); if (m) out.push([i, variants.indexOf(m[1]), variants.indexOf(m[2])]); });
  return out;
}
// the bits an entity shows from the groups: a hash of its id (and the group's place) picks by weight
export function groupBits(groups, variants, id) {
  let bits = 0;
  groups.forEach((G, gi) => {
    let h = (Math.imul((id | 0) ^ 0x9e3779b9, 0x85ebca6b) + Math.imul(gi + 1, 0xc2b2ae35)) | 0;
    h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
    const tot = G.weights.reduce((s, w) => s + w, 0); if (!tot) return;
    let r = ((h >>> 0) / 4294967296) * tot, k = 0;
    while (k < G.bits.length - 1 && r >= G.weights[k]) { r -= G.weights[k]; k++; }
    const i = G.bits[k] != null ? variants.indexOf(G.bits[k]) : -1; if (i >= 0) bits |= 1 << i;
  });
  return bits;
}
// The most triangles one instance can draw (merged.byVar: '+name' parts shown with the bit, '-name' hidden by it, and
// '+a&!b' a variant-unless pair, shown with a while b is off). Every combination of the bits involved is tried (a
// group's bits exclude each other: at most one of them, or exactly one when the group has no "none"), so parts that
// exclude each other count once: the wolf's three coats (one plain, one 'a' unless 'b', one 'b') are one coat drawn.
// Over 14 free bits it falls back to the worst of each bit (and each group) on its own.
function drawnTris(g, groups) {
  const bv = g.byVar || {};
  let base = g.tris; for (const k in bv) base -= bv[k];
  const conds = [], bits = [];
  const bitOf = (n) => { let i = bits.indexOf(n); if (i < 0) { bits.push(n); i = bits.length - 1; } return i; };
  for (const k in bv) {
    const on = k[0] === '+', m = /^(.+)&!(.+)$/.exec(k.slice(1));
    conds.push(m ? { need: [[bitOf(m[1]), true], [bitOf(m[2]), false]], t: bv[k] } : { need: [[bitOf(k.slice(1)), on]], t: bv[k] });
  }
  const gs = groups.map((G) => ({ idx: G.bits.filter((b) => b != null).map(bitOf), none: G.bits.includes(null) }));
  if (bits.length <= 14) {
    let worst = 0;
    for (let mask = 0; mask < (1 << bits.length); mask++) {
      let ok = true;
      for (const G of gs) { let c = 0; for (const i of G.idx) if (mask >> i & 1) c++; if (c > 1 || (!G.none && c === 0 && G.idx.length)) { ok = false; break; } }
      if (!ok) continue;
      let t = 0; for (const C of conds) if (C.need.every(([i, v]) => ((mask >> i & 1) === 1) === v)) t += C.t;
      if (t > worst) worst = t;
    }
    return base + worst;
  }
  // (many bits: each group's worst choice, and each other bit's worse side, as if independent)
  const inGroup = new Set(); let t = base;
  for (const G of groups) {
    let w = 0;
    for (const on of G.bits) { let c = 0; for (const b of G.bits) if (b != null) c += (b === on ? bv['+' + b] : bv['-' + b]) || 0; w = Math.max(w, c); }
    t += w; for (const b of G.bits) if (b != null) inGroup.add(b);
  }
  for (const k of new Set(Object.keys(bv).map((x) => x.slice(1)))) if (!inGroup.has(k)) t += Math.max(bv['+' + k] || 0, bv['-' + k] || 0);
  return t;
}
// An instance's seed with a scale folded in (the shader's aParam.w): seed 0..1, scale 0.01 .. 2.55 (a hatched beast
// unfolding); 1 leaves the seed as it is
export const instanceSeed = (seed, scale = 1) => (scale === 1 ? seed : seed + Math.max(1, Math.min(255, Math.round(scale * 100))));
export const BAKE_VERSION = 12;         // bump when what bakeData produces changes (old caches and baked files are ignored)
export function bakeKind(mod, opt = {}) {
  const t0 = performance.now();
  const D = bakeData(mod, opt), kind = kindFromData(D, mod);
  kind.ms = Math.round(performance.now() - t0);
  return kind;
}

// meta fields (see MODELS.md): id, name, kind ('unit' | 'building'), faction, class (a BUDGET key), radius (tiles),
// height (tiles, to the top of the body), stride, speed, clips { name: { dur, loop, frames } }, aim [bone names]
export function bakeData(mod, opt = {}) {
  const t0 = performance.now(), meta = mod.meta || {}, id = meta.id || opt.id || '?', issues = [];
  const err = (m) => issues.push({ level: 'error', msg: id + ': ' + m }), warn = (m) => issues.push({ level: 'warn', msg: id + ': ' + m });
  const fatal = (m) => { throw new Error(id + ': ' + m); };
  if (!meta.id) fatal('meta.id is missing');
  if (typeof mod.build !== 'function') fatal('the model exports no build(K, { lod })');
  if (typeof mod.pose !== 'function') fatal('the model exports no pose(P, clip, phase, o)');
  const clips = meta.clips || {};
  if (!clips.idle) fatal('meta.clips has no idle clip');
  const flyer = !!(meta.air || meta.fly);   // (flies: no walk clip, and its ground is meta.fly below the origin)
  if (meta.kind === 'unit' && !clips.walk && !flyer) warn('a unit without a walk clip');
  if (!KIT.BUDGET[meta.class]) err('meta.class "' + meta.class + '" is not one of ' + Object.keys(KIT.BUDGET).join(', ') + ' (budgets cannot be checked)');
  let tt0 = performance.now();

  // build every LOD (layers a model registers inside build() exist only where it was built: see layerPix below)
  const layersBefore = KIT.LAYERS.length;
  const builds = [];
  // opt.hero: the hero level (lod -1, meta.hero; the menu and the viewer ask for it, never the game camera) is built
  // in LOD 0's place, under three times LOD 0's budget, with LOD 1 and 2 as usual: a kind of its own
  const hero = !!(opt.hero && meta.hero);
  for (let lod = 0; lod < 3; lod++) {
    const bl = hero && lod === 0 ? -1 : lod, K = KIT.builder(id, bl);
    let ret;
    try { ret = mod.build(K, { lod: bl, options: opt.options || {} }) || {}; } catch (e) { e.message = id + ' build (LOD ' + bl + '): ' + e.message; throw e; }
    builds.push({ K, data: ret.data || {} });
  }
  const tBuild = performance.now() - tt0; tt0 = performance.now();
  const B0 = builds[0].K, bones = B0.bones, nb = bones.length, boneIdx = {};
  bones.forEach((b, i) => { boneIdx[b.name] = i; });
  if (nb > 255) fatal(nb + ' bones: at most 255');
  for (let l = 1; l < 3; l++) {
    const bl = builds[l].K.bones;
    if (bl.length !== nb || bl.some((b, i) => b.name !== bones[i].name || b.parent !== bones[i].parent)) fatal('LOD ' + l + ' defines different bones from LOD 0 (every LOD must have the same skeleton, in the same order)');
  }
  // drivers: bones turned per instance by a channel (aim yaw, gun pitch, wheel spin, steering). meta.aim (a list of
  // bones) is shorthand for yaw drivers on the channel 'aim'.
  // An aim entry may be { bone, share } (the share of the aim angle that bone takes: a spine 0.35, a chest 0.45...);
  // several bones may sit on one channel, each with its own rate.
  const drivers = [...(meta.aim || []).map((b) => (typeof b === 'string' ? { bone: b, channel: 'aim' } : { bone: b.bone, channel: b.channel || 'aim', rate: b.share !== undefined ? b.share : b.rate, axis: b.axis })), ...(meta.drivers || [])];
  const channels = (meta.channels || []).slice();
  for (const d of drivers) if (!channels.includes(d.channel)) channels.push(d.channel);
  if (channels.length > MAX_CHANNELS) err(channels.length + ' channels: at most ' + MAX_CHANNELS);
  const drvOf = {};
  for (const d of drivers) {
    if (!(d.bone in boneIdx)) { err('a driver names bone "' + d.bone + '", which is not defined'); continue; }
    // (a bone may take several: a yaw and a pitch; each counts toward the MAX_CHAIN of the bones below it)
    (drvOf[d.bone] = drvOf[d.bone] || []).push({ ch: channels.indexOf(d.channel), axis: new THREE.Vector3(...(d.axis || [0, 1, 0])).normalize(), rate: d.rate === undefined ? 1 : d.rate });
  }
  const variants = meta.variants ? meta.variants.map((v) => (typeof v === 'string' ? v : v.name)) : [];
  if (variants.length > MAX_VARIANTS) err(variants.length + ' variants: at most ' + MAX_VARIANTS);
  const groups = variantGroups(meta);
  for (const G of groups) for (const b of G.bits) if (b != null && !variants.includes(b)) err('variant group "' + G.name + '" names "' + b + '", which meta.variants does not list');
  const scale = meta.scale || 1;

  // rest transforms in model space
  const restW = bones.map(() => new THREE.Matrix4());
  bones.forEach((b, i) => { restW[i].copy(b.m); if (b.parent !== null) restW[i].premultiply(restW[boneIdx[b.parent]]); });
  const restInv = restW.map((m) => m.clone().invert());

  // ---- clips: sample pose() into skin matrices (world x inverse rest) and the aim pivots
  const objs = bones.map((b) => { const o = new THREE.Object3D(); o.name = b.name; b.m.decompose(o.position, o.quaternion, o.scale); o.userData.p0 = o.position.clone(); o.userData.q0 = o.quaternion.clone(); o.userData.s0 = o.scale.clone(); return o; });
  bones.forEach((b, i) => { if (b.parent !== null) objs[boneIdx[b.parent]].add(objs[i]); });
  const BN = {}; bones.forEach((b, i) => { BN[b.name] = objs[i]; });
  // each bone's driven bones, itself or above it, nearest first (at most MAX_CHAIN)
  const chainOf = bones.map((b, i) => {
    const out = []; let j = i;
    while (j !== undefined) { for (const Dv of drvOf[bones[j].name] || []) out.push([j, Dv]); const p = bones[j].parent; j = p === null ? undefined : boneIdx[p]; }
    if (out.length > MAX_CHAIN) err('bone "' + b.name + '" sits under ' + out.length + ' driven bones: at most ' + MAX_CHAIN);
    return out.slice(0, MAX_CHAIN);
  });
  const P = {
    B: BN, data: builds[0].data, meta, K: KIT,
    // a bone's matrix in model space as posed so far (updates the chain)
    world(name) { const o = BN[name]; if (!o) throw new Error(id + ': pose asked for bone "' + name + '", which is not defined'); objs[0].updateMatrixWorld(true); return o.matrixWorld.clone(); },
  };
  const clipInfo = {};
  let nf = 0;
  for (const name of Object.keys(clips)) {
    const c = clips[name], dur = c.dur || 1, n = Math.max(2, Math.min(480, c.frames || Math.round(dur * (c.fps || 30))));
    clipInfo[name] = { start: nf, n, loop: !!c.loop, dur, dist: (c.dist || 0) * scale };
    nf += n + 1;
  }
  const layout = { H: nb, fs: 0, off: [], ch: [] };
  for (let i = 0; i < nb; i++) { layout.off.push(layout.fs); layout.ch.push(chainOf[i].length); layout.fs += 3 + 2 * chainOf[i].length; }
  const rows = Math.max(1, Math.ceil((layout.H + nf * layout.fs) / TEXW)), td = new Float32Array(TEXW * rows * 4);
  for (let i = 0; i < nb; i++) { td[i * 4] = layout.off[i]; td[i * 4 + 1] = layout.ch[i]; }
  const motion = [0, 0, 0, 0, 0, 0], clipLow = {};
  {
    const m = new THREE.Matrix4(), ax = new THREE.Vector3(), q = new THREE.Quaternion();
    // how far the clips move each bone's pivot from its rest place (for bounds that cover a stoop or a fall), and each
    // clip's lowest pivot (for the below-the-ground check)
    const piv0 = restW.map((w) => new THREE.Vector3().setFromMatrixPosition(w)), pv = new THREE.Vector3();
    for (const name of Object.keys(clips)) {
      let low = Infinity;
      const ci = clipInfo[name], c = clips[name];
      for (let k = 0; k <= ci.n; k++) {
        const phase = k / ci.n, fr = ci.start + k, fo = boneBase(layout, fr, 0);
        for (const o of objs) { o.position.copy(o.userData.p0); o.quaternion.copy(o.userData.q0); o.scale.copy(o.userData.s0); }
        try { mod.pose(P, name, phase, { t: phase * ci.dur, dur: ci.dur, phase, loop: !!c.loop, data: builds[0].data, options: opt.options || {} }); } catch (e) { e.message = id + ' pose(' + name + ', ' + phase.toFixed(3) + '): ' + e.message; throw e; }
        objs[0].updateMatrixWorld(true);
        for (let i = 0; i < nb; i++) {
          m.multiplyMatrices(objs[i].matrixWorld, restInv[i]);
          const e = m.elements, o = boneBase(layout, fr, i);
          pv.setFromMatrixPosition(objs[i].matrixWorld);
          for (let a3 = 0; a3 < 3; a3++) { const dv = (pv.getComponent(a3) - piv0[i].getComponent(a3)) * scale; if (dv < motion[a3]) motion[a3] = dv; if (dv > motion[a3 + 3]) motion[a3 + 3] = dv; }
          if (pv.y * scale < low) low = pv.y * scale;
          // rows of the 3 x 4 matrix (three stores column-major); meta.scale scales the posed model about its origin
          td[o] = e[0] * scale; td[o + 1] = e[4] * scale; td[o + 2] = e[8] * scale; td[o + 3] = e[12] * scale;
          td[o + 4] = e[1] * scale; td[o + 5] = e[5] * scale; td[o + 6] = e[9] * scale; td[o + 7] = e[13] * scale;
          td[o + 8] = e[2] * scale; td[o + 9] = e[6] * scale; td[o + 10] = e[10] * scale; td[o + 11] = e[14] * scale;
          chainOf[i].forEach(([j, Dv], k2) => {
            const w = objs[j].matrixWorld, we = w.elements, p = o + 12 + k2 * 8;
            ax.copy(Dv.axis).applyQuaternion(q.setFromRotationMatrix(w)).normalize();
            td[p] = Dv.ch + 1; td[p + 1] = we[12] * scale; td[p + 2] = we[13] * scale; td[p + 3] = we[14] * scale; td[p + 4] = ax.x; td[p + 5] = ax.y; td[p + 6] = ax.z; td[p + 7] = Dv.rate;
          });
        }
        for (let i = fo; i < fo + layout.fs * 4; i++) if (!Number.isFinite(td[i])) { const t = (i - fo) / 4; let bi = 0; while (bi + 1 < nb && layout.off[bi + 1] <= t) bi++; fatal('pose(' + name + ', phase ' + phase.toFixed(3) + ') gives a NaN or infinite transform for bone "' + bones[bi].name + '"'); }
      }
      clipLow[name] = low;
    }
  }
  const tClips = performance.now() - tt0;
  const aoClip = (meta.aoPose && meta.aoPose[0]) || 'idle', aoFrame = clipInfo[aoClip].start + Math.round(((meta.aoPose && meta.aoPose[1]) || 0) * clipInfo[aoClip].n);
  const skinAt = (frame, b) => { const o = boneBase(layout, frame, b); return new THREE.Matrix4().set(td[o], td[o + 1], td[o + 2], td[o + 3], td[o + 4], td[o + 5], td[o + 6], td[o + 7], td[o + 8], td[o + 9], td[o + 10], td[o + 11], 0, 0, 0, 1); };
  const aoSkin = bones.map((_, i) => skinAt(aoFrame, i));

  // ---- geometry: merge each LOD's parts, then occlusion and grime over all of them at once
  const budget = KIT.BUDGET[meta.class];
  const timing = { build: Math.round(tBuild), clips: Math.round(tClips), merge: 0, ao: 0 };
  tt0 = performance.now();
  const merged = builds.map((b, lod) => mergeParts(b.K, boneIdx, restW, err, warn, lod, variants));
  timing.merge = Math.round(performance.now() - tt0); tt0 = performance.now();
  timing.aoSplit = bakeOcclusion(merged, aoSkin, meta, opt);
  timing.ao = Math.round(performance.now() - tt0);
  const lods = merged.map((g, lod) => {
    const lim = budget ? (hero && lod === 0 ? budget[0] * 3 : budget[lod]) : 0;
    // the budget holds for what one instance can draw: of a variant group's parts only the heaviest choice, of a
    // loose bit the heavier of its on and off parts (a hidden part costs a vertex pass, no pixels)
    g.drawn = drawnTris(g, groups);
    if (budget && g.drawn > lim) err((hero && lod === 0 ? 'the hero level' : 'LOD ' + lod) + ' has ' + g.drawn + ' triangles drawn at most (' + g.tris + ' with every variant), over the "' + meta.class + '" budget of ' + lim + '; heaviest: ' +
      Object.entries(g.bySource).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, t]) => k + ' ' + t).join(', '));
    return { tris: g.tris, drawn: g.drawn, verts: g.verts, bySource: g.bySource, g: { opaque: g.opaque, cutout: g.cutout, blend: g.blend } };
  });
  for (let l = 1; l < 3; l++) if (lods[l].tris > lods[l - 1].tris) warn('LOD ' + l + ' (' + lods[l].tris + ' triangles) is heavier than LOD ' + (l - 1) + ' (' + lods[l - 1].tris + ')');

  // ---- bounds at the occlusion pose (LOD 0), checked against the design code
  const L0 = merged[0], bx = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const g of [L0.opaque, L0.cutout]) if (g) for (let k = 0; k < 3; k++) { bx[k] = Math.min(bx[k], g.box[k]); bx[k + 3] = Math.max(bx[k + 3], g.box[k + 3]); }
  if (!Number.isFinite(bx[0])) bx.splice(0, 6, -0.3, 0, -0.3, 0.3, 0.6, 0.3);
  const sx = bx[3] - bx[0], sz = bx[5] - bx[2];
  // a flyer's origin is at its flying height, so its ground is meta.fly (tiles, scaled like the model) below it
  const ground = flyer ? -(meta.fly || 0) * scale : 0;
  if (bx[1] < ground - 0.05) warn('reaches ' + (ground - bx[1]).toFixed(2) + ' tiles below the ground at rest');
  if (bx[1] > 0.05 && !flyer) warn('floats ' + bx[1].toFixed(2) + ' tiles above the ground at rest');
  // a clip whose lowest bone pivot goes under the ground (a stoop that digs in; deaths may sink, buildings may fall)
  if (meta.kind === 'unit') for (const name of Object.keys(clipLow)) if (name !== 'death' && clipLow[name] < ground - 0.05) warn('clip "' + name + '" takes a bone ' + (ground - clipLow[name]).toFixed(2) + ' tiles below the ground');
  if (meta.kind === 'building' && meta.size) {
    // a building fills its plot out to 0.92 .. 0.96 of its square (DESIGN.md): over 0.98 it crowds its neighbours,
    // under 0.85 (its wider side) it looks lost on its plot
    const big = Math.max(sx, sz), hi = meta.size * 0.98, lo = meta.size * 0.85;
    if (sx > hi || sz > hi) warn('footprint ' + sx.toFixed(2) + ' x ' + sz.toFixed(2) + ' exceeds 0.98 of its ' + meta.size + '-tile square (' + hi.toFixed(2) + ' tiles; aim for 0.92 .. 0.96)');
    else if (big < lo) warn('footprint ' + sx.toFixed(2) + ' x ' + sz.toFixed(2) + ' fills less than 0.85 of its ' + meta.size + '-tile square (' + lo.toFixed(2) + ' tiles; aim for 0.92 .. 0.96)');
  }

  // ---- emitters, lights and sockets: bones resolved, checked
  const fx = (list, what) => list.map((e) => {
    if (!e.bone) err(what + ' "' + (e.type || 'light') + '" has no bone' + (e.at || ''));
    else if (!(e.bone in boneIdx)) err(what + ' names bone "' + e.bone + '", which is not defined' + (e.at || ''));
    // conditions and strength (MODELS.md, lights and emitters as state)
    for (const k of ['variant', 'unless']) if (e[k] && !variants.includes(e[k])) err(what + ' ' + k + ' "' + e[k] + '" is not in meta.variants' + (e.at || ''));
    for (const k of ['damage', 'built']) if (e[k] && !(Array.isArray(e[k]) && e[k].length === 2)) err(what + ' ' + k + ' must be [lo, hi]' + (e.at || ''));
    if (e.curve) for (const [c, v] of Object.entries(e.curve)) { if (!Array.isArray(v) || !v.length || v.some((x) => typeof x !== 'number')) err(what + ' curve "' + c + '" must be a list of numbers' + (e.at || '')); else if (c !== 'default' && !clips[c] && !['idle', 'walk', 'attack', 'work', 'research', 'death'].includes(c)) warn(what + ' curve names clip "' + c + '", which meta.clips does not have' + (e.at || '')); }
    if (e.channel && !channels.includes(e.channel)) warn(what + ' follows channel "' + e.channel + '", which no driver uses: list it in meta.channels' + (e.at || ''));
    return Object.assign({}, e, { b: boneIdx[e.bone] || 0 });
  });
  const emitters = fx(B0.emitters, 'emitter'), lights = fx(B0.lights, 'light');
  const sockets = {};
  for (const sk of fx(B0.sockets || [], 'socket')) sockets[sk.name] = sk;

  for (const b of builds) for (const i of b.K.issues) issues.push(i);
  const rest = new Float32Array(nb * 16); restW.forEach((m, i) => rest.set(m.elements, i * 16));
  // Detail layers registered by build() itself: a page that did not build the model (a worker did) has never heard of
  // them, so their painted pixels travel with the data (and in the baked file).
  const layerPix = {};
  if (opt.layerPixels !== false) for (const L of KIT.LAYERS.slice(layersBefore)) {
    const px = (n) => { if (!n) return null; const c = KIT.canvasOf(n); return new Uint8Array(c.getContext('2d').getImageData(0, 0, KIT.TS, KIT.TS).data.buffer); };
    // (a painter that needs the page, document.createElement say, cannot run here: the page then builds the model
    // once itself to register the layer and paints it there; see kindFromData)
    try { layerPix[L.name] = { alpha: !!L.alpha, a: px(L.a), h: px(L.h), r: px(L.r), team: px(L.team) }; } catch (e) { warn('detail layer "' + L.name + '" cannot be painted in a worker (' + e.message + '); paint on K.canvas(), not a document canvas'); }
  }
  // The mean colour of each detail layer the kind's vertices use ({ name: [r, g, b] }, its colour map over every
  // 7th texel, by alpha where it has one): until the page has a layer's pixels its slice is filled with this, so a model
  // whose layers are still being painted draws in its own palette's mid-tone, never white (detailArrays)
  const layerMean = {};
  { const used = new Set(); for (const L of lods) for (const g of Object.values(L.g)) if (g && g.aMisc) for (let i = 0; i < g.aMisc.length; i += 4) used.add(g.aMisc[i]);
    for (const li of used) {
      const L = KIT.LAYERS[li]; if (!L || !L.a) continue;
      try {
        const p = KIT.canvasOf(L.a).getContext('2d').getImageData(0, 0, KIT.TS, KIT.TS).data; let r = 0, g = 0, b = 0, w = 0;
        for (let i = 0; i < p.length; i += 28) { const a = L.alpha ? p[i + 3] / 255 : 1; r += p[i] * a; g += p[i + 1] * a; b += p[i + 2] * a; w += a; }
        if (w > 0) layerMean[L.name] = [Math.round(r / w), Math.round(g / w), Math.round(b / w)];
      } catch (e) { /* (a painter that needs the page: no mean, the slice waits in grey) */ }
    } }
  timing.total = Math.round(performance.now() - t0);
  return {
    v: BAKE_VERSION, id, nb, bones: bones.map((b) => b.name), rest, scale, channels, variants, sockets, clips: clipInfo, nf, rows, frames: td, layout, aoFrame,
    lods, box: bx, motion, emitters, lights, issues, timing, layers: KIT.LAYERS.map((l) => l.name), layerPix, layerMean,
  };
}

// every typed array's buffer in baked data, once (to transfer it from a worker rather than copy it)
export function transferables(D) {
  const out = new Set();
  (function walk(v) { if (!v || typeof v !== 'object') return; if (ArrayBuffer.isView(v)) { out.add(v.buffer); return; } for (const k in v) walk(v[k]); })(D);
  return [...out];
}

// @bake-hash off: what follows, to the next 'on', only draws; it does not change what bakeData makes (bakery.js)
// The page half: three.js geometries and the bone texture from bakeData's output. `mod` is the model's module (its
// meta; for a stand-in, the object standIn() returns). Detail layers the bake used are found by name, so a page that
// registered layers in another order still draws the right ones.
export function kindFromData(D, mod, opt = {}) {
  const t0 = performance.now(), meta = (mod && mod.meta) || {}, id = D.id, issues = D.issues.slice();
  if (D.v !== BAKE_VERSION) throw new Error(id + ': baked data of version ' + D.v + ', this rig reads ' + BAKE_VERSION);
  for (const n in D.layerMean || {}) if (!LAYER_MEAN.has(n)) { LAYER_MEAN.set(n, D.layerMean[n]); detMeanAt = Math.min(detMeanAt, KIT.layerIndex(n) < 0 ? detMeanAt : KIT.layerIndex(n)); }
  for (const n in D.layerPix || {}) {
    const L = D.layerPix[n], i = KIT.layerIndex(n);
    // (and by which kind: should its pixels be let go and asked for again, a worker builds that model to paint them anew)
    if (i < 0) { const keys = KIT.layerFromPixels(n, L); for (const k of ['a', 'h', 'r', 'team']) if (keys[k]) { PIXELS.set(keys[k], new Uint8ClampedArray(L[k].buffer, L[k].byteOffset, L[k].length)); registeredBy.set(keys[k], { id, options: opt.options || {} }); } }
    else { const R = KIT.LAYERS[i]; for (const k of ['a', 'h', 'r', 'team']) if (R[k] && L[k] && !PIXELS.has(R[k]) && !PIXELS_DONE.has(R[k])) PIXELS.set(R[k], new Uint8ClampedArray(L[k].buffer, L[k].byteOffset, L[k].length)); }   // (registered here already, by another kind's build, but not yet painted)
  }
  // layers this page still lacks were registered inside build() and could not travel: build the model's coarsest LOD
  // here once, which registers them (they are painted when the arrays are made)
  // (only the layers the kind's vertices use count: a worker's list holds every layer it has seen; coarsest LOD first,
  // then finer ones while some are still missing, as a model may use a layer only in its finer levels)
  const used = new Set();
  for (const L of D.lods) for (const g of Object.values(L.g)) if (g && g.aMisc) for (let i = 0; i < g.aMisc.length; i += 4) used.add(g.aMisc[i]);
  const missing = () => [...used].some((i) => D.layers[i] && KIT.layerIndex(D.layers[i]) < 0);
  const tR0 = performance.now(), nL0 = KIT.LAYERS.length;
  for (let lod = 2; lod >= 0 && missing() && mod && typeof mod.build === 'function'; lod--) {
    try { mod.build(KIT.builder(id, lod), { lod, options: opt.options || {} }); } catch (e) { /* reported below as a missing layer */ }
  }
  // (the layers registered here, by their model: a bake worker asked to paint one builds that model first to know it)
  for (const L of KIT.LAYERS.slice(nL0)) for (const k of ['a', 'h', 'r', 'team']) if (L[k] && !registeredBy.has(L[k])) registeredBy.set(L[k], { id, options: opt.options || {} });
  const tReg = performance.now() - tR0;
  const remap = new Uint8Array(D.layers.length); let same = true;
  D.layers.forEach((n, i) => { let j = KIT.layerIndex(n); if (j < 0) { if (used.has(i)) issues.push({ level: 'warn', msg: id + ': detail layer "' + n + '" is not registered on this page (import the model module first); drawn plain' }); j = 0; } remap[i] = j; if (j !== i) same = false; });
  detailArraysSoon();
  const geo = (G) => {
    if (!G) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(G.position, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(G.normal, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(G.uv, 2));
    g.setAttribute('aBones', new THREE.BufferAttribute(G.aBones, 4));
    g.setAttribute('aWeights', new THREE.BufferAttribute(G.aWeights, 4, true));
    g.setAttribute('aPbr', new THREE.BufferAttribute(G.aPbr, 4, true));
    g.setAttribute('aEmi', new THREE.BufferAttribute(G.aEmi, 4, true));
    let misc = G.aMisc;
    if (!same) { misc = misc.slice(); for (let i = 0; i < misc.length; i += 4) misc[i] = remap[misc[i]] || 0; }
    g.setAttribute('aMisc', new THREE.BufferAttribute(misc, 4));
    g.setAttribute('aCol', new THREE.BufferAttribute(G.aCol, 4, true));
    g.setIndex(new THREE.BufferAttribute(G.index, 1));
    return g;
  };
  const lods = D.lods.map((L) => ({ tris: L.tris, drawn: L.drawn ?? L.tris, verts: L.verts, bySource: L.bySource, opaque: geo(L.g.opaque), cutout: geo(L.g.cutout), blend: geo(L.g.blend) }));
  const boneTex = new THREE.DataTexture(D.frames, TEXW, D.rows, THREE.RGBAFormat, THREE.FloatType);
  boneTex.minFilter = boneTex.magFilter = THREE.NearestFilter; boneTex.generateMipmaps = false; boneTex.needsUpdate = true;
  const rest = []; for (let i = 0; i < D.nb; i++) rest.push(new THREE.Matrix4().fromArray(D.rest, i * 16));
  const bx = D.box, bb = new THREE.Box3(new THREE.Vector3(bx[0], bx[1], bx[2]), new THREE.Vector3(bx[3], bx[4], bx[5])), size = bb.getSize(new THREE.Vector3());
  const bound = { box: bb, size, radius: Math.max(Math.hypot(bx[3], bx[5]), Math.hypot(bx[0], bx[2]), Math.hypot(bx[3], bx[2]), Math.hypot(bx[0], bx[5])), height: bx[4], sphere: null };
  bound.sphere = { y: (bx[1] + bx[4]) / 2, r: Math.hypot(bound.radius, size.y / 2) };
  // the sphere for culling covers every clip: the rest box widened by the furthest any bone pivot moves (a Roc's stoop
  // falls nearly meta.fly below its origin); the rest sphere above stays the LOD's measure of size
  const mo = D.motion || [0, 0, 0, 0, 0, 0], cb = [bx[0] + mo[0], bx[1] + mo[1], bx[2] + mo[2], bx[3] + mo[3], bx[4] + mo[4], bx[5] + mo[5]];
  bound.cull = { x: (cb[0] + cb[3]) / 2, y: (cb[1] + cb[4]) / 2, z: (cb[2] + cb[5]) / 2, r: Math.hypot(cb[3] - cb[0], cb[4] - cb[1], cb[5] - cb[2]) / 2, low: cb[1] };
  bound.cull.rr = bound.cull.r + Math.hypot(bound.cull.x, bound.cull.z);   // (about the origin's vertical: any facing)
  const boneIdx = {}; D.bones.forEach((n, i) => { boneIdx[n] = i; });
  if (!opt.quiet) for (const i of issues) (i.level === 'error' ? console.error : console.warn)('[model] ' + i.msg);
  return {
    id, meta, nb: D.nb, bones: D.bones, boneIdx, rest, scale: D.scale, channels: D.channels, variants: D.variants, combos: combosOf(D.variants), sockets: D.sockets, drawScale: 1, clips: D.clips,
    frames: D.frames, layout: D.layout, nf: D.nf, boneTex, lods, bound, emitters: condOf(D.emitters, D), lights: condOf(D.lights, D), issues, aoFrame: D.aoFrame,
    ms: D.timing.total, timing: Object.assign({}, D.timing, { page: Math.round(performance.now() - t0), reg: Math.round(tReg) }),
  };
}

// A bone's skin matrix of a baked kind at a (fractional) frame, into `out` (Matrix4): for emitters and lights on the
// CPU (FX), for picking, and for tools. It maps model space at rest to model space posed, so a point given in the
// bone's own frame goes through kind.rest[b] (the bone's rest transform in model space) first.
export function boneMatrix(kind, frame, b, out = new THREE.Matrix4()) {
  const f0 = Math.floor(frame), k = frame - f0, e = kind.frames, o0 = boneBase(kind.layout, f0, b), o1 = boneBase(kind.layout, f0 + (k > 0 ? 1 : 0), b);
  const g = (i) => e[o0 + i] * (1 - k) + e[o1 + i] * k;
  return out.set(g(0), g(1), g(2), g(3), g(4), g(5), g(6), g(7), g(8), g(9), g(10), g(11), 0, 0, 0, 1);
}
// When each death clip touches down (phase 0..1): the first frame at which the body has come within 5% of its whole
// fall of where it ends (the mean height of the bones' pivots). Filled into meta.clips[name].hit where the model gives none (the Dragon's death gives its own), so the
// effects can raise their dust without a table per kind; a death that does not fall (a tank brewing up) has none.
export function deathTouch(kind) {
  const out = {}, e = kind.frames, R = kind.rest.map((m) => m.elements);
  for (const [n, c] of Object.entries(kind.clips)) {
    if (!/^death/.test(n) || c.loop || !(c.n > 1)) continue;
    const mean = [];
    for (let k = 0; k <= c.n; k++) {
      let m = 0;
      for (let b = 0; b < kind.nb; b++) { const o = boneBase(kind.layout, Math.min(c.start + k, kind.nf - 1), b), r = R[b]; m += e[o + 4] * r[12] + e[o + 5] * r[13] + e[o + 6] * r[14] + e[o + 7]; }
      mean.push(m / kind.nb);
    }
    const end = mean[mean.length - 1], fall = mean[0] - end;
    if (!(fall > 0.05)) continue;
    const k = mean.findIndex((v) => v <= end + 0.05 * fall);
    out[n] = +(k / c.n).toFixed(3);
  }
  return out;
}
// whether a kind's hit reaction has a slot of its own (driver channels 10 and 11: its frame and weight)
export const HIT_CH = 10;
export function hitSlot(kind) { return !!(kind.clips && kind.clips.hit) && kind.channels.length <= HIT_CH; }
// How much a bone is scaled at a frame (the cube root of its skin matrix's determinant over the model's scale): a light
// or an emitter on a bone scaled to nothing is off
export function boneScale(kind, frame, b) {
  const f = Math.round(frame), e = kind.frames, o = boneBase(kind.layout, f, b), sc = kind.scale || 1;
  const det = e[o] * (e[o + 5] * e[o + 10] - e[o + 6] * e[o + 9]) - e[o + 1] * (e[o + 4] * e[o + 10] - e[o + 6] * e[o + 8]) + e[o + 2] * (e[o + 4] * e[o + 9] - e[o + 5] * e[o + 8]);
  return Math.cbrt(Math.abs(det)) / sc;
}
// lights and emitters marked `cond` when actors.js must work out their strength: conditions, a curve, a channel, or a
// bone that scales in some frame
function condOf(list, D) {
  const scales = new Map();
  const scaled = (b) => {
    if (!scales.has(b)) { let any = false; for (let f = 0; f < D.nf && !any; f++) { const s = boneScale({ frames: D.frames, layout: D.layout, scale: D.scale }, f, b); if (Math.abs(s - 1) > 0.02) any = true; } scales.set(b, any); }
    return scales.get(b);
  };
  return list.map((E) => Object.assign(E, { cond: !!(E.damage || E.built || E.variant || E.unless || E.upgrade || E.curve || E.channel || (E.scaled !== false && scaled(E.b))) }));
}
// the frame (float, into the bone texture) for a clip at a phase 0..1
export function frameOf(kind, clip, phase) {
  const c = kind.clips[clip] || kind.clips.idle;
  const p = c.loop ? phase - Math.floor(phase) : Math.min(1, Math.max(0, phase));
  return c.start + p * c.n;
}

// @bake-hash on
// ---------------------------------------------------------------------------------------------- merging parts
// (THREE.Color takes a hex as sRGB and keeps it linear: no conversion here)
const SRGB = (h) => new THREE.Color(h);
const toByte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
const lin2srgb = (c) => c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
function mergeParts(K, boneIdx, restW, err, warn, lod, variants) {
  const id = K.modelId, groups = { opaque: newGroup(), cutout: newGroup(), blend: newGroup() };
  const nm = new THREE.Matrix3(), M = new THREE.Matrix4(), v = new THREE.Vector3(), n = new THREE.Vector3(), cTmp = new THREE.Color(), cPart = new THREE.Color();
  const bySource = {}, byVar = {};               // triangles per source line, so a budget overrun can say what is heavy
  for (const p of K.parts) {
    const where = (p.at || '') + ' (LOD ' + lod + ')';
    if (!KIT.isMaterial(p.mat)) { err('a part has a material that is not a kit descriptor (use K.M.*)' + where); continue; }
    if (!p.geo || !p.geo.isBufferGeometry || !p.geo.attributes.position) { err('a part has no geometry' + where); continue; }
    if (p.type === 'mesh') {
      if (!p.bone) { err('a part has no bone (give { bone } or call K.at(name) first)' + where); continue; }
      if (!(p.bone in boneIdx)) { err('a part names bone "' + p.bone + '", which is not defined' + where); continue; }
    }
    const mat = p.mat, gr = groups[mat.alpha === 'cutout' ? 'cutout' : mat.alpha === 'blend' ? 'blend' : 'opaque'];
    let g = p.geo;
    if (mat.flat && !g.userData.keepNormals) { g = (g.index ? g.toNonIndexed() : g.clone()); g.deleteAttribute('normal'); g.computeVertexNormals(); }
    else if (!g.attributes.normal) { g = g.clone(); g.computeVertexNormals(); }
    const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, gcol = g.attributes.color, cnt = pos.count;
    M.copy(p.xf); if (p.type === 'mesh' && p.space === 'bone') M.premultiply(restW[boneIdx[p.bone]]);
    nm.getNormalMatrix(M);
    const flip = M.determinant() < 0;
    // per-vertex skin: one bone, or up to four from the weights
    let si = null, sw = null;
    if (p.type === 'skin') {
      si = new Uint8Array(cnt * 4); sw = new Uint8Array(cnt * 4);
      if (typeof p.weights === 'function') {
        for (let i = 0; i < cnt; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(M);
          const w = p.weights(i, v.x, v.y, v.z) || {}, list = Object.entries(w).filter((e) => e[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 4);
          if (!list.length) { err('a skinned part gives vertex ' + i + ' no weights' + where); list.push(['root', 1]); }
          let s = 0; for (const e of list) { if (!(e[0] in boneIdx)) { err('a skinned part weights bone "' + e[0] + '", which is not defined' + where); e[0] = 'root'; } s += e[1]; }
          let left = 255;
          list.forEach((e, k) => { const q = Math.floor(e[1] / s * 255); si[i * 4 + k] = boneIdx[e[0]]; sw[i * 4 + k] = q; left -= q; });
          sw[i * 4] += left;          // the list is heaviest first
        }
      } else if (p.weights && p.weights.index) {
        const map = p.weights.names.map((nme) => { if (!(nme in boneIdx)) { err('a skinned part names bone "' + nme + '", which is not defined' + where); return 0; } return boneIdx[nme]; });
        for (let i = 0; i < cnt * 4; i++) { si[i] = map[p.weights.index[i]] || 0; }
        for (let i = 0; i < cnt; i++) {
          // whole 255ths, rounded down, the remainder to the heaviest slot (rounding each could overshoot 255)
          const W = p.weights.weight; let s = 0, big = 0, left = 255;
          for (let k = 0; k < 4; k++) { s += W[i * 4 + k]; if (W[i * 4 + k] > W[i * 4 + big]) big = k; }
          for (let k = 0; k < 4; k++) { const q = Math.floor(W[i * 4 + k] / (s || 1) * 255); sw[i * 4 + k] = q; left -= q; }
          sw[i * 4 + big] += left;
        }
      } else { err('a skinned part needs weights (a function or { names, index, weight })' + where); continue; }
    }
    const bi = p.type === 'mesh' ? boneIdx[p.bone] : 0;
    // the material, per vertex
    const base = SRGB(mat.color); if (p.color !== undefined) base.multiply(cPart.copy(SRGB(p.color)));
    const emi = new THREE.Color(mat.emissive), layer = KIT.layerIndex(mat.layer);
    if (layer < 0) { err('material "' + mat.name + '" names detail layer "' + mat.layer + '", which does not exist' + where); }
    // a part shown only with a variant bit (o.variant) or hidden by one (o.unless): bits 2-6 hold the variant's
    // index + 1, bit 7 says which. A part with both (shown with its variant unless the other is on: a dock's skins
    // k2 unless k4) takes a bit of its own, 'k2&!k4', appended to the variants: the actor layer sets it from the two
    // (combos, below), so the vertex format keeps one variant per part
    let vName = p.variant || p.unless;
    for (const k of ['variant', 'unless']) if (p[k] && !variants.includes(p[k])) err('a part names variant "' + p[k] + '", which meta.variants does not list' + where);
    if (p.variant && p.unless && variants.includes(p.variant) && variants.includes(p.unless)) {
      vName = p.variant + '&!' + p.unless;
      if (!variants.includes(vName)) { variants.push(vName); if (variants.length > MAX_VARIANTS) err(variants.length + ' variants with the variant-unless pairs: at most ' + MAX_VARIANTS + where); }
    }
    const vi = vName ? variants.indexOf(vName) : -1;
    // ([court6] mat.noRim: the variant field's spare value 31 (MAX_VARIANTS is 24), read as 'unless variant 30', which no
    // instance has, so the part always shows; the fragment shader damps the owner's rim on it: a black cape that the
    // rim lit navy from the game camera. A part on a variant keeps its rim)
    const flags = (p.shadow ? 0 : 1) | (mat.alpha === 'cutout' ? 2 : 0) | (vi >= 0 ? ((vi + 1) << 2) | (p.variant ? 128 : 0) : mat.noRim ? 31 << 2 : 0);
    // a code in the low two bits of the emissive's fourth byte: 1 or 2, a tread scrolling with trackL or trackR; 3,
    // light in the owner's hue (a tread gives no light, so one code serves both). The layer has a byte of its own.
    if (mat.tread && mat.teamGlow) err('material "' + mat.name + '" is both a tread and a team glow' + where);
    if (mat.tread && mat.tread !== 'L' && mat.tread !== 'R') err('material "' + mat.name + '" has tread "' + mat.tread + '": use \'L\' or \'R\'' + where);
    const code = mat.tread === 'L' ? 1 : mat.tread === 'R' ? 2 : mat.teamGlow ? 3 : 0;
    const sides = mat.side === 'double' && mat.alpha === 'opaque' ? [1, -1] : [1];
    for (const sd of sides) {
      const v0 = gr.n;
      for (let i = 0; i < cnt; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(M);
        n.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize().multiplyScalar(sd);
        if (!Number.isFinite(v.x + v.y + v.z) || !Number.isFinite(n.x + n.y + n.z)) { err('a part has a NaN vertex or normal' + where); v.set(0, 0, 0); n.set(0, 1, 0); }
        gr.pos.push(v.x, v.y, v.z); gr.nor.push(n.x, n.y, n.z);
        if (uv) gr.uv.push(uv.getX(i) * mat.rep[0], uv.getY(i) * mat.rep[1]);
        else { const ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z); gr.uv.push((ax > ay && ax > az ? v.z : v.x) * mat.rep[0], (ay > ax && ay > az ? v.z : v.y) * mat.rep[1]); }
        cTmp.copy(base); if (gcol) cTmp.multiply(cPart.setRGB(gcol.getX(i), gcol.getY(i), gcol.getZ(i)));
        gr.col.push(cTmp.r, cTmp.g, cTmp.b); gr.team.push(mat.team);
        gr.pbr.push(toByte(mat.rough), toByte(mat.metal), toByte(mat.bump / 8), 255);
        // the fourth byte: flicker in the top three bits, sheen in the next three (eight steps each are plenty), the code
        gr.emi.push(toByte(emi.r), toByte(emi.g), toByte(emi.b), (Math.round(KIT.clamp(mat.flicker) * 7) << 5) | (Math.round(KIT.clamp(mat.sheen || 0) * 7) << 2) | code);
        gr.misc.push(Math.max(0, layer), Math.min(255, Math.round(mat.glow * 16)), Math.min(255, Math.round(mat.night * 16)), flags);
        if (si) { for (let k = 0; k < 4; k++) { gr.bi.push(si[i * 4 + k]); gr.bw.push(sw[i * 4 + k]); } }
        else { gr.bi.push(bi, 0, 0, 0); gr.bw.push(255, 0, 0, 0); }
        gr.grime.push(mat.grime); gr.aoK.push(mat.ao);
        gr.n++;
      }
      const idx = g.index;
      const tri = (a, b, c) => { if ((sd < 0) !== flip) gr.idx.push(v0 + a, v0 + c, v0 + b); else gr.idx.push(v0 + a, v0 + b, v0 + c); };
      if (idx) for (let i = 0; i < idx.count; i += 3) tri(idx.getX(i), idx.getX(i + 1), idx.getX(i + 2));
      else for (let i = 0; i + 2 < cnt; i += 3) tri(i, i + 1, i + 2);
      const src = (p.src || p.at || '?').replace(/^.*\//, '').replace(/:\d+\)?$/, ''), tc = Math.floor((idx ? idx.count : cnt) / 3);
      bySource[src] = (bySource[src] || 0) + tc;
      if (vName) byVar[(p.variant ? '+' : '-') + vName] = (byVar[(p.variant ? '+' : '-') + vName] || 0) + tc;
    }
  }
  let tris = 0, verts = 0;
  const out = {};
  for (const k of ['opaque', 'cutout', 'blend']) { out[k] = groups[k].n ? finishGroup(groups[k]) : null; if (out[k]) { tris += groups[k].idx.length / 3; verts += groups[k].n; } }
  out.tris = tris; out.verts = verts; out.bySource = bySource; out.byVar = byVar;
  if (!tris) err('LOD ' + lod + ' has no triangles');
  return out;
}
function newGroup() { return { n: 0, pos: [], nor: [], uv: [], col: [], team: [], pbr: [], emi: [], misc: [], bi: [], bw: [], idx: [], grime: [], aoK: [] }; }
function finishGroup(gr) {
  // plain typed arrays (see bakeData); the colour stays linear float until the occlusion bake has darkened it, then
  // becomes sRGB bytes (aCol)
  return {
    position: new Float32Array(gr.pos), normal: new Float32Array(gr.nor), uv: new Float32Array(gr.uv),
    aBones: new Uint8Array(gr.bi), aWeights: new Uint8Array(gr.bw), aPbr: new Uint8Array(gr.pbr), aEmi: new Uint8Array(gr.emi), aMisc: new Uint8Array(gr.misc),
    aCol: null, index: gr.n > 65535 ? new Uint32Array(gr.idx) : new Uint16Array(gr.idx), box: null,
    tmp: { lin: new Float32Array(gr.col), team: gr.team, grime: gr.grime, aoK: gr.aoK },
  };
}

// ---------------------------------------------------------------------------------------------- baked occlusion
// Hemisphere rays from LOD 0's vertices (posed as meta.aoPose, by default the idle clip's first frame) against LOD 0's
// opaque triangles and the ground plane, through a small bounding-volume hierarchy, no longer than a quarter of the
// model's size (occlusion is local: crevices, undersides, joints, the foot of walls; GTAO does the large scale at
// High). Few rays, each vertex's set turned by its own angle, then smoothed over the mesh's edges: the noise of few
// rays averages out between neighbours. LOD 1 and LOD 2 cast nothing: each vertex takes the occlusion of the nearest
// LOD 0 vertex facing the same way, so the coarser LODs carry the same baked shading and do not change colour when
// they switch. Then grime: dirt in the occluded places and near the ground, broken up by noise.
function posedCopy(g, skin) {
  const pos = g.position, nor = g.normal, bi = g.aBones, bw = g.aWeights, n = pos.length / 3;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), S = skin.map((m) => m.elements), e = new Float32Array(12);
  for (let i = 0; i < n; i++) {
    e.fill(0);
    for (let k = 0; k < 4; k++) { const wt = bw[i * 4 + k] / 255; if (!wt) continue; const s = S[bi[i * 4 + k]]; e[0] += s[0] * wt; e[1] += s[1] * wt; e[2] += s[2] * wt; e[4] += s[4] * wt; e[5] += s[5] * wt; e[6] += s[6] * wt; e[8] += s[8] * wt; e[9] += s[9] * wt; e[10] += s[10] * wt; e[3] += s[12] * wt; e[7] += s[13] * wt; e[11] += s[14] * wt; }
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    P[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[3]; P[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[7]; P[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[11];
    const a = nor[i * 3], b = nor[i * 3 + 1], c = nor[i * 3 + 2];
    let nx = e[0] * a + e[4] * b + e[8] * c, ny = e[1] * a + e[5] * b + e[9] * c, nz = e[2] * a + e[6] * b + e[10] * c;
    const l = Math.hypot(nx, ny, nz) || 1; N[i * 3] = nx / l; N[i * 3 + 1] = ny / l; N[i * 3 + 2] = nz / l;
  }
  return [P, N];
}
const AO_RAYS = +(globalThis.AO_RAYS_OVERRIDE || 8);
// a uniform grid over points, for nearest-vertex lookups
function pointGrid(P, cell) {
  const n = P.length / 3, map = new Map(), key = (x, y, z) => ((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) | 0;
  for (let i = 0; i < n; i++) { const k = key(Math.floor(P[i * 3] / cell), Math.floor(P[i * 3 + 1] / cell), Math.floor(P[i * 3 + 2] / cell)); let l = map.get(k); if (!l) map.set(k, (l = [])); l.push(i); }
  return { cell, near(x, y, z, r, fn) { const c = this.cell, x0 = Math.floor((x - r) / c), x1 = Math.floor((x + r) / c), y0 = Math.floor((y - r) / c), y1 = Math.floor((y + r) / c), z0 = Math.floor((z - r) / c), z1 = Math.floor((z + r) / c);
    for (let a = x0; a <= x1; a++) for (let b = y0; b <= y1; b++) for (let d = z0; d <= z1; d++) { const l = map.get(key(a, b, d)); if (l) for (const i of l) fn(i); } } };
}
function bakeOcclusion(merged, skin, meta, opt) {
  // the ground the rays may hit: under a flyer it lies meta.fly below the origin (as for the bounds), not at the
  // origin, or every surface that faces down (a bird's underwing) would bake black
  const groundY = (meta.air || meta.fly) ? -(meta.fly || 0) * (meta.scale || 1) : 0;
  const T = { pose: 0, bvh: 0, cast: 0, smooth: 0, transfer: 0, grime: 0, rays: 0 };
  let t = performance.now();
  const all = [];                                          // every group of every LOD, posed
  merged.forEach((L, lod) => { for (const k of ['opaque', 'cutout', 'blend']) if (L[k]) { const [P, N] = posedCopy(L[k], skin); all.push({ g: L[k], lod, P, N }); } });
  for (const a of all) {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], P = a.P;
    for (let i = 0; i < P.length; i += 3) for (let k = 0; k < 3; k++) { if (P[i + k] < b[k]) b[k] = P[i + k]; if (P[i + k] > b[k + 3]) b[k + 3] = P[i + k]; }
    a.g.box = b;
  }
  const L0 = all.filter((a) => a.lod === 0), box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (const a of L0) for (let k = 0; k < 3; k++) { box[k] = Math.min(box[k], a.g.box[k]); box[k + 3] = Math.max(box[k + 3], a.g.box[k + 3]); }
  const size = Math.max(box[3] - box[0], box[4] - box[1], box[5] - box[2]) || 1, maxD = Math.min(0.9, Math.max(0.12, size * 0.25)), eps = Math.max(0.002, size * 0.002);
  T.pose = performance.now() - t; t = performance.now();
  // the occluder: LOD 0's opaque triangles (meta.aoOccluder = 1 takes LOD 1's: no faster in practice, as the cost is
  // in the boxes a ray passes, not the triangle count)
  const oL = meta.aoOccluder === 1 ? 1 : 0, occ = all.find((a) => a.g === merged[oL].opaque) || L0.find((a) => a.g === merged[0].opaque);
  const bvh = occ ? buildBVH(occ.P, occ.g.index) : null;
  T.bvh = performance.now() - t; t = performance.now();
  const dirs = [];
  for (let k = 0; k < AO_RAYS; k++) { const u = (k + 0.5) / AO_RAYS, r = Math.sqrt(u), an = k * 2.39996; dirs.push([r * Math.cos(an), r * Math.sin(an), Math.sqrt(1 - u)]); }   // cosine-weighted
  const t1 = [0, 0, 0], t2 = [0, 0, 0], ro = [0, 0, 0], rd = [0, 0, 0];
  const cast = (px, py, pz, nx, ny, nzv, seed) => {
    if (Math.abs(nx) < 0.9) { t1[0] = 0; t1[1] = -nzv; t1[2] = ny; } else { t1[0] = nzv; t1[1] = 0; t1[2] = -nx; }
    const l = Math.hypot(t1[0], t1[1], t1[2]) || 1; t1[0] /= l; t1[1] /= l; t1[2] /= l;
    t2[0] = ny * t1[2] - nzv * t1[1]; t2[1] = nzv * t1[0] - nx * t1[2]; t2[2] = nx * t1[1] - ny * t1[0];
    const rot = KIT.hash(seed, 7) * 6.283, cr = Math.cos(rot), sr = Math.sin(rot);
    ro[0] = px + nx * eps; ro[1] = py + ny * eps; ro[2] = pz + nzv * eps;
    let o = 0;
    for (const d of dirs) {
      const dx = d[0] * cr - d[1] * sr, dy = d[0] * sr + d[1] * cr;
      rd[0] = t1[0] * dx + t2[0] * dy + nx * d[2]; rd[1] = t1[1] * dx + t2[1] * dy + ny * d[2]; rd[2] = t1[2] * dx + t2[2] * dy + nzv * d[2];
      // near (a third of the reach) counts fully, far a little over half: two any-hit tests instead of a nearest
      // hit, as close to the distance-weighted sum as eight rays can tell
      let h = Infinity;
      if (rd[1] < -1e-4) { const tg = -(ro[1] - groundY + 0.002) / rd[1]; if (tg > 0) h = tg; }
      if (h < maxD / 3 || (bvh && bvh.any(ro, rd, maxD / 3))) o += 1;
      else if (h < maxD || (bvh && bvh.any(ro, rd, maxD))) o += 0.55;
    }
    T.rays += AO_RAYS;
    return 1 - o / AO_RAYS;
  };
  // LOD 0: cast once per small cell of place and normal (a 150th of the model's size: seams, split parts and the
  // dense rings of rivets and bolts share one cast), then smooth along the triangles' edges
  const qp = 150 / size;
  for (const a of L0) {
    const { P, N } = a, n = P.length / 3, aoK = a.g.tmp.aoK, ao = new Float32Array(n).fill(1), seen = new Map();
    for (let i = 0; i < n; i++) {
      if (!(aoK[i] > 0)) continue;
      const vk = Math.round(P[i * 3] * qp) + ',' + Math.round(P[i * 3 + 1] * qp) + ',' + Math.round(P[i * 3 + 2] * qp) + ',' + Math.round(N[i * 3] * 3) + ',' + Math.round(N[i * 3 + 1] * 3) + ',' + Math.round(N[i * 3 + 2] * 3);
      const s = seen.get(vk);
      if (s !== undefined) { ao[i] = ao[s]; continue; }
      seen.set(vk, i); ao[i] = cast(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2], i);
    }
    T.cast += performance.now() - t; t = performance.now();
    // smoothing: neighbours by edge, two passes, weighted by how alike their normals are
    const I = a.g.index, sum = new Float32Array(n), wsum = new Float32Array(n);
    for (let pass = 0; pass < 2; pass++) {
      sum.fill(0); wsum.fill(0);
      for (let k = 0; k < I.length; k += 3) for (let e = 0; e < 3; e++) {
        const u = I[k + e], v = I[k + (e + 1) % 3], w = Math.max(0, N[u * 3] * N[v * 3] + N[u * 3 + 1] * N[v * 3 + 1] + N[u * 3 + 2] * N[v * 3 + 2]);
        sum[u] += ao[v] * w; wsum[u] += w; sum[v] += ao[u] * w; wsum[v] += w;
      }
      for (let i = 0; i < n; i++) if (wsum[i] > 0) ao[i] = ao[i] * 0.5 + 0.5 * sum[i] / wsum[i];
    }
    a.ao = ao;
    T.smooth += performance.now() - t; t = performance.now();
  }
  // LOD 1 and 2: the nearest LOD 0 vertex facing the same way (cast only where there is none close)
  let grid = null, gP = null, gN = null, gA = null;
  if (all.some((a) => a.lod > 0)) {
    let tot = 0; for (const a of L0) tot += a.P.length;
    gP = new Float32Array(tot); gN = new Float32Array(tot); gA = new Float32Array(tot / 3); let o = 0;
    for (const a of L0) { gP.set(a.P, o); gN.set(a.N, o); gA.set(a.ao, o / 3); o += a.P.length; }
    grid = pointGrid(gP, Math.max(0.02, size / 64));
  }
  for (const a of all) {
    if (a.lod === 0) continue;
    const { P, N } = a, n = P.length / 3, ao = new Float32Array(n), R = grid.cell * 1.5;
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
      let best = -1, bs = Infinity;
      const look = (j) => { const dx = gP[j * 3] - x, dy = gP[j * 3 + 1] - y, dz = gP[j * 3 + 2] - z, dot = gN[j * 3] * nx + gN[j * 3 + 1] * ny + gN[j * 3 + 2] * nz, sc = dx * dx + dy * dy + dz * dz + (1 - dot) * R * R; if (dot > 0.2 && sc < bs) { bs = sc; best = j; } };
      grid.near(x, y, z, R, look);
      if (best < 0) grid.near(x, y, z, R * 3, look);
      ao[i] = best >= 0 ? gA[best] : cast(x, y, z, nx, ny, nz, i);
    }
    a.ao = ao;
  }
  T.transfer = performance.now() - t; t = performance.now();
  // grime and the final colour bytes
  const nz = KIT.noise2(17, 16), nz2 = KIT.noise2(18, 16);
  for (const a of all) {
    const g = a.g, { lin, team, grime, aoK } = g.tmp, P = a.P, n = P.length / 3, col = new Uint8Array(n * 4), pbr = g.aPbr;
    for (let i = 0; i < n; i++) {
      const px = P[i * 3], py = P[i * 3 + 1], pz = P[i * 3 + 2];
      let ao = KIT.lerp(1, Math.max(0.18, Math.pow(Math.max(0, a.ao[i]), 1.25)), aoK[i]);
      ao = toByte(ao) / 255;
      const nv = KIT.fbm(nz, px * 5 + pz * 2.3, py * 5 - pz * 1.7, 3), nv2 = nz2(px * 13 + py * 3, pz * 13 - py * 5);
      const low = 1 - KIT.smooth(py / (0.18 + 0.12 * nv));
      const gr = grime[i] * KIT.clamp(((1 - ao) * 0.9 + low * 0.55 * nv2) * (0.45 + nv * 1.1));
      const k2 = 1 - 0.5 * gr;
      col[i * 4] = toByte(lin2srgb(lin[i * 3] * k2 + 0.012 * gr)); col[i * 4 + 1] = toByte(lin2srgb(lin[i * 3 + 1] * k2 + 0.009 * gr)); col[i * 4 + 2] = toByte(lin2srgb(lin[i * 3 + 2] * k2 + 0.006 * gr));
      col[i * 4 + 3] = toByte(team[i]);
      pbr[i * 4 + 3] = toByte(ao);
      pbr[i * 4] = toByte(Math.min(1, pbr[i * 4] / 255 + gr * 0.25));   // grime is matt
    }
    g.aCol = col; delete g.tmp;
  }
  T.grime = performance.now() - t;
  for (const k in T) T[k] = Math.round(T[k]);
  return T;
}
// A binary BVH over triangles (positions P, index I), any-hit queries along a ray up to tMax. Flat typed arrays.
export function buildBVH(P, I) {
  const nt = I.length / 3, cen = new Float32Array(nt * 3), bmin = new Float32Array(nt * 3), bmax = new Float32Array(nt * 3), ord = new Uint32Array(nt);
  for (let t = 0; t < nt; t++) {
    ord[t] = t;
    for (let a = 0; a < 3; a++) {
      const x = P[I[t * 3] * 3 + a], y = P[I[t * 3 + 1] * 3 + a], z = P[I[t * 3 + 2] * 3 + a];
      bmin[t * 3 + a] = Math.min(x, y, z); bmax[t * 3 + a] = Math.max(x, y, z); cen[t * 3 + a] = (x + y + z) / 3;
    }
  }
  const maxNodes = nt * 2 + 1, nb = new Float32Array(maxNodes * 6), nl = new Int32Array(maxNodes * 2);
  let nn = 0;
  const binN = new Int32Array(12), binB = new Float32Array(72), leftA = new Float64Array(12), leftN = new Int32Array(12);
  function build(s, e) {
    const node = nn++;
    let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, c0 = [Infinity, Infinity, Infinity], c1 = [-Infinity, -Infinity, -Infinity];
    for (let i = s; i < e; i++) {
      const t = ord[i];
      x0 = Math.min(x0, bmin[t * 3]); y0 = Math.min(y0, bmin[t * 3 + 1]); z0 = Math.min(z0, bmin[t * 3 + 2]);
      x1 = Math.max(x1, bmax[t * 3]); y1 = Math.max(y1, bmax[t * 3 + 1]); z1 = Math.max(z1, bmax[t * 3 + 2]);
      for (let a = 0; a < 3; a++) { c0[a] = Math.min(c0[a], cen[t * 3 + a]); c1[a] = Math.max(c1[a], cen[t * 3 + a]); }
    }
    nb.set([x0, y0, z0, x1, y1, z1], node * 6);
    if (e - s <= 4) { nl[node * 2] = -(s + 1); nl[node * 2 + 1] = e - s; return node; }
    // split by the surface-area heuristic over 12 bins of the centroids on each axis (a median split leaves the big
    // triangles of walls and roofs in boxes that span the model, and every ray visits them)
    const NB = 12; let bestCost = Infinity, bestAx = -1, bestBin = 0;
    for (let ax = 0; ax < 3; ax++) {
      const lo = c0[ax], ext = c1[ax] - lo; if (ext < 1e-9) continue;
      binN.fill(0); binB.fill(0);
      for (let k = 0; k < NB; k++) { binB[k * 6] = binB[k * 6 + 1] = binB[k * 6 + 2] = Infinity; binB[k * 6 + 3] = binB[k * 6 + 4] = binB[k * 6 + 5] = -Infinity; }
      for (let i = s; i < e; i++) {
        const t = ord[i], k = Math.min(NB - 1, Math.floor((cen[t * 3 + ax] - lo) / ext * NB)), o = k * 6; binN[k]++;
        for (let q = 0; q < 3; q++) { if (bmin[t * 3 + q] < binB[o + q]) binB[o + q] = bmin[t * 3 + q]; if (bmax[t * 3 + q] > binB[o + 3 + q]) binB[o + 3 + q] = bmax[t * 3 + q]; }
      }
      // areas of the left sweep, then the right sweep scoring each split
      const area = (B) => { const x = B[3] - B[0], y = B[4] - B[1], z = B[5] - B[2]; return x < 0 ? 0 : x * y + y * z + z * x; };
      const acc = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], grow = (k) => { for (let q = 0; q < 3; q++) { acc[q] = Math.min(acc[q], binB[k * 6 + q]); acc[q + 3] = Math.max(acc[q + 3], binB[k * 6 + 3 + q]); } };
      let n = 0;
      for (let k = 0; k < NB - 1; k++) { grow(k); n += binN[k]; leftA[k] = area(acc); leftN[k] = n; }
      acc.splice(0, 6, Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity); n = 0;
      for (let k = NB - 1; k > 0; k--) {
        grow(k); n += binN[k];
        const cost = leftA[k - 1] * leftN[k - 1] + area(acc) * n;
        if (leftN[k - 1] && n && cost < bestCost) { bestCost = cost; bestAx = ax; bestBin = k; }
      }
    }
    let mid;
    if (bestAx < 0) mid = (s + e) >> 1;
    else {
      const lo = c0[bestAx], ext = c1[bestAx] - lo; let i = s, j = e - 1;
      while (i <= j) { const t = ord[i]; if (Math.min(NB - 1, Math.floor((cen[t * 3 + bestAx] - lo) / ext * NB)) < bestBin) i++; else { ord[i] = ord[j]; ord[j] = t; j--; } }
      mid = i; if (mid <= s || mid >= e) mid = (s + e) >> 1;
    }
    const l = build(s, mid), r = build(mid, e);
    nl[node * 2] = l; nl[node * 2 + 1] = r;
    return node;
  }
  build(0, nt);
  // triangles in BVH order: 9 floats each
  const T = new Float32Array(nt * 9);
  for (let i = 0; i < nt; i++) { const t = ord[i]; for (let k = 0; k < 3; k++) { const v = I[t * 3 + k]; T[i * 9 + k * 3] = P[v * 3]; T[i * 9 + k * 3 + 1] = P[v * 3 + 1]; T[i * 9 + k * 3 + 2] = P[v * 3 + 2]; } }
  const stack = new Int32Array(128);
  let anyHit = false;
  return {
    hit(o, d, tMax) {
      const ix = 1 / d[0], iy = 1 / d[1], iz = 1 / d[2];
      let sp = 0, best = tMax; stack[sp++] = 0;
      while (sp) {
        const nd = stack[--sp], b = nd * 6;
        let ta = (nb[b] - o[0]) * ix, tb = (nb[b + 3] - o[0]) * ix, tmin = Math.min(ta, tb), tmax = Math.max(ta, tb);
        ta = (nb[b + 1] - o[1]) * iy; tb = (nb[b + 4] - o[1]) * iy; tmin = Math.max(tmin, Math.min(ta, tb)); tmax = Math.min(tmax, Math.max(ta, tb));
        ta = (nb[b + 2] - o[2]) * iz; tb = (nb[b + 5] - o[2]) * iz; tmin = Math.max(tmin, Math.min(ta, tb)); tmax = Math.min(tmax, Math.max(ta, tb));
        if (tmax < Math.max(tmin, 0) || tmin > best) continue;
        const a = nl[nd * 2];
        if (a < 0) {
          const s = -a - 1, e = s + nl[nd * 2 + 1];
          for (let i = s; i < e; i++) {
            const q = i * 9, e1x = T[q + 3] - T[q], e1y = T[q + 4] - T[q + 1], e1z = T[q + 5] - T[q + 2], e2x = T[q + 6] - T[q], e2y = T[q + 7] - T[q + 1], e2z = T[q + 8] - T[q + 2];
            const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
            if (det > -1e-9 && det < 1e-9) continue;   // both faces: the inside of a roof shades the floor under it
            const inv = 1 / det, tx = o[0] - T[q], ty = o[1] - T[q + 1], tz = o[2] - T[q + 2], u = (tx * px + ty * py + tz * pz) * inv;
            if (u < 0 || u > 1) continue;
            const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, vv = (d[0] * qx + d[1] * qy + d[2] * qz) * inv;
            if (vv < 0 || u + vv > 1) continue;
            const t = (e2x * qx + e2y * qy + e2z * qz) * inv;
            if (t > 1e-5 && t < best) { best = t; if (anyHit) return best; }
          }
        } else { stack[sp++] = a; stack[sp++] = nl[nd * 2 + 1]; }
      }
      return best;
    },
    // whether anything is hit before tMax (stops at the first hit: much cheaper than the nearest)
    any(o, d, tMax) { anyHit = true; const t = this.hit(o, d, tMax); anyHit = false; return t < tMax; },
  };
}

// @bake-hash off: what follows, to the next 'on', only draws; it does not change what bakeData makes (bakery.js)
// ---------------------------------------------------------------------------------------------- shaders
// What every rig shader shares: the instance attributes, the bone fetch, the clip blend, the aim and the skinning.
const GLSL_VERT_PARS = /* glsl */`
uniform highp sampler2D uBones;
uniform int uNB;       // bones (and header texels)
uniform int uFS;       // texels a frame
uniform float uTime, uNight, uHeight, uScale, uHalf, uLeafy;
uniform vec3 uTread;   // channel of trackL, of trackR (-1: none), detail repeats per tile travelled (meta.treadRate)
uniform float uHit;    // 1: channels 10 and 11 carry a third clip (the hit's frame and weight; kinds with at most 10 channels)
attribute vec4 aBones, aWeights, aCol, aPbr, aEmi, aMisc;
attribute vec4 aPose;    // instance: x, y, z (tiles), yaw
attribute vec4 aAnim;    // instance: frame of clip A (float), frame of clip B, weight of B, variant bits
attribute vec4 aTeam;    // instance: team colour (linear rgb), opacity
attribute vec4 aParam;   // instance: built 0..1, damage 0..1, flash, seed (0..1) + 100 x an instance scale when not 1 (instanceSeed)
attribute vec4 aChan0, aChan1, aChan2;   // instance: the twelve driver channels (aim yaws, pitches, wheel spin...)
varying vec2 vRigUv;
varying vec4 vRigCol;    // base colour (linear), team mask
varying vec4 vRigPbr;    // roughness, metalness, bump, occlusion
varying vec3 vRigEmi;    // emitted light (linear, with glow)
varying float vRigSheen; // velvet / rim strength (fur, moss, cloth)
varying vec3 vRigTeam;
varying vec4 vRigInst;   // opacity, built, damage, cut height
varying vec3 vRigPos;    // model-space position
flat varying float vRigLayer;
flat varying float vRigFlags;
ivec2 rigTx(int i) { return ivec2(i & ${TEXW - 1}, i >> ${Math.log2(TEXW)}); }
mat4 rigM(int f, int b) {
  int i = uNB + f * uFS + b;   // (b: the bone's offset in the frame)
  vec4 r0 = texelFetch(uBones, rigTx(i), 0), r1 = texelFetch(uBones, rigTx(i + 1), 0), r2 = texelFetch(uBones, rigTx(i + 2), 0);
  return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
}
mat4 rigClip(float fr, int b) {
  int f0 = int(fr); float k = fr - float(f0);
  mat4 m = rigM(f0, b);
  if (k > 0.002) m = m * (1.0 - k) + rigM(f0 + 1, b) * k;
  return m;
}
float rigChan(int c) {
  vec4 v = c < 4 ? aChan0 : c < 8 ? aChan1 : aChan2; int k = c - (c / 4) * 4;
  return k == 0 ? v.x : k == 1 ? v.y : k == 2 ? v.z : v.w;
}
// turn m about the driver's axis through its pivot by its channel's value (Rodrigues)
mat4 rigDrive(mat4 m, int f, int b, int k) {
  int i = uNB + f * uFS + b + 3 + k * 2;
  vec4 D = texelFetch(uBones, rigTx(i), 0);
  if (D.x < 0.5) return m;
  vec4 X = texelFetch(uBones, rigTx(i + 1), 0);
  float a = rigChan(int(D.x) - 1) * X.w;
  if (a == 0.0) return m;
  vec3 u = X.xyz; float c = cos(a), s = sin(a), t = 1.0 - c;
  mat3 R = mat3(t * u.x * u.x + c, t * u.x * u.y + s * u.z, t * u.x * u.z - s * u.y,
                t * u.x * u.y - s * u.z, t * u.y * u.y + c, t * u.y * u.z + s * u.x,
                t * u.x * u.z + s * u.y, t * u.y * u.z - s * u.x, t * u.z * u.z + c);
  mat4 M = mat4(R); M[3].xyz = D.yzw - R * D.yzw;
  return M * m;
}
mat4 rigBone(int b) {
  vec4 h = texelFetch(uBones, rigTx(b), 0);   // the header: the bone's offset in a frame, its drivers
  int o = int(h.x + 0.5), nc = int(h.y + 0.5);
  mat4 m = rigClip(aAnim.x, o);
  if (aAnim.z > 0.002) m = m * (1.0 - aAnim.z) + rigClip(aAnim.y, o) * aAnim.z;
  // the hit reaction over both (its own slot, so a hit during a change of clip cuts neither)
  if (uHit > 0.5 && aChan2.w > 0.002) m = m * (1.0 - aChan2.w) + rigClip(aChan2.z, o) * aChan2.w;
  int f = int(aAnim.x);
  for (int k = 0; k < ${MAX_CHAIN}; k++) { if (k >= nc) break; m = rigDrive(m, f, o, k); }
  return m;
}
// A destroyed building comes down by its own geometry (actors.js: built = 1 + the collapse's progress, 0..1 over its
// fall): along a jagged line low on its walls (the stumps, a tenth to a half of its height) everything above folds
// over and drops, the walls mostly outward and a few in, the roof and the middle crushed down into the shell, a tall
// narrow building (a tower, a chimney) toppling more as one piece toward one side; the parts go one after another, a
// lurch first, then falling faster as they go. What is left is the building itself wrecked, in its own materials and
// the owner's colour: stumps of wall, the fallen walls and roof lying broken round them (rigClipFrag tears holes in
// whatever fell, most along the break). rigFallF and rigFallD go to the fragment (vRigInst.y, .w) for that.
float rigFallF = 0.0, rigFallD = 0.0;
float rigVH(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rigVN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rigVH(i), rigVH(i + vec3(1, 0, 0)), f.x), mix(rigVH(i + vec3(0, 1, 0)), rigVH(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(rigVH(i + vec3(0, 0, 1)), rigVH(i + vec3(1, 0, 1)), f.x), mix(rigVH(i + vec3(0, 1, 1)), rigVH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
void rigCollapse(inout vec3 p, inout vec3 nrm, float k) {
  float sd = fract(aParam.w) * 61.0, Hh = max(uHeight, 0.2), R = max(uHalf, 0.2);
  vec2 q = p.xz / R;
  float n1 = rigVN(vec3(q * 1.6, sd)), n2 = rigVN(vec3(q * 2.9 + 5.0, sd + 3.0)), n3 = rigVN(vec3(q * 1.3 + 9.0, sd + 7.0));
#ifdef RIG_CUTOUT
  // A crown of leaf cards is never folded like a wall (stretched cards read as one dark smear): it comes apart. Clumps
  // of it (a coarse noise, so a card goes with its neighbours) let go one after another early in the fall, drop to the
  // ground turning slightly and shrinking, and most of them are gone by the time they land (rigClipFrag thins them by
  // rigFallF), leaving a litter of leaves round the stump; the bare boughs (opaque parts) stand a moment longer.
  float lc = rigVN(vec3(p * (2.2 / Hh) + sd)), lt0 = 0.02 + 0.4 * lc * (0.6 + 0.4 * clamp(p.y / Hh, 0.0, 1.0));
  float le = clamp((k - lt0) / 0.32, 0.0, 1.0), lf = le * le;
  rigFallF = lf; rigFallD = 1.0;
  if (lf <= 0.0) return;
  vec2 lo = (length(q) > 0.05 ? normalize(q) : vec2(1.0, 0.0)) * (0.25 + 0.45 * lc) * R;
  float ly = 0.02 + 0.03 * Hh * rigVN(p * 4.0 + sd);
  p.xz += lo * le * (0.4 + 0.6 * lc);
  p.y = mix(p.y, ly + (p.y - ly) * 0.08, lf);
  p.xz += (vec2(rigVN(p * 3.0 + sd + 2.0), rigVN(p * 3.0 + sd + 6.0)) - 0.5) * 0.3 * R * le;
  return;
#endif
  // the lurch: the whole building shudders and sags a little before it goes
  float lurch = smoothstep(0.0, 0.12, k);
  p.y -= Hh * 0.025 * lurch * clamp(p.y / Hh, 0.0, 1.0);
  p.xz += vec2(sin(k * 70.0 + sd), cos(k * 53.0 + sd)) * 0.012 * Hh * lurch * (1.0 - smoothstep(0.1, 0.3, k)) * clamp(p.y / Hh, 0.0, 1.0);
  // (a small building, a tower, falls over as one piece: broken off low, everything above going together the same way, so
  // that at game zoom its silhouette is seen lying down; 'one' is 1 for a footprint of 2, fading out by a Barracks')
  float one = clamp((1.7 - R) / 0.7, 0.0, 1.0);
  float s = mix(Hh * (0.08 + 0.32 * n1 * n1 + 0.1 * n2), Hh * (0.06 + 0.08 * n1), one);
  float d = p.y - s;
  rigFallD = d / Hh;
  if (d <= 0.0) return;
  // when this part goes (the top a moment before the rest), and how far it has fallen: accelerating, as it drops
  // (a tree-like building's boughs, uLeafy, stand bare a moment while its crown comes away, then go faster)
  float t0 = (0.1 + 0.28 * n2 + 0.08 * (1.0 - clamp(p.y / Hh, 0.0, 1.0))) * (1.0 - 0.25 * uLeafy) + 0.22 * uLeafy;
  t0 = mix(t0, 0.14 + 0.04 * n2, one);
  float e = clamp((k - t0) / (0.55 - 0.13 * uLeafy), 0.0, 1.0), f = e * e;
  rigFallF = f;
  if (f <= 0.0) return;
  // (how much it topples as one piece: most for a small tower, least for a Town Hall, which breaks up where it stands)
  float ang = sd * 2.39, slender = clamp(1.35 - 0.55 * R, 0.1, 0.75);
  // (the way it topples: east, west or away north, never toward the game's camera in the south, where a falling tower is
  // seen end-on and reads as a blob)
  vec2 L = normalize(vec2(cos(ang), -0.35 - 0.65 * abs(sin(ang)))), rq = length(q) > 0.2 ? normalize(q) : L;
  float inward = n3 < 0.32 ? -1.0 : 1.0;
  vec2 D = normalize(mix(mix(rq * inward, L, 0.2 + slender), L, one) + vec2(1e-4, 0.0));
  float c = 1.0 - clamp(max(abs(q.x), abs(q.y)), 0.0, 1.0);    // 1 in the middle (roof), 0 at the walls
  // (and it breaks as it folds: the angle changes along the fallen length, so a wall lies in a few pieces at odds and
  // not as one flat panel with its windows whole)
  float th = mix(1.45, 0.55, c * (1.0 - slender)) * (0.82 + 0.3 * n2) * f * (1.0 + 0.3 * sin(d / Hh * 9.0 + n3 * 6.0) * smoothstep(0.03, 0.2, d / Hh));
  th = mix(th, (1.42 + 0.25 * smoothstep(0.45, 0.85, d / Hh)) * f, one);
  float len = mix(d * (1.0 - mix(0.2, 0.75, c * (1.0 - slender)) * f), d * (1.0 - 0.08 * f), one);
  vec3 Dv = vec3(D.x, 0.0, D.y), ax = normalize(cross(vec3(0.0, 1.0, 0.0), Dv));
  float ct = cos(th), st = sin(th);
  p = vec3(p.x, s, p.z) + vec3(0.0, len * ct, 0.0) + Dv * (len * st);
  // crumpled as it lands: the fallen parts no longer flat planes
  p += (vec3(rigVN(p * 3.1 + sd), rigVN(p * 2.7 + sd + 4.0), rigVN(p * 3.3 + sd + 8.0)) - 0.5) * 0.22 * Hh * f * clamp(d / Hh * 2.0, 0.0, 1.0) * (1.0 - 0.6 * one);
  p.y = max(p.y, 0.015 + 0.05 * Hh * n1 * f);
  nrm = nrm * ct + cross(ax, nrm) * st + ax * dot(ax, nrm) * (1.0 - ct);
}
vec3 rigS2L(vec3 c) { return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c)); }
void rigSkin(out vec3 p, out vec3 nrm) {
  mat4 m = rigBone(int(aBones.x)) * aWeights.x;
  if (aWeights.y > 0.0) m += rigBone(int(aBones.y)) * aWeights.y;
  if (aWeights.z > 0.0) m += rigBone(int(aBones.z)) * aWeights.z;
  if (aWeights.w > 0.0) m += rigBone(int(aBones.w)) * aWeights.w;
  p = (m * vec4(position, 1.0)).xyz;
  // normals by the cofactor matrix (the inverse transpose up to a factor), so a bone scaled unevenly (a squashed
  // belly, a stretched neck) still lights right; a bone scaled to nothing keeps the plain transform (its part collapses).
  // A vertex vanishes only when all of its weight is on bones scaled to nothing: a rigid part on such a bone, or a skin
  // weighted wholly to it, goes; a skin shared with bones that keep their size only shrinks toward them (a web strung
  // between two legs cannot be hidden by a third bone unless its vertices are weighted to that bone alone)
  vec3 c0 = m[0].xyz, c1 = m[1].xyz, c2 = m[2].xyz;
  mat3 cof = mat3(cross(c1, c2), cross(c2, c0), cross(c0, c1));
  float det = dot(c0, cof[0]);
  nrm = abs(det) > 1e-9 ? cof * normal * sign(det) : mat3(m) * normal;
  // a part tied to a variant bit that this instance does not show collapses to a point (draws nothing)
  int fl = int(aMisc.w + 0.5), vi = (fl >> 2) & 31;
  if (vi > 0) { bool on = ((int(aAnim.w + 0.5) >> (vi - 1)) & 1) == 1; if (on != ((fl & 128) != 0)) p = vec3(0.0); }
#ifdef RIG_CUTOUT
  // leaf cards sway in the wind, each part of a crown a little out of step
  float ph = dot(p, vec3(1.7, 2.3, 1.3)) + fract(aParam.w) * 6.0;
  p += vec3(sin(uTime * 1.3 + ph), sin(uTime * 1.9 + ph * 1.4) * 0.6, cos(uTime * 1.1 + ph * 0.8)) * 0.03 * clamp(p.y, 0.0, 1.0);
#endif
  vRigPos = p;
  if (aParam.x > 1.0005) rigCollapse(p, nrm, clamp(aParam.x - 1.0, 0.0, 1.0));
  // the instance: draw scale, facing, place
  float cy = cos(aPose.w), sy = sin(aPose.w), isc = aParam.w >= 1.0 ? floor(aParam.w) * 0.01 : 1.0;
  mat3 Y = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy);
  p = Y * (p * uScale * isc) + aPose.xyz; nrm = Y * nrm;
}
void rigVary() {
  // the layer (a byte of its own), and the code in the emissive's fourth byte (1, 2: tread on trackL, trackR; 3: team glow)
  int rigEv = int(aEmi.a * 255.0 + 0.5), code = rigEv & 3;
  vRigUv = uv;
  if (code == 1 || code == 2) { float ci = code == 1 ? uTread.x : uTread.y; if (ci >= 0.0) vRigUv.y += rigChan(int(ci)) * uTread.z; }
  vRigCol = vec4(rigS2L(aCol.rgb), aCol.a);
  vRigPbr = aPbr;
  float rigFk = float(rigEv >> 5) / 7.0; vRigSheen = float((rigEv >> 2) & 7) / 7.0;
  float fl = rigFk > 0.0 ? 1.0 + rigFk * (0.55 * sin(uTime * 13.1 + fract(aParam.w) * 40.0) * 0.5 + 0.3 * sin(uTime * 7.3 + fract(aParam.w) * 17.0) + 0.25 * sin(uTime * 23.0 + fract(aParam.w) * 9.0) - 0.1) : 1.0;
  float glow = mix(aMisc.y, aMisc.z, uNight) / 16.0 * fl;
  vec3 e = rigS2L(aEmi.rgb);
  // light in the owner's hue: the team colour at full strength (its brightest channel 1), a little white in the
  // core so it reads as light and not as paint, as bright as the material's own emissive colour
  if (code == 3) e = mix(aTeam.rgb / max(max(aTeam.r, aTeam.g), max(aTeam.b, 1e-4)), vec3(1.0), 0.12) * max(e.r, max(e.g, e.b));
  vRigEmi = e * glow + vec3(1.0, 0.95, 0.85) * aParam.z;
  vRigTeam = aTeam.rgb;
  vRigInst = vec4(aTeam.a, aParam.x, aParam.y, aParam.x * (uHeight + 0.06));
  // (collapsing: y carries how far this part has fallen, 1.001 + 0.998 f, and w its height over the break in heights)
  if (aParam.x > 1.0005) vRigInst.yw = vec2(1.001 + 0.998 * rigFallF, rigFallD);
  vRigLayer = aMisc.x;
  vRigFlags = aMisc.w;
}
`;
const GLSL_FRAG_PARS = /* glsl */`
precision highp sampler2DArray;
uniform sampler2DArray uDetA, uDetB;
uniform float uTime, uNight, uDebug, uLeafy, uUnit;
#ifdef RIG_SEE
// The last step of a see-through unit (role 'see', drawn premultiplied: blend One, OneMinusSrcAlpha), on the colour
// as it goes out. Anything but a seen Veilblade (vt 0): its colour times its alpha, the plain blend it always had.
// A seen Veilblade (vt 1; the owner's note 149: "make the details of the visible veilblade model more prominent ...
// while keeping it somewhat transparent"): it is near-black wool, and a quarter of the ground laid over it lifted
// its blacks to a mid grey on snow and to an olive smear on grass, so hood, folds and blade went to one pale ghost.
// So: its own light and dark pulled apart a little (about a mid-dark pivot), its alpha raised where the picture
// changes fast across it (an edge of the hood, a fold, the blade: what the eye reads detail from), and the ground
// behind it kept at 0.65 of what plain blending would let through, dimmed like a smoked glass rather than laid over
// the figure; broad cloth stays see-through, so it still reads as cloaked beside a solid unit.
void rigSeeOut(inout vec4 c, float vt) {
  if (vt < 0.5) { c.rgb *= c.a; return; }
  float l = max(dot(c.rgb, vec3(0.2126, 0.7152, 0.0722)), 1e-4);
  c.rgb *= pow(l / 0.25, 0.25);
  c.a = clamp(c.a + 0.45 * smoothstep(0.01, 0.06, fwidth(sqrt(l))), 0.0, 1.0);
  c.rgb *= c.a; c.a = 1.0 - (1.0 - c.a) * 0.65;
}
#endif
uniform vec2 uDith; uniform float uMark, uBumpBand;
varying vec2 vRigUv;
varying vec4 vRigCol, vRigPbr, vRigInst;
varying vec3 vRigEmi, vRigTeam, vRigPos;
varying float vRigSheen;
flat varying float vRigLayer;
flat varying float vRigFlags;
float rigBayer(vec2 p) { ivec2 q = ivec2(mod(p, 4.0)); int i = q.x + q.y * 4;
  const float M[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0); return (M[i] + 0.5) / 16.0; }
float rigHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float rigNoise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rigHash(i), rigHash(i + vec3(1, 0, 0)), f.x), mix(rigHash(i + vec3(0, 1, 0)), rigHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(rigHash(i + vec3(0, 0, 1)), rigHash(i + vec3(1, 0, 1)), f.x), mix(rigHash(i + vec3(0, 1, 1)), rigHash(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
// what discards a fragment in every pass: not yet built, faded out (cloak, dying), a leaf card's gap. Returns the
// coverage of a card's edge: with RIG_A2C (alpha to coverage, on a multisampled target) the edge is a one-pixel ramp
// that the samples share out, so fur, feathers and leaves get soft edges and shell fur its fine strands; with
// RIG_DITHER (no multisampling: Low) the same ramp is dithered; otherwise (shadow maps) a hard cut at 0.42.
float rigClipFrag(vec4 detA) {
  if (vRigInst.y < 0.999 && vRigPos.y > vRigInst.w) discard;
  // a collapsing building's fallen parts break up: holes torn in them, most along the break, more as they come down
#ifdef RIG_CUTOUT
  // (a crown coming apart: clumps of cards gone as they fall, a sixth of them left lying as litter)
  if (vRigInst.y > 1.0005 && rigNoise(vRigPos * 2.5 + 11.0) * 0.8 + rigNoise(vRigPos * 9.0) * 0.2 < (vRigInst.y - 1.001) / 0.998 * 0.88 - 0.04) discard;
#else
  if (vRigInst.y > 1.0005 && vRigInst.w > 0.0) {
    float f = (vRigInst.y - 1.001) / 0.998, br = 1.0 - smoothstep(0.0, 0.16, vRigInst.w);
    // (a tree-like building's, uLeafy, more: its fallen boughs lie as a few limbs round the split stump, not as a heap)
    if (f > 0.03 && rigNoise(vRigPos * 6.5 + 3.0) * 0.7 + rigNoise(vRigPos * 17.0) * 0.3 < f * (0.3 + 0.45 * br + 0.3 * uLeafy)) discard;
  }
#endif
#ifndef RIG_SEE
  if (vRigInst.x < 0.999 && rigBayer(gl_FragCoord.xy + uDith) > vRigInst.x) discard;
#endif
#ifdef RIG_CUTOUT
  #if defined(RIG_A2C) || defined(RIG_DITHER)
    float rigCv = clamp((detA.a - 0.42) / max(fwidth(detA.a), 1e-3) + 0.5, 0.0, 1.0);
    #ifdef RIG_A2C
      if (rigCv <= 0.0) discard;
      return rigCv;
    #else
      if (rigCv < rigBayer(gl_FragCoord.xy + 2.0 + uDith)) discard;
      return 1.0;
    #endif
  #else
    if (detA.a < 0.42) discard;
  #endif
#endif
  return 1.0;
}
// (three's perturbNormalArb, guarded: a triangle seen edge-on or smaller than a pixel quad has no derivatives, and a
// strong bump can cancel the normal; either gave NaN, which the bloom pass then spread over the screen in blocks)
vec3 rigPerturb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
  vec3 dx = dFdx(surf_pos.xyz), dy = dFdy(surf_pos.xyz);
  if (dot(dx, dx) < 1e-16 || dot(dy, dy) < 1e-16 || any(isnan(dHdxy))) return surf_norm;
  vec3 vSigmaX = normalize(dx), vSigmaY = normalize(dy), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDirection;
  vec3 r = abs(fDet) * surf_norm - sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  float l = dot(r, r);
  return l > 1e-12 ? r * inversesqrt(l) : surf_norm;
}
`;
function patchVertex(sh, mode) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GLSL_VERT_PARS);
  if (mode === 'depth') {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed, rigN; rigSkin(transformed, rigN); rigVary();');
  } else {
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 rigP, objectNormal; rigSkin(rigP, objectNormal); rigVary();')
      .replace('#include <begin_vertex>', 'vec3 transformed = rigP;');
  }
}
// a building's half width in its own units (the collapse's footprint)
function halfOf(kind) { const b = kind.bound && kind.bound.box; if (!b) return 1; const v = (x) => Math.abs(x || 0); return Math.max(v(b.min.x), v(b.max.x), v(b.min.z), v(b.max.z), 0.2) / (kind.scale || 1); }
function uniformsFor(kind) {
  const ch = kind.channels || [], tr = new THREE.Vector3(ch.indexOf('trackL'), ch.indexOf('trackR'), (kind.meta && kind.meta.treadRate) || 1);
  return (kind.uniforms = kind.uniforms || { uBones: { value: kind.boneTex }, uNB: { value: kind.nb }, uFS: { value: kind.layout.fs }, uHeight: { value: kind.bound.height / (kind.scale || 1) }, uHalf: { value: halfOf(kind) }, uLeafy: { value: kind.lods && kind.lods[0] && kind.lods[0].cutout ? 1 : 0 }, uScale: { value: kind.drawScale || 1 }, uTread: { value: tr }, uHit: { value: hitSlot(kind) ? 1 : 0 }, uUnit: { value: kind.meta && kind.meta.kind === 'building' ? 0 : 1 } });
}
// the main material: variant 'opaque' | 'cutout' | 'blend'
function rigMaterial(kind, variant) {
  // a building's opaque parts are drawn from both sides: the inside faces show only while it is under construction
  // (the cut opens it, and without them the far walls would vanish and the ground show through), dark, as an
  // unlit interior; once built they are discarded (they cost their vertices, a handful of buildings' worth)
  const inside = variant === 'opaque' && kind.meta && kind.meta.kind === 'building';
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, side: (variant === 'opaque' && !inside) || variant === 'ghost' || variant === 'see' ? THREE.FrontSide : THREE.DoubleSide,
    transparent: variant === 'blend' || variant.startsWith('ghost') || variant.startsWith('see'), depthWrite: variant !== 'blend' && !variant.startsWith('ghost') && !variant.startsWith('see') });
  // the placement ghost (batch role 'ghost'): see-through over a depth pass of its own (ghostDepth), so only its
  // nearest surface shows, evenly, and not its insides through one another
  if (variant === 'ghost' || variant === 'ghostCut') { m.defines = variant === 'ghost' ? { RIG_BLEND: '', RIG_GHOST: '' } : { RIG_BLEND: '', RIG_GHOST: '', RIG_CUTOUT: '' }; m.depthFunc = THREE.LessEqualDepth; }
  // a see-through unit (batch role 'see': cloaked, or a body fading out), drawn the same way over its own depth pass
  if (variant === 'see' || variant === 'seeCut') { m.defines = variant === 'see' ? { RIG_BLEND: '', RIG_SEE: '' } : { RIG_BLEND: '', RIG_SEE: '', RIG_CUTOUT: '' }; m.depthFunc = THREE.LessEqualDepth; }
  // (premultiplied by rigSeeOut, which also sets how much of what lies behind is kept: the same blend as before for
  // anything but a seen Veilblade)
  if (variant === 'see' || variant === 'seeCut') { m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; }
  if (variant === 'cutout') { m.defines = { RIG_CUTOUT: '' }; cutoutMode(m); CUTOUTS.add(m); }
  if (variant === 'blend') m.defines = { RIG_BLEND: '' };
  if (inside) { m.defines = { RIG_INSIDE: '' }; m.shadowSide = THREE.BackSide; }   // (shadows cast as from a one-sided material: no new acne)
  // units move by themselves and the stage's temporal pass has no motion for them: they are drawn without its camera
  // offset and mark their pixels so the pass takes no history there (stage.js TAA). Buildings stand still and take it.
  const unit = !(kind.meta && kind.meta.kind === 'building');
  if (unit) m.defines = Object.assign(m.defines || {}, { RIG_UNIT: '' });
  const U = Object.assign(uniformsFor(kind), SHARED);
  m.userData.U = U;      // (for gpumem.js: the detail arrays and bone texture this material draws from)
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    patchVertex(sh, 'standard');
    // (under construction a building's back faces are drawn too, darkened, as the cut-open interior; where a
    // two-sided part, baked as two coincident copies, shows one copy's back face over the other's front face they
    // fought in depth, and leaf roofs and cloths turned dark and speckled until the last frame of the build, then lit
    // up at completion. A vertex whose normal faces away from the camera is set back a hair, so the front face wins.)
    if (inside) sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      if ((vRigInst.y < 0.999 || vRigInst.y > 1.0005) && dot(transformedNormal, mvPosition.xyz) > 0.0) gl_Position.z += 0.00006 * gl_Position.w;`);
    if (unit) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uJit;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  gl_Position.xy -= uJit * gl_Position.w;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_FRAG_PARS)
      .replace('#include <map_fragment>', /* glsl */`
        vec4 rigA = texture(uDetA, vec3(vRigUv, vRigLayer));
        vec4 rigB = texture(uDetB, vec3(vRigUv, vRigLayer));
        float rigCov = rigClipFrag(rigA);
        #ifdef RIG_INSIDE
          if (!gl_FrontFacing && vRigInst.y >= 0.999 && vRigInst.y < 1.0005) discard;   // (a falling building shows its insides where it broke)
        #endif
        float rigTm = vRigCol.a * rigB.b;
        // team paint: the owner's hue at full saturation, as a paint of middling value. A light team colour is
        // darkened to a set luminance, and no channel may pass 0.45: in full sun a stronger channel runs past white
        // and the tone mapping turns the hue (a red to salmon, a blue to lavender). Then weathered: darker in the
        // cavities, and duller and darker in broad patches
        // A yellow is the exception (rigY, 0 for every other seat colour): a yellow is yellow only while it is light,
        // and held to that luminance it went ochre-brown, the colour of the Concord's own brass and brick, so a yellow
        // owner's base read as unpainted. It keeps its own luminance up to a higher cap and is nudged a little towards
        // a purer yellow (green up to 0.68 of red), a signal-yellow enamel lighter and purer than brass beside it.
        // A green is the other exception (rigG: green well ahead of red and of blue, so not the teal): its luminance is
        // nearly all in the green channel, so the cap darkened it the most of any seat (to 58%, a red keeps 85%), to the
        // very value and hue of grass: a green owner's men vanished on the temperate maps. It keeps its own value (a
        // luminance up to 0.27; its channels stay well under the 0.45 at which the hue would turn).
        vec3 rigTc = vRigTeam; float rigTx = max(rigTc.r, rigTc.g);
        float rigY = smoothstep(0.25, 0.45, min(rigTc.r, rigTc.g) / max(rigTx, 1e-4)) * (1.0 - smoothstep(0.08, 0.25, rigTc.b / max(rigTx, 1e-4))) * step(rigTc.g, rigTc.r);
        float rigG = (1.0 - smoothstep(0.3, 0.5, rigTc.r / max(rigTc.g, 1e-4))) * (1.0 - smoothstep(0.45, 0.7, rigTc.b / max(rigTc.g, 1e-4)));
        rigTc.g = mix(rigTc.g, max(rigTc.g, rigTc.r * 0.68), rigY);
        float rigTl = dot(rigTc, vec3(0.2126, 0.7152, 0.0722));
        rigTc *= min(1.0, min(mix(mix(0.15, 0.5, rigY), 0.27, rigG) / max(rigTl, 1e-4), mix(0.45, 0.8, rigY) / max(max(rigTc.r, rigTc.g), max(rigTc.b, 1e-4))));
        float rigWn = rigNoise(vRigPos * 2.7 + 11.0);
        vec3 rigTp = rigTc * mix(0.6, 1.0, vRigPbr.w) * (0.8 + 0.2 * rigWn);
        rigTp = mix(vec3(dot(rigTp, vec3(0.2126, 0.7152, 0.0722))), rigTp, 0.85 + 0.15 * rigWn);
        vec3 rigBase = mix(vRigCol.rgb, rigTp, rigTm) * rigA.rgb;
        #ifdef RIG_INSIDE
          // (0.55: at 0.3 the open top of a box or a pit the cut had not yet reached read from the game camera as a
          // black hole that turned into a crate the moment the cut passed its lid)
          if (!gl_FrontFacing) rigBase *= 0.55;
        #endif
        // cavities darken under direct light too, not only the ambient
        rigBase *= mix(1.0, vRigPbr.w, 0.35);
        // damage: soot and scorch in patches
        float rigDm = min(vRigInst.z, 1.0), rigWk = clamp(vRigInst.z - 1.0, 0.0, 1.0);
        if (rigDm > 0.0) { float sc = smoothstep(0.55, 0.75, rigNoise(vRigPos * 3.1) + rigDm * 0.45 - 0.2); rigBase *= 1.0 - 0.75 * sc * rigDm; }
        // a burnt-out wreck (damage 1..2, actors.js: 2 once its fire has had its way): soot over everything and the
        // paint blistered nearly black, a trace of its colour (the owner's on painted panels) left in patches
        if (rigWk > 0.0) { float bl = smoothstep(0.5, 0.85, rigNoise(vRigPos * 5.3 + 7.0)); rigBase = mix(rigBase, rigBase * (0.07 + 0.2 * bl) + vec3(0.014, 0.012, 0.01), rigWk); }
        // a fallen building (collapsing: y past 1): its leaves wither to a dry brown as they fall and as it burns, its
        // fallen parts duller and dustier than what still stands
        if (vRigInst.y > 1.0005) {
          float rigCf = (vRigInst.y - 1.001) / 0.998;
          #ifdef RIG_CUTOUT
            rigBase = mix(rigBase, vec3(dot(rigBase, vec3(0.3, 0.59, 0.11))) * vec3(1.25, 0.95, 0.6), clamp(max(rigCf, rigWk * 3.0), 0.0, 0.8));
          #endif
          rigBase = mix(rigBase, rigBase * 0.75 + vec3(0.03, 0.026, 0.02), rigCf * 0.6 * (1.0 - uLeafy));
          // (a fallen tree's wood weathers to a pale grey-brown, never darker: in shade, close together, its boughs had
          // read as one black mass)
          rigBase = mix(rigBase, max(rigBase, vec3(0.13, 0.095, 0.065)), rigCf * uLeafy);
        }
        // the placement ghost (actors.js: damage -1, the verdict's colour as its team colour): the building in a light
        // grey, washed in that colour, so it reads as a plan and not as a building already standing
        if (vRigInst.z < -0.5) rigBase = mix(rigBase, vec3(dot(rigBase, vec3(0.3, 0.59, 0.11))), 0.5) * 0.85 + vRigTeam * 0.03;
        diffuseColor.rgb = rigBase;
        #ifdef RIG_BLEND
          diffuseColor.a = rigA.a * vRigInst.x;
        #endif
        #ifdef RIG_GHOST
          diffuseColor.a = 0.72;
        #endif
        #ifdef RIG_SEE
          // a see-through unit (role 'see'): opacity 0..1 is a body fading out, evenly (its alpha, set below); 2 + a is
          // a cloaked unit as its own side sees it: a cool glass of about a, lit at its outline (below)
          // 4 + a a Veilblade seen (an enemy's a detector shows, or one uncloaked) and 6 + a its own side's cloaked
          // one (actors.js): the seen Veilblade's look (rigVt, below and rigSeeOut), the own one cooled half as much
          float rigSee = vRigInst.x - 2.0 * floor(vRigInst.x * 0.5);
          float rigVt = step(3.5, vRigInst.x), rigCloak = step(1.5, vRigInst.x) * (1.0 - rigVt) + step(5.5, vRigInst.x);
          // (its own colours kept, only cooled a little: washed toward grey and halved, the team colour no longer read)
          diffuseColor.rgb = mix(rigBase, rigBase * vec3(0.8, 0.88, 1.0), rigCloak * (1.0 - 0.5 * rigVt));
          // (a seen Veilblade's creases darker: the baked occlusion counts 0.6 more, so its folds hold under the glass)
          diffuseColor.rgb *= mix(1.0, mix(1.0, vRigPbr.w, 0.6), rigVt);
          diffuseColor.a = rigSee;
        #endif
        #ifdef RIG_A2C
          diffuseColor.a = rigCov;
        #endif`)
      // a card keeps the normal it was given on its back face too (three flips it on double-sided faces): a leaf or a
      // lock of fur shades as part of the crown or the coat, not as a flat sheet lit from behind
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#if defined(RIG_CUTOUT) && defined(DOUBLE_SIDED)\n  normal *= faceDirection; nonPerturbedNormal = normal;\n#endif')
      // sheen: velvet, brighter where the surface turns away from the eye, in proportion to the light it gets
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nif (vRigSheen > 0.0) { float rigRim = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0); reflectedLight.indirectDiffuse += (reflectedLight.directDiffuse + reflectedLight.indirectDiffuse) * rigRim * vRigSheen * 1.6; }\n' +
        // moonlight on the outline (WORLD): at night people and beasts were dark cut-outs on the near-white snow; a cool
        // rim, the sheen's falloff, scaled by the night (0 by day), half from the surface's own colour so dark cloth and
        // fur keep an edge too. It is a unit's outline against the ground: on a building's walls (RIG_INSIDE: the
        // buildings' opaque material) a fifth as strong and only towards full night, or a broad trunk or wall took a grey
        // sheen at dusk. (n-rig: on units 0.45, from 0.3: dark units on the volcanic maps' basalt at night)
        '{ float rigMoon = pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0) * uNight;\n#ifdef RIG_INSIDE\n rigMoon *= 0.2 * uNight;\n#endif\n reflectedLight.indirectDiffuse += vec3(0.55, 0.68, 1.0) * (uUnit > 0.5 ? 0.45 : 0.3) * rigMoon * (0.5 + 0.5 * diffuseColor.rgb); }')
      .replace('#include <roughnessmap_fragment>', '// (weathered team paint is matter in its dull patches; a wreck (damage past 1) dull with soot)\nfloat roughnessFactor = clamp(vRigPbr.x * rigB.g + rigTm * 0.15 * (1.0 - rigWn) + 0.6 * clamp(vRigInst.z - 1.0, 0.0, 1.0), 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRigPbr.y * (1.0 - 0.8 * clamp(vRigInst.z - 1.0, 0.0, 1.0));')
      .replace('#include <normal_fragment_maps>', /* glsl */`
        if (vRigPbr.z > 0.0) {
          vec2 dSTdx = dFdx(vRigUv), dSTdy = dFdy(vRigUv);
          float rigFp = max(length(dSTdx), length(dSTdy)) * float(textureSize(uDetB, 0).x);
          float rigBs = vRigPbr.z * 8.0 * (1.0 - uBumpBand * smoothstep(0.6, 2.0, rigFp));
          float Hll = rigBs * rigB.r;
          float dBx = rigBs * texture(uDetB, vec3(vRigUv + dSTdx, vRigLayer)).r - Hll;
          float dBy = rigBs * texture(uDetB, vec3(vRigUv + dSTdy, vRigLayer)).r - Hll;
          normal = rigPerturb(-vViewPosition, normal, vec2(dBx, dBy), faceDirection);
        }`)
      .replace('#include <emissivemap_fragment>', /* glsl */`
        totalEmissiveRadiance = vRigEmi * rigA.rgb * (1.0 - clamp(vRigInst.z - 1.0, 0.0, 1.0));
        // (the owner's paint gives back a little light of its own, more after dark: with no ring under the units any
        // more, their side must read from the unit itself, and a dark unit must not sink into dark ground at night;
        // none on a wreck)
        // and a unit (not a building) has a faint rim of its owner's colour where its outline turns away from the eye:
        // the side of a kind with little paint on it (a Wolf, a Roc, a Sprig) still shows, and at night it stands out
        // of the dark ground
        totalEmissiveRadiance += rigTp * rigTm * (0.06 + 0.1 * uNight) * (1.0 - clamp(vRigInst.z - 1.0, 0.0, 1.0));
        if (uUnit > 0.5 && vRigInst.z > -0.5) {
          float rigRimT = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 4.0);
          // (n-rig, night readability: the night share of the rim raised from 0.1 to 0.2, measured on a night line-up of 12
          // kinds on each map theme, where red units on the desert's red rock and dark ones on basalt sank into the ground)
          // ([court6] a material with noRim (the variant field 31 in the flags) keeps an eighth of it: black cloth stays black)
          float rigNoRim = ((int(vRigFlags + 0.5) >> 2) & 31) == 31 ? 0.12 : 1.0;
          totalEmissiveRadiance += rigTc / max(max(rigTc.r, max(rigTc.g, rigTc.b)), 1e-3) * rigRimT * (0.14 + 0.2 * uNight) * (1.0 - clamp(vRigInst.z - 1.0, 0.0, 1.0)) * rigNoRim;
        }
        // (a fallen building's lights go out: a fallen part's at once, the rest as the wreck takes its fire, by 0.1 burnt)
        if (vRigInst.y > 1.0005) totalEmissiveRadiance *= (1.0 - (vRigInst.y - 1.001) / 0.998) * (1.0 - smoothstep(0.0, 0.1, vRigInst.z - 1.0));   // (a wreck's lamps are out: a tenth left, a strong lamp, a Mite's or a Spider's eyes, still glowed red on the burnt hull)
        // (the placement ghost glows in its verdict's colour, most along its outline; its lamps stay dark)
        if (vRigInst.z < -0.5) totalEmissiveRadiance = vRigTeam * (0.07 + 0.6 * pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0));
        #ifdef RIG_SEE
        // cloaked: a heat-haze shimmer drifts up through the body (soft bands of noise in its own space) and a cool
        // light runs round its outline, so the unit reads as a glassy figure and not as a faded or chequered one
        if (rigCloak > 0.5 && rigVt < 0.5) {
          float rigRim = pow(1.0 - abs(dot(normal, normalize(vViewPosition))), 2.0);
          float rigSh = smoothstep(0.35, 0.8, rigNoise(vRigPos * vec3(6.0, 3.5, 6.0) + vec3(0.0, -uTime * 1.6, uTime * 0.3)));
          diffuseColor.a = clamp(0.12 + rigSee * (0.5 + 0.5 * rigSh) + rigRim * 0.6, 0.0, 0.9);
          // (the light round its outline half in its team's colour: its own side tells whose it is at a glance)
          totalEmissiveRadiance = totalEmissiveRadiance * 0.6 + mix(vec3(0.5, 0.75, 1.0), vRigTeam * 1.3, 0.55) * (rigRim * 0.7 + rigSh * 0.05) * (0.6 + 0.4 * uNight);
        }
        // a seen Veilblade (either side's): its outline nearly solid, so the silhouette stays crisp, and thin bright
        // bands drift up through it, a little clearer where they pass: "cloaked" told by that motion and by the ground
        // through its broad cloth, not by greying the whole figure (the owner's own: its outline faintly in its colour)
        if (rigVt > 0.5) {
          float rigRe = 1.0 - abs(dot(normal, normalize(vViewPosition)));
          diffuseColor.a = mix(diffuseColor.a, 1.0, 0.85 * smoothstep(0.35, 0.9, rigRe));
          float rigSh = rigNoise(vRigPos * vec3(9.0, 4.0, 9.0) + vec3(0.0, -uTime * 1.3, uTime * 0.4));
          float rigBand = smoothstep(0.55, 0.8, rigSh) * (1.0 - smoothstep(0.8, 0.95, rigSh));
          totalEmissiveRadiance += mix(vec3(0.55, 0.75, 1.0), vRigTeam, 0.5 * rigCloak) * rigBand * 0.06 * (0.7 + 0.6 * uNight);
          diffuseColor.a -= rigBand * 0.12;
          totalEmissiveRadiance += vRigTeam * pow(rigRe, 3.0) * 0.12 * rigCloak;
        }
        #endif
        // the construction cut glows along its edge: on walls only (a floor or a ledge lying just under the cut is
        // not an edge; lit whole, it was a glaring lid), judged by the face's own slope in model space
        // (1.1 and a thinner band: at 2.5 a building half risen from the game camera was outlined in gold wire, every
        // edge the cut crossed lit up, louder than the finished building)
        // (not on leaf cards: a crown cut through its leaves glittered like sparks)
        #ifndef RIG_CUTOUT
        if (vRigInst.y < 0.999) {
          vec3 rigFn = cross(dFdx(vRigPos), dFdy(vRigPos));
          float rigUp = dot(rigFn, rigFn) > 1e-20 ? abs(normalize(rigFn).y) : 1.0;
          totalEmissiveRadiance += vec3(1.0, 0.62, 0.25) * 1.1 * smoothstep(0.035, 0.0, vRigInst.w - vRigPos.y) * (1.0 - smoothstep(0.5, 0.85, rigUp)) * (gl_FrontFacing ? 1.0 : 0.4);
        }
        #endif`)
      // (after the tone mapping and the fog: the see-through step works on the colour as it goes out)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#ifdef RIG_SEE\n  rigSeeOut(gl_FragColor, rigVt);\n#endif')
      .replace('#include <aomap_fragment>', /* glsl */`
        { float ambientOcclusion = vRigPbr.w;
          reflectedLight.indirectDiffuse *= ambientOcclusion;
          float dotNV = saturate(dot(geometryNormal, geometryViewDir));
          reflectedLight.indirectSpecular *= computeSpecularOcclusion(dotNV, ambientOcclusion, material.roughness); }`)
      .replace('#include <opaque_fragment>', 'if (uDebug > 0.5) outgoingLight = uDebug < 1.5 ? vec3(vRigPbr.w) : rigBase;\n#include <opaque_fragment>' +
        // (a unit's solid parts mark the pixel for the temporal pass: alpha -4, which survives the multisampled mean
        // of a pixel only partly covered; cut-out cards keep their alpha, which is their coverage)
        '\n#if defined(RIG_UNIT) && !defined(RIG_CUTOUT) && !defined(RIG_BLEND)\n  gl_FragColor.a = mix(gl_FragColor.a, -4.0, uMark);\n#endif');
  };
  m.customProgramCacheKey = () => 'ba-rig-' + variant + (inside ? '-in' : '') + (unit ? '-u' : '') + (variant === 'cutout' ? '-' + CUTOUT_MODE : '');
  return m;
}
// How cutout parts (leaf cards, fur, feathers, shell fur) end at their edges: 'a2c' (alpha to coverage: needs the
// stage's multisampled target; High and Medium), 'dither' (Low, no multisampling) or 'hard' (a cut at 0.42).
let CUTOUT_MODE = 'a2c';
const CUTOUTS = new Set();
function cutoutMode(m) {
  delete m.defines.RIG_A2C; delete m.defines.RIG_DITHER;
  if (CUTOUT_MODE === 'a2c') m.defines.RIG_A2C = ''; else if (CUTOUT_MODE === 'dither') m.defines.RIG_DITHER = '';
  m.alphaToCoverage = CUTOUT_MODE === 'a2c'; m.needsUpdate = true;
}
export function setCutoutMode(mode) {
  if (!['a2c', 'dither', 'hard'].includes(mode) || mode === CUTOUT_MODE) return;
  CUTOUT_MODE = mode; for (const m of CUTOUTS) cutoutMode(m);
}
// the shadow pass: skin, and discard what the main pass discards
function rigDepthMaterial(kind, variant) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  if (variant === 'cutout' || variant === 'seeCut') m.defines = { RIG_CUTOUT: '' };
  if (variant.startsWith('see')) m.defines = Object.assign(m.defines || {}, { RIG_SEE: '' });
  const U = Object.assign(uniformsFor(kind), SHARED);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    patchVertex(sh, 'depth');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + GLSL_FRAG_PARS)
      .replace('#include <map_fragment>', 'if (mod(vRigFlags, 2.0) > 0.5) discard; rigClipFrag(texture(uDetA, vec3(vRigUv, vRigLayer)));');
  };
  m.customProgramCacheKey = () => 'ba-rig-depth-' + variant;
  return m;
}
// the ambient-occlusion pass's normal buffer, skinned (a stage that knows userData.aoMaterial swaps it in)
function rigNormalMaterial(kind) {
  const m = new THREE.MeshNormalMaterial();
  m.blending = THREE.NoBlending;
  m.allowOverride = false;
  const U = Object.assign(uniformsFor(kind), SHARED);
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    patchVertex(sh, 'standard');
    sh.fragmentShader = sh.fragmentShader.replace('#include <packing>', '#include <packing>\n' + GLSL_FRAG_PARS)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n rigClipFrag(vec4(1.0));');
  };
  m.customProgramCacheKey = () => 'ba-rig-normal';
  return m;
}
export function kindMaterials(kind) {
  if (kind.mats) return kind.mats;
  return (kind.mats = {
    opaque: rigMaterial(kind, 'opaque'), cutout: rigMaterial(kind, 'cutout'), blend: rigMaterial(kind, 'blend'),
    depth: rigDepthMaterial(kind, 'opaque'), depthCut: rigDepthMaterial(kind, 'cutout'), normal: rigNormalMaterial(kind),
  });
}

// ---------------------------------------------------------------------------------------------- batches
// One batch draws every instance of one kind at one LOD: a mesh on an InstancedBufferGeometry for the opaque geometry
// and, sharing its instance buffers, one for the leaf cards and one for see-through parts when the model has them.
// (Not three's InstancedMesh: its 4 x 4 instance matrix would take four of WebGL's sixteen vertex attributes; the
// shader places each instance from x, y, z and yaw.) Fill it each frame:
//   b.begin(); b.push(x, y, z, yaw, frameA, frameB, blendB, bits, teamColor (THREE.Color, linear), opacity, built,
//   damage, flash, seed, channels (12 numbers or null)); ...; b.end();
// role 'main' (seen by the camera, receives shadows, casts none) or 'shadow' (casts only: keep its group hidden but
// during the shadow pass, through stage.shadowHooks; see attachShadows).
const INST = ['aPose', 'aAnim', 'aTeam', 'aParam', 'aChan0', 'aChan1', 'aChan2'];
export function makeBatch(kind, lod, role = 'main', cap = 16) {
  const mats = kindMaterials(kind), L = kind.lods[lod], meshes = [];
  const group = new THREE.Group(); group.name = kind.id + '/lod' + lod + '/' + role;
  let capacity = 0, n = 0, inst = null;
  function alloc(c) {
    capacity = c; inst = {};
    for (const k of INST) { inst[k] = new THREE.InstancedBufferAttribute(new Float32Array(c * 4), 4); inst[k].setUsage(THREE.DynamicDrawUsage); }
    // (three.js caps an InstancedBufferGeometry's draws at _maxInstanceCount, which it works out from the instance
    // attributes' size when the geometry is first bound and forgets only when the geometry is disposed: after a
    // regrow the cap would stay at the old capacity, and every instance past it (the 17th Engineer on) would not be
    // drawn while its ring and bar are. Set it to the new capacity.)
    for (const m of meshes) { for (const k of INST) m.geometry.setAttribute(k, inst[k]); m.geometry._maxInstanceCount = c; }
  }
  const add = (geo, mat, depth, variant) => {
    if (!geo) return;
    // a geometry of its own (for its own instance buffers) sharing the kind's vertex buffers
    const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index);
    g.instanceCount = 0;
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false; m.name = kind.id + '/' + variant + lod;
    if (role === 'shadow') { m.castShadow = true; m.receiveShadow = false; }
    else { m.castShadow = false; m.receiveShadow = true; }
    m.customDepthMaterial = depth;
    m.userData.noAO = true;
    if (variant === 'opaque' && role === 'main') m.userData.aoMaterial = mats.normal;
    meshes.push(m); group.add(m);
  };
  if (role === 'ghost') {
    // the placement ghost: its depth first (drawn with the opaque things, no colour), then the see-through surface
    // where that depth is; leaf cards and glass drawn the same way, as part of the shell
    // (the depth pass is pushed back a hair, so the surface it found passes its own test whatever the rounding)
    if (!mats.ghost) {
      mats.ghost = rigMaterial(kind, 'ghost'); mats.ghostCut = rigMaterial(kind, 'ghostCut');
      mats.ghostZ = rigDepthMaterial(kind, 'opaque'); mats.ghostZCut = rigDepthMaterial(kind, 'cutout');
      for (const z of [mats.ghostZ, mats.ghostZCut]) { z.colorWrite = false; z.polygonOffset = true; z.polygonOffsetFactor = 1; z.polygonOffsetUnits = 2; }
    }
    add(L.opaque, mats.ghostZ, mats.depth, 'ghostZ'); add(L.cutout, mats.ghostZCut, mats.depthCut, 'ghostZcut');
    add(L.opaque, mats.ghost, mats.depth, 'ghost'); add(L.cutout, mats.ghostCut, mats.depthCut, 'ghostCut');
    for (const m of meshes) { m.receiveShadow = false; m.renderOrder = 6; }
  } else if (role === 'see') {
    // a see-through unit (cloaked, or a body at the end of its fade; actors.js): as the ghost, its depth first and
    // then its nearest surface see-through over it, so it fades evenly and never shows its insides or a chequer.
    // Made per kind only when one of that kind is see-through on screen.
    if (!mats.see) {
      mats.see = rigMaterial(kind, 'see'); mats.seeCut = rigMaterial(kind, 'seeCut');
      mats.seeZ = rigDepthMaterial(kind, 'see'); mats.seeZCut = rigDepthMaterial(kind, 'seeCut');
      for (const z of [mats.seeZ, mats.seeZCut]) { z.colorWrite = false; z.polygonOffset = true; z.polygonOffsetFactor = 1; z.polygonOffsetUnits = 2; }
    }
    add(L.opaque, mats.seeZ, mats.depth, 'seeZ'); add(L.cutout, mats.seeZCut, mats.depthCut, 'seeZcut');
    add(L.opaque, mats.see, mats.depth, 'see'); add(L.cutout, mats.seeCut, mats.depthCut, 'seeCut');
    for (const m of meshes) m.renderOrder = 5;
  } else {
    add(L.opaque, mats.opaque, mats.depth, 'opaque');
    add(L.cutout, mats.cutout, mats.depthCut, 'cutout');
    if (role === 'main') add(L.blend, mats.blend, mats.depth, 'blend');
  }
  alloc(cap);
  // changed range per attribute since the last end() (lo, hi in floats); fresh: everything (after a reallocation)
  const dirty = new Int32Array(INST.length * 2).fill(0), tmp = new Float32Array(4);
  for (let i = 0; i < INST.length; i++) dirty[i * 2] = 1 << 30;
  let fresh = true, lastN = -1;
  const arrays = () => INST.map((k) => inst[k].array);
  let A = arrays(), Aof = inst;
  function put(i, o, a, b, c, d) {
    const X = A[i];
    tmp[0] = a; tmp[1] = b; tmp[2] = c; tmp[3] = d;
    if (X[o] === tmp[0] && X[o + 1] === tmp[1] && X[o + 2] === tmp[2] && X[o + 3] === tmp[3]) return;
    X[o] = tmp[0]; X[o + 1] = tmp[1]; X[o + 2] = tmp[2]; X[o + 3] = tmp[3];
    if (o < dirty[i * 2]) dirty[i * 2] = o;
    if (o + 4 > dirty[i * 2 + 1]) dirty[i * 2 + 1] = o + 4;
  }
  const tris = ((L.opaque ? L.opaque.index.count / 3 : 0) + (L.cutout ? L.cutout.index.count / 3 : 0)) * (role === 'ghost' || role === 'see' ? 2 : 1) + (role === 'main' && L.blend ? L.blend.index.count / 3 : 0);
  return {
    kind, lod, role, group, meshes, tris,
    get count() { return n; },
    // what the GPU is asked to draw (three.js clamps instanceCount by the geometry's _maxInstanceCount): count and
    // drawn must agree (dev/instances3d.js checks it in a page)
    get drawn() { let d = n; for (const m of meshes) { const g = m.geometry, mx = g._maxInstanceCount; if (!m.visible) d = 0; else d = Math.min(d, g.instanceCount, mx != null ? mx : Infinity); } return d; },
    begin() { n = 0; },
    // Each attribute is written only where a value changed, and end() uploads only the changed range of each: a
    // standing building or an idle crowd costs no upload of what did not change (team colours, channels of kinds
    // without drivers, and so on).
    push(x, y, z, yaw, fa, fb, wb, bits, team, opacity, built, damage, flash, seed, ch) {
      if (n >= capacity) { const old = inst; alloc(Math.max(16, capacity * 2)); for (const k in old) inst[k].array.set(old[k].array); fresh = true; }
      const o = n * 4;
      if (Aof !== inst) { A = arrays(); Aof = inst; }
      // place and frames change nearly every frame: written straight, the whole range uploaded (moved = true)
      const P = A[0], F = A[1];
      P[o] = x; P[o + 1] = y; P[o + 2] = z; P[o + 3] = yaw; F[o] = fa; F[o + 1] = fb; F[o + 2] = wb; F[o + 3] = bits || 0;
      put(2, o, team.r, team.g, team.b, opacity); put(3, o, built, damage, flash, seed);
      if (ch) { put(4, o, ch[0], ch[1], ch[2], ch[3]); put(5, o, ch[4], ch[5], ch[6], ch[7]); put(6, o, ch[8], ch[9], ch[10], ch[11]); }
      else { put(4, o, 0, 0, 0, 0); put(5, o, 0, 0, 0, 0); put(6, o, 0, 0, 0, 0); }
      n++;
    },
    end() {
      if (!n && !lastN) return;                    // empty now and before: nothing to upload or show
      for (let i = 0; i < INST.length; i++) {
        const a = inst[INST[i]], all = fresh || i < 2, lo = all ? 0 : dirty[i * 2], hi = all ? n * 4 : Math.min(dirty[i * 2 + 1], n * 4);
        if (hi > lo) { a.clearUpdateRanges(); a.addUpdateRange(lo, hi - lo); a.needsUpdate = true; }
        dirty[i * 2] = 1 << 30; dirty[i * 2 + 1] = 0;
      }
      fresh = false; lastN = n;
      for (const m of meshes) { m.geometry.instanceCount = n; m.visible = n > 0; }
    },
    dispose() { for (const m of meshes) m.geometry.dispose(); },
  };
}
// The draw scale of a kind (units are drawn larger than authored by one global setting; buildings are not)
export function setDrawScale(kind, s) { kind.drawScale = s; uniformsFor(kind).uScale.value = s; }
// A socket's place in the world for one instance (x, y, z, yaw, at a frame): { x, y, z, yaw }
export function socketWorld(kind, name, frame, x, y, z, yaw, out = {}) {
  const sk = kind.sockets[name]; if (!sk) return null;
  const v = new THREE.Vector3(...sk.pos).applyMatrix4(kind.rest[sk.b]).applyMatrix4(boneMatrix(kind, frame, sk.b)).multiplyScalar(kind.drawScale || 1);
  const s = Math.sin(yaw), c = Math.cos(yaw);
  out.x = x + v.x * c + v.z * s; out.y = y + v.y; out.z = z - v.x * s + v.z * c; out.yaw = yaw;
  return out;
}
// triangles and draw calls one instance of a kind costs at a LOD (main pass, opaque + cards + see-through)
export function lodCost(kind, lod) {
  const L = kind.lods[lod], c = (g) => g ? g.index.count / 3 : 0;
  return { tris: c(L.opaque) + c(L.cutout) + c(L.blend), drawn: L.drawn ?? (c(L.opaque) + c(L.cutout) + c(L.blend)), calls: (L.opaque ? 1 : 0) + (L.cutout ? 1 : 0) + (L.blend ? 1 : 0), verts: L.verts };
}

// Show shadow-only batches to the sun alone. three.js draws the shadow map inside renderer.render(), after it has
// sorted what the camera sees, so a group that is hidden while the camera's list is made and shown while the shadow
// map is drawn casts a shadow without being drawn. stage.shadowHooks (an array of fn(on)) is called with true just
// before the shadow map is drawn and false after; a stage that has none gets them here, by wrapping its renderer's
// shadowMap.render. Returns a function that detaches the groups.
export function attachShadows(stage, shadowGroups) {
  if (!Array.isArray(stage.shadowHooks)) {
    const sm = stage.renderer.shadowMap, orig = sm.render, hooks = stage.shadowHooks = [];
    sm.render = function (lights, scene, camera) { for (const h of hooks) h(true); try { orig.call(this, lights, scene, camera); } finally { for (const h of hooks) h(false); } };
  }
  for (const g of shadowGroups) g.visible = false;
  const hook = (on) => { for (const g of shadowGroups) g.visible = on; };
  stage.shadowHooks.push(hook);
  return () => { const i = stage.shadowHooks.indexOf(hook); if (i >= 0) stage.shadowHooks.splice(i, 1); };
}
