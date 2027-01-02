// The model kit (v2): palette, material descriptors, tiling detail textures, geometry helpers and the model builder.
// One world unit is one map tile, y is up, a model stands on y = 0 centred on the origin and faces +z.
//
// What changed from the look demo (view3d_demo/kit.js): a material call (K.M.brass(), K.M.bark()...) no longer makes a
// three.js material. It returns a plain *descriptor* (colour, roughness, metalness, which detail texture and how
// strongly it bumps, team-colour mask, glow), and K.mesh() no longer makes a Mesh: it records a *part* bound to a bone.
// rig.js bakes all of a model's parts into one geometry per level of detail, writing each descriptor into per-vertex
// attributes that one shared shader reads, so a whole army of one kind is a single draw call. MODELS.md is the guide
// for model authors; this file is the reference.
//
// A model's build(K, { lod }) gets a *builder*: this module's exports plus the methods that record into one model
// (K.bone, K.mesh, K.skin, K.cards, K.scatter, K.rivets, K.emit, K.light, K.at, K.seg, K.lod, K.restWorld).
// Relative imports, not the page's import map: the kit, the rig and the models also run in the bake workers, and
// workers have no import map. './lib/three.module.js' is the same URL the page's map gives 'three', so the page
// still has one three.js.
import * as THREE from './lib/three.module.js';
import { RoundedBoxGeometry } from './lib/rel/RoundedBoxGeometry.js';
import * as BGU from './lib/rel/BufferGeometryUtils.js';
export { THREE, BGU };
const V3 = THREE.Vector3, TAU = Math.PI * 2;

// ---- numbers
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
export const fract = (v) => v - Math.floor(v);
// a bump 0 -> 1 -> 0 between a and b (smooth both ways)
export const bump = (u, a, b) => { const m = (a + b) / 2; return u < m ? smooth((u - a) / (m - a)) : 1 - smooth((u - m) / (b - m)); };
// a seeded random stream, and a hash of two integers to 0..1 (for jitter that is the same on every frame)
export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function hash(i, j = 0) { let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// value noise that repeats every `period` units, and a few octaves of it
export function noise2(seed, period = 8) {
  const R = rng(seed), g = new Float32Array(period * period).map(() => R());
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = smooth(x - xi), fy = smooth(y - yi);
    const a = (i, j) => g[(((j % period) + period) % period) * period + (((i % period) + period) % period)];
    return lerp(lerp(a(xi, yi), a(xi + 1, yi), fx), lerp(a(xi, yi + 1), a(xi + 1, yi + 1), fx), fy);
  };
}
export function fbm(n, x, y, oct = 4) { let v = 0, a = 0.5, s = 0; for (let i = 0; i < oct; i++) { v += a * n(x, y); s += a; x *= 2; y *= 2; a *= 0.5; } return v / s; }

// ---- palette (sRGB hex). Concord is brass, iron, brick and painted team colour; the Court is bark, leaf, moss, bone
// and soft light.
export const PAL = {
  brass: 0xc9a14a, brassDark: 0x8a6a2c, copper: 0xc4744a, verdigris: 0x5fa08a, iron: 0x4d5158, darkIron: 0x2b2d32, steel: 0x9ea6ae,
  brick: 0x9c5038, brickDark: 0x6e3a2c, stone: 0x8f897a, slate: 0x414955, wood: 0x7b5433, woodDark: 0x4e3524, soot: 0x1c1b1d,
  bark: 0x5c4733, barkDark: 0x3a2c20, leaf: 0x4f8f3a, leafDark: 0x2f6a2c, leafLight: 0x8fbf4a, moss: 0x62803a, bone: 0xe6dcc4,
  furGrey: 0x7d7f86, furDark: 0x3b3d44, furPale: 0xcfd2d6, hide: 0x6b5a48,
  fire: 0xff7a22, lamp: 0xffc56b, aether: 0x5fe0ff, fey: 0x9dffb0, moon: 0xbcd4ff,
  concord: 0x2e6fd8, court: 0x3f9d4b, red: 0xc0392b, yellow: 0xd8b02a,
};

