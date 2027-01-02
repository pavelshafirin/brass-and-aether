// The effects' textures, painted once on canvases at load: the particle atlas (8 x 8 tiles of 128 px: smoke, flame,
// sparks, dust, leaves, motes, rings, glyphs...) and the decal atlas (4 x 4 tiles of 256 px: scorches, craters,
// stains, rubble, prints and ruts). Particle tiles are grey (brightness in RGB, coverage in alpha): the particle's
// own colour tints them, so one smoke puff serves black smoke, white steam and yellow dust. Decal tiles carry their
// own colour, which the decal's colour then multiplies. A tile is drawn upright: the top of the tile is "up" for a
// billboard and "forward" for a streak (a spark's head, an arrow's point).
import * as THREE from 'three';

// tile numbers of the particle atlas (row by row)
export const TILE = {
  SMOKE: 0,            // 0..7: eight billowing puffs
  FLAME: 8, FLAME2: 9, FIREBALL: 10, FIREBALL2: 11, SPARK: 12, EMBER: 13, GLOW: 14, FLASH: 15,
  RING: 16, DUST: 17, DUST2: 18, CLOD: 19, SPLINTER: 20, LEAF: 21, LEAF2: 22, MOTE: 23,
  GLINT: 24, SPRAY: 25, TRACER: 26, ARROW: 27, THORN: 28, BEAM: 29, RUNE: 30, GEAR: 31,
  TARGET: 32, FLOWER: 33, CASING: 34, CROSS: 35, VINES: 36, BARK: 37, STREAKPUFF: 38, DROP: 39,
  BRAMBLE: 40, RAIN: 41, EYE: 42, SHELL: 43, ROCKET: 44, FEATHER: 45, CHEVRON: 46, HAZE: 47,
  PETAL: 48, SHARD: 49, SWIRL: 50, SOFTRING: 51, BOLT: 52, WISP: 53, SCALE: 54, STAR: 55,
  RAINSHEET: 56,       // a curtain of rain: fine vertical streaks, thick in the middle, ragged at the edges
};
// tile numbers of the decal atlas
export const DTILE = {
  SCORCH: 0, SCORCH2: 1, SCORCH3: 2, CRATER: 3, OIL: 4, ACID: 5, RUBBLE: 6, WRECK: 7,
  BOOT: 8, PAW: 9, HOOF: 10, RUT: 11, TREAD: 12, WALKER: 13, PAD: 14, BLOOM: 15,
  SPIDER: 16,
};
// (4 tiles across, DECAL_ROWS down: a fifth row was added for the spider's leg tips; gpu.js reads it)
export const DECAL_ROWS = 5;

// ---- numbers and noise (self-contained: the effects do not depend on the model kit)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function noise(seed, P = 16) {
  const R = rng(seed), g = new Float32Array(P * P).map(() => R());
  const at = (i, j) => g[(((j % P) + P) % P) * P + (((i % P) + P) % P)];
  return (x, y) => { const xi = Math.floor(x), yi = Math.floor(y); let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi), b = at(xi + 1, yi), c = at(xi, yi + 1), d = at(xi + 1, yi + 1); return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy; };
}
const fbm = (n, x, y, o = 4) => { let v = 0, a = 0.5, s = 0; for (let i = 0; i < o; i++) { v += a * n(x, y); s += a; x *= 2.03; y *= 2.03; a *= 0.5; } return v / s; };

// Each atlas is painted in steps (a generator yielding after each tile painted pixel by pixel): paintParticles and
// paintDecals paint it at once; paintAtlasesSliced gives the page a frame whenever a step has run sliceMs, with the
// textures made at once and sent when the painting is done (ready). Painted in one go the two held the page about 1.4 s
// while a battle loaded (the effects are made then, index.js). The same steps in the same order: the same pixels.
const runAll = (it) => { for (;;) { const r = it.next(); if (r.done) return r.value; } };
export function paintParticles() { const cv = document.createElement('canvas'); runAll(particleSteps(cv)); return particleTex(cv); }
export function paintDecals() { const cv = document.createElement('canvas'); runAll(decalSteps(cv)); return decalTex(cv); }
export function paintAtlasesSliced(sliceMs = 30) {
  const cvP = document.createElement('canvas'), cvD = document.createElement('canvas');
  const itP = particleSteps(cvP), itD = decalSteps(cvD);
  itP.next(); itD.next();                  // (each canvas sized and its first tile painted before the textures are made)
  const P = particleTex(cvP), D = decalTex(cvD), nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const ready = (async () => {
    for (const [it, a] of [[itP, P], [itD, D]]) {
      let t = performance.now();
      for (;;) { const r = it.next(); if (r.done) break; if (performance.now() - t > sliceMs) { await nextFrame(); t = performance.now(); } }
      a.tex.needsUpdate = true;
    }
  })();
  return { particles: P, decals: D, ready };
}

