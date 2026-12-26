// The painting of the procedural ground textures (textures.js wraps them for three.js), kept free of three.js so a
// worker can run it beside the map's own building (tex_worker.js). Procedural ground textures for the 3D terrain: per theme a stack of tiling layers (the theme's ground, bare earth,
// rock, scree), each an albedo and a normal map, made on the page at load (no image files). The albedo is detail
// around a mean of mid-grey in each channel's own hue: the terrain multiplies it by the vertex colour (the map's
// painted tone, as in the 2D views), so the layer adds grain, blades, pebbles and strata without changing the
// map's colours. Every layer repeats seamlessly (all noise is periodic in the tile).

export const TS = 512;                    // texels per layer side; a layer spans TILE_SPAN map tiles
export const TILE_SPAN = 4;

// ---- periodic noise on a lattice of `p` cells per tile side
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function lattice(seed, p) { const R = rng(seed), g = new Float32Array(p * p); for (let i = 0; i < g.length; i++) g[i] = R(); return g; }
// value noise at (u, v) in 0..1 (wraps), period p
function vn(g, p, u, v) {
  const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % p) + p) % p, y0 = ((yi % p) + p) % p, x1 = (x0 + 1) % p, y1 = (y0 + 1) % p;
  const a = g[y0 * p + x0], b = g[y0 * p + x1], c = g[y1 * p + x0], d = g[y1 * p + x1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbmMaker(seed, p0, oct) {
  const gs = []; for (let o = 0; o < oct; o++) gs.push([lattice(seed + o * 101, p0 << o), p0 << o]);
  return (u, v) => { let s = 0, a = 0.5, n = 0; for (const [g, p] of gs) { s += vn(g, p, u, v) * a; n += a; a *= 0.5; } return s / n; };
}
// cellular (Worley) distance to the nearest of `n` jittered points per side, periodic: pebbles, cracks, cells
function worley(seed, n) {
  const R = rng(seed), pts = new Float32Array(n * n * 2);
  for (let i = 0; i < n * n; i++) { pts[i * 2] = R(); pts[i * 2 + 1] = R(); }
  return (u, v) => {
    const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y);
    let d1 = 9, d2 = 9, id = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const cx = xi + dx, cy = yi + dy, k = ((((cy % n) + n) % n) * n + (((cx % n) + n) % n)) * 2;
      const px = cx + pts[k], py = cy + pts[k + 1], d = Math.hypot(px - x, py - y);
      if (d < d1) { d2 = d1; d1 = d; id = k; } else if (d < d2) d2 = d;
    }
    return [d1, d2, id];
  };
}
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const sstep = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };

// Each painter returns per texel [r, g, b, height] (0..1); the height drives the normal map. A layer is about value
// and relief, not hue (the vertex colour carries the hue): grain at the small scale (blades, pebbles, cinders), and
// shapes the eye can name at the scale of a tile (tufts, clover, clods, cracked plates, ripples, drifts).
const fr = (v) => v - Math.floor(v);
// a field of short strokes (grass blades, pine needles): in each cell of a jittered grid a tuft leans its own way;
// the stroke is high-frequency noise stretched along the tuft's direction
function blades(seed, cells, freq, stretch) {
  const cl = worley(seed, cells), n = fbmMaker(seed + 1, freq, 2);
  return (u, v) => {
    const [d1, , id] = cl(u, v), a = fr(id * 0.618 + 0.13) * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
    const x = u * ca + v * sa, y = -u * sa + v * ca;
    const s = n(fr(x * stretch + id * 0.37), fr(y + id * 0.11));
    return [s, d1, id];
  };
}
const PAINTERS = {
  // meadow: tufts of blades in drifts of lusher and drier grass, rosettes of clover, the soil between the tufts
  grass(seed) {
    const drift = fbmMaker(seed, 4, 4), b1 = blades(seed + 3, 26, 64, 0.18), b2 = blades(seed + 9, 41, 128, 0.25);
    const clov = worley(seed + 5, 48), cpat = fbmMaker(seed + 7, 8, 3), soilN = fbmMaker(seed + 11, 32, 3);
    return (u, v) => {
      const dr = drift(u, v), [s1, t1] = b1(u, v), [s2] = b2(u, v);
      const tuft = 1 - sstep(0.25, 0.75, t1);                                          // tufts stand up in their middle
      const blade = Math.max(sstep(0.48, 0.66, s1) * (0.55 + tuft * 0.45), sstep(0.5, 0.7, s2) * 0.8);
      const soil = sstep(0.55, 0.85, soilN(u, v) * 0.6 + (1 - tuft) * 0.5) * (1 - blade);
      const [cd] = clov(u, v), clover = sstep(0.55, 0.65, cpat(u, v)) * sstep(0.42, 0.2, cd);
      let k = 0.78 + (dr - 0.5) * 0.35 + blade * 0.28 - soil * 0.42;
      k = k * (1 - clover * 0.4) + clover * 0.62;                                           // clover: darker, smoother
      const sat = 1 + (dr - 0.5) * 0.4;
      return [0.42 * k * (2 - sat), 0.52 * k * sat, 0.30 * k * (2 - sat), clamp(0.3 + blade * 0.45 + tuft * 0.2 - soil * 0.3 + clover * 0.25)];
    };
  },
  // bare earth: lumpy clods, a scatter of pebbles, fine grain
  dirt(seed) {
    const f1 = fbmMaker(seed, 4, 5), clod = worley(seed + 3, 14), pb = worley(seed + 9, 34), fine = fbmMaker(seed + 5, 128, 2);
    return (u, v) => {
      const a = f1(u, v), [c1, c2] = clod(u, v), [d1, , id] = pb(u, v), g = fine(u, v);
      const lump = sstep(0.0, 0.5, c2 - c1) * (1 - sstep(0.1, 0.6, c1) * 0.5);
      const peb = sstep(0.26, 0.14, d1) * (fr(id * 0.77) > 0.45 ? 1 : 0);
      const k = 0.8 + (a - 0.5) * 0.4 + lump * 0.12 + (g - 0.5) * 0.2 + peb * (fr(id * 1.3) * 0.5 - 0.1);
      return [0.50 * k, 0.42 * k, 0.33 * k, clamp(0.25 + lump * 0.25 + (a - 0.5) * 0.3 + peb * 0.45 + (g - 0.5) * 0.15)];
    };
  },
  // rock: layered strata, fractured into blocks, weathered; seen mostly side-on (triplanar) on cliff faces
  rock(seed) {
    const f1 = fbmMaker(seed, 4, 6), f2 = fbmMaker(seed + 3, 16, 4), cr = worley(seed + 11, 7), fine = fbmMaker(seed + 17, 64, 2);
    return (u, v) => {
      const a = f1(u, v), w = f2(u, v);
      const strata = Math.sin((v + a * 0.18) * Math.PI * 2 * 9) * 0.5 + 0.5;
      const [d1, d2] = cr(u + w * 0.05, v * 1.6 + w * 0.05), crack = sstep(0.06, 0.0, d2 - d1);
      const k = 0.62 + a * 0.4 + strata * 0.16 + (fine(u, v) - 0.5) * 0.25 - crack * 0.45;
      return [0.50 * k, 0.48 * k, 0.45 * k, clamp(0.5 + (a - 0.5) * 0.8 + strata * 0.15 - crack * 0.6 + (fine(u, v) - 0.5) * 0.2)];
    };
  },
  // scree and gravel: packed angular stones of mixed tone, each domed, dark gaps between
  gravel(seed) {
    const st = worley(seed, 30), st2 = worley(seed + 1, 11), f = fbmMaker(seed + 4, 16, 4);
    return (u, v) => {
      const [d1, d2, id] = st(u, v), [e1, e2, id2] = st2(u, v), a = f(u, v);
      const big = sstep(0.0, 0.14, e2 - e1), small = sstep(0.0, 0.12, d2 - d1), useBig = fr(id2 * 0.41) > 0.55 && big > 0.05;
      const tone = useBig ? 0.72 + fr(id2 * 0.53) * 0.4 : 0.66 + fr(id * 0.37) * 0.45, dome = useBig ? big : small;
      const k = tone * (0.35 + 0.65 * dome) * (0.88 + a * 0.24);
      return [0.52 * k, 0.50 * k, 0.47 * k, clamp(dome * (useBig ? 0.95 : 0.6))];
    };
  },
  // snow: smooth. Soft rolling drifts (the large shapes, in the normals: low sun makes their gentle shadows), fine
  // wind ripples across them where the wind scoured, a faint crust grain and a sparkle; no cracks, no edges
  snow(seed) {
    const drift = fbmMaker(seed, 2, 4), swell = fbmMaker(seed + 1, 6, 3), rip = fbmMaker(seed + 2, 8, 2), grain = fbmMaker(seed + 5, 96, 2), sp = fbmMaker(seed + 9, 256, 1);
    return (u, v) => {
      const d = drift(u, v), sw = swell(u, v), w = rip(u, v);
      const scour = sstep(0.5, 0.7, d);                                                  // ripples only on the scoured tops
      const ripple = (0.5 + 0.5 * Math.sin((u * 0.35 + v + w * 0.35) * Math.PI * 2 * 9)) * scour;
      const sparkle = sstep(0.88, 0.95, sp(u, v)) * 0.08;
      const k = 0.95 + (d - 0.5) * 0.05 + (grain(u, v) - 0.5) * 0.025 + sparkle;
      return [0.9 * k, 0.93 * k, 0.97 * k, clamp(0.15 + d * 0.55 + sw * 0.25 + ripple * 0.06 + (grain(u, v) - 0.5) * 0.03)];
    };
  },
  // frozen ground: dark stony earth with snow lodged in its hollows
  frozen(seed) {
    const st = worley(seed, 20), f = fbmMaker(seed + 2, 8, 4), fine = fbmMaker(seed + 4, 64, 2), clod = fbmMaker(seed + 6, 16, 3);
    return (u, v) => {
      const [d1, d2, id] = st(u, v), a = f(u, v), isStone = fr(id * 0.71) > 0.62, stone = isStone ? sstep(0.0, 0.22, d2 - d1) * sstep(0.35, 0.15, d1) : 0;
      const hollow = (1 - stone) * sstep(0.45, 0.7, a + (fine(u, v) - 0.5) * 0.35);
      const earth = 0.42 + (clod(u, v) - 0.5) * 0.3 + (fine(u, v) - 0.5) * 0.12;
      const k = (earth * (1 - stone) + (0.5 + fr(id * 0.3) * 0.2) * stone) * (1 - hollow) + hollow * 1.2;
      return [0.5 * k, 0.5 * k, 0.52 * k, clamp(0.3 + stone * 0.5 + (clod(u, v) - 0.5) * 0.3 + hollow * 0.1)];
    };
  },
  // sand: wind ripples across the whole layer, coarser grains gathered in their troughs, a few dune swells
  sand(seed) {
    const f1 = fbmMaker(seed, 4, 4), wv = fbmMaker(seed + 6, 8, 3), gr = fbmMaker(seed + 12, 256, 1), gr2 = fbmMaker(seed + 13, 64, 2);
    return (u, v) => {
      const a = f1(u, v), ph = (v + u * 0.22 + wv(u, v) * 0.3) * 14, r = fr(ph);
      const rip = r < 0.7 ? r / 0.7 : (1 - r) / 0.3;                                        // asymmetric: long windward face
      const trough = sstep(0.25, 0.0, rip), grain = (gr(u, v) - 0.5) * 0.14 + trough * (gr2(u, v) - 0.4) * 0.25;
      const k = 0.86 + (a - 0.5) * 0.2 + rip * 0.08 + grain;
      return [0.80 * k, 0.66 * k, 0.48 * k, clamp(0.25 + rip * 0.4 + (a - 0.5) * 0.4)];
    };
  },
  // ash: fine grey drifts strewn with cinders (dark, sharp, some glassy), pitted
  ash(seed) {
    const f1 = fbmMaker(seed, 4, 5), cin = worley(seed + 3, 36), cin2 = worley(seed + 4, 80), f2 = fbmMaker(seed + 8, 64, 2);
    return (u, v) => {
      const a = f1(u, v), [d1, d2, id] = cin(u, v), [e1, , id2] = cin2(u, v), fn = f2(u, v);
      const c1 = sstep(0.3, 0.15, d1) * (fr(id * 0.29) > 0.4 ? 1 : 0), c2 = sstep(0.3, 0.12, e1) * (fr(id2 * 0.71) > 0.55 ? 1 : 0);
      const cinder = Math.max(c1, c2 * 0.8), facet = fr(id * 2.7) * 0.5;
      const k = (0.92 + (a - 0.5) * 0.35 + (fn - 0.5) * 0.12) * (1 - cinder * 0.55) + cinder * facet * 0.3;
      return [0.42 * k, 0.40 * k, 0.39 * k, clamp(0.3 + (a - 0.5) * 0.4 + cinder * 0.5 + (d2 - d1) * c1 * 0.4)];
    };
  },
  // cracked mud / hard-pan: polygonal plates with curled edges, deep cracks between them
  pan(seed) {
    const cr = worley(seed, 10), cr2 = worley(seed + 7, 24), f = fbmMaker(seed + 2, 8, 5), f2 = fbmMaker(seed + 6, 64, 2);
    return (u, v) => {
      const [d1, d2, id] = cr(u, v), [e1, e2] = cr2(u, v), a = f(u, v);
      const edge = d2 - d1, crack = sstep(0.045, 0.0, edge), fine = sstep(0.025, 0.0, e2 - e1) * sstep(0.1, 0.2, edge) * 0.6;
      const curl = sstep(0.14, 0.04, edge) * (1 - crack);                                   // plates lift at their rims
      const k = (0.84 + (a - 0.5) * 0.3 + fr(id * 0.37) * 0.1 + (f2(u, v) - 0.5) * 0.12 + curl * 0.08) * (1 - crack * 0.6 - fine * 0.25);
      return [0.6 * k, 0.5 * k, 0.4 * k, clamp(0.55 + (a - 0.5) * 0.2 + curl * 0.3 - crack * 0.8 - fine * 0.3)];
    };
  },
  // leaf litter over grass (autumn): fallen leaves, each a small flat oval lying its own way
  litter(seed) {
    const g = PAINTERS.grass(seed), lv = worley(seed + 21, 34), f = fbmMaker(seed + 23, 8, 4);
    return (u, v) => {
      const o = g(u, v), [d1, , id] = lv(u, v), leaf = sstep(0.2, 0.12, d1) * sstep(0.3, 0.55, f(u, v)) * (fr(id * 0.45) > 0.3 ? 1 : 0);
      const hue = fr(id * 0.61), lr = 0.66 + hue * 0.2, lg = 0.36 + hue * 0.2, lb = 0.16;
      return [o[0] + (lr - o[0]) * leaf, o[1] + (lg - o[1]) * leaf, o[2] + (lb - o[2]) * leaf, clamp(o[3] * (1 - leaf) + leaf * 0.7)];
    };
  },
};