// ---- detail textures. Every layer is a 512 x 512 tile painted once on a canvas; all layers live in two texture arrays
// (rig.js uploads them): A = albedo (sRGB) and coverage (alpha, for leaf cards and decals); B = height (bump), roughness
// factor, team mask, spare. A material names its layer; the shader multiplies the material's colour by the albedo,
// its roughness by the factor, bumps by the height and lets team colour through where the team mask is white.
export const TS = 512;
// (an OffscreenCanvas where there is no document: in a bake worker)
function canvas2d(S = TS) { const c = typeof document !== 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(S, S); c.width = c.height = S; return [c, c.getContext('2d', { willReadFrequently: true })]; }
// a 2D canvas for a model's own painters (works in a bake worker too, where there is no document): [canvas, ctx]
export const canvas = (w = TS, h = w) => { const [c, x] = canvas2d(w); c.height = h; return [c, x]; };
// fill a canvas pixel by pixel: fn(u, v) with u, v in 0..1 returns a grey 0..1 or [r, g, b]
function pix(ctx, S, fn) {
  const im = ctx.createImageData(S, S), d = im.data;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const v = fn(x / S, y / S), i = (y * S + x) * 4;
    if (typeof v === 'number') d[i] = d[i + 1] = d[i + 2] = v * 255; else { d[i] = v[0] * 255; d[i + 1] = v[1] * 255; d[i + 2] = v[2] * 255; }
    d[i + 3] = 255;
  }
  ctx.putImageData(im, 0, 0);
}
// a grid of offset cells (bricks, shingles, blocks): calls cell(ctx, x, y, w, h, random) for each, wrapping at the edge
function cells(ctx, S, rows, cols, seed, cell, stagger = 0.5) {
  const R = rng(seed), h = S / rows, w = S / cols;
  for (let r = 0; r < rows; r++) for (let c = -1; c <= cols; c++) cell(ctx, (c + (r % 2) * stagger) * w, r * h, w, h, R);
}
// The canvases, as in the demo (so surfaces read the same). Each returns a canvas.
const PAINT = {
  metal: () => { const [c, ctx] = canvas2d(); const n = noise2(11, 8), n2 = noise2(12, 64); pix(ctx, TS, (u, v) => clamp(0.5 + (fbm(n, u * 8, v * 8, 4) - 0.5) * 0.5 + (n2(u * 64, v * 4) - 0.5) * 0.16)); return c; },
  metalR: () => { const [c, ctx] = canvas2d(); const n = noise2(13, 8), n2 = noise2(14, 64); pix(ctx, TS, (u, v) => clamp(0.8 + (fbm(n, u * 8, v * 8, 4) - 0.5) * 0.55 + (n2(u * 64, v * 6) - 0.5) * 0.14)); return c; },
  // track links for treads (height): four links per tile down the canvas (v runs along the belt), each a raised
  // plate with a grouser bar across it and a gap between links
  links: () => {
    const [c, ctx] = canvas2d(), S = TS, n = noise2(19, 8); pix(ctx, S, (u, v) => {
      const f = (v * 4) % 1, plate = f > 0.06 && f < 0.94 ? 0.62 : 0.12, bar = f > 0.34 && f < 0.56 && u > 0.08 && u < 0.92 ? 0.3 : 0, pin = (u < 0.06 || u > 0.94) && f > 0.2 && f < 0.8 ? 0.15 : 0;
      return clamp(plate + bar + pin + (fbm(n, u * 8, v * 8, 3) - 0.5) * 0.1);
    }); return c;
  },
  plate: () => {
    const [c, ctx] = canvas2d(), S = TS, n = noise2(15, 8); pix(ctx, S, (u, v) => 0.55 + (fbm(n, u * 8, v * 8, 3) - 0.5) * 0.12);
    const P = S / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.strokeRect(i * P, j * P, P, P);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(i * P + 5, j * P + 5, P - 10, P - 10);
      for (let k = 0; k < 8; k++) for (const [x, y] of [[i * P + 18 + k * (P - 36) / 7, j * P + 16], [i * P + 18 + k * (P - 36) / 7, j * P + P - 16], [i * P + 16, j * P + 18 + k * (P - 36) / 7], [i * P + P - 16, j * P + 18 + k * (P - 36) / 7]]) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 7); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill();
      }
    }
    return c;
  },
  brick: () => {
    const [c, ctx] = canvas2d(), S = TS;
    ctx.fillStyle = '#b9ab98'; ctx.fillRect(0, 0, S, S);
    cells(ctx, S, 8, 4, 21, (x2, x, y, w, h, R) => { const k = 0.78 + R() * 0.3, r = 168 * k, g = (78 + R() * 22) * k, b = (56 + R() * 14) * k; x2.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`; x2.fillRect(x + 3, y + 3, w - 6, h - 6); });
    const n = noise2(22, 32), im = ctx.getImageData(0, 0, S, S), d = im.data;
    for (let i = 0; i < S * S; i++) { const k = 0.86 + n((i % S) / 16, ((i / S) | 0) / 16) * 0.28; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; }
    ctx.putImageData(im, 0, 0); return c;
  },
  brickB: () => { const [c, ctx] = canvas2d(), S = TS; ctx.fillStyle = '#222'; ctx.fillRect(0, 0, S, S); cells(ctx, S, 8, 4, 21, (x2, x, y, w, h, R) => { const g = 150 + R() * 70; x2.fillStyle = `rgb(${g | 0},${g | 0},${g | 0})`; x2.fillRect(x + 3, y + 3, w - 6, h - 6); }); return c; },
  stone: () => {
    const [c, ctx] = canvas2d(), S = TS;
    ctx.fillStyle = '#6f6a60'; ctx.fillRect(0, 0, S, S);
    cells(ctx, S, 4, 2, 31, (x2, x, y, w, h, R) => { const k = 0.8 + R() * 0.3; x2.fillStyle = `rgb(${190 * k | 0},${184 * k | 0},${170 * k | 0})`; x2.fillRect(x + 4, y + 4, w - 8, h - 8); });
    const n = noise2(32, 32), im = ctx.getImageData(0, 0, S, S), d = im.data;
    for (let i = 0; i < S * S; i++) { const k = 0.8 + fbm(n, (i % S) / 16, ((i / S) | 0) / 16, 3) * 0.4; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; }
    ctx.putImageData(im, 0, 0); return c;
  },
  stoneB: () => { const [c, ctx] = canvas2d(), S = TS; ctx.fillStyle = '#1a1a1a'; ctx.fillRect(0, 0, S, S); cells(ctx, S, 4, 2, 31, (x2, x, y, w, h, R) => { const g = 150 + R() * 60; x2.fillStyle = `rgb(${g | 0},${g | 0},${g | 0})`; x2.fillRect(x + 4, y + 4, w - 8, h - 8); }); return c; },
  slate: () => {
    const [c, ctx] = canvas2d(), S = TS;
    ctx.fillStyle = '#555'; ctx.fillRect(0, 0, S, S);
    cells(ctx, S, 8, 6, 41, (x2, x, y, w, h, R) => { const g = x2.createLinearGradient(0, y, 0, y + h), k = 150 + R() * 90; g.addColorStop(0, `rgb(${k * 0.55 | 0},${k * 0.57 | 0},${k * 0.62 | 0})`); g.addColorStop(1, `rgb(${k | 0},${k | 0},${k * 1.05 | 0})`); x2.fillStyle = g; x2.fillRect(x + 1.5, y, w - 3, h - 1); });
    return c;
  },
  slateB: () => { const [c, ctx] = canvas2d(), S = TS; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S); cells(ctx, S, 8, 6, 41, (x2, x, y, w, h) => { const g = x2.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#333'); g.addColorStop(1, '#eee'); x2.fillStyle = g; x2.fillRect(x + 1.5, y, w - 3, h - 1); }); return c; },
  plank: () => { const [c, ctx] = canvas2d(); const n = noise2(51, 64), R = rng(52), tone = [0, 1, 2, 3].map(() => 0.8 + R() * 0.25); pix(ctx, TS, (u, v) => { const p = Math.floor(u * 4), e = Math.abs(fract(u * 4) - 0.5) * 2; const g = tone[p] * (0.86 + n(u * 64 + p * 9, v * 5) * 0.2) * (e > 0.95 ? 0.45 : 1); return [clamp(g), clamp(g * 0.97), clamp(g * 0.92)]; }); return c; },
  plankB: () => { const [c, ctx] = canvas2d(); const n = noise2(51, 64); pix(ctx, TS, (u, v) => { const p = Math.floor(u * 4), e = Math.abs(fract(u * 4) - 0.5) * 2; return e > 0.95 ? 0.1 : 0.55 + n(u * 64 + p * 9, v * 5) * 0.3; }); return c; },
  bark: () => { const [c, ctx] = canvas2d(); const n = noise2(61, 4); pix(ctx, TS, (u, v) => { const r = fbm(n, u * 16 + fbm(n, u * 4, v * 4, 2) * 2, v * 4, 4); const g = 0.55 + r * 0.6; return [clamp(g), clamp(g * 0.96), clamp(g * 0.9)]; }); return c; },
  barkB: () => { const [c, ctx] = canvas2d(); const n = noise2(61, 4); pix(ctx, TS, (u, v) => smooth(fbm(n, u * 16 + fbm(n, u * 4, v * 4, 2) * 2, v * 4, 4) * 1.3 - 0.15)); return c; },
  mottle: () => { const [c, ctx] = canvas2d(); const n = noise2(71, 8), n2 = noise2(72, 64); pix(ctx, TS, (u, v) => { const g = clamp(0.72 + fbm(n, u * 8, v * 8, 4) * 0.4 + (n2(u * 64, v * 64) - 0.5) * 0.12); return [g, g, g]; }); return c; },
  furB: () => { const [c, ctx] = canvas2d(); const n = noise2(73, 128), n2 = noise2(74, 8); pix(ctx, TS, (u, v) => clamp(0.5 + (n(u * 128, v * 14) - 0.5) * 0.9 + (n2(u * 8, v * 8) - 0.5) * 0.2)); return c; },
  rough: () => { const [c, ctx] = canvas2d(); const n = noise2(81, 32); pix(ctx, TS, (u, v) => fbm(n, u * 32, v * 32, 4)); return c; },
  // a sprig of broad leaves on see-through ground (for K.cards): light grey-green, so the material's colour tints it
  leaf: () => {
    const [c, ctx] = canvas2d(), R = rng(95), leafs = [];
    ctx.lineCap = 'round'; ctx.strokeStyle = '#6a5438';
    const twig = (x0, y0, x1, y1, w) => { ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo((x0 + x1) / 2 + (R() - 0.5) * 30, (y0 + y1) / 2, x1, y1); ctx.stroke();
      const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 26), dir = Math.atan2(y1 - y0, x1 - x0);
      for (let i = 1; i <= n; i++) { const k = i / n; leafs.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, dir + (i % 2 ? 1 : -1) * (0.7 + R() * 0.5) + (R() - 0.5) * 0.3, 62 + R() * 46, R()]); }
      leafs.push([x1, y1, dir + (R() - 0.5) * 0.4, 80 + R() * 36, R()]); };
    twig(256, 500, 250, 250, 7); twig(250, 250, 262, 96, 5);
    twig(254, 400, 120, 300, 4); twig(254, 380, 400, 290, 4); twig(252, 300, 110, 170, 4); twig(252, 280, 410, 150, 4);
    twig(256, 200, 170, 70, 3); twig(258, 190, 350, 60, 3); twig(250, 440, 110, 430, 3); twig(258, 450, 400, 420, 3);
    leafs.sort((p, q) => p[4] - q[4]);
    for (const [x, y, ang, len, d] of leafs) {
      const w = len * (0.34 + R() * 0.1), L = 0.52 + d * 0.46, col = (k) => `rgb(${L * k * 0.90 * 255 | 0},${L * k * 255 | 0},${L * k * 0.74 * 255 | 0})`;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      const g = ctx.createLinearGradient(0, -w, 0, w); g.addColorStop(0, col(0.82)); g.addColorStop(0.5, col(1)); g.addColorStop(1, col(0.9));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(len * 0.22, -w, len * 0.72, -w * 0.85, len, 0); ctx.bezierCurveTo(len * 0.72, w * 0.85, len * 0.22, w, 0, 0); ctx.fill();
      ctx.strokeStyle = col(0.66); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(len * 0.95, 0); ctx.stroke();
      ctx.lineWidth = 0.8; for (let i = 1; i < 5; i++) for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(len * i * 0.18, 0); ctx.lineTo(len * (i * 0.18 + 0.16), sd * w * 0.62 * Math.sin(i * 0.7)); ctx.stroke(); }
      ctx.restore();
    }
    // see-through pixels take the leaf colour too, or the filtered edges would show a dark fringe
    const im = ctx.getImageData(0, 0, TS, TS), d = im.data;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 0) { d[i] = 170; d[i + 1] = 190; d[i + 2] = 140; }
    ctx.putImageData(im, 0, 0);
    return c;
  },
  // a round glow falling off to nothing (light sprites in the viewer's emitter preview)
  glow: () => { const [c, ctx] = canvas2d(256), g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256); return c; },
  // a soft round puff with an uneven edge (smoke in the emitter preview)
  soft: () => { const [c, ctx] = canvas2d(256), S = 256, n = noise2(91, 8), im = ctx.createImageData(S, S), d = im.data; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S - 0.5, v = y / S - 0.5, r = Math.hypot(u, v) * 2, a = clamp(1 - r - fbm(n, x / S * 8, y / S * 8, 4) * 0.55 * r); const i = (y * S + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = smooth(a * 1.6) * 255; } ctx.putImageData(im, 0, 0); return c; },
};
const canv = {}, LAZY = {};
// painted on first use: a bake worker never needs the pixels, and a page paints only the layers it draws
export const canvasOf = (name) => {
  if (canv[name]) return canv[name];
  const fn = LAZY[name] || PAINT[name];
  // (a layer registered from pixels, layerFromPixels, has no painter here: rig.js asks canPaint first)
  if (!fn) throw new Error('kit: no painter for canvas "' + name + '"');
  return (canv[name] = fn());
};
// whether this page can paint a canvas itself (false for a layer that arrived as pixels with a baked kind)
export const canPaint = (name) => !!(canv[name] || LAZY[name] || PAINT[name]);
// what a canvas's pixels depend on (its painter's source text): the key of a page's cache of painted layers
export const canvasSig = (name) => name + '|' + TS + '|' + String(LAZY[name] ? LAZY[name].sig : PAINT[name]);
// a CanvasTexture of one of the canvases (for pages: the viewer's ground, sprite textures)
export function tex(name, rx = 1, ry = rx, color = true) {
  const t = new THREE.CanvasTexture(canvasOf(name)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// The layers. Each: { a: albedo canvas name or null (white), h: height canvas or null (flat), r: roughness canvas or
// null (1), rc: which channel of it (0 r .. 2 b), team: canvas whose red is the team mask or null (1 everywhere),
// alpha: true when the albedo's alpha is coverage }. Index 0 is 'none'. Models may add their own with K.layer().
export const LAYERS = [
  { name: 'none' },
  { name: 'metal', h: 'metal', r: 'metalR' },
  { name: 'plate', h: 'plate', r: 'metalR' },
  { name: 'brick', a: 'brick', h: 'brickB' },
  { name: 'stone', a: 'stone', h: 'stoneB' },
  { name: 'slate', a: 'slate', h: 'slateB' },
  { name: 'plank', a: 'plank', h: 'plankB' },
  { name: 'bark', a: 'bark', h: 'barkB' },
  { name: 'mottle', a: 'mottle', h: 'rough' },
  { name: 'fur', a: 'mottle', h: 'furB' },
  { name: 'rough', h: 'rough' },
  { name: 'leaf', a: 'leaf', alpha: true },
  { name: 'links', h: 'links', r: 'metalR' },
];
// At most 255 layers (a vertex keeps its layer in a byte; WebGL 2 promises 256 texture-array slices). Only the layers a
// page has registered (the models it imported) go into its texture arrays, at 2.7 MB of video memory each (two 512 x
// 512 RGBA slices with mipmaps), so a match pays for what its kinds use, not for the cap.
export const MAX_LAYERS = 255;
export const layerIndex = (name) => LAYERS.findIndex((l) => l.name === name);
// A layer of the model's own (a banner's painted sigil, a decal atlas, a glowing hall seen through a door).
//   K.layer('heartgrove.banner', { albedo: (ctx, S) => ..., height, team, rough, alpha: true })
// Each painter draws on a 512 x 512 2D context. albedo: colours (alpha = coverage when alpha: true); team: white where
// the owner's colour shows (paint those parts white in albedo); height: grey bump; rough: grey roughness factor.
// The name must be unique across all models: prefix it with the model's id. Returns the name (use it as `layer`).
export function layer(name, o) {
  if (layerIndex(name) >= 0) return name;
  if (LAYERS.length >= MAX_LAYERS) throw new Error('kit: too many detail layers (' + MAX_LAYERS + '), cannot add ' + name);
  const mk = (fn, fill) => { if (!fn) return null; const key = name + '#' + LAYERS.length + ':' + fill; LAZY[key] = () => { const [c, ctx] = canvas2d(); if (fill) { ctx.fillStyle = fill; ctx.fillRect(0, 0, TS, TS); } fn(ctx, TS); return c; }; LAZY[key].sig = String(fn); return key; };
  // sig: what the pixels depend on (the painters' source), the key of the page's cache of painted layers
  const sig = name + '|' + !!o.alpha + '|' + ['albedo', 'height', 'rough', 'team'].map((k) => (o[k] ? String(o[k]) : '-')).join('|');
  LAYERS.push({ name, a: mk(o.albedo), h: mk(o.height, '#808080'), r: mk(o.rough, '#fff'), team: mk(o.team, '#000'), alpha: !!o.alpha, custom: true, sig });
  LAYERS.version = (LAYERS.version || 0) + 1;
  return name;
}

// A layer whose pixels were painted elsewhere (in a bake worker, or read from a baked file): registered by name with
// canvas keys that only rig.js's pixel store knows (it never paints them). Returns the keys { a, h, r, team }.
export function layerFromPixels(name, o) {
  if (layerIndex(name) >= 0) return {};
  if (LAYERS.length >= MAX_LAYERS) throw new Error('kit: too many detail layers (' + MAX_LAYERS + '), cannot add ' + name);
  const k = (f) => (o[f] ? name + '#px:' + f : null), keys = { a: k('a'), h: k('h'), r: k('r'), team: k('team') };
  LAYERS.push(Object.assign({ name, alpha: !!o.alpha, custom: true, sig: null }, keys));
  LAYERS.version = (LAYERS.version || 0) + 1;
  return keys;
}

// ---- materials: descriptors, not three.js materials. Fields (all optional but `name`):
//   color (sRGB hex), rough, metal (0..1), layer (detail texture), bump (strength, as the demo's bumpScale), rep [u, v]
//   (detail repeats across the part's UVs), team (0..1: how much of the owner's colour replaces `color`), emissive
//   (hex) with glow (strength by day) and night (strength at night; defaults to glow), flicker (0..1, a fire's
//   unsteadiness), alpha ('opaque' | 'cutout' | 'blend'), side ('front' | 'double'), flat (faceted normals), grime
//   (0..1, how much dirt the bake may put on it; default 1, glass and lamps 0), ao (0..1, how much baked occlusion; 1),
//   teamGlow (true: the light it gives takes the owner's hue; emissive then sets only its brightness), tread ('L' |
//   'R': the detail texture scrolls along v with the left or right track; see M.tread)
const DESC = Symbol('material');
function mat(name, o = {}, def = {}) {
  const d = Object.assign({ name, color: 0xffffff, rough: 0.8, metal: 0, layer: 'none', bump: 0, rep: [1, 1], team: 0, emissive: 0x000000, glow: 0, night: undefined, flicker: 0, sheen: 0, alpha: 'opaque', side: 'front', flat: false, grime: 1, ao: 1, teamGlow: false, tread: 0 }, def);
  for (const k in o) if (o[k] !== undefined) {
    if (k === 'side') d.side = o.side === 'double' || o.side === THREE.DoubleSide ? 'double' : 'front';
    else d[k] = o[k];
  }
  if (d.night === undefined) d.night = d.glow;
  if (!Array.isArray(d.rep)) d.rep = [d.rep, d.rep];
  d[DESC] = true;
  return Object.freeze(d);
}
export const isMaterial = (m) => !!(m && m[DESC]);
// `paint` and `cloth` take an optional fixed colour first, as in the demo; with none they wear the owner's colour.
const teamOr = (color, o, def) => (color === undefined || color === null || typeof color === 'object') ? [Object.assign({ team: 1 }, typeof color === 'object' && color ? color : o)] : [Object.assign({ color }, o)];
export const M = {
  brass: (o) => mat('brass', o, { color: PAL.brass, metal: 1, rough: 0.36, layer: 'metal', bump: 0.5 }),
  copper: (o) => mat('copper', o, { color: PAL.copper, metal: 1, rough: 0.42, layer: 'metal', bump: 0.5 }),
  steel: (o) => mat('steel', o, { color: PAL.steel, metal: 1, rough: 0.34, layer: 'metal', bump: 0.4 }),
  iron: (o) => mat('iron', o, { color: PAL.iron, metal: 0.85, rough: 0.58, layer: 'metal', bump: 0.8 }),
  darkIron: (o) => mat('darkIron', o, { color: PAL.darkIron, metal: 0.8, rough: 0.62, layer: 'metal', bump: 0.8 }),
  // riveted plate: iron by default; pass color for painted or brass plating, team: 1 for the owner's; rep: plate tiles
  plate: (o) => mat('plate', o, { color: PAL.iron, metal: 0.8, rough: 0.55, layer: 'plate', bump: 2.5 }),
  // painted metal in the owner's colour (M.paint()) or a fixed one (M.paint(0x445566)). Weathered paint, not new:
  // fairly matt and barely metallic, so the sky's sheen does not wash the hue out to a pastel
  paint: (color, o) => mat('paint', ...teamOr(color, o), { color: 0x8a8f96, metal: 0.12, rough: 0.62, layer: 'metal', bump: 0.6 }),
  brick: (o) => mat('brick', o, { color: 0xffffff, rough: 0.9, layer: 'brick', bump: 3 }),
  stone: (o) => mat('stone', o, { color: 0xffffff, rough: 0.92, layer: 'stone', bump: 3 }),
  slate: (o) => mat('slate', o, { color: PAL.slate, rough: 0.7, layer: 'slate', bump: 4 }),
  wood: (o) => mat('wood', o, { color: PAL.wood, rough: 0.85, layer: 'plank', bump: 2 }),
  bark: (o) => mat('bark', o, { color: PAL.bark, rough: 0.95, layer: 'bark', bump: 5 }),
  leaf: (o) => mat('leaf', o, { color: PAL.leaf, rough: 0.8, layer: 'mottle', bump: 2 }),
  moss: (o) => mat('moss', o, { sheen: 0.35, color: PAL.moss, rough: 1, layer: 'mottle', bump: 4 }),
  fur: (o) => mat('fur', o, { sheen: 0.5, color: PAL.furGrey, rough: 0.95, layer: 'fur', bump: 2 }),
  hide: (o) => mat('hide', o, { color: PAL.hide, rough: 0.8, layer: 'mottle', bump: 2 }),
  bone: (o) => mat('bone', o, { color: PAL.bone, rough: 0.55, layer: 'rough', bump: 1 }),
  cloth: (color, o) => mat('cloth', ...teamOr(color, o), { sheen: 0.3, color: PAL.red, rough: 0.95, layer: 'rough', bump: 2 }),
  rubber: (o) => mat('rubber', o, { color: 0x1d1d20, rough: 0.9 }),
  soot: (o) => mat('soot', o, { color: PAL.soot, rough: 1 }),
  // something that gives off light: glow(colour, strength by day, strength at night). Above about 1.5 it blooms.
  glow: (color = PAL.lamp, glow = 2, o) => mat('glow', Object.assign({ emissive: color, glow }, o), { color: 0x111111, rough: 0.6, grime: 0, ao: 0 }),
  // a window or lamp whose light comes up at night (the demo's lampMat)
  lamp: (color = PAL.lamp, day = 0.25, night = 3.2, o) => mat('lamp', Object.assign({ emissive: color, glow: day, night }, o), { color: 0x1a1612, rough: 0.25, metal: 0.2, grime: 0, ao: 0.3 }),
  // window glass: dark and sky-reflecting by day, lamp-lit at night
  glass: (o) => mat('glass', o, { color: 0x56626e, metal: 0.9, rough: 0.12, emissive: PAL.lamp, glow: 0.04, night: 2.6, grime: 0.3, ao: 0.4 }),
  // a track's belt: dark iron links that scroll with the unit's movement. side 'L' (the +x side: a model faces +z) or
  // 'R', read from the channel trackL or trackR (tiles travelled by that side; list both in meta.channels). Give the
  // belt UVs whose v is the distance along the belt in tiles, increasing towards the front along the ground run (so
  // round the loop: forward underneath, back over the top). The detail moves rep[1] x meta.treadRate per tile:
  // keep meta.treadRate = rep[1] (default 1; the 'links' layer has four links a repeat) and the links stay put on
  // the ground. A treadRate x meta.trackWrap (the channel's wrap, 64 tiles) that is whole makes the wrap seamless.
  tread: (side = 'L', o) => mat('tread', Object.assign({ tread: side }, o), { color: 0x3a3632, metal: 0.7, rough: 0.7, layer: 'links', bump: 3, grime: 1 }),
  // leaf cards (K.cards): see-through between the leaves
  leaves: (o) => mat('leaves', o, { color: PAL.leaf, rough: 0.7, layer: 'leaf', alpha: 'cutout', side: 'double', grime: 0, ao: 0.6 }),
  // anything else: K.M.custom({ ... any descriptor fields })
  custom: (o) => mat(o && o.name || 'custom', o),
};
// the demo's lamp material, kept so ported code reads the same: K.lampMat(colour, day, night) === K.M.lamp(...)
export const lampMat = (color, day, night) => M.lamp(color, day, night);

// ---- geometry (as in the demo)
// a box; r > 0 bevels its edges: a flat chamfer (44 triangles, enough to catch a highlight) unless seg >= 2 asks for a
// truly rounded one (6 x (2 seg + 1)^2 x 2 triangles: 300 at seg 2, so keep those for close-ups)
export const box = (w, h, d, r = 0.02, seg = 0) => r <= 0 ? new THREE.BoxGeometry(w, h, d)
  : seg >= 2 ? new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2)) : chamferBox(w, h, d, Math.min(r, w / 2.2, h / 2.2, d / 2.2));
function chamferBox(w, h, d, r) {
  // the 24 corners of a chamfered box: each box corner is cut into three points, one pulled in along each axis
  const X = w / 2, Y = h / 2, Z = d / 2, pos = [];
  // a point on corner (sx, sy, sz) lying in the face whose normal is axis `f`: pulled in along the other two axes
  const F = (sx, sy, sz, f) => [sx * (X - (f !== 0 ? r : 0)), sy * (Y - (f !== 1 ? r : 0)), sz * (Z - (f !== 2 ? r : 0))];
  const quad = (a, b, c, e, n) => {            // wound to face n
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const ok = cr[0] * n[0] + cr[1] * n[1] + cr[2] * n[2] >= 0;
    const t = (p, q, s) => pos.push(...p, ...q, ...s);
    if (ok) { t(a, b, c); if (e) t(a, c, e); } else { t(a, c, b); if (e) t(a, e, c); }
  };
  const S = [-1, 1];
  // the six faces
  for (let f = 0; f < 3; f++) for (const s of S) {
    const o = [(f + 1) % 3, (f + 2) % 3], c = (i, j) => { const sg = [0, 0, 0]; sg[f] = s; sg[o[0]] = i; sg[o[1]] = j; return F(sg[0], sg[1], sg[2], f); };
    const n = [0, 0, 0]; n[f] = s; quad(c(-1, -1), c(1, -1), c(1, 1), c(-1, 1), n);
  }
  // the twelve edge strips, between the faces of axes f and g
  for (let f = 0; f < 3; f++) for (let g = f + 1; g < 3; g++) for (const a of S) for (const b of S) {
    const k = 3 - f - g, c = (t, face) => { const sg = [0, 0, 0]; sg[f] = a; sg[g] = b; sg[k] = t; return F(sg[0], sg[1], sg[2], face); };
    const n = [0, 0, 0]; n[f] = a; n[g] = b; quad(c(-1, f), c(1, f), c(1, g), c(-1, g), n);
  }
  // the eight corner triangles
  for (const a of S) for (const b of S) for (const c of S) quad(F(a, b, c, 0), F(a, b, c, 1), F(a, b, c, 2), null, [a, b, c]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}
export const cyl = (rTop, rBottom, h, seg = 20, open = false) => new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, open);
export const ball = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
export const cone = (r, h, seg = 16) => new THREE.ConeGeometry(r, h, seg);
export const torus = (R, r, radial = 6, tubular = 16, arc = TAU) => new THREE.TorusGeometry(R, r, radial, tubular, arc);
// a solid of revolution round y from a profile of [radius, y] pairs, bottom to top
export const lathe = (profile, seg = 24) => new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p[0], p[1])), seg);
// a round pipe through points (smoothed); o: { seg, radial, closed, tension }
export function tube(points, r, o = {}) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new V3(...p)), !!o.closed, 'catmullrom', o.tension === undefined ? 0.5 : o.tension);
  return new THREE.TubeGeometry(c, o.seg || points.length * 6, r, o.radial || 8, !!o.closed);
}
// A skin stretched over cross-sections along a path: the tool for bodies, limbs, trunks, horns, tanks.
// rings: [{ p: [x, y, z], r | rx, ry, n, twist, flat }]: p the centre, rx / ry the half widths (rx to the side, ry
// "up" relative to o.up), n the squareness (2 round, 4+ boxy), flat 0..1 cuts the underside flat.
// o: { seg (points round, 12), up ([0,1,0]; give [0,0,1] for a vertical path), caps (true), uRep, vRep }
export function loft(rings, o = {}) {
  const seg = o.seg || 12, n = rings.length, up0 = new V3(...(o.up || [0, 1, 0])), P = rings.map((r) => new V3(...r.p));
  const pos = [], uv = [], idx = [], tan = new V3(), side = new V3(), up = new V3();
  let len = 0;
  for (let i = 0; i < n; i++) {
    tan.subVectors(P[Math.min(i + 1, n - 1)], P[Math.max(i - 1, 0)]).normalize();
    side.crossVectors(up0, tan); if (side.lengthSq() < 1e-8) side.set(1, 0, 0); side.normalize();
    up.crossVectors(tan, side).normalize();
    if (i) len += P[i].distanceTo(P[i - 1]);
    const r = rings[i], rx = r.rx !== undefined ? r.rx : r.r, ry = r.ry !== undefined ? r.ry : r.r, e = 2 / (r.n || 2), tw = r.twist || 0;
    for (let k = 0; k <= seg; k++) {
      const a = k / seg * TAU + tw, c = Math.cos(a), s = Math.sin(a);
      const cx = Math.sign(c) * Math.pow(Math.abs(c), e) * rx;
      let sy = Math.sign(s) * Math.pow(Math.abs(s), e) * ry;
      if (r.flat) sy = Math.max(sy, -ry * (1 - r.flat));
      pos.push(P[i].x + side.x * cx + up.x * sy, P[i].y + side.y * cx + up.y * sy, P[i].z + side.z * cx + up.z * sy);
      uv.push(k / seg * (o.uRep || 1), len * (o.vRep || 1));
    }
  }
  const W = seg + 1;
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * W + k, b = a + 1, c = a + W, d = c + 1; idx.push(a, b, c, b, d, c); }
  if (o.caps !== false) for (const [i, flip] of [[0, true], [n - 1, false]]) {
    const start = pos.length / 3;
    for (let k = 0; k <= seg; k++) { const j = (i * W + k) * 3; pos.push(pos[j], pos[j + 1], pos[j + 2]); uv.push(0.5 + Math.cos(k / seg * TAU) * 0.5, 0.5 + Math.sin(k / seg * TAU) * 0.5); }
    pos.push(P[i].x, P[i].y, P[i].z); uv.push(0.5, 0.5);
    const cI = start + W;
    for (let k = 0; k < seg; k++) flip ? idx.push(cI, start + k + 1, start + k) : idx.push(cI, start + k, start + k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // the seam column is doubled for the UVs: give both copies the same normal so no crease shows
  const N = g.attributes.normal;
  for (let i = 0; i < n; i++) { const a = i * W, b = a + seg; const x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b, x / l, y / l, z / l); }
  return g;
}
// a flat gear in the xy plane (axis z): outer radius R, root radius r, teeth, thickness, centre hole
export function gear(R, r, teeth, thick, hole = 0, curveSeg = 12) {
  const s = new THREE.Shape(), st = TAU / teeth;
  for (let i = 0; i < teeth; i++) { const a = i * st; for (const [k, rad] of [[0.0, r], [0.18, R], [0.5, R], [0.68, r]]) { const x = Math.cos(a + k * st) * rad, y = Math.sin(a + k * st) * rad; (i === 0 && k === 0) ? s.moveTo(x, y) : s.lineTo(x, y); } }
  s.closePath();
  if (hole) { const h = new THREE.Path(); h.absarc(0, 0, hole, 0, TAU, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.12, bevelSize: thick * 0.12, bevelSegments: 1, curveSegments: curveSeg });
  g.translate(0, 0, -thick / 2);
  return g;
}
// a flat outline pushed out along z (plates, fins, brackets): pts [[x, y], ...], centred on z
export function extrude(pts, thick, bevel = 0, bevelSeg = 2) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: bevelSeg });
  g.translate(0, 0, -thick / 2);
  return g;
}
// a quaternion turning +y (or `from`) onto a direction
export const qUp = (d, from = [0, 1, 0]) => new THREE.Quaternion().setFromUnitVectors(new V3(...from).normalize(), new V3(...d).normalize());
// a transform as a Matrix4 from { pos, rot (euler, radians, order 'XYZ' or o.order), q, scale (number or [x,y,z]) }
const _q = new THREE.Quaternion(), _e = new THREE.Euler();
export function xform(o = {}) {
  if (o.q) _q.copy(o.q); else { _e.set(...(o.rot || [0, 0, 0]), o.order || 'XYZ'); _q.setFromEuler(_e); }
  const s = o.scale === undefined ? [1, 1, 1] : typeof o.scale === 'number' ? [o.scale, o.scale, o.scale] : o.scale;
  return new THREE.Matrix4().compose(new V3(...(o.pos || [0, 0, 0])), _q.clone(), new V3(...s));
}

// ---- triangle budgets per class (DESIGN.md section 3): [LOD 0, LOD 1, LOD 2]
export const BUDGET = {
  infantry: [4000, 1000, 300],
  // (27 Dec, the owner: "increase the detail on court infantry units in the zoomed in version ... a bit longer loading
  // is ok"): the Court's people (Archer, Thornspear, Veilblade, Stormcaller, Oracle, Sprig) spend more at LOD 0, the
  // level drawn only when the camera is close (the closest zoom, the Codex); the levels the game camera draws stay
  // the infantry's
  'infantry-fine': [7000, 1000, 300],
  medium: [9000, 2500, 700], large: [16000, 5000, 1500],
  boss: [24000, 8000, 2500], giant: [30000, 10000, 3000],          // Landship and Dragon; the Cinder Colossus
  'building-small': [14000, 4000, 1200], 'building-large': [30000, 8000, 2500], 'building-huge': [45000, 14000, 4000],   // size 1-2, 3-4, 6-8
};
// how segment counts fall with the level of detail (K.seg)
const SEG_K = [1, 0.5, 0.28];
const segK = (lod) => (lod < 0 ? 1.8 : SEG_K[lod]);   // (lod -1: the hero level, finer than LOD 0)

// ---- the builder: what build(K, { lod }) receives. Records bones, parts, emitters and lights for one LOD of one model.
export function builder(modelId, lod) {
  const bones = [{ name: 'root', parent: null, m: new THREE.Matrix4() }], byName = { root: 0 };
  const parts = [], emitters = [], lights = [], sockets = [], issues = [];
  let current = null;
  // where a part was made: the innermost line in the model's file (for errors), and the outermost one, the line in
  // build() itself (to add triangles up by when a budget is exceeded, past the model's own helper functions)
  const line = (l) => ' (' + l.replace(/^.*models\//, 'models/').replace(/\?[^:]*/, '').replace(/\)$/, '') + ')';
  const where = () => { const st = new Error().stack.split('\n').filter((l) => /models\//.test(l)); return st.length ? line(st[0]) : ''; };
  const outer = () => { const st = new Error().stack.split('\n').filter((l) => /models\//.test(l)); return st.length ? line(st[st.length - 1]) : ''; };
  const B = Object.create(KIT);
  Object.assign(B, {
    lod, modelId, bones, parts, emitters, lights, sockets, issues,
    // a segment count scaled for this LOD: K.seg(24) is 24, 12, 7 at LOD 0, 1, 2 (never below min)
    seg: (n, min = 3) => Math.max(min, Math.round(n * segK(lod))),
    // a bone: name, { parent ('root' by default), pos, rot | q (its rest transform in the parent's frame) }
    bone(name, o = {}) {
      if (typeof name !== 'string' || !name) throw new Error(modelId + ': K.bone needs a name' + where());
      if (name in byName) throw new Error(modelId + ': bone "' + name + '" defined twice' + where());
      const parent = o.parent === undefined ? 'root' : o.parent;
      if (!(parent in byName)) throw new Error(modelId + ': bone "' + name + '" has parent "' + parent + '", which is not defined (yet)' + where());
      byName[name] = bones.length;
      bones.push({ name, parent, m: xform(o) });
      return name;
    },
    // the bone that parts go on when they name none
    at(name) { current = name; return B; },
    // a bone's rest transform in model space (to place parts given in model space, or to know where a joint is)
    restWorld(name) {
      if (!(name in byName)) throw new Error(modelId + ': restWorld: no bone "' + name + '"' + where());
      const m = new THREE.Matrix4(); let i = byName[name];
      while (i !== undefined && i !== null) { m.premultiply(bones[i].m); const p = bones[i].parent; i = p === null ? null : byName[p]; }
      return m;
    },
    // a rigid part on one bone. o: { bone, pos, rot, q, scale, m (an extra Matrix4 applied after), space: 'bone'
    // (default: geo is in the bone's frame) | 'model' (geo is in model space at rest), color (sRGB hex multiplying the
    // material's), shadow (false: casts none), label (a name for the budget tally, instead of the source line), variant (a name from
    // meta.variants: the part shows only when the instance has that bit) or unless (the part hides when it has it) }
    mesh(geo, material, o = {}) {
      const bone = o.bone || current;
      const p = { type: 'mesh', geo, mat: material, bone, xf: xform(o), variant: o.variant, unless: o.unless, space: o.space || 'bone', color: o.color, shadow: o.shadow !== false, at: where(), src: o.label ? ' (' + o.label + ')' : outer() };
      if (o.m) p.xf.premultiply(o.m);
      parts.push(p);
      return p;
    },
    // a soft part (a hose, a cloth, a body bending at a joint): geo in model space at rest, and its skin weights as
    // weights(i, x, y, z) -> { boneName: w, ... } for vertex i (up to four bones; normalised at bake), or a ready
    // { names: [...], index: Uint8Array(4n), weight: Float32Array(4n) }; o: as mesh's (xform, color, shadow, label)
    skin(geo, material, weights, o = {}) {
      const p = { type: 'skin', geo, mat: material, weights, xf: xform(o), variant: o.variant, unless: o.unless, space: 'model', color: o.color, shadow: o.shadow !== false, at: where(), src: o.label ? ' (' + o.label + ')' : outer() };
      if (o.m) p.xf.premultiply(o.m);
      parts.push(p);
      return p;
    },
    // many copies of one small shape (rivets, bolts, studs, thorns, leaves), each its own transform and colour:
    // items [{ p: [x,y,z], r: [rx,ry,rz], o: euler order, s: number | [x,y,z], c: hex }]; o: { bone, ... as mesh }
    scatter(geo, material, items, o = {}) {
      const out = [];
      for (const it of items) out.push(B.mesh(geo, material, Object.assign({}, o, { pos: it.p, rot: it.r, order: it.o, scale: it.s, color: it.c !== undefined ? it.c : o.color, m: o.m })));
      return out;
    },
    // rivets: small low domes along points (size = radius)
    rivets(points, size, material, o = {}) {
      const g = B._rivet || (B._rivet = new THREE.SphereGeometry(1, lod > 0 ? 4 : 5, lod > 0 ? 2 : 3));
      return B.scatter(g, material || M.brass(), points.map((p) => ({ p, s: size })), o);
    },
    // leaf cards: three crossed quads each, see-through between the leaves, lit as if they lay on a ball round
    // o.center of o.radius (a crown's soft rounded shading), darker towards the inside. items: [{ p, s (size), c (tint
    // hex), ctr (a centre of its own) }]; material: K.M.leaves({ color }). o: { bone, center, radius, seed }
    cards(items, material, o = {}) {
      const C = o.center || [0, 0, 0], rad = o.radius || 1, seed = o.seed || 1;
      const pos = [], nor = [], uv = [], col = [], idx = [], ob = new THREE.Object3D(), v = new V3();
      const quad = [[-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0]], quv = [[0, 0], [1, 0], [1, 1], [0, 1]];
      const planes = lod >= 2 ? 1 : lod === 1 ? 2 : 3, tmp = new THREE.Color();
      items.forEach((it, i) => {
        const s = it.s === undefined ? 0.8 : it.s, c = it.ctr || C;
        let nx = it.p[0] - c[0], ny = it.p[1] - c[1] + rad * 0.35, nz = it.p[2] - c[2];
        const d = Math.hypot(it.p[0] - c[0], it.p[1] - c[1], it.p[2] - c[2]), l = Math.hypot(nx, ny, nz) || 1;
        nx /= l; ny /= l; nz /= l;
        ob.position.set(...it.p); ob.rotation.set(hash(i, seed) * 6.28, hash(i, seed + 1) * 6.28, hash(i, seed + 2) * 6.28);
        // a single plane (LOD 2) faces out of the crown and up, turned only about its own normal: a randomly turned
        // one is often edge-on to the high game camera, and the crown went thin and see-through at the switch size
        if (planes === 1 && o.face !== false) {
          const fx = nx, fy = ny + 0.8, fz = nz, fl = Math.hypot(fx, fy, fz) || 1;
          ob.lookAt(it.p[0] + fx / fl, it.p[1] + fy / fl, it.p[2] + fz / fl); ob.rotateZ(hash(i, seed + 2) * 6.28);
        }
        ob.scale.setScalar(s); ob.updateMatrix();
        tmp.set(it.c !== undefined ? it.c : 0xffffff).multiplyScalar(lerp(0.5, 1.06, clamp(d / rad)) * (0.9 + hash(i, seed + 3) * 0.2));
        for (let pl = 0; pl < planes; pl++) {
          const base = pos.length / 3;
          for (let k = 0; k < 4; k++) {
            const q = quad[k]; v.set(q[0], q[1], q[2]);
            if (pl === 1) v.set(0, q[1], -q[0]); else if (pl === 2) v.set(q[0], 0, -q[1]);
            v.applyMatrix4(ob.matrix); pos.push(v.x, v.y, v.z); nor.push(nx, ny, nz); uv.push(quv[k][0], quv[k][1]); col.push(tmp.r, tmp.g, tmp.b);
          }
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      g.userData.keepNormals = true;
      return B.mesh(g, material, Object.assign({}, o, { pos: undefined, rot: undefined, scale: undefined }));
    },
    // An emitter, as data: the FX layer draws it (models own no sprites). type: 'smoke' | 'steam' | 'sparks' | 'dust' |
    // 'motes' | 'fire' | 'muzzle' | any name FX knows. o: { bone, pos (in the bone's frame), dir ([0,1,0]), rate (puffs a
    // second, or { idle, walk, attack, work } by state), size [start, end], life (s), speed, spread, color, color2,
    // alpha, when ('always' | 'shot': a burst on each shot | 'damaged': below half health) }
    emit(type, o = {}) { const e = Object.assign({ type, bone: o.bone || current, pos: [0, 0, 0], dir: [0, 1, 0], when: 'always' }, o); e.at = where(); emitters.push(e); return e; },
    // A light, as data: FX draws a glow sprite (and may add a real light at night). o: { bone, pos, color, size
    // (tiles), day, night (strength by day and at night), flicker (0..1), when ('always' | 'shot' | 'work') }
    light(o = {}) { const l = Object.assign({ bone: o.bone || current, pos: [0, 0, 0], color: PAL.lamp, size: 0.4, day: 0.1, night: 1, flicker: 0, when: 'always' }, o); l.at = where(); lights.push(l); return l; },
    // A named attachment point on a bone (slung cargo, riders, what a cradle shows being built): o: { bone, pos }.
    // actors.socket(id, name) gives its place in the world each frame, to draw another instance there.
    socket(name, o = {}) { const k = { name, bone: o.bone || current, pos: o.pos || [0, 0, 0] }; k.at = where(); sockets.push(k); return k; },
    // register a detail layer of this model's own (see layer() above)
    layer,
  });
  return B;
}
// everything a model file may use from K (the builder inherits it)
const KIT = { THREE, BGU, canvas, clamp, lerp, smooth, fract, bump, rng, hash, noise2, fbm, PAL, M, lampMat, box, cyl, ball, cone, torus, lathe, tube, loft, gear, extrude, qUp, xform, layer, tex, isMaterial, TAU };
export default KIT;

// ---- models on a shared motion rig (view3d/anim/*.js: humanoid, quadruped, winged, crawler)
// Those modules are engine-free: skeleton(p) gives bones as { name, parent, head, tail } in model space (y up, facing
// +z, tiles, every rest rotation the identity), and pose(clip, phase, p, o) gives per bone { q, t, s? } in its parent's
// frame: local = T(head - parent.head + t) * R(q) * S(s). fromRig turns one into what a model file needs, so a wolf is
// "the quadruped rig with the wolf preset, plus skin and parts":
//   const R = fromRig(QUAD, 'wolf');
//   export const meta = { ..., clips: R.clips, gaits: R.gaits };   export function build(K) { R.bones(K); ...parts... }   export const pose = R.pose;
// What it bakes (the contract with actors.js; MODELS.md, "Models on a shared rig"):
//   idle, idle_v1 .. idle_v{idles-1}   idle variants, one per seed (actors picks one per instance by its seed)
//   every gait the preset has, under the rig's names (walk, trot, gallop; walk, run ...), each with dist (its stride
//     in tiles per cycle); R.gaits = [{ clip, speed }] ascending, speed = tiles/s at which the gait looks right.
//     'walk' is always the slowest gait.
//   attack (with hit: the phase of the blow) and ready (the pose held between blows: the rig's own clip, or the
//     attack held at its ready phase); death; fly (winged rigs); turn_l / turn_r (turn in place, with turn: radians
//     per play, + = left; the body's own yaw is kept out of the frames, actors turns the instance)
// o: { idles (default 3), fps (default 30; idles 15), with (preset fields to override), o (inputs to every pose call),
//   clips ({ gameClip: rigClip | { from, seed, o, fps, loop, reverse, hold, hit, turn } | null }, added to or replacing
//   the defaults; reverse: played backwards, as its own clip; hold: one phase held still) }
export function fromRig(R, preset, o = {}) {
  const base = typeof preset === 'string' ? (R.preset ? R.preset(preset) : R.PRESETS && R.PRESETS[preset]) : preset;
  if (!base) throw new Error('fromRig: the rig has no preset "' + preset + '"');
  // one object for the whole bake: some rigs memoise per preset object
  const p = o.with ? (R.preset ? R.preset(Object.assign({}, base, o.with)) : Object.assign({}, base, o.with)) : base;
  const pname = p.name || p.id || preset;
  const skel = R.skeleton(p), names = (R.clipsOf || R.clipsFor || R.clips)(p);
  const rootName = (skel.bones.find((b) => b.parent === null) || { name: 'root' }).name;   // becomes the kit's root
  const table = R.CLIPS && ((p.rig && R.CLIPS[p.rig]) || R.CLIPS);
  const infoOf = (c) => {
    const t = (table && table[c]) || {};
    let i = R.clipInfo ? R.clipInfo(c, p) : null;
    if (!i) i = { dur: R.clipDur ? R.clipDur(c, p) : t.dur || 1, loop: t.loop, hit: t.hit };
    const st = R.stride ? R.stride(c, p) || 0 : 0;
    const turnKind = t.kind === 'turn' || /^turn/.test(c);
    return { dur: +i.dur, loop: !!i.loop, hit: i.hit !== undefined ? i.hit : i.ev, ready: i.ready, speed: i.speed,
      stride: turnKind ? 0 : st, turn: turnKind ? (i.turn !== undefined ? i.turn : st) * (/_r$/.test(c) ? -1 : 1) : 0 };
  };
  const has = (c) => names.includes(c);
  const fpsOf = (e, name) => e.fps || (/^idle/.test(name) ? o.idleFps || 15 : o.fps || 30);
  const want = {};
  // idle variants: the humanoid rig names them idle:0, idle:1 ...; the others vary the idle by seed
  const nIdle = o.idles === undefined ? 3 : o.idles, named = !!(R.CLIPS && R.CLIPS.idle && R.CLIPS.idle.variants);
  want.idle = named ? { from: 'idle:0' } : { from: 'idle', seed: 0 };
  for (let k = 1; k < nIdle; k++) want['idle_v' + k] = { from: named ? 'idle:' + k : 'idle', seed: k };
  // gaits: every clip that covers ground, slowest first; the slowest is also 'walk'
  const gaits = names.map((c) => [c, infoOf(c)]).filter(([, i]) => i.stride > 0)
    .map(([c, i]) => ({ rig: c, speed: i.speed || i.stride / i.dur })).sort((a, b) => a.speed - b.speed);
  gaits.forEach((g, k) => { g.clip = k === 0 ? 'walk' : g.rig; want[g.clip] = g.rig; });
  const attack = has('attack') ? 'attack' : p.attack && p.attack.clip && has(p.attack.clip) ? p.attack.clip : names.find((c) => /^attack/.test(c));
  if (attack) {
    want.attack = attack;
    const ai = infoOf(attack);
    want.ready = has('ready') ? 'ready' : { from: attack, hold: ai.ready || 0 };
  }
  if (has('death')) want.death = 'death';
  const fly = has('cruise') ? 'cruise' : has('flap') && p.rig ? 'flap' : null;
  if (fly) want.fly = fly;
  if (has('turn_l')) want.turn_l = 'turn_l';
  if (has('turn_r')) want.turn_r = 'turn_r';
  if (has('turnInPlace')) want.turn_l = 'turnInPlace';
  // a rig with a turn one way only: the other is that clip mirrored left for right (see `mirror` below)
  if (want.turn_l && !want.turn_r) want.turn_r = { from: want.turn_l, mirror: true };
  Object.assign(want, o.clips || {});
  const map = {}, clips = {};
  for (const [name, w] of Object.entries(want)) {
    if (!w) continue;
    const e = typeof w === 'string' ? { from: w } : Object.assign({}, w, { from: w.from || w.rig }), rc = e.from.split(':')[0];
    if (!has(rc)) throw new Error('fromRig: preset "' + pname + '" has no clip "' + rc + '" (it has ' + names.join(', ') + ')');
    const inf = infoOf(rc), hold = e.hold !== undefined;
    const loop = hold ? true : e.loop !== undefined ? e.loop : inf.loop, dur = hold ? 1 : inf.dur;
    map[name] = { rig: e.from, reverse: !!e.reverse, mirror: !!e.mirror, hold: hold ? e.hold : null, turn: !!(e.turn !== undefined ? e.turn : inf.turn),
      o: Object.assign({}, o.o || {}, e.o || {}, { seed: e.seed || 0 }) };
    const c = clips[name] = { dur, loop, frames: hold ? 2 : Math.max(8, Math.min(480, Math.round(dur * fpsOf(e, name)))) };
    if (!hold && inf.stride > 0) c.dist = inf.stride;
    const hit = e.hit !== undefined ? e.hit : inf.hit;
    if (!hold && hit !== undefined) c.hit = e.reverse ? 1 - hit : hit;
    const turn = e.turn !== undefined ? e.turn : inf.turn;
    if (!hold && turn) c.turn = (e.reverse ? -turn : turn) * (e.mirror ? -1 : 1);
  }
  const scl = (b, s) => { if (typeof s === 'number') b.scale.multiplyScalar(s); else b.scale.multiply(new THREE.Vector3(s[0], s[1], s[2])); };
  // Mirrored clips ({ from, mirror: true }): each bone takes its partner's motion (fooL <-> fooR, foo_l <-> foo_r,
  // foo.L <-> foo.R; a bone without a partner its own), reflected in the body's middle plane (x -> -x). Rig bones carry
  // no rest rotation (fromRig places them by their heads only), so a reflection of the local motion is the mirror image.
  const boneSet = new Set(skel.bones.map((b) => b.name));
  const partner = (n) => { for (const [a, b] of [[/L$/, 'R'], [/R$/, 'L'], [/_l$/, '_r'], [/_r$/, '_l'], [/\.L$/, '.R'], [/\.R$/, '.L']]) if (a.test(n)) { const m = n.replace(a, b); if (boneSet.has(m)) return m; } return n; };
  const mirrorRes = (res) => { const out = {}; for (const n in res) { const v = res[n]; out[partner(n)] = { t: v.t && [-v.t[0], v.t[1], v.t[2]], q: v.q && [v.q[0], -v.q[1], -v.q[2], v.q[3]], s: v.s }; } return out; };
  return {
    preset: p, skeleton: skel, clips, map, gaits: gaits.map((g) => ({ clip: g.clip, speed: +g.speed.toFixed(3) })),
    // the rig's bones as kit bones (the rig's root is the kit's own root), parents first
    bones(K) {
      const byName = {}; for (const b of skel.bones) byName[b.name] = b;
      for (const b of skel.bones) {
        if (b.parent === null) continue;
        const par = byName[b.parent], ph = par ? par.head : [0, 0, 0];
        K.bone(b.name, { parent: b.parent === rootName ? 'root' : b.parent, pos: [b.head[0] - ph[0], b.head[1] - ph[1], b.head[2] - ph[2]] });
      }
      return byName;
    },
    // pose(P, clip, phase): the rig's { q, t, s } onto the bones (rig.js has reset them to rest before the call)
    pose(P, clip, phase) {
      const e = map[clip] || map.idle;
      const ph = e.hold !== null ? e.hold : e.reverse ? 1 - phase : phase;
      const res = e.mirror ? mirrorRes(R.pose(e.rig, ph, p, e.o)) : R.pose(e.rig, ph, p, e.o);
      for (const name in res) {
        const b = P.B[name === rootName ? 'root' : name], v = res[name]; if (!b) continue;
        if (v.t) { b.position.x += v.t[0]; b.position.y += v.t[1]; b.position.z += v.t[2]; }
        if (v.q) b.quaternion.set(v.q[0], v.q[1], v.q[2], v.q[3]);
        if (v.s !== undefined && v.s !== null) scl(b, v.s);
        // a turn clip's yaw belongs to the instance's facing (actors turns it by clip.turn): keep only the root's
        // swing, drop its twist about the vertical
        if (e.turn && name === rootName && v.q) { const q = b.quaternion, n = Math.hypot(q.y, q.w) || 1; const tw = new THREE.Quaternion(0, q.y / n, 0, q.w / n); q.multiply(tw.invert()); }
      }
    },
  };
}
KIT.fromRig = fromRig;
