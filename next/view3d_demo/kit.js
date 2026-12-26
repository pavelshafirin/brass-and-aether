// The model kit for the 3D demo: materials, procedural textures, geometry helpers and analytic particles that every
// model shares, so the four models read as one game. One world unit is one map tile, y is up, a model stands on
// y = 0 centred on the origin and faces +z.
//
// A model file (models/<id>.js) exports:
//   export const meta = { id, name, kind: 'unit' | 'building', faction: 'concord' | 'court', stride, speed }
//     (stride: tiles walked per walk cycle; speed: tiles per second at a walk)
//   export function build(K, { team }) -> { root, update(t, st) }
// K is this module, team a hex colour (the owner's). update() must be a pure function of its arguments (the video
// renders frames out of order): t in seconds, st = { anim: 'idle' | 'walk' | 'attack', dist (tiles walked so far, for
// the walk cycle), speed (tiles/s), night (0 day .. 1 night, for windows and lamps), active (0..1, a building at work) }.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as BGU from 'three/addons/utils/BufferGeometryUtils.js';
export { THREE, BGU };
const V3 = THREE.Vector3, TAU = Math.PI * 2;

// ---- numbers
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
export const smooth = (k) => { k = clamp(k); return k * k * (3 - 2 * k); };
export const fract = (v) => v - Math.floor(v);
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
  concord: 0x2e6fd8, court: 0x3f9d4b, red: 0xc0392b,
};

