// Brass & Aether: the ground painter, off the page's thread. Painting a map's whole terrain (R.terrain: fields,
// ground, water, cliffs, rocks, a forest of trees each drawn standing up in the oblique view) takes 2-4 seconds on a
// software renderer, and the page used to do it in one go whenever the ground had to change in play: switching the
// view, the lighting setting changing between full and the lighter modes, the time of day cycled. The page froze
// for those seconds. Here it is painted into an OffscreenCanvas with the same code (render.js, and the oblique trees
// from core.js and props.js baked exactly as view.js bakes them) and sent back as an ImageBitmap, while the page
// goes on drawing the ground it had (game.js paintTerrain).
// In: { id, w, h, T, ter, lev, seed, theme, ob (oblique), C, tracks, roads (co-op lines laid on it), grade (css
// colour multiplied over it at dusk and night, or null) }. Out: { id, bm, glow, cells (where the glow is), trees, trees2 (tree sprites baked
// here for the first time: view.js keeps them so it need not bake them again), ms } or { id, err }.
"use strict";
self.window = self;
self.document = { createElement: () => new OffscreenCanvas(1, 1) };
let ready = false;
try {
  importScripts("../render.js", "../buildings/kit.js", "core.js", "bld_concord.js", "bld_court.js", "props.js");   // (the Court art lends the trees their leaf masses)
  ready = typeof R !== "undefined" && typeof R.terrain === "function";
  postMessage(ready ? { ready: true } : { failed: "render.js did not load" });
} catch (err) {
  postMessage({ failed: String(err && err.stack || err) });
}

// the oblique trees, as view.js's propSprite("tree", "species:variant", 2) and treeHeight bake and measure them
const TREES = new Map(), sent = new Set();
function treeSprite(vv) {
  let sp = TREES.get(vv);
  if (sp) return sp;
  const d = OB.PROPS.tree, b = d.box || [40, 60, 20], k = 2, w = b[0] * 2, h = b[1] + b[2], ax = b[0], ay = b[1];
  const mk = () => new OffscreenCanvas(Math.max(1, Math.ceil(w * k)), Math.max(1, Math.ceil(h * k)));
  const cv = mk(), g = cv.getContext("2d");
  g.lineJoin = "round";
  const p = new OB.Pen(g, k, ax * k, ay * k);
  if (!d.noShadow) {
    const sc = mk(), sg = sc.getContext("2d");
    d.draw(new OB.Pen(sg, p.k, p.ox, p.oy, "shadow"), { v: vv, shadow: true });
    g.save(); g.globalAlpha = d.shadowA == null ? 0.28 : d.shadowA; g.drawImage(sc, 0, 0); g.restore();
  }
  d.draw(p, { v: vv });
  p.flush();
  // its height above its ground point: the first row with opaque pixels (view.js opaqueTop)
  const px = g.getImageData(0, 0, cv.width, cv.height).data;
  let top = cv.height;
  find: for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (px[(y * cv.width + x) * 4 + 3] > 40) { top = y; break find; }
  sp = { cv, ax: ax * k, ay: ay * k, k, h: (ay * k - top) / 2 };
  TREES.set(vv, sp);
  return sp;
}
function terrainTree(g, px, py, r0, sp, v, cap) {
  if (!OB.PROPS.tree) return null;
  const vv = sp + ":" + v, s0 = treeSprite(vv);
  const s = Math.min(r0 / 11, cap ? cap / s0.h : 9);
  g.drawImage(s0.cv, px - s0.ax / 2 * s, py - s0.ay / 2 * s, s0.cv.width / 2 * s, s0.cv.height / 2 * s);
  return s;
}

onmessage = async (ev) => {
  const m = ev.data;
  if (!m || m.id == null) return;
  if (!ready) { postMessage({ id: m.id, err: "not ready" }); return; }
  try {
    const t0 = performance.now();
    const cv = R.terrain(m.w, m.h, m.T, m.ter, m.lev, m.seed, m.theme, m.ob ? { oblique: true, tree: terrainTree, C: m.C } : null);
    if (m.tracks) R.rails(cv, m.tracks, m.T, m.ter, m.w);
    if (m.roads) R.roads(cv, m.roads, m.T);
    if (m.grade) {
      const g = cv.getContext("2d");
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "multiply"; g.globalAlpha = 1;
      g.fillStyle = m.grade; g.fillRect(0, 0, cv.width, cv.height); g.restore();
    }
    const trees = cv.trees ? cv.trees.map((t) => ({ x: t.x, y: t.y, r0: t.r0, sp: t.sp, v: t.v, cap: t.cap, s: t.s })) : null;
    const trees2 = [];
    for (const [vv, sp] of TREES) if (!sent.has(vv)) { sent.add(vv); trees2.push({ vv, ax: sp.ax, ay: sp.ay, k: sp.k, h: sp.h, bm: await createImageBitmap(sp.cv) }); }
    // (where the glow is, for the page's ground tiles: game.js drawGround)
    const cells = cv.glow ? R.glowCellsOf(cv.glow.getContext("2d").getImageData(0, 0, cv.glow.width, cv.glow.height).data, cv.glow.width, cv.glow.height, cv.glow.width / cv.width) : null;
    const bm = cv.transferToImageBitmap(), glow = cv.glow ? cv.glow.transferToImageBitmap() : null;
    const tr = [bm].concat(glow ? [glow] : [], trees2.map((t) => t.bm));
    postMessage({ id: m.id, bm, glow, cells, trees, trees2, ms: performance.now() - t0 }, tr);
  } catch (err) {
    postMessage({ id: m.id, err: String(err && err.stack || err) });
  }
};