// ---- the particle atlas
const PS = 128, PN = 8;
function* particleSteps(cv) {
  cv.width = cv.height = PS * PN;
  const cx = cv.getContext('2d');
  const img = cx.createImageData(PS * PN, PS * PN), D = img.data;
  // per-pixel painter: fn(x, y) with x, y in -1..1 (y up) returns [brightness, alpha]
  const pix = function* (tile, fn) {
    const ox = (tile % PN) * PS, oy = Math.floor(tile / PN) * PS;
    for (let j = 0; j < PS; j++) for (let i = 0; i < PS; i++) {
      const v = fn((i + 0.5) / PS * 2 - 1, 1 - (j + 0.5) / PS * 2), q = ((oy + j) * PS * PN + ox + i) * 4;
      const l = clamp(v[0]) * 255, a = clamp(v[1]) * 255;
      D[q] = l; D[q + 1] = l; D[q + 2] = l; D[q + 3] = a;
    }
    yield;
  };
  const n1 = noise(11, 16), n2 = noise(12, 32), n3 = noise(13, 8);
  // billowing smoke: overlapping round lumps of different sizes, each a dome (bright on top of the lump, dark in
  // the creases between them, which gives the cauliflower edge), the union eroded by noise and fraying into wisps
  const billow = (seed, lumps, spread, erode, flat = 1) => {
    const R = rng(seed), L = [];
    for (let k = 0; k < lumps; k++) { const a = R() * 6.283, d = Math.sqrt(R()) * spread; L.push([Math.cos(a) * d, Math.sin(a) * d * flat, 0.24 + R() * 0.26]); }
    const ox = R() * 50, oy = R() * 50;
    return (x, y) => {
      let keep = 1, dome = 0;
      for (const [lx, ly, lr] of L) { const d = Math.hypot(x - lx, (y - ly) / flat) / lr; if (d < 1) { keep *= 1 - (1 - d * d) * (1 - d * d) * 0.95; dome = Math.max(dome, Math.sqrt(1 - d * d)); } }
      const d = 1 - keep, n = fbm(n1, x * 3 + ox, y * 3 + oy, 4), r = Math.hypot(x, y);
      const body = smooth(0.12, 0.6, d + (n - 0.5) * erode);
      // wisps: thin streaks of noise just outside the body
      const w = fbm(n2, x * 2.2 + ox, y * 7 + oy, 3), wisp = smooth(0.58, 0.72, w) * smooth(0.05, 0.3, d) * (1 - body) * 0.45;
      const a = Math.max(body, wisp) * smooth(1, 0.8, r);
      return [0.5 + 0.42 * dome + 0.2 * (fbm(n2, x * 6 + oy, y * 6 + ox, 3) - 0.5), a];
    };
  };
  for (let k = 0; k < 8; k++) yield* pix(TILE.SMOKE + k, billow(100 + k * 7, 7 + (k % 3) * 2, 0.4 + (k % 4) * 0.04, 0.9));
  // a flame tongue: a teardrop that wavers, hottest low in the middle
  const flame = (seed) => { const R = rng(seed), o = R() * 40; return (x, y) => {
    const t = (y + 1) / 2, sway = (fbm(n2, t * 3 + o, o, 3) - 0.5) * 0.5 * t, xx = x - sway;
    const w = 0.52 * Math.pow(Math.max(0, 1 - t), 0.9) * smooth(-0.02, 0.22, t) + 0.001;
    const e = Math.abs(xx) / w, n = fbm(n1, x * 4 + o, y * 2.5 - o, 3);
    const a = smooth(1.05, 0.55, e + (n - 0.5) * 0.7) * smooth(0.02, 0.12, t);
    return [0.45 + 0.55 * (1 - e) * (1 - t * 0.55), a];
  }; };
  yield* pix(TILE.FLAME, flame(5)); yield* pix(TILE.FLAME2, flame(9));
  const fireball = (seed) => { const b = billow(seed, 8, 0.3, 1.1); return (x, y) => { const [, a] = b(x, y), r = Math.hypot(x, y); return [0.4 + 0.6 * smooth(0.9, 0.1, r) * (0.6 + 0.4 * fbm(n2, x * 6 + seed, y * 6, 3)), a]; }; };
  yield* pix(TILE.FIREBALL, fireball(301)); yield* pix(TILE.FIREBALL2, fireball(317));
  // a spark seen moving: a thin hot line, its head at the top
  yield* pix(TILE.SPARK, (x, y) => [1, Math.exp(-(x * x) / 0.012) * smooth(-1, 0.4, y) * smooth(1, 0.8, y) + Math.exp(-(x * x + (y - 0.62) * (y - 0.62)) / 0.02) * 0.6]);
  yield* pix(TILE.EMBER, (x, y) => { const r2 = x * x + y * y; return [1, Math.exp(-r2 / 0.03) + 0.35 * Math.exp(-r2 / 0.18) * smooth(1, 0.7, Math.sqrt(r2))]; });
  yield* pix(TILE.GLOW, (x, y) => { const r2 = x * x + y * y; return [1, Math.exp(-r2 / 0.16) * smooth(1, 0.75, Math.sqrt(r2))]; });
  yield* pix(TILE.FLASH, (x, y) => { const r = Math.hypot(x, y), th = Math.atan2(y, x), rays = Math.pow(Math.abs(Math.cos(th * 3 + 0.3)), 24) + 0.6 * Math.pow(Math.abs(Math.cos(th * 4 + 1.1)), 40);
    return [1, (Math.exp(-r * r * 9) + 0.75 * Math.exp(-r * 3.2) * rays + 0.3 * Math.exp(-r * r * 2.5)) * smooth(1, 0.8, r)]; });
  yield* pix(TILE.RING, (x, y) => { const r = Math.hypot(x, y), n = fbm(n3, Math.atan2(y, x) * 2.5 + 9, r * 3, 3); return [1, Math.exp(-Math.pow((r - 0.8) / 0.075, 2)) * (0.55 + 0.6 * n) + 0.18 * smooth(0.95, 0.5, r) * smooth(0.3, 0.8, r)]; });
  yield* pix(TILE.SOFTRING, (x, y) => { const r = Math.hypot(x, y); return [1, Math.exp(-Math.pow((r - 0.72) / 0.18, 2)) * smooth(1, 0.9, r)]; });
  // dust: flatter, grainier billows
  const dust = (seed) => { const b = billow(seed, 9, 0.42, 1.3, 0.75); return (x, y) => { const [l, a] = b(x, y); return [l * (0.85 + 0.25 * n2(x * 22 + seed, y * 22)), a * (0.8 + 0.2 * n2(x * 30, y * 30 + seed))]; }; };
  yield* pix(TILE.DUST, dust(401)); yield* pix(TILE.DUST2, dust(433));
  yield* pix(TILE.CLOD, (x, y) => { const r = Math.hypot(x, y), th = Math.atan2(y, x), e = 0.55 + 0.25 * fbm(n3, Math.cos(th) * 2 + 3, Math.sin(th) * 2 + 3, 3);
    return [0.45 + 0.45 * fbm(n2, x * 8, y * 8, 3) + 0.2 * smooth(0.2, -0.4, y), smooth(e, e - 0.12, r)]; });
  yield* pix(TILE.SPLINTER, (x, y) => { const t = (y + 1) / 2, w = 0.16 * Math.sin(Math.PI * Math.pow(t, 0.8)) + 0.005, a = smooth(w, w * 0.6, Math.abs(x + (t - 0.5) * 0.08));
    return [0.6 + 0.35 * n2(x * 3, y * 40) , a * smooth(1, 0.92, Math.abs(y))]; });
  const leaf = (curl) => (x, y) => { const t = (y + 1) / 2, xx = x - curl * (t - 0.5) * (t - 0.5) * 1.6, w = 0.42 * Math.pow(Math.sin(Math.PI * t), 0.85) + 0.002;
    const a = smooth(w, w * 0.82, Math.abs(xx)) * smooth(0.98, 0.9, Math.abs(y)), vein = Math.exp(-(xx * xx) / 0.0015) * smooth(0.95, 0.4, t) + Math.exp(-Math.pow(Math.abs(xx) - (t - 0.4) * 0.35, 2) / 0.001) * 0.4 * smooth(0.3, 0.6, t);
    return [0.85 - vein * 0.35 + 0.15 * smooth(0, w, Math.abs(xx)) * (xx > 0 ? -1 : 1) * 0.6, a]; };
  yield* pix(TILE.LEAF, leaf(0.15)); yield* pix(TILE.LEAF2, leaf(-0.4));
  yield* pix(TILE.MOTE, (x, y) => { const r2 = x * x + y * y; return [1, Math.exp(-r2 / 0.012) + 0.45 * Math.exp(-r2 / 0.1) + 0.25 * (Math.exp(-(x * x) / 0.0015 - y * y / 0.4) + Math.exp(-(y * y) / 0.0015 - x * x / 0.4))]; });
  yield* pix(TILE.GLINT, (x, y) => { const r2 = x * x + y * y; return [1, (Math.exp(-r2 / 0.01) + Math.exp(-(x * x) / 0.0012 - y * y / 0.5) + Math.exp(-(y * y) / 0.0012 - x * x / 0.5) + 0.5 * Math.exp(-Math.pow(x - y, 2) / 0.002 - (x + y) * (x + y) / 0.25) + 0.5 * Math.exp(-Math.pow(x + y, 2) / 0.002 - (x - y) * (x - y) / 0.25)) * smooth(1, 0.8, Math.sqrt(r2))]; });
  { const R = rng(77), drops = Array.from({ length: 16 }, () => { const a = R() * 6.28, d = Math.sqrt(R()) * 0.62; return [Math.cos(a) * d, Math.sin(a) * d, 0.04 + R() * 0.08]; });
    yield* pix(TILE.SPRAY, (x, y) => { let a = 0; for (const [dx, dy, r] of drops) a = Math.max(a, smooth(r, r * 0.4, Math.hypot(x - dx, y - dy))); return [0.85 + 0.15 * y, a * 0.95 + 0.12 * Math.exp(-(x * x + y * y) / 0.2)]; }); }
  yield* pix(TILE.TRACER, (x, y) => { const t = (y + 1) / 2; return [1, (Math.exp(-(x * x) / 0.035) + 0.35 * Math.exp(-(x * x) / 0.2)) * Math.pow(t, 1.6) * smooth(1, 0.9, y)]; });
  yield* pix(TILE.BEAM, (x, y) => [1, (Math.exp(-(x * x) / 0.03) * 0.9 + 0.25 * Math.exp(-(x * x) / 0.25)) * smooth(1, 0.94, Math.abs(y))]);
  yield* pix(TILE.STREAKPUFF, (x, y) => { const b = billow(509, 7, 0.32, 1)(x * 1.6, y * 0.6); return [b[0], b[1] * smooth(1, 0.85, Math.abs(y))]; });
  yield* pix(TILE.DROP, (x, y) => { const t = (y + 1) / 2, w = 0.36 * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, t * 1.15)))) * smooth(1, 0.55, t) + 0.001;
    const e = Math.abs(x) / w; return [0.6 + 0.4 * smooth(0.6, 0, Math.hypot(x + 0.1, y + 0.35)), smooth(1, 0.8, e) * smooth(0.95, 0.85, t)]; });
  yield* pix(TILE.RAIN, (x, y) => [1, Math.exp(-(x * x) / 0.004) * smooth(1, 0.6, Math.abs(y)) * 0.9]);
  yield* pix(TILE.SHELL, (x, y) => { const r = Math.hypot(x, y * 1.15); return [0.25 + 0.7 * smooth(0.5, 0, Math.hypot(x + 0.15, y - 0.2)), smooth(0.62, 0.5, r)]; });
  yield* pix(TILE.HAZE, (x, y) => { const r = Math.hypot(x, y), n = fbm(n1, x * 1.6 + 30, y * 1.6 + 30, 4); return [0.75 + 0.3 * n, smooth(1, 0.15, r) * (0.45 + 0.75 * n) * smooth(1, 0.85, r)]; });
  yield* pix(TILE.SWIRL, (x, y) => { const r = Math.hypot(x, y), th = Math.atan2(y, x), s = Math.sin(th * 2 + r * 9); return [1, smooth(0.95, 0.3, r) * smooth(0.05, 0.3, r) * (0.35 + 0.65 * smooth(0.2, 1, s)) * (0.6 + 0.4 * fbm(n2, x * 4, y * 4, 2))]; });
  yield* pix(TILE.WISP, (x, y) => { const t = (y + 1) / 2, sw = Math.sin(t * 7.5 + 1) * 0.18 * t, w = 0.14 + 0.18 * t; return [1, smooth(w, 0, Math.abs(x - sw)) * smooth(0, 0.3, t) * smooth(1, 0.65, t)]; });
  yield* pix(TILE.STAR, (x, y) => { const r = Math.hypot(x, y), th = Math.atan2(y, x), k = 0.32 + 0.32 * Math.pow(Math.abs(Math.cos(th * 2.5)), 3); return [1, smooth(k, k - 0.08, r) + 0.4 * Math.exp(-r * r / 0.2)]; });
  yield* pix(TILE.RAINSHEET, (x, y) => {
    const n = fbm(n1, x * 3 + 70, y * 0.6 + 70, 3), st = Math.pow(0.5 + 0.5 * Math.sin(x * 95 + 9 * Math.sin(x * 11) + n * 4), 5);
    return [0.85 + 0.15 * n, (0.25 + 0.75 * st) * (0.35 + 0.9 * n) * smooth(1, 0.45, Math.abs(x) + 0.25 * n) * smooth(1, 0.7, y) * smooth(-1, -0.6, y)];
  });
  yield* pix(TILE.SCALE, (x, y) => { const r = Math.hypot(x / 0.62, y / 0.9); return [0.55 + 0.4 * n2(x * 3, y * 26) + 0.2 * smooth(0, 0.8, y), smooth(1, 0.86, r)]; });
  yield* pix(TILE.SHARD, (x, y) => { const t = (y + 1) / 2, w = 0.3 * (1 - t) * smooth(0, 0.15, t) + 0.005, a = smooth(w, w * 0.7, Math.abs(x + 0.1 * (1 - t))); return [0.75 + 0.25 * smooth(-0.3, 0.3, x), a]; });
  cx.putImageData(img, 0, 0);

  // ---- tiles drawn with canvas paths (white on clear; the glow is the canvas's shadow blur)
  const draw = (tile, fn) => { const ox = (tile % PN) * PS, oy = Math.floor(tile / PN) * PS; cx.save(); cx.beginPath(); cx.rect(ox, oy, PS, PS); cx.clip(); cx.translate(ox + PS / 2, oy + PS / 2); cx.scale(PS / 2, PS / 2); fn(cx); cx.restore(); };
  const grey = (v, a = 1) => `rgba(${v * 255 | 0},${v * 255 | 0},${v * 255 | 0},${a})`;
  // (draw() paints in the canvas's own frame, y down, so its +y is the tile's bottom, and the texture puts the canvas's
  // top at the strip's leading end: a streak (mode 1) shows the tile's top at its head. drawUp() paints with y up, as
  // pix() does, for the tiles that fly point first: drawn with draw() the arrow, the thorn and the rocket all flew
  // tail first, fletching or fins leading (the owner: "archers arrow projectile faces the wrong direction"))
  const drawUp = (tile, fn) => draw(tile, (c) => { c.scale(1, -1); fn(c); });
  // an arrow, point up, filling its quad's width (the quad is a narrow strip, about a tenth of a tile across: drawn as a
  // thin line down its middle the shaft was a hundredth of a tile wide and never seen): a pale shaft with a dark rim,
  // so it shows over snow as well as grass, a dark iron head, and a broad pale fletching at the tail
  drawUp(TILE.ARROW, (c) => {
    c.fillStyle = grey(0.1, 0.8); c.fillRect(-0.36, -0.86, 0.72, 1.56);
    c.fillStyle = grey(0.72); c.fillRect(-0.17, -0.84, 0.34, 1.5);
    c.fillStyle = grey(0.1, 0.85); c.beginPath(); c.moveTo(0, 1); c.lineTo(0.62, 0.56); c.lineTo(-0.62, 0.56); c.closePath(); c.fill();
    c.fillStyle = grey(0.42); c.beginPath(); c.moveTo(0, 0.9); c.lineTo(0.38, 0.62); c.lineTo(-0.38, 0.62); c.closePath(); c.fill();
    for (const s of [-1, 1]) {
      c.fillStyle = grey(0.1, 0.75); c.beginPath(); c.moveTo(0, -0.34); c.lineTo(0.98 * s, -0.66); c.lineTo(0.98 * s, -1); c.lineTo(0, -0.86); c.closePath(); c.fill();
      c.fillStyle = grey(0.92); c.beginPath(); c.moveTo(0.1 * s, -0.44); c.lineTo(0.84 * s, -0.7); c.lineTo(0.84 * s, -0.94); c.lineTo(0.1 * s, -0.82); c.closePath(); c.fill();
    }
  });
  // a thorn: a dark curved spike with barbs
  drawUp(TILE.THORN, (c) => {
    c.fillStyle = grey(0.55); c.beginPath(); c.moveTo(0, 0.98); c.quadraticCurveTo(0.12, 0.1, 0.09, -0.9); c.lineTo(-0.09, -0.9); c.quadraticCurveTo(-0.1, 0.1, 0, 0.98); c.fill();
    for (const [y, s] of [[0.25, 1], [-0.15, -1], [-0.5, 1]]) { c.beginPath(); c.moveTo(0.06 * s, y); c.lineTo(0.24 * s, y + 0.2); c.lineTo(0.05 * s, y + 0.1); c.fill(); }
    c.fillStyle = grey(0.95, 0.9); c.fillRect(-0.015, -0.6, 0.03, 1.3);
  });
  const ringGlyphs = (c, n, r, glyph) => { for (let i = 0; i < n; i++) { c.save(); c.rotate(i / n * Math.PI * 2); c.translate(0, r); glyph(c, i); c.restore(); } };
  // a ring of glyphs (Court casts and research): a double ring with marks between
  draw(TILE.RUNE, (c) => {
    c.shadowColor = '#fff'; c.shadowBlur = 6; c.strokeStyle = grey(1); c.lineWidth = 0.035;
    c.beginPath(); c.arc(0, 0, 0.9, 0, 7); c.stroke(); c.lineWidth = 0.02; c.beginPath(); c.arc(0, 0, 0.66, 0, 7); c.stroke();
    ringGlyphs(c, 9, 0.78, (c, i) => { c.lineWidth = 0.03; c.beginPath(); c.moveTo(0, -0.07); c.lineTo(0, 0.07); c.moveTo(-0.05, (i % 3) * 0.03 - 0.03); c.lineTo(0.05, -(i % 2) * 0.04); c.stroke(); });
  });
  // a brass cog (Concord research), as a ring with teeth
  draw(TILE.GEAR, (c) => {
    c.fillStyle = grey(0.9); c.beginPath();
    const N = 14; for (let i = 0; i <= N * 4; i++) { const a = i / (N * 4) * Math.PI * 2, r = (i % 4 < 2) ? 0.92 : 0.76; c.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    c.closePath(); c.moveTo(0.56, 0); c.arc(0, 0, 0.56, 0, Math.PI * 2, true); c.fill('evenodd');
    c.fillStyle = grey(0.6); for (let i = 0; i < 6; i++) { c.save(); c.rotate(i * Math.PI / 3); c.fillRect(-0.04, 0.2, 0.08, 0.38); c.restore(); }
    c.beginPath(); c.arc(0, 0, 0.17, 0, 7); c.fill();
  });
  // a target mark on the ground: ring, four ticks, a cross in the middle
  draw(TILE.TARGET, (c) => {
    c.strokeStyle = grey(1); c.shadowColor = '#fff'; c.shadowBlur = 4; c.lineWidth = 0.05; c.beginPath(); c.arc(0, 0, 0.82, 0, 7); c.stroke();
    c.lineWidth = 0.04; for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2); c.beginPath(); c.moveTo(0, 0.55); c.lineTo(0, 0.95); c.stroke(); c.restore(); }
    c.beginPath(); c.moveTo(-0.15, 0); c.lineTo(0.15, 0); c.moveTo(0, -0.15); c.lineTo(0, 0.15); c.stroke();
  });
  // the order marker: a ring and four chevrons pointing in
  draw(TILE.CHEVRON, (c) => {
    c.strokeStyle = grey(1); c.lineWidth = 0.07; c.beginPath(); c.arc(0, 0, 0.5, 0, 7); c.stroke();
    for (let i = 0; i < 4; i++) { c.save(); c.rotate(i * Math.PI / 2 + Math.PI / 4); c.beginPath(); c.moveTo(-0.16, 0.92); c.lineTo(0, 0.7); c.lineTo(0.16, 0.92); c.stroke(); c.restore(); }
  });
  draw(TILE.FLOWER, (c) => {
    for (let i = 0; i < 5; i++) { c.save(); c.rotate(i / 5 * Math.PI * 2); c.fillStyle = grey(0.95); c.beginPath(); c.ellipse(0, 0.42, 0.26, 0.42, 0, 0, 7); c.fill(); c.restore(); }
    c.fillStyle = grey(0.45); c.beginPath(); c.arc(0, 0, 0.2, 0, 7); c.fill();
  });
  draw(TILE.PETAL, (c) => { c.fillStyle = grey(0.95); c.beginPath(); c.ellipse(0, 0, 0.34, 0.7, 0, 0, 7); c.fill(); c.fillStyle = grey(0.75); c.beginPath(); c.ellipse(0, -0.3, 0.1, 0.35, 0, 0, 7); c.fill(); });
  draw(TILE.CASING, (c) => { const g = c.createLinearGradient(-0.2, 0, 0.2, 0); g.addColorStop(0, grey(0.5)); g.addColorStop(0.4, grey(1)); g.addColorStop(1, grey(0.45)); c.fillStyle = g; c.fillRect(-0.2, -0.55, 0.4, 1.1); c.fillStyle = grey(0.3); c.fillRect(-0.24, -0.62, 0.48, 0.12); });
  draw(TILE.CROSS, (c) => { c.shadowColor = '#fff'; c.shadowBlur = 14; c.fillStyle = grey(1); c.fillRect(-0.16, -0.6, 0.32, 1.2); c.fillRect(-0.6, -0.16, 1.2, 0.32); });
  // roots breaking the ground in a ring (Entangle), seen from above
  draw(TILE.VINES, (c) => {
    const R = rng(55); c.strokeStyle = grey(0.8); c.lineCap = 'round';
    for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2 + R() * 0.3, r0 = 0.15 + R() * 0.2, r1 = 0.75 + R() * 0.2; c.lineWidth = 0.07 - i % 3 * 0.015;
      c.beginPath(); c.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); c.quadraticCurveTo(Math.cos(a + 0.6) * (r0 + r1) * 0.55, Math.sin(a + 0.6) * (r0 + r1) * 0.55, Math.cos(a + 0.2) * r1, Math.sin(a + 0.2) * r1); c.stroke();
      c.lineWidth = 0.025; c.beginPath(); c.moveTo(Math.cos(a + 0.3) * r1 * 0.7, Math.sin(a + 0.3) * r1 * 0.7); c.lineTo(Math.cos(a + 0.5) * r1 * 0.85, Math.sin(a + 0.5) * r1 * 0.85); c.stroke(); }
  });
  draw(TILE.BARK, (c) => { c.fillStyle = grey(0.7); c.beginPath(); c.ellipse(0, 0, 0.5, 0.88, 0, 0, 7); c.fill(); c.strokeStyle = grey(0.45); c.lineWidth = 0.04; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 0.15, -0.75); c.quadraticCurveTo(i * 0.2, 0, i * 0.13, 0.75); c.stroke(); } c.strokeStyle = grey(1); c.lineWidth = 0.05; c.beginPath(); c.ellipse(0, 0, 0.5, 0.88, 0, 0, 7); c.stroke(); });
  // a panel of the Thornwall: briars woven up from the ground, thinning toward the top
  draw(TILE.BRAMBLE, (c) => {
    const R = rng(91); c.lineCap = 'round';
    for (let i = 0; i < 14; i++) {
      let x = -1 + R() * 2, y = -1; c.strokeStyle = grey(0.5 + R() * 0.5); c.lineWidth = 0.05 - R() * 0.025; c.beginPath(); c.moveTo(x, y);
      for (let k = 0; k < 6; k++) { const nx = x + (R() - 0.5) * 0.5, ny = y + 0.2 + R() * 0.22; c.quadraticCurveTo(x + (R() - 0.5) * 0.4, (y + ny) / 2, nx, ny); x = nx; y = ny;
        if (R() < 0.7) { c.moveTo(x, y); c.lineTo(x + (R() - 0.5) * 0.2, y + 0.08); c.moveTo(x, y); } }
      c.stroke();
    }
  });
  draw(TILE.EYE, (c) => { c.shadowColor = '#fff'; c.shadowBlur = 8; c.strokeStyle = grey(1); c.lineWidth = 0.08; c.beginPath(); c.moveTo(-0.85, 0); c.quadraticCurveTo(0, 0.75, 0.85, 0); c.quadraticCurveTo(0, -0.75, -0.85, 0); c.stroke(); c.fillStyle = grey(1); c.beginPath(); c.arc(0, 0, 0.22, 0, 7); c.fill(); });
  drawUp(TILE.ROCKET, (c) => { c.fillStyle = grey(0.75); c.fillRect(-0.1, -0.6, 0.2, 1.2); c.fillStyle = grey(0.45); c.beginPath(); c.moveTo(-0.1, 0.6); c.lineTo(0, 0.92); c.lineTo(0.1, 0.6); c.fill(); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0.1 * s, -0.3); c.lineTo(0.28 * s, -0.7); c.lineTo(0.1 * s, -0.6); c.fill(); } });
  draw(TILE.FEATHER, (c) => { c.fillStyle = grey(0.9); c.beginPath(); c.ellipse(0, 0, 0.22, 0.85, 0.15, 0, 7); c.fill(); c.strokeStyle = grey(0.5); c.lineWidth = 0.03; c.beginPath(); c.moveTo(0, -0.95); c.lineTo(0.05, 0.8); c.stroke(); });
  draw(TILE.BOLT, (c) => { c.shadowColor = '#fff'; c.shadowBlur = 10; c.strokeStyle = grey(1); c.lineWidth = 0.08; c.beginPath(); c.moveTo(0.1, 0.95); c.lineTo(-0.2, 0.15); c.lineTo(0.15, 0.05); c.lineTo(-0.1, -0.95); c.stroke(); });
}
function particleTex(cv) {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4;
  tex.premultiplyAlpha = false;
  return { tex, canvas: cv, n: PN };
}