// ---- textures. All are made once on a canvas and repeat; tex(kind, rx, ry) gives one with its own repeat count.
const TS = 512, base = {}, clones = {};
function canvasTex(paint, color) {
  const c = document.createElement('canvas'); c.width = c.height = TS;
  const ctx = c.getContext('2d'); paint(ctx, TS);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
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
const PAINT = {
  // brushed, slightly blotchy metal: used as a bump map and (brightened) as a roughness map
  metal: () => canvasTex((ctx, S) => { const n = noise2(11, 8), n2 = noise2(12, 64); pix(ctx, S, (u, v) => clamp(0.5 + (fbm(n, u * 8, v * 8, 4) - 0.5) * 0.5 + (n2(u * 64, v * 4) - 0.5) * 0.16)); }),
  metalR: () => canvasTex((ctx, S) => { const n = noise2(13, 8), n2 = noise2(14, 64); pix(ctx, S, (u, v) => { const g = clamp(0.8 + (fbm(n, u * 8, v * 8, 4) - 0.5) * 0.55 + (n2(u * 64, v * 6) - 0.5) * 0.14); return [1, g, 1]; }); }),
  // riveted plates, 2 x 2 to the tile: dark seams, a row of rivets inside each edge (bump map)
  plate: () => canvasTex((ctx, S) => {
    const n = noise2(15, 8); pix(ctx, S, (u, v) => 0.55 + (fbm(n, u * 8, v * 8, 3) - 0.5) * 0.12);
    const P = S / 2;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
      ctx.strokeStyle = '#000'; ctx.lineWidth = 5; ctx.strokeRect(i * P, j * P, P, P);
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.strokeRect(i * P + 5, j * P + 5, P - 10, P - 10);
      for (let k = 0; k < 8; k++) for (const [x, y] of [[i * P + 18 + k * (P - 36) / 7, j * P + 16], [i * P + 18 + k * (P - 36) / 7, j * P + P - 16], [i * P + 16, j * P + 18 + k * (P - 36) / 7], [i * P + P - 16, j * P + 18 + k * (P - 36) / 7]]) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, 7); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 7, 0, TAU); ctx.fill();
      }
    }
  }),
  brick: () => canvasTex((ctx, S) => {
    ctx.fillStyle = '#b9ab98'; ctx.fillRect(0, 0, S, S);
    cells(ctx, S, 8, 4, 21, (c, x, y, w, h, R) => { const k = 0.78 + R() * 0.3, r = 168 * k, g = (78 + R() * 22) * k, b = (56 + R() * 14) * k; c.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`; c.fillRect(x + 3, y + 3, w - 6, h - 6); });
    const n = noise2(22, 32), im = ctx.getImageData(0, 0, S, S), d = im.data;
    for (let i = 0; i < S * S; i++) { const k = 0.86 + n((i % S) / 16, ((i / S) | 0) / 16) * 0.28; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; }
    ctx.putImageData(im, 0, 0);
  }, true),
  brickB: () => canvasTex((ctx, S) => { ctx.fillStyle = '#222'; ctx.fillRect(0, 0, S, S); cells(ctx, S, 8, 4, 21, (c, x, y, w, h, R) => { const g = 150 + R() * 70; c.fillStyle = `rgb(${g | 0},${g | 0},${g | 0})`; c.fillRect(x + 3, y + 3, w - 6, h - 6); }); }),
  // dressed stone blocks, three courses to the tile
  stone: () => canvasTex((ctx, S) => {
    ctx.fillStyle = '#6f6a60'; ctx.fillRect(0, 0, S, S);
    cells(ctx, S, 4, 2, 31, (c, x, y, w, h, R) => { const k = 0.8 + R() * 0.3; c.fillStyle = `rgb(${190 * k | 0},${184 * k | 0},${170 * k | 0})`; c.fillRect(x + 4, y + 4, w - 8, h - 8); });
    const n = noise2(32, 32), im = ctx.getImageData(0, 0, S, S), d = im.data;
    for (let i = 0; i < S * S; i++) { const k = 0.8 + fbm(n, (i % S) / 16, ((i / S) | 0) / 16, 3) * 0.4; d[i * 4] *= k; d[i * 4 + 1] *= k; d[i * 4 + 2] *= k; }
    ctx.putImageData(im, 0, 0);
  }, true),
  stoneB: () => canvasTex((ctx, S) => { ctx.fillStyle = '#1a1a1a'; ctx.fillRect(0, 0, S, S); cells(ctx, S, 4, 2, 31, (c, x, y, w, h, R) => { const g = 150 + R() * 60; c.fillStyle = `rgb(${g | 0},${g | 0},${g | 0})`; c.fillRect(x + 4, y + 4, w - 8, h - 8); }); }),
  // roof slates in overlapping rows (tint map and bump map)
  slate: () => canvasTex((ctx, S) => {
    ctx.fillStyle = '#555'; ctx.fillRect(0, 0, S, S);
    cells(ctx, S, 8, 6, 41, (c, x, y, w, h, R) => { const g = c.createLinearGradient(0, y, 0, y + h), k = 150 + R() * 90; g.addColorStop(0, `rgb(${k * 0.55 | 0},${k * 0.57 | 0},${k * 0.62 | 0})`); g.addColorStop(1, `rgb(${k | 0},${k | 0},${k * 1.05 | 0})`); c.fillStyle = g; c.fillRect(x + 1.5, y, w - 3, h - 1); });
  }, true),
  slateB: () => canvasTex((ctx, S) => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, S, S); cells(ctx, S, 8, 6, 41, (c, x, y, w, h) => { const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#333'); g.addColorStop(1, '#eee'); c.fillStyle = g; c.fillRect(x + 1.5, y, w - 3, h - 1); }); }),
  // planks running up the v axis, four to the tile, with grain
  plank: () => canvasTex((ctx, S) => { const n = noise2(51, 64), R = rng(52), tone = [0, 1, 2, 3].map(() => 0.8 + R() * 0.25); pix(ctx, S, (u, v) => { const p = Math.floor(u * 4), e = Math.abs(fract(u * 4) - 0.5) * 2; const g = tone[p] * (0.86 + n(u * 64 + p * 9, v * 5) * 0.2) * (e > 0.95 ? 0.45 : 1); return [g, g * 0.97, g * 0.92]; }); }, true),
  plankB: () => canvasTex((ctx, S) => { const n = noise2(51, 64); pix(ctx, S, (u, v) => { const p = Math.floor(u * 4), e = Math.abs(fract(u * 4) - 0.5) * 2; return e > 0.95 ? 0.1 : 0.55 + n(u * 64 + p * 9, v * 5) * 0.3; }); }),
  // bark: ridges running up the v axis
  bark: () => canvasTex((ctx, S) => { const n = noise2(61, 4); pix(ctx, S, (u, v) => { const r = fbm(n, u * 16 + fbm(n, u * 4, v * 4, 2) * 2, v * 4, 4); const g = 0.55 + r * 0.6; return [g, g * 0.96, g * 0.9]; }); }, true),
  barkB: () => canvasTex((ctx, S) => { const n = noise2(61, 4); pix(ctx, S, (u, v) => smooth(fbm(n, u * 16 + fbm(n, u * 4, v * 4, 2) * 2, v * 4, 4) * 1.3 - 0.15)); }),
  // fur and foliage: mottling for the colour, short streaks for the bump
  mottle: () => canvasTex((ctx, S) => { const n = noise2(71, 8), n2 = noise2(72, 64); pix(ctx, S, (u, v) => { const g = 0.72 + fbm(n, u * 8, v * 8, 4) * 0.4 + (n2(u * 64, v * 64) - 0.5) * 0.12; return [g, g, g]; }); }, true),
  furB: () => canvasTex((ctx, S) => { const n = noise2(73, 128), n2 = noise2(74, 8); pix(ctx, S, (u, v) => clamp(0.5 + (n(u * 128, v * 14) - 0.5) * 0.9 + (n2(u * 8, v * 8) - 0.5) * 0.2)); }),
  rough: () => canvasTex((ctx, S) => { const n = noise2(81, 32); pix(ctx, S, (u, v) => fbm(n, u * 32, v * 32, 4)); }),
  // a soft round puff with an uneven edge, for smoke and steam sprites
  soft: () => { const t = canvasTex((ctx, S) => { const n = noise2(91, 8), im = ctx.createImageData(S, S), d = im.data; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const u = x / S - 0.5, v = y / S - 0.5, r = Math.hypot(u, v) * 2, a = clamp(1 - r - fbm(n, x / S * 8, y / S * 8, 4) * 0.55 * r) ; const i = (y * S + x) * 4; d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = smooth(a * 1.6) * 255; } ctx.putImageData(im, 0, 0); }, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; },
  // a sprig of broad leaves on see-through ground (for K.foliage): light grey-green, so the material's colour tints it
  leaf: () => { const t = canvasTex((ctx, S) => {
    const R = rng(95), leafs = [];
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
      const w = len * (0.34 + R() * 0.1), L = 0.52 + d * 0.46, c = (k) => `rgb(${L * k * 0.90 * 255 | 0},${L * k * 255 | 0},${L * k * 0.74 * 255 | 0})`;
      ctx.save(); ctx.translate(x, y); ctx.rotate(ang);
      const g = ctx.createLinearGradient(0, -w, 0, w); g.addColorStop(0, c(0.82)); g.addColorStop(0.5, c(1)); g.addColorStop(1, c(0.9));
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.bezierCurveTo(len * 0.22, -w, len * 0.72, -w * 0.85, len, 0); ctx.bezierCurveTo(len * 0.72, w * 0.85, len * 0.22, w, 0, 0); ctx.fill();
      ctx.strokeStyle = c(0.66); ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(2, 0); ctx.lineTo(len * 0.95, 0); ctx.stroke();
      ctx.lineWidth = 0.8; for (let i = 1; i < 5; i++) for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(len * i * 0.18, 0); ctx.lineTo(len * (i * 0.18 + 0.16), sd * w * 0.62 * Math.sin(i * 0.7)); ctx.stroke(); }
      ctx.restore();
    }
    // see-through pixels take the leaf colour too, or the filtered edges would show a dark fringe
    const im = ctx.getImageData(0, 0, S, S), d = im.data;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 0) { d[i] = 170; d[i + 1] = 190; d[i + 2] = 140; }
    ctx.putImageData(im, 0, 0);
  }, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; },
  // a round glow falling off to nothing, for light sprites
  glow: () => { const t = canvasTex((ctx, S) => { const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S); }, true); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t; },
};
export function tex(kind, rx = 1, ry = rx) {
  const b = base[kind] || (base[kind] = PAINT[kind]());
  if (rx === 1 && ry === 1) return b;
  const key = kind + '/' + rx + '/' + ry;
  if (!clones[key]) { const t = b.clone(); t.repeat.set(rx, ry); t.needsUpdate = true; clones[key] = t; }
  return clones[key];
}

// ---- materials. Each call with the same arguments returns the same material, so meshes batch. Options: color,
// rough, metal, rep: [rx, ry] texture repeats across the mesh's UVs, flat: true for faceted shading, side.
const mats = {};
function mat(name, o, def) {
  const key = name + JSON.stringify(o || {});
  if (mats[key]) return mats[key];
  o = o || {};
  const r = o.rep || def.rep || [1, 1], p = { color: o.color !== undefined ? o.color : def.color, metalness: o.metal !== undefined ? o.metal : def.metal || 0, roughness: o.rough !== undefined ? o.rough : def.rough };
  if (def.map) p.map = tex(def.map, r[0], r[1]);
  if (def.bump) { p.bumpMap = tex(def.bump, r[0], r[1]); p.bumpScale = (o.bump !== undefined ? o.bump : def.bumpScale || 1); }
  if (def.roughMap) p.roughnessMap = tex(def.roughMap, r[0], r[1]);
  if (o.flat) p.flatShading = true;
  if (o.side) p.side = o.side;
  if (def.emissive !== undefined || o.emissive !== undefined) { p.emissive = o.emissive !== undefined ? o.emissive : def.emissive; p.emissiveIntensity = o.glow !== undefined ? o.glow : def.glow || 1; }
  const m = new THREE.MeshStandardMaterial(p);
  m.name = name;
  return (mats[key] = m);
}
export const M = {
  brass: (o) => mat('brass', o, { color: PAL.brass, metal: 1, rough: 0.36, bump: 'metal', bumpScale: 0.5, roughMap: 'metalR' }),
  copper: (o) => mat('copper', o, { color: PAL.copper, metal: 1, rough: 0.42, bump: 'metal', bumpScale: 0.5, roughMap: 'metalR' }),
  steel: (o) => mat('steel', o, { color: PAL.steel, metal: 1, rough: 0.34, bump: 'metal', bumpScale: 0.4, roughMap: 'metalR' }),
  iron: (o) => mat('iron', o, { color: PAL.iron, metal: 0.85, rough: 0.58, bump: 'metal', bumpScale: 0.8, roughMap: 'metalR' }),
  darkIron: (o) => mat('darkIron', o, { color: PAL.darkIron, metal: 0.8, rough: 0.62, bump: 'metal', bumpScale: 0.8, roughMap: 'metalR' }),
  // riveted plate: iron by default, pass color for painted or brass plating; rep sets how many 2 x 2 plate tiles
  plate: (o) => mat('plate', o, { color: PAL.iron, metal: 0.8, rough: 0.55, bump: 'plate', bumpScale: 2.5, roughMap: 'metalR' }),
  // painted metal in the owner's colour (or any colour)
  paint: (color, o) => mat('paint', { color, ...o }, { color: PAL.concord, metal: 0.25, rough: 0.5, bump: 'metal', bumpScale: 0.6, roughMap: 'metalR' }),
  brick: (o) => mat('brick', o, { color: 0xffffff, rough: 0.9, map: 'brick', bump: 'brickB', bumpScale: 3 }),
  stone: (o) => mat('stone', o, { color: 0xffffff, rough: 0.92, map: 'stone', bump: 'stoneB', bumpScale: 3 }),
  slate: (o) => mat('slate', o, { color: PAL.slate, rough: 0.7, map: 'slate', bump: 'slateB', bumpScale: 4 }),
  wood: (o) => mat('wood', o, { color: PAL.wood, rough: 0.85, map: 'plank', bump: 'plankB', bumpScale: 2 }),
  bark: (o) => mat('bark', o, { color: PAL.bark, rough: 0.95, map: 'bark', bump: 'barkB', bumpScale: 5 }),
  leaf: (o) => mat('leaf', o, { color: PAL.leaf, rough: 0.8, map: 'mottle', bump: 'rough', bumpScale: 2 }),
  moss: (o) => mat('moss', o, { color: PAL.moss, rough: 1, map: 'mottle', bump: 'rough', bumpScale: 4 }),
  fur: (o) => mat('fur', o, { color: PAL.furGrey, rough: 0.95, map: 'mottle', bump: 'furB', bumpScale: 2 }),
  hide: (o) => mat('hide', o, { color: PAL.hide, rough: 0.8, map: 'mottle', bump: 'rough', bumpScale: 2 }),
  bone: (o) => mat('bone', o, { color: PAL.bone, rough: 0.55, bump: 'rough', bumpScale: 1 }),
  cloth: (color, o) => mat('cloth', { color, ...o }, { color: PAL.red, rough: 0.95, bump: 'rough', bumpScale: 2 }),
  rubber: (o) => mat('rubber', o, { color: 0x1d1d20, rough: 0.9 }),
  soot: (o) => mat('soot', o, { color: PAL.soot, rough: 1 }),
  // something that gives off light: glow(colour, strength). Strength above about 1.5 blooms.
  glow: (color = PAL.lamp, glow = 2, o) => mat('glow', { emissive: color, glow, ...o }, { color: 0x111111, rough: 0.6 }),
};
// a window or lamp whose light comes up at night: call the returned set(night) from update()
export function lampMat(color = PAL.lamp, day = 0.25, night = 3.2) {
  const m = new THREE.MeshStandardMaterial({ color: 0x1a1612, roughness: 0.25, metalness: 0.2, emissive: color, emissiveIntensity: day });
  m.userData.set = (n) => { m.emissiveIntensity = lerp(day, night, clamp(n)); };
  return m;
}

// ---- geometry
export const box = (w, h, d, r = 0.02, seg = 2) => r > 0 ? new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2)) : new THREE.BoxGeometry(w, h, d);
export const cyl = (rTop, rBottom, h, seg = 20, open = false) => new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1, open);
export const ball = (r, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
export const cone = (r, h, seg = 16) => new THREE.ConeGeometry(r, h, seg);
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
  const frames = [];
  for (let i = 0; i < n; i++) {
    tan.subVectors(P[Math.min(i + 1, n - 1)], P[Math.max(i - 1, 0)]).normalize();
    side.crossVectors(up0, tan); if (side.lengthSq() < 1e-8) side.set(1, 0, 0); side.normalize();
    up.crossVectors(tan, side).normalize();
    frames.push([side.clone(), up.clone(), tan.clone()]);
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
export function gear(R, r, teeth, thick, hole = 0) {
  const s = new THREE.Shape(), st = TAU / teeth;
  for (let i = 0; i < teeth; i++) { const a = i * st; for (const [k, rad] of [[0.0, r], [0.18, R], [0.5, R], [0.68, r]]) { const x = Math.cos(a + k * st) * rad, y = Math.sin(a + k * st) * rad; (i === 0 && k === 0) ? s.moveTo(x, y) : s.lineTo(x, y); } }
  s.closePath();
  if (hole) { const h = new THREE.Path(); h.absarc(0, 0, hole, 0, TAU, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelThickness: thick * 0.12, bevelSize: thick * 0.12, bevelSegments: 1, curveSegments: 12 });
  g.translate(0, 0, -thick / 2);
  return g;
}
// a flat outline pushed out along z (plates, fins, brackets): pts [[x, y], ...], centred on z
export function extrude(pts, thick, bevel = 0) {
  const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2 });
  g.translate(0, 0, -thick / 2);
  return g;
}
// a mesh with shadows on, placed and parented in one call. o: { pos, rot (radians), scale (number or [x,y,z]), parent, shadow: false, name }
export function mesh(geo, material, o = {}) {
  const m = new THREE.Mesh(geo, material);
  if (o.pos) m.position.set(...o.pos);
  if (o.rot) m.rotation.set(...o.rot);
  if (o.scale !== undefined) typeof o.scale === 'number' ? m.scale.setScalar(o.scale) : m.scale.set(...o.scale);
  m.castShadow = o.shadow !== false; m.receiveShadow = true;
  if (o.name) m.name = o.name;
  if (o.parent) o.parent.add(m);
  return m;
}
// an empty joint to hang moving parts from
export function pivot(parent, pos = [0, 0, 0], name) { const g = new THREE.Group(); g.position.set(...pos); if (name) g.name = name; if (parent) parent.add(g); return g; }
// many copies of one small shape (rivets, bolts, studs, leaves, thorns) in a single draw call.
// items: [{ p: [x,y,z], r?: [rx,ry,rz], s?: number | [x,y,z] }]
export function scatter(geo, material, items, parent) {
  const im = new THREE.InstancedMesh(geo, material, items.length), o = new THREE.Object3D();
  items.forEach((it, i) => { o.position.set(...it.p); o.rotation.set(...(it.r || [0, 0, 0])); const s = it.s === undefined ? 1 : it.s; typeof s === 'number' ? o.scale.setScalar(s) : o.scale.set(...s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); });
  im.castShadow = true; im.receiveShadow = true;
  if (parent) parent.add(im);
  return im;
}
export const rivets = (points, size, material, parent) => scatter(new THREE.SphereGeometry(size, 8, 5), material || M.brass(), points.map((p) => ({ p })), parent);
// Bake everything that never moves under `root` into one mesh per material (fewer draw calls). Call it on a group of
// static parts only: joints and anything animated must stay outside it.
export function merge(root) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), by = new Map();
  root.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    let g = o.geometry.clone(); g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!by.has(o.material)) by.set(o.material, []);
    by.get(o.material).push(g);
  });
  const out = new THREE.Group();
  for (const [m, gs] of by) mesh(BGU.mergeGeometries(gs), m, { parent: out });
  root.traverse((o) => { if (o.isInstancedMesh) out.attach(o.clone()); });
  out.position.copy(root.position); out.quaternion.copy(root.quaternion); out.scale.copy(root.scale);
  return out;
}

// ---- particles as a pure function of time: smoke, steam, sparks, motes. Each of the `count` sprites lives `life`
// seconds, one after another; where it is depends only on t, so any frame can be drawn on its own.
// o: { count, life, origin: [x,y,z], vel: [x,y,z], spread (random sideways speed), rise (extra upward acceleration),
//      size: [start, end], color, color2 (fades to it), alpha, tex: 'soft' | 'glow', add: true for light (sparks, motes),
//      jitter (start position spread), seed }
// The returned object has .object (add it to your root) and .update(t, { rate (0..1 scales how many show), drift:
// [x,y,z] pushes old puffs that way (use -speed along z so a walking unit leaves its smoke behind) }).
export function puffs(o) {
  const N = o.count || 12, life = o.life || 2, group = new THREE.Group(), sp = [];
  const c1 = new THREE.Color(o.color !== undefined ? o.color : 0xdddddd), c2 = new THREE.Color(o.color2 !== undefined ? o.color2 : c1);
  for (let i = 0; i < N; i++) {
    const m = new THREE.SpriteMaterial({ map: tex(o.tex || 'soft'), color: c1.clone(), transparent: true, depthWrite: false, opacity: 0, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending });
    const s = new THREE.Sprite(m); s.userData.noAO = true; group.add(s); sp.push(s);
  }
  const org = o.origin || [0, 0, 0], vel = o.vel || [0, 1, 0], size = o.size || [0.2, 0.8], seed = o.seed || 1;
  return {
    object: group,
    update(t, u = {}) {
      const rate = u.rate === undefined ? 1 : u.rate, dr = u.drift || [0, 0, 0];
      for (let i = 0; i < N; i++) {
        const x = t / life + i / N, gen = Math.floor(x), k = x - gen, age = k * life, s = sp[i];
        const h = (j) => hash(i * 7 + j + seed * 131, gen) - 0.5;
        const show = hash(i + seed * 17, gen + 9) < rate;
        s.visible = show;
        if (!show) continue;
        const spv = o.spread || 0, jt = o.jitter || 0;
        s.position.set(
          org[0] + h(1) * jt + (vel[0] + h(2) * spv) * age + dr[0] * age * age * 0.5 + Math.sin(age * 2 + h(5) * 9) * 0.03 * age,
          org[1] + h(3) * jt * 0.3 + vel[1] * (1 + h(6) * 0.4) * age + (o.rise || 0) * age * age * 0.5 + dr[1] * age * age * 0.5,
          org[2] + h(4) * jt + (vel[2] + h(7) * spv) * age + dr[2] * age * age * 0.5);
        const sc = lerp(size[0], size[1], Math.sqrt(k)) * (0.8 + (h(8) + 0.5) * 0.4);
        s.scale.set(sc, sc, 1);
        s.material.rotation = h(9) * 6 + age * h(10) * 0.8;
        s.material.opacity = (o.alpha === undefined ? 0.6 : o.alpha) * smooth(k * 8) * (1 - smooth((k - 0.35) / 0.65));
        s.material.color.copy(c1).lerp(c2, k);
      }
    },
  };
}
// a soft light sprite (a lamp's halo, a firefly, a furnace mouth's glare): additive, never shaded
export function halo(color, size, parent, pos) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('glow'), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(size, size, 1); s.userData.noAO = true;
  if (pos) s.position.set(...pos);
  if (parent) parent.add(s);
  return s;
}

// ---- foliage: leaf-sprig cards (see-through between the leaves), hundreds in one draw call. Real leaf shapes, leaf
// shaped shadows, and a slow sway from the shared clock WIND (the page sets WIND.value = t every frame).
// items: [{ p: [x,y,z], s: size in tiles (0.5 - 1.1 for a tree), c: hex tint (optional), ctr: [x,y,z] (optional, the
//   centre of this card's own leaf mass if it differs from o.center) }]
// o: { center: [x,y,z] and radius of the leaf mass (cards are lit as if they lay on a ball round the centre, which
//   gives a crown soft, rounded shading, and are darkened toward the inside), color: base hex, seed, parent }
// Put cards where twigs end and along the outer branches, a few hundred to a crown; mix two or three tints.
export const WIND = { value: 0 };
let cardGeo = null;
const folMats = {};
export function foliage(items, o = {}) {
  if (!cardGeo) { const a = new THREE.PlaneGeometry(1, 1), b = a.clone().rotateY(Math.PI / 2), c = a.clone().rotateX(Math.PI / 2); cardGeo = BGU.mergeGeometries([a, b, c]); }
  const color = o.color !== undefined ? o.color : PAL.leaf, key = String(color);
  let m = folMats[key];
  if (!m) {
    m = folMats[key] = new THREE.MeshStandardMaterial({ map: tex('leaf'), color, alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.7, metalness: 0 });
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uWind = WIND;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aN; uniform float uWind;')
        .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n transformedNormal = normalize(normalMatrix * aN);')
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);
          #ifdef USE_INSTANCING
          float ph = instanceMatrix[3].x * 1.7 + instanceMatrix[3].y * 2.3 + instanceMatrix[3].z * 1.3;
          transformed += vec3(sin(uWind * 1.3 + ph), sin(uWind * 1.9 + ph * 1.4) * 0.6, cos(uWind * 1.1 + ph * 0.8)) * 0.035
            + position * sin(uWind * 2.3 + ph * 2.0) * 0.03;
          #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNormal);');
    };
  }
  const im = new THREE.InstancedMesh(cardGeo.clone(), m, items.length), ob = new THREE.Object3D(), aN = new Float32Array(items.length * 3), col = new THREE.Color();
  const C = o.center || [0, 0, 0], rad = o.radius || 1, seed = o.seed || 1;
  items.forEach((it, i) => {
    const s = it.s === undefined ? 0.8 : it.s, c = it.ctr || C;
    ob.position.set(...it.p); ob.rotation.set(hash(i, seed) * 6.28, hash(i, seed + 1) * 6.28, hash(i, seed + 2) * 6.28); ob.scale.setScalar(s); ob.updateMatrix(); im.setMatrixAt(i, ob.matrix);
    let nx = it.p[0] - c[0], ny = it.p[1] - c[1] + rad * 0.35, nz = it.p[2] - c[2];
    const d = Math.hypot(it.p[0] - c[0], it.p[1] - c[1], it.p[2] - c[2]), l = Math.hypot(nx, ny, nz) || 1;
    aN.set([nx / l, ny / l, nz / l], i * 3);
    col.set(it.c !== undefined ? it.c : 0xffffff).multiplyScalar(lerp(0.5, 1.06, clamp(d / rad)) * (0.9 + hash(i, seed + 3) * 0.2));
    im.setColorAt(i, col);
  });
  im.geometry.setAttribute('aN', new THREE.InstancedBufferAttribute(aN, 3));
  im.castShadow = true; im.receiveShadow = true; im.userData.noAO = true; im.frustumCulled = false;
  if (o.parent) o.parent.add(im);
  return im;
}