// The layer stack per theme: [ground, worn ground, rock, scree]
export const THEME_LAYERS = {
  temperate: ['grass', 'dirt', 'rock', 'gravel'],
  autumn: ['litter', 'dirt', 'rock', 'gravel'],
  snow: ['snow', 'frozen', 'rock', 'gravel'],
  desert: ['sand', 'pan', 'rock', 'gravel'],
  volcanic: ['ash', 'pan', 'rock', 'gravel'],
};
// how much of a layer's own hue is kept (the rest is value), and how strongly its height bumps the light
const HUE = { litter: 0.35, grass: 0.3 };
const BUMP = { rock: 5, gravel: 5, snow: 2.2, sand: 3.5, grass: 4.5, litter: 4.5, dirt: 4.5, pan: 5, ash: 4, frozen: 5 };

export function paintLayers(theme, seed = 1) {
  const names = THEME_LAYERS[theme] || THEME_LAYERS.temperate;
  const N = TS * TS, L = names.length, alb = new Uint8Array(N * 4 * L), nrm = new Uint8Array(N * 4 * L), hgt = new Float32Array(N);
  names.forEach((name, l) => {
    const paint = PAINTERS[name](seed * 31 + l * 7 + 3), col = new Float32Array(N * 3);
    let mr = 0, mg = 0, mb = 0;
    for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) {
      const p = paint(i / TS, j / TS), k = j * TS + i;
      col[k * 3] = p[0]; col[k * 3 + 1] = p[1]; col[k * 3 + 2] = p[2]; hgt[k] = p[3];
      mr += p[0]; mg += p[1]; mb += p[2];
    }
    // normalised to a mean of 0.5 per channel: the vertex colour carries the hue and the tone
    mr = 0.5 * N / mr; mg = 0.5 * N / mg; mb = 0.5 * N / mb;
    const o = l * N * 4, S = BUMP[name] || 4;
    for (let j = 0; j < TS; j++) for (let i = 0; i < TS; i++) {
      const k = j * TS + i, q = o + k * 4;
      // mostly value: a little of the layer's own hue (hue shifts within a type read as coloured speckle)
      const r = col[k * 3] * mr, g = col[k * 3 + 1] * mg, b = col[k * 3 + 2] * mb, y = 0.3 * r + 0.55 * g + 0.15 * b;
      const hk = HUE[name] || 0.15, ck = 1;
      for (let c = 0; c < 3; c++) alb[q + c] = clamp(0.5 + ((y + ([r, g, b][c] - y) * hk) - 0.5) * ck) * 255;
      alb[q + 3] = hgt[k] * 255;
      const hx = hgt[j * TS + ((i + 1) % TS)] - hgt[j * TS + ((i + TS - 1) % TS)], hy = hgt[((j + 1) % TS) * TS + i] - hgt[((j + TS - 1) % TS) * TS + i];
      let nx = -hx * S, ny = -hy * S, nz = 1; const ln = Math.hypot(nx, ny, nz); nx /= ln; ny /= ln; nz /= ln;
      nrm[q] = (nx * 0.5 + 0.5) * 255; nrm[q + 1] = (ny * 0.5 + 0.5) * 255; nrm[q + 2] = (nz * 0.5 + 0.5) * 255; nrm[q + 3] = 255;
    }
  });
  return { alb, nrm, names };
}
export { fbmMaker, worley, rng, clamp };