// ---- the decal atlas: colour and coverage, seen from above
const DS = 256, DN = 4;
function* decalSteps(cv) {
  cv.width = DS * DN; cv.height = DS * DECAL_ROWS;
  const cx = cv.getContext('2d'), img = cx.createImageData(DS * DN, DS * DECAL_ROWS), D = img.data;
  const pix = function* (tile, fn) {
    const ox = (tile % DN) * DS, oy = Math.floor(tile / DN) * DS;
    for (let j = 0; j < DS; j++) for (let i = 0; i < DS; i++) {
      const v = fn((i + 0.5) / DS * 2 - 1, 1 - (j + 0.5) / DS * 2), q = ((oy + j) * DS * DN + ox + i) * 4;
      D[q] = clamp(v[0]) * 255; D[q + 1] = clamp(v[1]) * 255; D[q + 2] = clamp(v[2]) * 255; D[q + 3] = clamp(v[3]) * 255;
    }
    yield;
  };
  const n1 = noise(21, 16), n2 = noise(22, 64), n3 = noise(23, 8);
  // a scorch: a soft, irregular patch of soot, thicker in places, no streaks and no rings (thrown rays and a dark core
  // with a ring round it read as pits and manhole lids from the game's camera, worst on snow). Its alpha stays below
  // two thirds: the ground shows through; fx.js tints it by the ground (soot, a dark wet melt on snow, ash)
  const scorch = (seed) => { const R = rng(seed), o = R() * 50; return (x, y) => {
    const r = Math.hypot(x, y), th = Math.atan2(y, x), e = 0.55 + 0.3 * fbm(n3, Math.cos(th) * 1.6 + o, Math.sin(th) * 1.6 + o, 3);
    const lump = fbm(n1, x * 2.2 + o, y * 2.2 - o, 3), n = fbm(n2, x * 9 + o, y * 9, 3);
    const a = clamp(smooth(e, e * 0.15, r + (lump - 0.5) * 0.35) * (0.35 + 0.35 * lump + 0.2 * n)) * smooth(1, 0.85, r);
    const v = 0.08 + 0.07 * n; return [v, v * 0.95, v * 0.9, a];
  }; };
  yield* pix(DTILE.SCORCH, scorch(1)); yield* pix(DTILE.SCORCH2, scorch(2)); yield* pix(DTILE.SCORCH3, scorch(3));
  // a crater: torn, darkened earth with clods thrown about, soft edged; no pit and no rim (from above they read as a
  // hole or a lid)
  yield* pix(DTILE.CRATER, (x, y) => { const r = Math.hypot(x, y), th = Math.atan2(y, x), e = 0.5 + 0.2 * fbm(n3, Math.cos(th) * 2 + 7, Math.sin(th) * 2 + 7, 3), n = fbm(n2, x * 12, y * 12, 3), lump = fbm(n1, x * 2.5 + 3, y * 2.5, 3);
    const body = smooth(e, e * 0.2, r + (lump - 0.5) * 0.3), clod = smooth(0.62, 0.72, fbm(n2, x * 20 + 5, y * 20 + 5, 2)) * smooth(0.95, 0.4, r);
    const a = clamp(body * (0.3 + 0.3 * n) + clod * 0.6) * smooth(1, 0.85, r), v = 0.13 + 0.08 * n - clod * 0.04;
    return [v * 1.05, v * 0.92, v * 0.78, a]; });
  yield* pix(DTILE.OIL, (x, y) => { const r = Math.hypot(x, y), n = fbm(n1, x * 3 + 4, y * 3, 4), a = smooth(0.75, 0.45, r + (n - 0.5) * 0.6), sheen = Math.sin((x * 3 + y * 2 + n * 5) * 4) * 0.5 + 0.5;
    return [0.06 + 0.08 * sheen * a, 0.05 + 0.06 * sheen, 0.07 + 0.1 * (1 - sheen), a * 0.9]; });
  yield* pix(DTILE.ACID, (x, y) => { const r = Math.hypot(x, y), n = fbm(n1, x * 4 + 9, y * 4, 4), a = smooth(0.7, 0.35, r + (n - 0.5) * 0.7), ring = Math.exp(-Math.pow((r + (n - 0.5) * 0.7 - 0.6) / 0.06, 2));
    return [0.45 + 0.3 * ring, 0.62 + 0.3 * ring, 0.18, Math.max(a * 0.8, ring)]; });
  // rubble: broken brick and stone lying in a heap, dark gaps between (the brick dusty and brown-grey: a stronger
  // brick-red read as red splats, like blood, beside the wrecks)
  { const R = rng(5), bits = Array.from({ length: 70 }, () => { const a = R() * 6.28, d = Math.sqrt(R()) * 0.78; return [Math.cos(a) * d, Math.sin(a) * d, 0.04 + R() * 0.09, R() * 3, R()]; });
    yield* pix(DTILE.RUBBLE, (x, y) => { const r = Math.hypot(x, y); let c = null; for (const [bx, by, s, rot, k] of bits) { const dx = x - bx, dy = y - by, u = dx * Math.cos(rot) + dy * Math.sin(rot), v = -dx * Math.sin(rot) + dy * Math.cos(rot); if (Math.abs(u) < s && Math.abs(v) < s * 0.7) { c = k; break; } }
      // (a ragged edge and the ground showing between the pieces: a round, nearly solid heap read as a lid from above)
      const n = fbm(n2, x * 14, y * 14, 2), lump = fbm(n1, x * 2.6 + 11, y * 2.6 - 5, 3), base = smooth(0.92, 0.3, r + (lump - 0.5) * 0.55);
      if (c !== null && base > 0.15) { const lit = 0.85 + 0.25 * n; return c < 0.45 ? [0.4 * lit, 0.33 * lit, 0.29 * lit, Math.min(1, base * 1.3)] : c < 0.8 ? [0.47 * lit, 0.45 * lit, 0.42 * lit, Math.min(1, base * 1.3)] : [0.3 * lit, 0.27 * lit, 0.24 * lit, Math.min(1, base * 1.3)]; }
      return [0.24 + 0.1 * n, 0.21 + 0.08 * n, 0.18 + 0.06 * n, base * (0.35 + 0.3 * lump)]; }); }
  yield* pix(DTILE.WRECK, (x, y) => { const s = scorch(9, 9)(x * 0.85, y * 0.85), n = fbm(n2, x * 20, y * 20, 2); return [s[0] + (n > 0.72 ? 0.25 : 0), s[1] + (n > 0.72 ? 0.18 : 0), s[2] + (n > 0.72 ? 0.12 : 0), s[3]]; });
  // prints: a pressed hollow (dark) with its edge pushed up (light), seen from above, toe pointing up the tile
  const press = (shape) => (x, y) => { const d = shape(x, y); const a = smooth(0.06, -0.06, d), rim = Math.exp(-Math.pow(d / 0.06, 2)) * 0.6;
    return [0.35 + rim * 0.7, 0.37 + rim * 0.7, 0.42 + rim * 0.7, Math.max(a * 0.85, rim * 0.5)]; };
  const ell = (x, y, cx, cy, rx, ry) => Math.hypot((x - cx) / rx, (y - cy) / ry) - 1;
  yield* pix(DTILE.BOOT, press((x, y) => Math.min(ell(x, y, 0, 0.25, 0.3, 0.5) * 0.3, ell(x, y, 0, -0.55, 0.24, 0.25) * 0.24)));
  yield* pix(DTILE.PAW, press((x, y) => Math.min(ell(x, y, 0, -0.2, 0.36, 0.3) * 0.3, ...[[-0.38, 0.25], [-0.13, 0.45], [0.13, 0.45], [0.38, 0.25]].map(([a, b]) => ell(x, y, a, b, 0.13, 0.16) * 0.13))));
  yield* pix(DTILE.HOOF, press((x, y) => Math.min(ell(x, y, -0.18, 0.05, 0.17, 0.5) * 0.17, ell(x, y, 0.18, 0.05, 0.17, 0.5) * 0.17)));
  // (ruts are laid as overlapping strips, one per tile crossed (fx.js trackCell): at full strength to their ends the
  // overlaps showed as darker blocks every tile, a dashed line; each strip fades out over its last fifth instead)
  const taper = (f) => (x, y) => { const v = f(x, y); v[3] *= smooth(1.0, 0.62, Math.abs(y)); return v; };
  yield* pix(DTILE.RUT, taper(press((x, y) => Math.min(Math.abs(x + 0.55) - 0.13, Math.abs(x - 0.55) - 0.13))));
  // (a belt's rut as wide as the belt: at 0.18 the dark floor of each rut was 0.19 tiles under the Ironclad's 0.27 tile
  // belts, two thin lines behind a broad tank; 0.22 gives a floor of 0.28 tiles at its size, the rim outside the belt)
  yield* pix(DTILE.TREAD, taper(press((x, y) => Math.min(Math.abs(x + 0.55) - 0.22, Math.abs(x - 0.55) - 0.22) + (Math.abs(((y * 8 + 100) % 1) - 0.5) < 0.12 ? 0.08 : 0))));
  yield* pix(DTILE.WALKER, press((x, y) => Math.min(ell(x, y, 0, -0.35, 0.3, 0.3) * 0.3, ...[-0.5, 0, 0.5].map((a) => ell(x, y, Math.sin(a) * 0.55, -0.35 + Math.cos(a) * 0.65, 0.12, 0.28) * 0.12))));
  // a spider's step: the tips of its eight legs, four a side in a slight arc, small sharp holes (one decal a step)
  yield* pix(DTILE.SPIDER, press((x, y) => Math.min(...[-0.72, -0.25, 0.25, 0.72].flatMap((b) => [-1, 1].map((s) => ell(x, y, s * (0.62 - Math.abs(b) * 0.18), b, 0.09, 0.12) * 0.09)))));
  yield* pix(DTILE.PAD, press((x, y) => Math.min(ell(x, y, 0, -0.15, 0.55, 0.5) * 0.5, ...[-0.6, -0.2, 0.2, 0.6].map((a) => ell(x, y, a * 0.9, 0.5 - Math.abs(a) * 0.25, 0.16, 0.17) * 0.16))));
  // the Bloom taking a patch: moss and small flowers spreading from the middle
  { const R = rng(31), fl = Array.from({ length: 40 }, () => { const a = R() * 6.28, d = Math.sqrt(R()) * 0.8; return [Math.cos(a) * d, Math.sin(a) * d, 0.025 + R() * 0.035, R()]; });
    yield* pix(DTILE.BLOOM, (x, y) => { const r = Math.hypot(x, y), n = fbm(n1, x * 4 + 3, y * 4, 4), a = smooth(0.95, 0.4, r + (n - 0.5) * 0.5);
      for (const [fx, fy, s, k] of fl) { const d = Math.hypot(x - fx, y - fy); if (d < s) return k < 0.5 ? [0.95, 0.95, 0.9, 1] : k < 0.8 ? [0.95, 0.85, 0.45, 1] : [0.85, 0.6, 0.95, 1]; }
      return [0.16 + 0.1 * n, 0.36 + 0.14 * n, 0.2 + 0.08 * n, a * 0.85]; }); }
  cx.putImageData(img, 0, 0);
}
function decalTex(cv) {
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter;
  return { tex, canvas: cv, n: DN };
}
