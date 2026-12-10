// Brass & Aether, oblique view: the unit sprite baker, off the page's thread. view.js sends it bake jobs (a unit kind,
// its pose and frame, facing, owner colour, the canvas box and scale) and draws the ImageBitmaps it sends back.
// It loads the same art the page draws with (buildings/kit.js for the shared textures, core.js, the unit files) and
// bakes into OffscreenCanvas exactly as view.js's bake() does on the page, so a sprite is the same whichever thread
// made it. Jobs come in two queues: "now" (a unit on screen needs it this frame; the newest first) and "ahead" (the
// view's bake-ahead list, in order). It works in slices of a few ms, sending what it baked after each, so new jobs
// and a "clear" (the zoom crossed a scale step) are seen between slices.
"use strict";
self.window = self;
// the art makes its canvases (texture tiles, glow sprites) with document.createElement("canvas")
self.document = { createElement: () => new OffscreenCanvas(1, 1) };
const now = [], ahead = [], queued = new Map();       // key -> job
let ai = 0, timer = null, gen = 0;
try {
  importScripts("../buildings/kit.js", "core.js", "units_concord.js", "units_court.js");
  // a test bake: OffscreenCanvas 2D, patterns and gradients all work here, or the page bakes for itself
  const k = Object.keys(OB.UNITS)[0];
  bakeOne({ key: "test", kind: k, w: 40, h: 50, ax: 20, ay: 40, k: 1, alt: 0, yaw: 0, st: { pose: "idle", f: 0, i: 0, n: 4, t: 0, col: "#c03030", dir: 0, yaw: 0, v: "", air: false } });
  postMessage({ ready: true });
} catch (err) {
  postMessage({ failed: String(err && err.stack || err) });
}

function bakeOne(j) {
  const t0 = performance.now();
  const cv = new OffscreenCanvas(Math.max(1, Math.ceil(j.w * j.k)), Math.max(1, Math.ceil(j.h * j.k))), g = cv.getContext("2d");
  g.lineJoin = "round";
  const p = new OB.Pen(g, j.k, j.ax * j.k, j.ay * j.k, j.mode);
  if (j.only !== undefined) p.only = j.only;
  const d = OB.UNITS[j.kind];
  p.tr(0, 0, j.alt || 0); p.rz(j.yaw); if (d.sc) p.sc(d.sc);
  d.draw(p, j.st);
  if (j.mode !== "shadow") p.flush();
  const bm = cv.transferToImageBitmap();
  return { key: j.key, k: j.k, gen: j.gen, bm, ax: j.ax * j.k, ay: j.ay * j.k, marks: p.marks, emits: p.emits, lights: p.lights.length ? p.lights : null, ms: performance.now() - t0 };
}

onmessage = (ev) => {
  const m = ev.data;
  if (m.clear) { now.length = 0; ahead.length = 0; ai = 0; queued.clear(); gen = m.gen; return; }
  for (const j of m.jobs || []) {
    const q = queued.get(j.key);
    if (q) { if (j.now && !q.now) { q.now = true; now.push(q); } continue; }      // asked for now: to the front
    queued.set(j.key, j);
    (j.now ? now : ahead).push(j);
  }
  if (!timer) timer = setTimeout(run, 0);
};

function run() {
  timer = null;
  const t0 = performance.now(), out = [], tr = [];
  while (performance.now() - t0 < 10) {
    let j = null;
    while (now.length && !j) { const c = now.pop(); if (!c.done) j = c; }
    while (!j && ai < ahead.length) { const c = ahead[ai++]; if (!c.done) j = c; }
    if (!j) break;
    j.done = true; queued.delete(j.key);
    if (j.gen !== gen) continue;
    try { const r = bakeOne(j); out.push(r); tr.push(r.bm); }
    catch (err) { out.push({ key: j.key, k: j.k, gen: j.gen, err: String(err && err.message || err) }); }
  }
  if (ai > 2000) { ahead.splice(0, ai); ai = 0; }
  if (out.length) postMessage({ res: out }, tr);
  if (now.length || ai < ahead.length) timer = setTimeout(run, 0);
}
